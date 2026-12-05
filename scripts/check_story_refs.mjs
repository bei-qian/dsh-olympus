#!/usr/bin/env node
// check_story_refs.mjs — 票内引用校验器（零依赖：仅 node:fs / node:path）
//
// 为何存在（对应 retro P1）：
//   story-075 里对 `scripts/check_prototype.mjs` 的行号引用（R4 :745-751 等）在
//   后续编辑后整体漂移 +7（实际 :752-759），票里的「证据指针」指到无关代码，
//   直到评审才发现。票内引用腐烂是"会静默变假"的一类缺陷，只有确定性检查能挡住。
//   本脚本把这类引用变成可回归的检查：文件是否存在、行号是否越界、
//   （可选）该行/行段是否真的包含票里声称的标识串。
//
// 用法：
//   node scripts/check_story_refs.mjs [olympus-output 目录]   # WARN 模式：只打印，exit 0
//   node scripts/check_story_refs.mjs --strict             # 有违规则 exit 1
//   node scripts/check_story_refs.mjs --content            # 额外校验行内标识串（尽力，不臆断）
//   node scripts/check_story_refs.mjs --self-test          # 内置 5 组用例自测，失败 exit 1
//   node scripts/check_story_refs.mjs --root /tmp/x        # 等价于位置参数，指定扫描根
//   node scripts/check_story_refs.mjs --all                # 展开全部违规行（默认每类≤5组，
//                                                          #  同目标多条折叠成一行——Token 纪律：
//                                                          #  单次输出目标 ≤40 行）
//
// 引用识别（保守，宁漏不误报）：
//   - 反引号内：`path/to/file.ext:123`、`path/to/file.ext:12-20`（兼容 12–20 / :12–:20 写法）
//   - 裸引用：scripts/foo.mjs:123（必须含目录分隔符且带扩展名，避免 node:fs 之类误报）
//   - 裸行号引用：`:752–:759`（无路径）沿用本节最近出现过的文件路径——票里常见
//     「R4 见 :752–:759」这种省略写法。
// 路径解析：① 相对仓库根（dsh-olympus/）/ 工作区根（olympus-output/ 所在层）/ 扫描根；
//   ② 仓库内唯一后缀匹配（票里常写省略 `playbooks/` 前缀的 `olympus-ux/SKILL.md`）；
//   ③ 多个同名候选 → 无法判定，跳过不臆断。
//
// 输出：每条违规一行 `违规类型 · file.md:line → target（原因）`；
//   末尾 `by_type: ...`（有违规时）与 `scan=... files=... checked=N violations=M`。

import { existsSync, readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, dirname, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACE_ROOT = resolve(REPO_ROOT, '..');

// 行区间分隔符：- – — ~ ，且允许第二段再带冒号（`:752–:759`）。
const RANGE = '(?:[\\s]*[-–—~][\\s]*:?(\\d+))?';
// 反引号内容里的 path:123 / path:12-20
const BACKTICK_REF = new RegExp('`([^`\\s]+?):(\\d+)' + RANGE + '`', 'g');
// 裸引用（含目录分隔符 + 扩展名）
const BARE_REF = new RegExp('(?:^|[\\s(（[，,])((?:[\\w.@~/-]+/)+[\\w.@~-]+\\.[A-Za-z0-9]{1,10}):(\\d+)' + RANGE, 'g');
// 裸行号引用（无路径），路径由上下文继承
// 前置排除：数字、冒号、斜杠之后不算（避免 10:45 / https:// 之类误报）
const BARE_LINE_REF = new RegExp('(?<![\\d:/]):(\\d+)' + RANGE, 'g');
// 文本里出现的路径（用于继承）
const PATH_TOKEN = /(?:[\w.@~-]+\/)+[\w.@~-]+\.[A-Za-z0-9]{1,10}/g;
// 明显非文件形态：URL、IP 端口
const NOT_A_FILE = /^(?:https?|ftp|file):\/\/|\d+\.\d+\.\d+\.\d+$/;

// ---------------------------------------------------------------------------
// 扫描
// ---------------------------------------------------------------------------
function collectMarkdown(dir, out = []) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const p = join(dir, e.name);
    if (e.isDirectory()) collectMarkdown(p, out);
    else if (e.isFile() && e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

function isFileLike(p) {
  if (!p || NOT_A_FILE.test(p)) return false;
  if (!/[A-Za-z0-9]$/.test(p)) return false;
  // 保守：必须含目录分隔符（`SKILL.md:12` 这类裸文件名在同名文件满天飞时无法
  // 可靠解析，按"宁漏不误报"跳过；它们仍属未验证引用，见票内 AC8 残余风险）。
  if (!/[/\\]/.test(p)) return false;
  const base = p.split(/[/\\]/).pop() || '';
  return /\.[A-Za-z0-9]{1,10}$/.test(base); // 必须有扩展名
}

// ---------------------------------------------------------------------------
// 引用抽取：返回 { path, start, end, spanStart, spanEnd }（span 用于掩码与取上下文）
// ---------------------------------------------------------------------------
function extractRefs(line) {
  const refs = [];
  const seen = new Set();
  const push = (raw, spanStart, spanEnd, s, e) => {
    if (!isFileLike(raw)) return;
    const key = `${raw}:${s}-${e ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    refs.push({ path: raw, start: s, end: e, spanStart, spanEnd });
  };
  for (const m of line.matchAll(BACKTICK_REF)) {
    const contentStart = m.index + 1;
    push(m[1], contentStart, contentStart + m[1].length + 1 + String(m[2]).length + (m[3] ? 1 + String(m[3]).length : 0),
      Number(m[2]), m[3] ? Number(m[3]) : null);
  }
  for (const m of line.matchAll(BARE_REF)) {
    const offset = m.index + m[0].indexOf(m[1]);
    const spanEnd = offset + m[1].length + 1 + String(m[2]).length + (m[3] ? 1 + String(m[3]).length : 0);
    push(m[1], offset, spanEnd, Number(m[2]), m[3] ? Number(m[3]) : null);
  }
  return refs.sort((a, b) => a.spanStart - b.spanStart);
}

function maskSpans(line, spans) {
  const chars = [...line];
  for (const [s, e] of spans) for (let i = s; i < e && i < chars.length; i++) chars[i] = ' ';
  return chars.join('');
}

// ---------------------------------------------------------------------------
// 路径解析
// ---------------------------------------------------------------------------
function resolveTarget(targetPath, bases) {
  if (isAbsolute(targetPath)) return existsSync(targetPath) ? targetPath : null;
  for (const base of bases) {
    const p = resolve(base, targetPath);
    if (existsSync(p)) return p;
  }
  return null;
}

let repoIndex = null;
function buildRepoIndex() {
  if (repoIndex) return repoIndex;
  repoIndex = [];
  const walk = (dir, depth) => {
    if (depth > 8) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.isFile()) repoIndex.push(p);
    }
  };
  walk(REPO_ROOT, 0);
  return repoIndex;
}

// 返回 { abs } | { ambiguous: true } | null
function resolveBySuffix(targetPath) {
  const needle = `/${targetPath.replace(/\\/g, '/').replace(/^\.\//, '')}`;
  const hits = buildRepoIndex().filter((p) => p.replace(/\\/g, '/').endsWith(needle));
  if (hits.length === 1) return { abs: hits[0] };
  if (hits.length > 1) return { ambiguous: true };
  return null;
}

function countLines(file) {
  const text = readFileSync(file, 'utf8');
  if (text === '') return 0;
  return text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;
}

function rangeText(file, start, end) {
  const lines = readFileSync(file, 'utf8').split('\n');
  return lines.slice(start - 1, end ?? start).join('\n');
}

// ---------------------------------------------------------------------------
// --content：抽「标识串」。抽不到像样的标识串就跳过（不臆断）。
// 只认代码/规则 id 形态：R4 / P13 / AC2 / --surface / prefers-reduced-motion / camelCase。
// 普通英文词（ADR / Load / merge）不算，否则票面描述文字会被大面积误报。
// ---------------------------------------------------------------------------
function idLike(s) {
  if (!s || s.length < 2 || s.length > 60) return false;
  if (/^[A-Z]{1,3}\d{1,3}$/.test(s)) return true;            // R4 / P13 / AC2 / T4
  if (/^--?[a-z][\w-]*$/.test(s)) return true;               // --surface / --strict
  if (/[_-]/.test(s) && /[A-Za-z]/.test(s)) return true;     // prefers-reduced-motion
  if (/[a-z][A-Z]/.test(s)) return true;                     // camelCase
  return false;
}

function firstIdLike(text) {
  if (!text) return null;
  for (const tok of text.split(/[\s，,、；;：:（）()「」“”"'`]+/)) {
    if (idLike(tok)) return tok;
  }
  return null;
}

// 标识串抽取：只看引用近邻（窗口 40 字符），远处同行的规则 id 不算，避免误报。
// 顺序：尾窗反引号 → 头窗反引号（`CONST`（:93–:102）这种写法）→ 紧贴引用前的规则 id
//      （「R4 见 :752–:759」）→ 尾窗括号。
const PROBE_WINDOW = 40;

function btId(text) {
  const bt = /`([^`]+)`/.exec(text ?? '');
  return bt ? firstIdLike(bt[1]) : null;
}

function probeRef(line, ref) {
  const tail = line.slice(ref.spanEnd, ref.spanEnd + PROBE_WINDOW);
  const head = line.slice(Math.max(0, ref.spanStart - PROBE_WINDOW), ref.spanStart);
  // ① 紧贴引用前的规则 id：「R4 见 :752–:759」
  const headId = headProbe(head);
  if (headId) return headId;
  // ② 引用写在括号里、括号前是反引号标识符：「`CONST`（:93–:102）」
  if (/[（(]\s*$/.test(head)) {
    const id = btId(head);
    if (id) return id;
  }
  // ③ 引用后紧跟反引号串：「`:931` 打 `R4 no-overflow@320 ✓`」
  const tailId = btId(tail);
  if (tailId) return tailId;
  const paren = /[（(]([^）)]{1,30})[）)]/.exec(tail);
  return btId(head) ?? (paren ? firstIdLike(paren[1]) : null);
}

function headProbe(head) {
  const m = /([A-Z]{1,3}\d{1,3})\s*(?:见|see)?\s*$/.exec(head ?? '');
  return m && idLike(m[1]) ? m[1] : null;
}

// ---------------------------------------------------------------------------
// 核心：扫描 + 校验
// ---------------------------------------------------------------------------
function runCheck({ root, content = false }) {
  const scanRoot = root ? (existsSync(join(root, 'olympus-output')) ? join(root, 'olympus-output') : root) : defaultRoot();
  const bases = [WORKSPACE_ROOT, REPO_ROOT, resolve(scanRoot, '..'), scanRoot];
  // 方案 B：epics/epic-<slug>/stories/ 也作为相对解析基（容器内 story 常以 stories/story-x.md 引用）。
  // 旧 tasks/ 层已随方案 B 去掉（task 层并入 story「实现/验证」节），不再单列候选；
  // 存量 tasks/ 仍能经通用 scanRoot 相对解析命中（legacy 只读保留）。
  try {
    const epicsDir = join(scanRoot, 'epics');
    if (existsSync(epicsDir)) {
      for (const e of readdirSync(epicsDir, { withFileTypes: true })) {
        if (e.isDirectory()) bases.push(join(epicsDir, e.name));
      }
    }
  } catch (e) {
    // 只吞「epics 目录不存在」这一预期情形（existsSync 通过后被并发删除的 ENOENT 竞态）；
    // 其它真实错误（EACCES / EIO / ENOTDIR …）不得静默：打到 stderr 形成 WARN，避免掩盖故障
    // 导致容器路径解析基悄悄缺项、引用校验假绿。
    if (e.code !== 'ENOENT') {
      console.error(`WARN check_story_refs: 读取 ${join(scanRoot, 'epics')} 失败（${e.code || e.message}），容器路径解析基可能不全`);
    }
  }
  const violations = [];
  let checked = 0;
  let files = 0;

  for (const file of collectMarkdown(scanRoot)) {
    files++;
    const rel = file.startsWith(REPO_ROOT) ? file.slice(REPO_ROOT.length + 1) : file;
    const lines = readFileSync(file, 'utf8').split('\n');
    let carryPath = null; // 本节最近出现过的路径（供裸行号引用继承）
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^#{1,3} /.test(line)) carryPath = null;
      const where = `${rel}:${i + 1}`;

      const refs = extractRefs(line);
      // 本行若提到路径（含 `path:` 引用里的路径），先更新继承源——票里常见
      // 「目标文件 `x.mjs`，规则 R4 见 :752–:759」这种同行省略写法。
      const lastPath = [...line.matchAll(PATH_TOKEN)].pop();
      if (lastPath && isFileLike(lastPath[0])) carryPath = lastPath[0];
      // 掩码所有「X.ext:数字」形态（含被保守规则跳过的裸文件名引用），
      // 否则 `DESIGN.md:267` 里的 :267 会被当成裸行号引用、继承上一条路径 → 假阳性。
      const extraSpans = [...line.matchAll(/[\w.@~/-]*\.[A-Za-z0-9]{1,10}:\d+(?:[\s]*[-–—~][\s]*:?\d+)?/g)]
        .map((m) => [m.index, m.index + m[0].length]);
      const masked = maskSpans(line, [...refs.map((r) => [r.spanStart, r.spanEnd]), ...extraSpans]);
      if (carryPath) {
        for (const m of masked.matchAll(BARE_LINE_REF)) {
          const s = Number(m[1]);
          const e = m[2] ? Number(m[2]) : null;
          let spanEnd = m.index + m[0].length;
          // `:931` 这种被反引号包住的裸行号：把收尾反引号一起吃掉，
          // 否则取上下文时会以孤立反引号开头，把后面的括号当成标识串来源。
          if (line[spanEnd] === '`' && line[m.index - 1] === '`') spanEnd += 1;
          refs.push({ path: carryPath, start: s, end: e, spanStart: m.index, spanEnd, inherited: true });
        }
      }

      for (const ref of refs.sort((a, b) => a.spanStart - b.spanStart)) {
        checked++;
        const shown = `${ref.path}:${ref.start}${ref.end ? `-${ref.end}` : ''}`;
        if (ref.end !== null && ref.start > ref.end) {
          violations.push({ type: 'INVERTED_RANGE', where, target: shown, why: '区间起止颠倒（start > end）' });
          continue;
        }
        let abs = resolveTarget(ref.path, bases);
        let viaSuffix = false;
        if (!abs) {
          const alt = resolveBySuffix(ref.path);
          if (alt?.abs) { abs = alt.abs; viaSuffix = true; }
          else if (alt?.ambiguous) continue; // 多个同名候选 → 无法判定，跳过不臆断
        }
        if (!abs) {
          violations.push({ type: 'MISSING', where, target: shown, why: '引用的文件不存在' });
          continue;
        }
        const total = countLines(abs);
        const bad = [ref.start, ref.end].filter((n) => n !== null && n > total);
        if (bad.length > 0) {
          const weak = viaSuffix ? '；路径经唯一后缀解析=弱信号，可能解析到同名错文件' : '';
          violations.push({ type: 'OUT_OF_RANGE', where, target: shown, why: `行号越界（文件共 ${total} 行${weak}）` });
          continue;
        }
        if (!content) continue;
        const probe = probeRef(line, ref);
        if (!probe) continue;
        if (!rangeText(abs, ref.start, ref.end).includes(probe)) {
          const span = ref.end ? `${ref.start}-${ref.end} 行段` : `第 ${ref.start} 行`;
          violations.push({ type: 'CONTENT_MISMATCH', where, target: `${shown}（期望 ${span} 含 ${probe}）`, why: '目标内容不含票里声称的标识串' });
        }
      }
    }
  }
  return { scanRoot, files, checked, violations };
}

function defaultRoot() {
  for (const cand of [join(WORKSPACE_ROOT, 'olympus-output'), join(REPO_ROOT, 'olympus-output'), join(process.cwd(), 'olympus-output')]) {
    if (existsSync(cand)) return cand;
  }
  return join(process.cwd(), 'olympus-output');
}

const SHOW_PER_TYPE = 5; // 每类默认最多列 5 组（组=同一目标文件，多条折叠一行）

function baseTarget(target) {
  return target.replace(/（.*$/, '').replace(/:\d+(?:-\d+)?$/, '');
}

function report({ scanRoot, files, checked, violations }, { all = false } = {}) {
  const lines = [];
  if (all) {
    for (const v of violations) lines.push(`${v.type} · ${v.where} → ${v.target}（${v.why}）`);
  } else {
    const byType = new Map();
    for (const v of violations) {
      if (!byType.has(v.type)) byType.set(v.type, []);
      byType.get(v.type).push(v);
    }
    for (const [type, list] of byType) {
      const groups = new Map();
      for (const v of list) {
        const key = baseTarget(v.target);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(v);
      }
      const shown = [...groups.values()].slice(0, SHOW_PER_TYPE);
      for (const g of shown) {
        const first = g[0];
        if (g.length === 1) lines.push(`${type} · ${first.where} → ${first.target}（${first.why}）`);
        else lines.push(`${type} ×${g.length} · ${first.where} → ${first.target}（同目标另 ${g.length - 1} 条，--all 展开）`);
      }
      const hidden = [...groups.values()].slice(SHOW_PER_TYPE).reduce((n, g) => n + g.length, 0);
      if (hidden > 0) lines.push(`… ${type} 另有 ${hidden} 条（${groups.size - shown.length} 组）已折叠，--all 展开`);
    }
  }
  for (const l of lines) console.log(l);
  const counts = {};
  for (const v of violations) counts[v.type] = (counts[v.type] ?? 0) + 1;
  const byType = Object.entries(counts).map(([k, n]) => `${k}=${n}`).join(' ') || 'none';
  console.log(`by_type: ${byType} files=${files} checked=${checked} violations=${violations.length}`);
  console.log(`（scan=${scanRoot}；明细可加 --all；WARN 模式不阻断）`);
  return violations.length;
}

// ---------------------------------------------------------------------------
// --self-test：5 组用例。写进 os.tmpdir()，跑完即删。
// ---------------------------------------------------------------------------
const FIXTURE_TARGET = [
  '// fixture: 5 行目标文件，供行号越界 / 标识串用例使用',
  'export const R4 = "渲染四态";',
  'export function render() {}',
  'export const done = true;',
  '// EOF',
].join('\n') + '\n';

function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'story-refs-'));
  const results = [];
  const assertCase = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} · ${name}${ok ? '' : ` · ${detail}`}`);
  };
  const run = (args) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), ...args], { encoding: 'utf8' });
  try {
    mkdirSync(join(tmp, 'olympus-output', 'stories'), { recursive: true });
    mkdirSync(join(tmp, 'scripts'), { recursive: true });
    writeFileSync(join(tmp, 'scripts', 'target.mjs'), FIXTURE_TARGET);
    const storyFile = join(tmp, 'olympus-output', 'stories', 'ok.md');
    writeFileSync(storyFile, [
      '# 用例 story',
      '',
      '单行引用：`scripts/target.mjs:2`',
      '区间引用：`scripts/target.mjs:2-3`',
      '裸引用：scripts/target.mjs:1',
      '',
    ].join('\n'));

    // 用例 1：全部有效 → 0 违规，--strict 也 exit 0（顺带证明无假阳性）
    const good = run(['--strict', '--root', tmp]);
    assertCase('用例1 有效引用 → violations=0 且 exit 0',
      good.status === 0 && /violations=0/.test(good.stdout), `status=${good.status} out=${good.stdout.trim().split('\n').pop()}`);

    // 追加坏引用：越界行号 + 不存在的文件
    writeFileSync(storyFile, [
      '# 用例 story',
      '',
      '单行引用：`scripts/target.mjs:2`',
      '越界：`scripts/target.mjs:99`',
      '区间越界：`scripts/target.mjs:2-99`',
      '缺文件：`scripts/__absent_fixture__.mjs:1`',
      '',
    ].join('\n'));
    const warn = run(['--root', tmp]);
    const strict = run(['--strict', '--root', tmp]);

    // 用例 2：越界行号 → 检出，且指向正确的票内行号
    const warnAll = run(['--all', '--root', tmp]);
    assertCase('用例2 越界行号 → 检出 OUT_OF_RANGE（默认同目标折叠，--all 逐条列出）',
      /OUT_OF_RANGE ×2 · .*ok\.md:4 → scripts\/target\.mjs:99/.test(warn.stdout) &&
      /OUT_OF_RANGE · .*ok\.md:4 → scripts\/target\.mjs:99/.test(warnAll.stdout) &&
      /OUT_OF_RANGE · .*ok\.md:5 → scripts\/target\.mjs:2-99/.test(warnAll.stdout),
      warn.stdout.trim().split('\n').slice(0, 3).join(' | '));

    // 用例 3：不存在的文件 → 检出 MISSING
    assertCase('用例3 不存在文件 → 检出 MISSING',
      /MISSING · .*ok\.md:6 → scripts\/__absent_fixture__\.mjs:1/.test(warn.stdout),
      warn.stdout.trim().split('\n').slice(0, 4).join(' | '));

    // 用例 4：--strict 下违规 → exit 1；默认 WARN → exit 0
    assertCase('用例4 --strict 违规 → exit 1，WARN 模式 → exit 0',
      strict.status === 1 && warn.status === 0, `strict=${strict.status} warn=${warn.status}`);

    // 用例 5：--content 抓「行号合法但标识串不在该行段」——纯范围校验抓不住
    writeFileSync(storyFile, [
      '# 用例 story',
      '',
      '目标文件 `scripts/target.mjs`，规则 R9 见 :2–:3（320 档单列）',
      '',
    ].join('\n'));
    const contentRun = run(['--content', '--strict', '--root', tmp]);
    assertCase('用例5 --content + 裸行号继承路径 → 标识串不符检出且 exit 1',
      contentRun.status === 1 && /CONTENT_MISMATCH · .*ok\.md:3 → scripts\/target\.mjs:2-3（期望 2-3 行段 含 R9）/.test(contentRun.stdout),
      `status=${contentRun.status} out=${contentRun.stdout.trim().split('\n').slice(0, 2).join(' | ')}`);

    // 用例6（story-123 方案 B）：容器内 story（epics/epic-<slug>/stories/）被引用时正确解析；
    // 越界→OUT_OF_RANGE（证明目标已解析）、缺失→MISSING，均仅 WARN 不硬错（exit 0）。
    mkdirSync(join(tmp, 'olympus-output', 'epics', 'epic-1', 'stories'), { recursive: true });
    writeFileSync(join(tmp, 'olympus-output', 'epics', 'epic-1', 'stories', 'epic-story.md'), [
      '# 容器 story',
      '',
      '越界引用：`scripts/target.mjs:99`',
      '缺失引用：`scripts/__absent_container__.mjs:1`',
      '',
    ].join('\n'));
    const contRun = run(['--root', tmp]);
    assertCase('用例6 容器内 story 引用正确解析（越界→OUT_OF_RANGE、缺失→MISSING，WARN exit 0）',
      contRun.status === 0 &&
      /OUT_OF_RANGE · .*epic-story\.md:3 → scripts\/target\.mjs:99/.test(contRun.stdout) &&
      /MISSING · .*epic-story\.md:4 → scripts\/__absent_container__\.mjs:1/.test(contRun.stdout),
      `status=${contRun.status} out=${contRun.stdout.trim().split('\n').slice(0, 3).join(' | ')}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`self-test: ${results.length - failed.length}/${results.length} passed`);
  return failed.length === 0 ? 0 : 1;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
function main(argv) {
  if (argv.includes('--self-test')) return selfTest();
  const rootArg = argv.indexOf('--root');
  const positional = argv.filter((a) => !a.startsWith('--'));
  const root = rootArg >= 0 ? argv[rootArg + 1] : positional[0] ?? null;
  if (rootArg >= 0 && !root) {
    console.error('check_story_refs: --root 需要目录参数');
    return 2;
  }
  const result = runCheck({ root, content: argv.includes('--content') });
  const count = report(result, { all: argv.includes('--all') });
  return argv.includes('--strict') && count > 0 ? 1 : 0;
}

process.exit(main(process.argv.slice(2)));
