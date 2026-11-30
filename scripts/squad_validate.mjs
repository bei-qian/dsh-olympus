#!/usr/bin/env node
/**
 * squad_validate.mjs — deterministic validator for the zero-dependency BMad squad.
 *
 * Pure Node, no external deps (DSH ships Node). It checks the fixed `bmad-output/`
 * layout + `index.md` ticket contract so a pure-skill (no _bmad/Python) squad still
 * has a hard determinism gate. Exit 0 = OK, 1 = problems.
 *
 * Usage:
 *   node scripts/squad_validate.mjs [dir]        (default: ./bmad-output)
 *   node scripts/squad_validate.mjs --self-test  (red/green self-test: removal-semantics rule
 *                                                 + `done` human-confirmation trace)
 *   node scripts/squad_validate.mjs --help
 *
 * Contract it enforces (see playbooks/squad-protocol/SKILL.md):
 *   bmad-output/
 *     initiative.md                    # required; has a title/goal
 *     index.md                         # required; ticket table = source of truth
 *     <phase artifacts>: prd.md, architecture.md, design.md, experience.md, research/...
 *     epics/epic-*.md, stories/story-*.md   # referenced by index.md
 *   index.md table columns (in order): id | type | title | status | file
 *   type ∈ {epic, story, task}; status ∈ {todo, in_progress, in_review, done, blocked}
 *   every `file` must exist (relative to bmad-output/)
 *   a `story`/`task` marked `done` should contain 验收标准 / 实现 / 验证 sections (warning)
 *   a `story`/`task` marked `done` should carry a human-confirmation trace, i.e. a
 *   `用户授权：<原话>` line (markdown emphasis like `**用户授权**：` is accepted) in an
 *   ACCEPTANCE context — an auth line that authorizes removing/hiding a user-visible
 *   element is an action authorization, not an acceptance confirmation (warning;
 *   see the status-ownership table in the protocol)
 */
import { existsSync, readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const TYPES = new Set(['epic', 'story', 'task']);
const STATUSES = new Set(['todo', 'in_progress', 'in_review', 'done', 'blocked']);
const DONE_SECTIONS = ['验收标准', '实现', '验证'];
const ROW = /^\s*\|\s*([^|]+?)\s*\|\s*(epic|story|task)\s*\|\s*([^|]*?)\s*\|\s*([a-z_]+)\s*\|\s*([^|]+?)\s*\|\s*$/;

function read(p) {
  return readFileSync(p, 'utf8');
}

// ---------------------------------------------------------------------------
// Removal/hide semantics ↔ 用户授权 line (story-055 · issue #31 T4+T5 / D4).
//
// A story/task whose 验收标准 or 实现 asks to REMOVE / HIDE / DOWNGRADE an
// existing USER-VISIBLE element must carry a following `用户授权：<原话>` line
// (see playbooks/bmad-tickets/SKILL.md template convention). Missing it =
// unauthorized → hard error for in_progress/in_review/done, warn for todo.
//
// Discriminator (A ∧ B ∧ ¬C):
//   A = removal semantics  (CSS hiding: display:none / visibility:hidden /
//                            font-size:0, OR prose verbs: 隐藏 / 删除 / 移除)
//   B = a user-visible noun (标题/品牌/logo/导航/入口/按钮/标签/字段/列)
//   C = the 用户授权：... authorization line
// To avoid cross-context false positives ("删除临时文件 / 移除死代码"), prose
// verbs must sit within a small character window of the visible noun, while a
// CSS hiding declaration (unambiguous on its own) only needs a visible noun in
// the same section. Word lists stay broad; the window narrows co-occurrence,
// never "ignore".
// ---------------------------------------------------------------------------
const ACTIVE_STATUSES = new Set(['in_progress', 'in_review', 'done']);
const CSS_HIDE_RE = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0/i;
const REMOVAL_VERB_RE = /隐藏|删除|移除/;
const VISIBLE_NOUN_RE = /标题|品牌|\blogo\b|导航|入口|按钮|标签|字段|列/;
// 用户授权行。队内真实写法多为 markdown 加粗形态（`**用户授权**：`），强调闭合插在
// 「用户授权」与冒号之间；只写 `\s*` 会漏判（epic-031 评审 M1）。故允许强调标记。
const AUTH_LINE_RE = /用户授权[\s*]*[:：]/;
const PROXIMITY_WINDOW = 12;

// ---------------------------------------------------------------------------
// 存量 `done` 票的历史豁免（story-095）。
//
// story-089 的「`done` 须有验收语境授权行」这条规则生效**之前**完成的 72 张票，
// 从未被要求写授权行。逐张补登需用户给原话（不得代写），故由用户 2026-12-01 拍板
// 登记为**历史豁免**：名单内 id 不参与该 WARN，名单外照旧。
//
// 为什么是仓库内静态 JSON：mtime / `git log` / 机器时区 / 版本切点都随环境漂移，
// 同一份工作树在不同机器上会得出不同结论——那是把确定性门换成不可复现的门。
// 名单是逐 id 显式列出的数据，随补登而收缩，可 diff、可审计、可回滚。
//
// 判定只用精确 id 相等（`EXEMPT.has(t.id)`），不看时间、不看前缀 / 子串。
// ---------------------------------------------------------------------------
const EXEMPTIONS_PATH = fileURLToPath(new URL('./legacy-done-exemptions.json', import.meta.url));

function loadExemptions(p = EXEMPTIONS_PATH) {
  if (!existsSync(p)) return new Set();
  try {
    const data = JSON.parse(readFileSync(p, 'utf-8'));
    return new Set(Array.isArray(data.ids) ? data.ids : []);
  } catch (e) {
    // 名单坏了就当作空集：宁可多报 WARN，也不静默放行。
    console.error(`  ! 豁免名单无法解析（按空集处理）：${p} · ${e.message}`);
    return new Set();
  }
}

// Extract one `## <name>` section body (up to the next `## ` heading), or null.
function sectionOf(body, name) {
  const m = body.match(new RegExp('^##\\s*' + name + '\\s*$', 'm'));
  if (!m) return null;
  const rest = body.slice(m.index + m[0].length);
  const next = rest.search(/^##\s+/m);
  return next === -1 ? rest : rest.slice(0, next);
}

// True if any VISIBLE_NOUN sits within `window` chars of any REMOVAL_VERB match.
function verbNearVisibleNoun(seg, window) {
  const apos = [];
  const vr = new RegExp(REMOVAL_VERB_RE.source, 'gi');
  let m;
  while ((m = vr.exec(seg))) apos.push([m.index, m.index + m[0].length]);
  if (!apos.length) return false;
  const bpos = [];
  const nr = new RegExp(VISIBLE_NOUN_RE.source, 'gi');
  while ((m = nr.exec(seg))) bpos.push([m.index, m.index + m[0].length]);
  for (const [as, ae] of apos) {
    for (const [bs, be] of bpos) {
      const gap = bs >= ae ? bs - ae : (as >= be ? as - be : 0);
      if (gap <= window) return true;
    }
  }
  return false;
}

// A ∧ B (CSS path is unambiguous; prose path needs proximity).
function hasRemovalSemantics(seg) {
  if (!new RegExp(VISIBLE_NOUN_RE.source, 'i').test(seg)) return false;
  if (CSS_HIDE_RE.test(seg)) return true;
  return verbNearVisibleNoun(seg, PROXIMITY_WINDOW);
}

// ---------------------------------------------------------------------------
// `done` 的人确认痕迹必须是「验收语境」的授权（story-089 · 评审 M2）。
//
// 只看「票内任意位置有没有 `用户授权：`」是假阴性：一张 `done` 票若在验收标准里
// 写了「授权移除某按钮」，就能在**没有任何验收确认**的情况下静默通过。
//
// 判据 = 排除法（exclusion）：某行 `用户授权：` 若其**所在段落 + 紧邻上一段落**的
// 邻域内存在移除/隐藏语义（复用上面的 hasRemovalSemantics：CSS 隐藏，或移除动词 ∧
// 用户可见名词 proximity），则该行是「移除类授权」，不计为验收确认；否则即为验收确认。
//
// 反例（不认）：`  - 用户授权：用户 2026-11-30 拍板：移除该按钮`（邻域含 移除+按钮）
// 正例（认）：  `9. **用户授权**：用户 2026-11-30 拍板：本票验收通过`
//
// 为什么不用「位置判据（必须在 `## 验收标准` 段之外）」：队内 5 张存量 `done` 票
// （073/087/088/093/094）正是把验收确认写成 AC 列表项，位置判据会把它们误判为缺失，
// 把误报从 4 张扩大而不是收敛。邻域排除法只排除「授权的是移除动作」这一类，既堵住
// 假阴性，又不误伤既有写法。
// ---------------------------------------------------------------------------
function paragraphRangeAt(lines, i) {
  let s = i;
  let e = i;
  while (s > 0 && lines[s - 1].trim() !== '') s--;
  while (e < lines.length - 1 && lines[e + 1].trim() !== '') e++;
  return [s, e];
}

// 授权行的判定邻域：自身段落 + 紧邻的上一段落（AC 条目与其缩进子项合起来算一个语境）。
function authNeighborhood(lines, i) {
  const [s, e] = paragraphRangeAt(lines, i);
  let parts = [lines.slice(s, e + 1).join('\n')];
  let p = s - 1;
  while (p >= 0 && lines[p].trim() === '') p--;
  if (p >= 0) {
    const [ps, pe] = paragraphRangeAt(lines, p);
    parts = [lines.slice(ps, pe + 1).join('\n'), ...parts];
  }
  return parts.join('\n');
}

// 票内是否至少有一行「验收语境」的用户授权（即不是移除类授权）。
function hasAcceptanceAuth(body) {
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (!AUTH_LINE_RE.test(lines[i])) continue;
    if (!hasRemovalSemantics(authNeighborhood(lines, i))) return true;
  }
  return false;
}

// Build a throwaway bmad-output fixture for --self-test (red: no auth line;
// green: auth line added).
function buildSelfTestFixture(rootDir, authLine) {
  mkdirSync(join(rootDir, 'stories'), { recursive: true });
  writeFileSync(join(rootDir, 'initiative.md'), '# fixture 举措\n目标：selftest fixture\n');
  const lines = [
    '# story-903 · selftest fixture',
    '- **前置 / blocked_by**: 无（可立即开工）',
    '## 验收标准',
    '- 1024–1199 隐藏平台标题文字',
  ];
  if (authLine) lines.push(authLine);
  lines.push(
    '## 实现',
    '| 元素 | 处理 |',
    '| 平台标题 | display:none |',
    '## 验证',
    '（待填）',
    '',
  );
  writeFileSync(join(rootDir, 'stories', 'story-903.md'), lines.join('\n'));
  writeFileSync(join(rootDir, 'index.md'), [
    '| id | type | title | status | file |',
    '|---|---|---|---|---|',
    '| story-903 | story | selftest fixture | in_progress | stories/story-903.md |',
    '',
  ].join('\n'));
}

// Build a throwaway fixture for the `done` human-confirmation rule (story-089):
// one `done` story whose body has the 3 required sections but only carries the
// 用户授权 line when `authLine` is given.
//
// `authPlacement` 决定授权行落在哪里（评审 M1/M2 的证伪点）：
//   'ac'      —— 落在 `## 验收标准` 段内（默认；配 removal 语境即 M2 反例）
//   'header'  —— 落在票头元信息区（`## 验收标准` 之外）
function buildDoneFixture(rootDir, authLine, authPlacement = 'ac', id = 'story-904') {
  mkdirSync(join(rootDir, 'stories'), { recursive: true });
  writeFileSync(join(rootDir, 'initiative.md'), '# fixture 举措\n目标：done 确认痕迹 fixture\n');
  const lines = [`# ${id} · done 确认痕迹 fixture`, '- **所属 epic**: epic-000'];
  if (authLine && authPlacement === 'header') lines.push(authLine);
  lines.push('## 验收标准', '- 无行为变化');
  if (authLine && authPlacement === 'ac') lines.push(authLine);
  lines.push('## 实现', '（无）', '## 验证', '（无）', '');
  writeFileSync(join(rootDir, 'stories', `${id}.md`), lines.join('\n'));
  writeFileSync(join(rootDir, 'index.md'), [
    '| id | type | title | status | file |',
    '|---|---|---|---|---|',
    `| ${id} | story | done 确认痕迹 fixture | done | stories/${id}.md |`,
    '',
  ].join('\n'));
}

// Build a throwaway fixture for the M2 counter-example: a `done` story whose ONLY
// 用户授权 line authorizes a REMOVAL inside 验收标准 — no acceptance confirmation
// at all. It MUST be WARNed (exit 0, WARN present).
function buildDoneRemovalFixture(rootDir, authLine) {
  mkdirSync(join(rootDir, 'stories'), { recursive: true });
  writeFileSync(join(rootDir, 'initiative.md'), '# fixture 举措\n目标：done 移除类授权 fixture\n');
  const lines = [
    '# story-905 · done 移除类授权 fixture',
    '- **所属 epic**: epic-000',
    '## 验收标准',
    '- 移除首页顶部的「导出」按钮',
  ];
  if (authLine) lines.push(authLine);
  lines.push('## 实现', '（无）', '## 验证', '（无）', '');
  writeFileSync(join(rootDir, 'stories', 'story-905.md'), lines.join('\n'));
  writeFileSync(join(rootDir, 'index.md'), [
    '| id | type | title | status | file |',
    '|---|---|---|---|---|',
    '| story-905 | story | done 移除类授权 fixture | done | stories/story-905.md |',
    '',
  ].join('\n'));
}

// Red/green self-test: the red fixture MUST fail (exit 1) for the missing
// 用户授权 line, the green fixture MUST pass (exit 0). Exit 0 = self-test OK.
function selfTest() {
  console.log('SELF-TEST: squad_validate 移除语义检查（红例应 FAIL exit 1；绿例应 OK exit 0）');
  const selfPath = fileURLToPath(import.meta.url);
  const tmp = mkdtempSync(join(tmpdir(), 'squad-validate-selftest-'));
  let ok = true;
  try {
    const redDir = join(tmp, 'red');
    buildSelfTestFixture(redDir, null);
    const red = spawnSync(process.execPath, [selfPath, redDir], { encoding: 'utf-8' });
    const redOut = (red.stdout || '') + (red.stderr || '');
    const redOk = red.status === 1 && redOut.includes('用户授权');
    console.log(`  红例（display:none/隐藏平台标题，无授权行）：${redOk ? 'PASS ✓ FAIL exit ' + red.status : 'FAIL ✗ exit ' + red.status}`);

    const greenDir = join(tmp, 'green');
    buildSelfTestFixture(greenDir, '用户授权：「我也没说要去掉呀」');
    const green = spawnSync(process.execPath, [selfPath, greenDir], { encoding: 'utf-8' });
    const greenOk = green.status === 0;
    console.log(`  绿例（补 用户授权 行）：${greenOk ? 'PASS ✓ OK exit ' + green.status : 'FAIL ✗ exit ' + green.status + ' ' + tail(green)}`);

    // story-089：`done` 缺人确认痕迹 → WARN（不阻断）。红例必须 exit 0 且输出含该 WARN，
    // 绿例补 `用户授权：` 行后该 WARN 必须消失。
    const doneRedDir = join(tmp, 'done-red');
    buildDoneFixture(doneRedDir, null);
    const doneRed = spawnSync(process.execPath, [selfPath, doneRedDir], { encoding: 'utf-8' });
    const doneRedOut = (doneRed.stdout || '') + (doneRed.stderr || '');
    const doneRedOk = doneRed.status === 0 && /done 但缺人确认痕迹/.test(doneRedOut);
    console.log(`  红例（done 票据无用户授权行）：${doneRedOk ? 'PASS ✓ WARN + exit ' + doneRed.status : 'FAIL ✗ exit ' + doneRed.status + ' ' + tail(doneRed)}`);

    const doneGreenDir = join(tmp, 'done-green');
    buildDoneFixture(doneGreenDir, '用户授权：「这张验收过了」');
    const doneGreen = spawnSync(process.execPath, [selfPath, doneGreenDir], { encoding: 'utf-8' });
    const doneGreenOut = (doneGreen.stdout || '') + (doneGreen.stderr || '');
    const doneGreenOk = doneGreen.status === 0 && !/done 但缺人确认痕迹/.test(doneGreenOut);
    console.log(`  绿例（补 用户授权 行）：${doneGreenOk ? 'PASS ✓ 无 WARN exit ' + doneGreen.status : 'FAIL ✗ exit ' + doneGreen.status + ' ' + tail(doneGreen)}`);

    // story-081：票内引用校验器自测联动（其内部已覆盖 有效 / 越界 / 缺文件 /
    // --strict 阻断 / --content 标识串 五例）。红绿 fixture 仍然只看条目语义。
    const refScript = fileURLToPath(new URL('./check_story_refs.mjs', import.meta.url));
    const refSelf = spawnSync(process.execPath, [refScript, '--self-test'], { encoding: 'utf-8' });
    const refOk = refSelf.status === 0;
    console.log(`  联动例（check_story_refs --self-test）：${refOk ? 'PASS ✓' : 'FAIL ✗ exit ' + refSelf.status + ' ' + tail(refSelf)}`);

    // ---- 评审 M1：markdown 加粗形态的授权行必须被认（否则 done 检查假阳性）----
    // 加粗形态落在票头（验收标准之外、无移除语义）→ 是验收确认 → 不得 WARN。
    const boldDir = join(tmp, 'bold');
    buildDoneFixture(boldDir, '**用户授权**：用户 2026-11-30 拍板：本票验收通过', 'header');
    const bold = spawnSync(process.execPath, [selfPath, boldDir], { encoding: 'utf-8' });
    const boldOut = (bold.stdout || '') + (bold.stderr || '');
    const boldOk = bold.status === 0 && !/done 但缺人确认痕迹/.test(boldOut);
    console.log(`  加粗例（**用户授权**：票头，应不 WARN）：${boldOk ? 'PASS ✓ 无 WARN exit ' + bold.status : 'FAIL ✗ exit ' + bold.status + ' ' + tail(bold)}`);

    // ---- 评审 M1（既有 :280 消费点）：in_progress + 移除语义 + 加粗授权行 → 不判红 ----
    const boldRemovalDir = join(tmp, 'bold-removal');
    buildSelfTestFixture(boldRemovalDir, '**用户授权**：「我也没说要去掉呀」');
    const boldRemoval = spawnSync(process.execPath, [selfPath, boldRemovalDir], { encoding: 'utf-8' });
    const boldRemovalOk = boldRemoval.status === 0;
    console.log(`  加粗例（移除语义 + **用户授权**，应 OK exit 0）：${boldRemovalOk ? 'PASS ✓ OK exit ' + boldRemoval.status : 'FAIL ✗ exit ' + boldRemoval.status + ' ' + tail(boldRemoval)}`);

    // ---- plain 形态回归：不得因正则放宽而放松 ----
    const plainDir = join(tmp, 'plain');
    buildDoneFixture(plainDir, '用户授权：「这张验收过了」', 'header');
    const plain = spawnSync(process.execPath, [selfPath, plainDir], { encoding: 'utf-8' });
    const plainOut = (plain.stdout || '') + (plain.stderr || '');
    const plainOk = plain.status === 0 && !/done 但缺人确认痕迹/.test(plainOut);
    console.log(`  plain 例（用户授权：票头，应不 WARN）：${plainOk ? 'PASS ✓ 无 WARN exit ' + plain.status : 'FAIL ✗ exit ' + plain.status + ' ' + tail(plain)}`);

    // ---- 评审 M2：授权行只在验收标准内、且授权的是「移除」→ 不算验收确认 → 必须 WARN ----
    const removalOnlyDir = join(tmp, 'removal-only');
    buildDoneRemovalFixture(removalOnlyDir, '**用户授权**：用户 2026-11-30 拍板：移除该按钮');
    const removalOnly = spawnSync(process.execPath, [selfPath, removalOnlyDir], { encoding: 'utf-8' });
    const removalOnlyOut = (removalOnly.stdout || '') + (removalOnly.stderr || '');
    const removalOnlyOk = removalOnly.status === 0 && /done 但缺人确认痕迹/.test(removalOnlyOut);
    console.log(`  反例（done 仅有移除类授权行，必须 WARN）：${removalOnlyOk ? 'PASS ✓ WARN + exit ' + removalOnly.status : 'FAIL ✗ exit ' + removalOnly.status + ' ' + tail(removalOnly)}`);

    // ---- story-095：历史豁免层（名单内不 WARN / 名单外必须 WARN / 名单陈旧要提示）----
    // ① 豁免例：id 在名单内（story-003 是真实存量票 id）+ done + 无授权行 → 不 WARN。
    const exemptDir = join(tmp, 'exempt');
    buildDoneFixture(exemptDir, null, 'ac', 'story-003');
    const exempt = spawnSync(process.execPath, [selfPath, exemptDir], { encoding: 'utf-8' });
    const exemptOut = (exempt.stdout || '') + (exempt.stderr || '');
    const exemptOk = exempt.status === 0 && !/done 但缺人确认痕迹/.test(exemptOut);
    console.log(`  豁免例（名单内 done 票无授权行，应不 WARN）：${exemptOk ? 'PASS ✓ 无 WARN exit ' + exempt.status : 'FAIL ✗ exit ' + exempt.status + ' ' + tail(exempt)}`);

    // ② 名单外例：同一 fixture 换成名单外 id（story-901）→ 必须 WARN 且点名。
    //    这是「豁免 ≠ 关掉检查」的证伪点：若豁免被写成 `return []` / 整段跳过，此例变红。
    const notExemptDir = join(tmp, 'not-exempt');
    buildDoneFixture(notExemptDir, null, 'ac', 'story-901');
    const notExempt = spawnSync(process.execPath, [selfPath, notExemptDir], { encoding: 'utf-8' });
    const notExemptOut = (notExempt.stdout || '') + (notExempt.stderr || '');
    const notExemptOk = notExempt.status === 0
      && /done 但缺人确认痕迹/.test(notExemptOut) && notExemptOut.includes('story-901');
    console.log(`  名单外例（名单外 done 票无授权行，必须 WARN）：${notExemptOk ? 'PASS ✓ WARN + exit ' + notExempt.status : 'FAIL ✗ exit ' + notExempt.status + ' ' + tail(notExempt)}`);

    // ③ 名单陈旧例：fixture 里只有 story-003，名单里其余 71 个 id 都命中不到 → 报陈旧。
    //    （复用 ① 的输出，避免再造一份 fixture。）
    const staleOk = exempt.status === 0 && /豁免名单陈旧/.test(exemptOut);
    console.log(`  名单陈旧例（名单 id 命中不到 done 票，应报陈旧）：${staleOk ? 'PASS ✓ WARN + exit ' + exempt.status : 'FAIL ✗ exit ' + exempt.status + ' ' + tail(exempt)}`);

    ok = redOk && greenOk && doneRedOk && doneGreenOk && refOk
      && boldOk && boldRemovalOk && plainOk && removalOnlyOk
      && exemptOk && notExemptOk && staleOk;
  } finally {
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ }
  }
  console.log(ok ? 'SELF-TEST PASS' : 'SELF-TEST FAIL');
  return ok;
}

function tail(r) {
  return ((r.stderr || '') + (r.stdout || '')).trim().split('\n').slice(-3).join(' | ');
}

function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--help' || args[0] === '-h') {
    console.log(read(new URL(import.meta.url)).split('\n').slice(1, 26).join('\n'));
    return;
  }
  if (args[0] === '--self-test') {
    process.exit(selfTest() ? 0 : 1);
  }
  // `--strict`（story-081）：把票内引用违规从 WARN 升级为阻断；目录仍走位置参数。
  const strict = args.includes('--strict');
  const dir = resolve(args.find((a) => !a.startsWith('--')) || 'bmad-output');
  const errors = [];
  const warns = [];

  if (!existsSync(dir)) {
    console.error(`SQUAD VALIDATE: FAIL\n  ✗ missing output directory: ${dir}`);
    process.exit(1);
  }

  // initiative.md
  const initPath = join(dir, 'initiative.md');
  if (!existsSync(initPath)) {
    errors.push('missing initiative.md');
  } else {
    const t = read(initPath);
    if (!/^#\s+\S/m.test(t) && !/(目标|Goal)[:：]\s*\S/i.test(t)) {
      errors.push('initiative.md lacks a title (# ...) or a 目标/Goal line');
    }
  }

  // index.md
  const idxPath = join(dir, 'index.md');
  const tickets = [];
  if (!existsSync(idxPath)) {
    errors.push('missing index.md (ticket source of truth)');
  } else {
    for (const line of read(idxPath).split(/\r?\n/)) {
      const m = line.match(ROW);
      if (m) tickets.push({ id: m[1], type: m[2], title: m[3], status: m[4], file: m[5] });
    }
    if (tickets.length === 0) warns.push('index.md has no ticket rows yet');
    const ids = new Set();
    for (const t of tickets) {
      if (ids.has(t.id)) errors.push(`duplicate ticket id: ${t.id}`);
      ids.add(t.id);
      if (!TYPES.has(t.type)) errors.push(`ticket ${t.id}: invalid type '${t.type}'`);
      if (!STATUSES.has(t.status)) errors.push(`ticket ${t.id}: invalid status '${t.status}'`);
      const fp = isAbsolute(t.file) ? t.file : join(dir, t.file);
      if (!existsSync(fp)) {
        errors.push(`ticket ${t.id}: file not found: ${t.file}`);
        continue;
      }
      if ((t.type === 'story' || t.type === 'task') && t.status === 'done') {
        const body = read(fp);
        const missing = DONE_SECTIONS.filter((s) => !body.includes(s));
        if (missing.length) warns.push(`ticket ${t.id} done but missing sections: ${missing.join(' / ')}`);
      }
    }
  }

  // Removal/hide semantics must carry a 用户授权 line (story-055). Pure increment:
  // runs after the existing checks, never relaxes them. todo → warn only.
  for (const t of tickets) {
    if (t.type !== 'story' && t.type !== 'task') continue;
    if (t.status !== 'todo' && !ACTIVE_STATUSES.has(t.status)) continue;
    const fp = isAbsolute(t.file) ? t.file : join(dir, t.file);
    if (!existsSync(fp)) continue;
    const body = read(fp);
    const ac = sectionOf(body, '验收标准');
    const im = sectionOf(body, '实现');
    if (ac === null && im === null) continue; // missing sections handled by existing warning
    const seg = (ac || '') + '\n' + (im || '');
    if (AUTH_LINE_RE.test(seg)) continue;
    if (!hasRemovalSemantics(seg)) continue;
    const msg = `ticket ${t.id}: 移除/隐藏语义缺少「用户授权：<原话>」行`;
    if (t.status === 'todo') warns.push(msg + '（todo，仅提示）');
    else errors.push(msg);
  }

  // `done` 是人的验收结论，不是「测试通过」（story-089 · 状态权责分离）。
  // 人确认痕迹复用既有 `用户授权：` 行约定，不另造字段。
  //
  // 只认**验收语境**的授权行（评审 M2）：`hasAcceptanceAuth` 会排除「授权移除/隐藏
  // 某用户可见元素」这类行——那是 AC 里的动作授权，不是 `done` 的验收确认。
  //
  // 全量 WARN、不阻断：存量大量 `done` 票据是在这条规则之前给的，若按「仅新增票」
  // 生效就需要一个时间/版本切点（等于新造一个状态外字段），与「复用既有约定」相悖；
  // 而把存量判红会直接违反本票「现有票据不得变红」。所以：全量扫、只进 warns、
  // 不改 exit code——存量作为待补确认的登记项，新票在收尾时自然被提示。
  //
  // story-095：存量票走显式豁免名单（`scripts/legacy-done-exemptions.json`）。
  // 名单命中 → 跳过本票的这一条 WARN；名单外缺授权行仍照报。豁免只减噪，不放宽判据。
  const EXEMPT = loadExemptions();
  const doneWithoutAuth = [];
  const exemptSeen = new Set();
  for (const t of tickets) {
    if (t.type !== 'story' && t.type !== 'task') continue;
    if (t.status !== 'done') continue;
    const fp = isAbsolute(t.file) ? t.file : join(dir, t.file);
    if (!existsSync(fp)) continue;
    if (hasAcceptanceAuth(read(fp))) continue;
    if (EXEMPT.has(t.id)) { exemptSeen.add(t.id); continue; }
    doneWithoutAuth.push(t.id);
  }
  // 名单陈旧：名单里有 id 但已不在 `index.md` 的 `done` 票里（票被删 / 改名 / 补登后转
  // 出 done）。只提示、不阻断——豁免是减法，长期不清理就会悄悄放宽未来。
  const staleExempt = [...EXEMPT].filter((id) => !exemptSeen.has(id)).sort();
  if (staleExempt.length) {
    warns.push(
      `豁免名单陈旧 ${staleExempt.length} 条（legacy-done-exemptions.json 里的 id 不是当前`
      + `缺授权行的 done 票；票已删除/改名或已补登，请清理名单）：${staleExempt.slice(0, 3).join(' / ')}`
      + (staleExempt.length > 3 ? ' …' : ''),
    );
  }
  if (doneWithoutAuth.length) {
    // 汇总成一行（与票内引用校验同一风格）：id 全列便于 grep，行数不随存量膨胀。
    warns.push(
      `done 但缺人确认痕迹 ${doneWithoutAuth.length} 张（无**验收语境**的「用户授权：<原话>」行；`
      + `授权移除/隐藏某用户可见元素的行不算验收确认；`
      + `done 只能由人给，测试通过只够进 in_review）：${doneWithoutAuth.join(' / ')}`,
    );
  }

  // 票内引用校验（story-081 · retro P1）：默认 WARN——历史票据的存量违规不得把
  // squad_validate 弄红。这里只报计数 + 首 2 条样例；完整明细跑
  // `node scripts/check_story_refs.mjs <bmad-output> --content`。
  // 默认带 --content（epic-028 评审）：行号合法但该行内容不符的漂移（P1 式腐烂）
  // 也算违规；仍只 WARN，--strict 才升级为阻断。
  const refScript = fileURLToPath(new URL('./check_story_refs.mjs', import.meta.url));
  if (!existsSync(refScript)) {
    warns.push('check_story_refs.mjs 缺失，跳过票内引用校验');
  } else {
    const r = spawnSync(process.execPath, [refScript, dir, '--content'], { encoding: 'utf8' });
    const out = (r.stdout || '') + (r.stderr || '');
    const m = out.match(/violations=(\d+)/);
    if (!m) {
      warns.push(`票内引用校验未产出计数（exit ${r.status}）`);
    } else if (Number(m[1]) === 0) {
      console.log('  票内引用：违规 0 条');
    } else {
      const byType = (out.match(/by_type: (.+)/) || [, ''])[1];
      const head = `票内引用：违规 ${Number(m[1])} 条${byType ? `（${byType}）` : ''}`;
      if (strict) errors.push(head + ' —— --strict 升级为阻断');
      else warns.push(head + '（WARN，不阻断；明细见 scripts/check_story_refs.mjs）');
      for (const l of out.split('\n').filter((x) => / · .+ → /.test(x)).slice(0, 2)) {
        warns.push('    ' + l.trim());
      }
    }
  }

  if (warns.length) warns.forEach((w) => console.warn('  ! ' + w));
  if (errors.length) {
    console.error('SQUAD VALIDATE: FAIL');
    errors.forEach((e) => console.error('  ✗ ' + e));
    process.exit(1);
  }
  console.log(`SQUAD VALIDATE: OK (${tickets.length} tickets, dir=${dir})`);
}

main();
