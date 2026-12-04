#!/usr/bin/env node
/**
 * review_coverage.mjs — 覆盖率账本硬门（零依赖 Node 单文件，ESM）。
 *
 * 目的（对应 open-code-review M5 / 缺口 G2 / 弱点 C1）：
 *   评审前**冻结变更文件分母**，为每个分母文件要求一个终态：
 *     - reviewed            —— 已审；
 *     - excluded(可核理由)  —— 被规则排除（二进制/生成物/vendored/密钥面…），**仍在分母内**；
 *     - skipped(可核理由)   —— 评审者有意跳过，理由去空白后非空且非平凡词；
 *   计算并打印 coverage_rate = reviewed / 冻结分母；
 *   **存在未记账文件（不在 reviewed、也不在带可核理由的 excluded/skipped）→ exit≠0（硬门）**；
 *   全覆盖 → exit 0。
 *
 * 「被排除 ≠ 被丢弃」：规则排除的文件**不减少分母**，只换终态；漏进账本 = 账本不完整 → 阻断。
 *
 * 「分母构造可审计」：分母 = 变更全集 − 显式排除声明（每条带理由 + 出处）。
 *   未进分母 ≠ 不存在：账本必须能回答「某个变更文件为什么不进分母」，
 *   答不上来（没声明 / 声明缺理由 / 声明缺出处）→ 阻断，而不是让 100% 覆盖率凭空成立。
 *
 * 零依赖承诺：纯 Node 单文件，只用 Node 内置模块；`--from/--to` 模式仅调用系统
 * `git`（`git diff --name-status` / `git merge-base`），不联网、不执行任何外部脚本、
 * 不 import 任何第三方包。
 *
 * 输入分母（可组合，取并集后去重）：
 *   --from <ref> [--to <ref>]   git diff --name-status 得到变更文件；--to 缺省 HEAD；
 *                               缺省用 merge-base（三分点语义），加 --no-merge-base 用直接 range。
 *                               **比较终点是「当前状态」时（--to 缺省，或 --from/--to 都指向 HEAD）
 *                               自动并入工作树三类：已暂存、未暂存、未跟踪**——否则 `--from HEAD`
 *                               会得到空分母 → 0/0 = 100% PASS（假绿，见 M-1）。
 *   --files a.js b.js ...        显式文件列表。
 *   --files-from <file>          从文件逐行读文件列表（空行与 # 开头忽略）。
 *
 * 账本：
 *   --ledger <path.json>         读取 reviewed/skipped 账本（schema 见 references/coverage.md）。
 *
 * 退出码：
 *   0 = 全覆盖（所有分母文件均 reviewed / excluded(理由) / skipped(理由)；空分母视为 100% 覆盖）
 *   1 = 存在未记账文件（硬门拦截）
 *   2 = 用法 / IO / git / 账本格式错误
 *
 * 用法： node scripts/review_coverage.mjs --help
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const LEDGER_SCHEMA = 'cap-code-review/coverage-ledger/v1';

/**
 * 平凡/空洞 skipped 理由词表（**整串精确匹配、大小写不敏感**）。
 * 命中即视为「未记账」（MISSING → exit≠0），防止用「n/a」「later」等占位词假跳过。
 * 只做整串匹配、不做子串匹配，避免误伤含这些字样的合法理由（如「skip generated vendor file」）。
 */
export const TRIVIAL_REASONS = new Set([
  'n/a', 'na', 'n.a.', 'later', 'skip', 'skipped', 'none', 'nil', 'null',
  'tbd', 'todo', 'x', 'xx', '略', '无', '先不看了', '不重要', '待定',
]);

/** skipped 理由是否有效：去首尾空白后非空，且整串（小写化）不命中平凡词表。 */
export function isValidSkipReason(reason) {
  const r = String(reason == null ? '' : reason).trim();
  if (!r) return false;
  return !TRIVIAL_REASONS.has(r.toLowerCase());
}

/**
 * excluded 理由是否有效：与 skipped **同一口径**（非空、非平凡词）。
 * 排除不是免记账：没有可核理由的 excluded 视同未记账。
 */
export const isValidExcludeReason = isValidSkipReason;

/** 分母排除声明是否可审计：理由可核 **且** 有出处（source 非空）。 */
export function isValidDenominatorExclusion(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const reasonOk = isValidSkipReason(entry.reason);
  const source = String(entry.source == null ? '' : entry.source).trim();
  return reasonOk && source.length > 0;
}

const HELP = `review_coverage.mjs — 覆盖率账本硬门（零依赖，仅用系统 git）

用法：
  node scripts/review_coverage.mjs [分母来源...] [--ledger <path.json>]

分母来源（可组合，取并集去重；至少给一个）：
  --from <ref> [--to <ref>]   用 git diff --name-status 取变更文件。
                              --to 缺省 HEAD；缺省 merge-base（三分点，审“本分支相对基点改了什么”），
                              加 --no-merge-base 则直接用 <from> <to> 两点的 range 对比。
                              **右端是当前状态时自动并入工作树三类**（已暂存 / 未暂存 / 未跟踪）：
                              未给 --to，或给了 --to 但对比区间退化为零（如 --from HEAD）。
                              显式给 --to 且区间非零（如 --from v1 --to v2）时**不并入**，避免把
                              此刻的工作区算进历史对比。只读系统 git，不联网、不执行外部脚本。
  --files <p1> <p2> ...       显式文件列表（直到下一个 --flag 为止）。
  --files-from <file>         从文件逐行读路径（空行与 # 开头注释忽略）。

账本：
  --ledger <path.json>        读取账本 JSON（reviewed[] + excluded[{path,reason}] +
                              skipped[{path,reason}] + denominator_exclusions[{path,reason,source}]）。
                              不传则视为空账本 → 分母文件全部未记账。

分母构造审计：
  --changed-universe <file>   逐行读入「真实变更全集」（空行与 # 开头忽略）。
                              给了它（或用 --from）就审计：变更全集里有、却不在分母里的文件，
                              必须在 denominator_exclusions 里带 reason + source，否则 exit 1。
                              未进分母 ≠ 不存在——答不上来即阻断。

其他：
  --merge-base / --no-merge-base  切换 --from 模式的 range 语义（默认 merge-base）。
  --quiet                     只打印结果行。
  -h, --help                  打印本帮助。

账本 schema（${LEDGER_SCHEMA}）：
  {
    "schema": "${LEDGER_SCHEMA}",
    "reviewed": ["src/a.js", "src/b.js"],
    "excluded": [{ "path": "dist/bundle.min.js", "reason": "构建产物，源在 src/ 已审" }],
    "skipped": [{ "path": "docs/legacy.md", "reason": "纯文档，属轻量路径" }],
    "denominator_exclusions": [
      { "path": "vendor/lib.c", "reason": "vendored 第三方，未改动",
        "source": "include-rules" }
    ],
    "denominator": ["src/a.js", "src/b.js", "dist/bundle.min.js", "docs/legacy.md"]   // 可选，仅供对账/提示
  }

口径与硬门：
  - 分母 = 变更文件全集 − denominator_exclusions（每条须带 reason + source）；**不得事后缩小**。
    规则排除但仍在分母内的文件，只换终态（excluded）；两者都不是「静默略过」。
  - coverage_rate = reviewed 数 / 冻结分母数；空分母视为 1.0（100%，vacuous）。
  - 未记账文件（不在 reviewed、也不在带可核理由的 excluded/skipped）→ 列清单并 exit 1（硬门）。
  - 未进分母却无声明（或声明缺 reason / 缺 source）→ 列清单并 exit 1（分母构造不可审计）。
  - excluded / skipped / denominator_exclusions 的 reason 判定同口径：去首尾空白后**非空**，
    且**整串（大小写不敏感）不命中平凡词表**（n/a、na、n.a.、later、skip、skipped、none、nil、
    null、tbd、todo、x、xx、略、无、先不看了、不重要、待定）；命中平凡词或不填 → 视同未记账。
    只做整串匹配、不做子串匹配。
  - 全部 reviewed / excluded(可核理由) / skipped(可核理由) 且分母构造可审计 → exit 0。
  - 重复路径去重。
  - 账本引用分母外文件（extraneous）：**给了变更全集（--from / --changed-universe）时判失败**
    （分母可能被缩小 / 账本与分母不同步）；只用 --files/--files-from 手写分母时仍只 WARN 忽略。
  - 空变更集 → coverage_rate 100%，exit 0。
  - 分母可能小于「读者以为的全集」时（历史区间对比 / 只用手写分母），输出一行 NOTE: 告知
    工作树另有 N 项改动，请确认是否已全部覆盖——**只提示，不改判定**（见 references/coverage.md §7）。

退出码：0 全覆盖 / 1 有未记账（block）/ 2 用法或 IO 错误。
详见 references/coverage.md。`;

function die(msg, code = 2) {
  console.error(`[review_coverage] ERROR: ${msg}`);
  process.exit(code);
}

/** 解析 argv（手写，避免依赖）。--files 收集到下一个 --flag 为止。 */
export function parseArgs(argv) {
  const opts = {
    files: [],
    filesFrom: null,
    from: null,
    to: 'HEAD',
    toProvided: false,
    mergeBase: true,
    ledger: null,
    changedUniverse: null,
    quiet: false,
    help: false,
    sourceProvided: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { opts.help = true; continue; }
    if (a === '--quiet') { opts.quiet = true; continue; }
    if (a === '--merge-base') { opts.mergeBase = true; continue; }
    if (a === '--no-merge-base') { opts.mergeBase = false; continue; }
    if (a === '--from') { opts.from = argv[++i]; opts.sourceProvided = true; if (opts.from === undefined) die('--from 需要一个 ref'); continue; }
    if (a === '--to') { opts.to = argv[++i]; opts.toProvided = true; if (opts.to === undefined) die('--to 需要一个 ref'); continue; }
    if (a === '--ledger') { opts.ledger = argv[++i]; if (opts.ledger === undefined) die('--ledger 需要路径'); continue; }
    if (a === '--changed-universe') { opts.changedUniverse = argv[++i]; if (opts.changedUniverse === undefined) die('--changed-universe 需要路径'); continue; }
    if (a === '--files-from') { opts.filesFrom = argv[++i]; opts.sourceProvided = true; if (opts.filesFrom === undefined) die('--files-from 需要路径'); continue; }
    if (a === '--files') {
      opts.sourceProvided = true;
      // 收集到下一个以 -- 开头的 flag 为止
      let j = i + 1;
      while (j < argv.length && !argv[j].startsWith('--')) { opts.files.push(argv[j]); j += 1; }
      i = j - 1;
      continue;
    }
    die(`未知参数 ${a}（用 --help 查看用法）`);
  }
  return opts;
}

/** 规范化路径：去首尾空白、去 ./ 前缀、统一 \ 为 /。不做绝对路径解析（保持与 git 输出一致）。 */
export function normalizePath(p) {
  let s = String(p == null ? '' : p).trim().replace(/\\/g, '/');
  while (s.startsWith('./')) s = s.slice(2);
  // 折叠重复斜杠
  s = s.replace(/\/{2,}/g, '/');
  return s;
}

function uniqSorted(list) {
  return [...new Set(list.map(normalizePath).filter((s) => s.length > 0))].sort();
}

function execGit(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const stderr = e && e.stderr ? String(e.stderr).trim() : '';
    throw new Error(`git ${args.join(' ')} 失败: ${stderr || (e && e.message) || 'unknown'}`);
  }
}

/** 解析 ref 为 commit sha（失败返回 null，不抛错——用于「是不是当前状态」的判据）。 */
export function resolveCommitSha(ref) {
  try {
    return execGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).trim() || null;
  } catch {
    return null;
  }
}

/** 解析 `git diff --name-status --no-renames` 输出为路径数组（含 A/M/D/T/U/X）。 */
function parseNameStatus(out) {
  const paths = [];
  for (const line of out.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    // 仅在 --no-renames 下每行形如 "M\tpath"；path 可含空格，故只切首个 tab。
    const path = line.slice(tab + 1).trim();
    if (path) paths.push(path);
  }
  return paths;
}

/**
 * 工作树变更（已暂存 + 未暂存 + 未跟踪，三类并集）。
 *   - `git diff --name-status HEAD` 一次覆盖「已暂存」与「未暂存」（HEAD vs 工作树）；
 *   - 未跟踪文件只有 `git ls-files --others --exclude-standard` 看得见（`git diff` 不含它）。
 * 未跟踪清单尊重 .gitignore（`--exclude-standard`）：被忽略的构建产物不该冒充变更。
 */
export function gitWorkingTreeFiles() {
  const tracked = parseNameStatus(execGit(['diff', '--name-status', '--no-renames', 'HEAD']));
  const untracked = execGit(['ls-files', '--others', '--exclude-standard'])
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...tracked, ...untracked];
}

/**
 * 比较终点是否就是「当前状态」（HEAD 提交 + 工作树）。
 * 判据：`to` 解析出的 sha == `HEAD` 的 sha。相等即意味着「这次比较的右端就是我现在的工作区」，
 * 工作树里未提交 / 未跟踪的改动本来就该属于本次变更全集。
 * 反例（**不得**并入工作树）：`--from v1 --to v2` 这类历史两点对比——右端是历史提交，
 * 把「此刻的工作区」算进「历史对比」会污染历史归因。
 */
export function isWorkingTreeTarget({ to = 'HEAD' } = {}) {
  const toSha = resolveCommitSha(to);
  if (!toSha) return false; // 解析不了（如空 ref）→ 保守：不并入
  const headSha = resolveCommitSha('HEAD');
  return headSha !== null && toSha === headSha;
}

/**
 * 是否把工作树三类并入变更全集。判据（三选一成立即并入）：
 *   ① 调用方**没有显式给 `--to`**（`--from X` 单独用 = 「审『从 X 到现在』」，右端就是当前状态）；
 *   ② 显式给了 `--to`，但**对比区间退化为零**（base sha == to sha）：此时提交差异必然为空，
 *      「HEAD 对 HEAD」只可能是在问「工作树相对 HEAD 改了什么」——不并入就是 0/0 = 100% PASS 的假绿；
 *   ③ 都不成立 → **不并入**：`--from HEAD~1 --to HEAD` 这类历史归因，右端是历史提交，
 *      把「此刻的工作区」算进「那一段历史」会污染归因，是错的。
 * 三者都额外要求 `to` 解析出的 sha == `HEAD` 的 sha（防止缺省值被改成别的 ref 后语义漂移）。
 */
export function shouldIncludeWorkingTree({ from, to = 'HEAD', mergeBase = true, toProvided = false } = {}) {
  if (!isWorkingTreeTarget({ to })) return false;
  if (!toProvided) return true; // ①
  if (!from) return false;
  const base = mergeBase ? execGit(['merge-base', from, to]).trim() || from : from;
  const baseSha = resolveCommitSha(base);
  return baseSha !== null && baseSha === resolveCommitSha(to); // ②
}

/**
 * 从 git 取变更文件路径（含 A/M/D/T/U/X；--no-renames 保证单路径）。
 * 当比较终点是当前状态（见 shouldIncludeWorkingTree）时，并入工作树三类来源，
 * 因为「已提交差异 + 未提交改动 + 未跟踪文件」才是完整的变更全集（见 references/coverage.md §1）。
 */
export function gitChangedFiles({ from, to = 'HEAD', mergeBase = true, toProvided = false }) {
  if (!from) throw new Error('--from 需要一个 ref');
  const includeWorkingTree = shouldIncludeWorkingTree({ from, to, mergeBase, toProvided });
  let base = from;
  if (mergeBase) {
    const mb = execGit(['merge-base', from, to]).trim();
    if (!mb) throw new Error(`无法计算 ${from} 与 ${to} 的 merge-base`);
    base = mb;
  }
  const paths = parseNameStatus(execGit(['diff', '--name-status', '--no-renames', base, to]));
  if (includeWorkingTree) paths.push(...gitWorkingTreeFiles());
  return paths;
}

/** 读取分母（-files / --files-from / --from 的并集，去重排序）。 */
export function collectDenominator(opts) {
  const collected = [...opts.files];
  if (opts.filesFrom) {
    let text;
    try { text = readFileSync(opts.filesFrom, 'utf8'); }
    catch (e) { throw new Error(`读 --files-from 失败 ${opts.filesFrom}: ${e.message}`); }
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      collected.push(t);
    }
  }
  if (opts.from) {
    for (const p of gitChangedFiles({ from: opts.from, to: opts.to, mergeBase: opts.mergeBase, toProvided: opts.toProvided })) collected.push(p);
  }
  if (collected.length === 0 && !opts.sourceProvided) {
    throw new Error('缺少分母来源：请给 --from/--to、--files 或 --files-from（见 --help）');
  }
  // 注意：来源已提供但结果为空（空变更集 / --from 无差异 / 空 --files-from）是合法输入，
  // 返回空分母 → coverage_rate=100%（vacuous 全覆盖），由 evaluateCoverage 处理。
  return uniqSorted(collected);
}

/**
 * 变更全集（分母构造的起点）：用于审计「谁被移出了分母」。
 *   --from 模式 → git 变更集本身就是全集；
 *   --changed-universe <file> → 逐行读入作者/评审者声明的真实变更全集。
 * 都没给 → 返回 null（不做分母审计；此时 `--files` 手写分母无法自证完整，须在结论里声明）。
 * 给了来源但结果为空（空变更集 / 空 --changed-universe）→ 返回 **[]** 而非 null：
 * 「未给来源」与「给了但为空」是两件事，前者不做审计，后者分母审计与 extraneous 升级照常生效。
 */
export function collectChangedUniverse(opts) {
  const collected = [];
  if (opts.changedUniverse) {
    let text;
    try { text = readFileSync(opts.changedUniverse, 'utf8'); }
    catch (e) { throw new Error(`读 --changed-universe 失败 ${opts.changedUniverse}: ${e.message}`); }
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      collected.push(t);
    }
  }
  if (opts.from) {
    for (const p of gitChangedFiles({ from: opts.from, to: opts.to, mergeBase: opts.mergeBase, toProvided: opts.toProvided })) collected.push(p);
  }
  const sourceGiven = Boolean(opts.changedUniverse) || Boolean(opts.from);
  if (!sourceGiven) return null;
  // 来源已给但为空集：返回 [] 让 Boolean(changedFiles) === true，审计与 extraneous 升级照常生效。
  return uniqSorted(collected);
}

/** 读取账本 JSON；缺失文件/格式错误抛错。 */
export function loadLedger(ledgerPath) {
  if (!ledgerPath) return { reviewed: [], excluded: [], skipped: [], denominatorExclusions: [] };
  let text;
  try { text = readFileSync(ledgerPath, 'utf8'); }
  catch (e) { throw new Error(`读账本失败 ${ledgerPath}: ${e.message}`); }
  let doc;
  try { doc = JSON.parse(text); }
  catch (e) { throw new Error(`账本不是合法 JSON ${ledgerPath}: ${e.message}`); }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error(`账本顶层必须是对象 ${ledgerPath}`);
  }
  if (doc.schema && doc.schema !== LEDGER_SCHEMA) {
    console.error(`[review_coverage] WARN: 账本 schema=${doc.schema} 与期望 ${LEDGER_SCHEMA} 不一致（继续处理）`);
  }
  const reviewed = Array.isArray(doc.reviewed) ? doc.reviewed : [];
  const excluded = Array.isArray(doc.excluded) ? doc.excluded : [];
  const skipped = Array.isArray(doc.skipped) ? doc.skipped : [];
  // 分母排除声明：变更全集里被**移出分母**的文件，每条须带 reason + source。
  const denominatorExclusions = Array.isArray(doc.denominator_exclusions) ? doc.denominator_exclusions : [];
  return {
    reviewed,
    excluded,
    skipped,
    denominatorExclusions,
    denominator: Array.isArray(doc.denominator) ? doc.denominator : null,
  };
}

/** 把 `[{path, reason}]`（也接受裸路径字符串）折叠成 path -> reason 的 Map（首个非空理由优先）。 */
function toReasonMap(entries) {
  const map = new Map();
  for (const raw of entries || []) {
    const path = normalizePath(typeof raw === 'string' ? raw : raw && raw.path);
    const reason = typeof raw === 'object' && raw && typeof raw.reason === 'string' ? raw.reason : '';
    if (!path) continue;
    if (!map.has(path)) map.set(path, reason);
    else if (!map.get(path) && reason) map.set(path, reason);
  }
  return map;
}

/**
 * 分母构造审计：分母 = 变更全集 − 显式排除声明。
 * 对每个「在变更全集里、却不在分母里」的文件，要求账本里有可核的排除声明（reason + source）；
 * 答不上来即 undeclared —— **未进分母 ≠ 不存在**。
 * 返回 { rows, undeclared, strayDeclarations }。
 */
export function evaluateDenominatorAudit(changedFiles, denominator, ledger = {}) {
  const denomSet = new Set(uniqSorted(denominator));
  const changed = uniqSorted(changedFiles || []);

  const declarations = new Map(); // path -> { reason, source }（首个有效声明优先）
  for (const raw of ledger.denominatorExclusions || []) {
    const path = normalizePath(typeof raw === 'string' ? raw : raw && raw.path);
    if (!path) continue;
    const entry = { path, reason: (raw && raw.reason) || '', source: (raw && raw.source) || '' };
    if (!declarations.has(path)) declarations.set(path, entry);
    else if (!isValidDenominatorExclusion(declarations.get(path)) && isValidDenominatorExclusion(entry)) {
      declarations.set(path, entry);
    }
  }

  const rows = [];
  const undeclared = [];
  for (const file of changed) {
    if (denomSet.has(file)) continue; // 在分母内：由覆盖率硬门负责，这里不重复判定
    const decl = declarations.get(file);
    if (!decl) {
      undeclared.push({ file, why: 'no-declaration' });
      continue;
    }
    if (!isValidSkipReason(decl.reason)) {
      undeclared.push({ file, why: decl.reason ? 'declaration-trivial-reason' : 'declaration-without-reason', reason: decl.reason });
      continue;
    }
    if (!String(decl.source).trim()) {
      undeclared.push({ file, why: 'declaration-without-source', reason: decl.reason });
      continue;
    }
    rows.push({ file, reason: String(decl.reason).trim(), source: String(decl.source).trim() });
  }

  // 声明了但既不在变更全集、也不在分母：说明声明与变更集不同步（提示，不单独致败）。
  const strayDeclarations = [...declarations.keys()]
    .filter((p) => !changed.includes(p) && !denomSet.has(p))
    .sort();

  return { rows, undeclared, strayDeclarations };
}

/**
 * 纯函数：给定冻结分母 + 账本，判定每个文件终态并计算 coverage_rate。
 * 终态优先级：reviewed > excluded > skipped（冲突时取更高者并记 WARN）。
 * 传入 changedFiles 时同时做分母构造审计（未声明即阻断）。
 * 返回 { rows, reviewedCount, excludedCount, skippedCount, unaccounted, total, coverageRate,
 *        extraneous, extraneousFatal, conflicts, denominatorAudit }。
 * 注：曾有一个 `ok` 字段（`unaccounted.length === 0 && …`），但**无任何消费者**——通过判据
 * 只在 `printReport` 里重算（两个判据各算一次 = 双真源，且让人误以为 `ok` 才是门禁真源）。
 * 已按 story-108 / O-4 删除；要判通过与否，看 `printReport` 的返回值。
 */
export function evaluateCoverage(denominator, ledger = {}, opts = {}) {
  const denom = uniqSorted(denominator);
  const denomSet = new Set(denom);

  const reviewedSet = new Set((ledger.reviewed || []).map(normalizePath).filter(Boolean));
  const excludedMap = toReasonMap(ledger.excluded);
  const skippedMap = toReasonMap(ledger.skipped);

  // 账本中引用但不在分母内的文件。**给了变更全集时这是可疑信号**：说明分母比机器算出的
  // 变更全集还小（或账本与分母不同步）——正是「把分母缩小以求绿」的形状，故判为失败。
  // 只用 --files/--files-from 手写分母时不升级：那种场景下没有可对账的全集，
  // 账本多出的路径确实可能只是笔误，升级会误伤既有合法用法（见 references/coverage.md §2）。
  const ledgerPaths = new Set([...reviewedSet, ...excludedMap.keys(), ...skippedMap.keys()]);
  const extraneous = [...ledgerPaths].filter((p) => !denomSet.has(p)).sort();
  const extraneousFatal = Boolean(opts.changedFiles) && extraneous.length > 0;

  // 同一文件落在多个终态：按 reviewed > excluded > skipped 计，并记录警告。
  const conflicts = denom
    .filter((f) => {
      const hits = [reviewedSet.has(f), excludedMap.has(f), skippedMap.has(f)].filter(Boolean).length;
      return hits > 1;
    })
    .sort();

  const rows = denom.map((file) => {
    if (reviewedSet.has(file)) return { file, status: 'reviewed' };
    // excluded：被规则排除的文件**仍在分母内**，只是终态不是 reviewed；必须带可核理由。
    if (excludedMap.has(file)) {
      const reason = (excludedMap.get(file) || '').trim();
      if (isValidExcludeReason(reason)) return { file, status: 'excluded', reason };
      if (!reason) return { file, status: 'unaccounted', why: 'excluded-without-reason' };
      return { file, status: 'unaccounted', why: 'excluded-trivial-reason', reason };
    }
    if (skippedMap.has(file)) {
      const reason = (skippedMap.get(file) || '').trim();
      if (isValidSkipReason(reason)) return { file, status: 'skipped', reason };
      if (!reason) return { file, status: 'unaccounted', why: 'skipped-without-reason' };
      // 有字但为平凡词（n/a、later、skip…）→ 视同未记账（MISSING）。
      return { file, status: 'unaccounted', why: 'skipped-trivial-reason', reason };
    }
    return { file, status: 'unaccounted', why: 'not-in-ledger' };
  });

  const reviewedCount = rows.filter((r) => r.status === 'reviewed').length;
  const excludedCount = rows.filter((r) => r.status === 'excluded').length;
  const skippedCount = rows.filter((r) => r.status === 'skipped').length;
  const unaccounted = rows.filter((r) => r.status === 'unaccounted');
  const total = denom.length;
  const coverageRate = total === 0 ? 1 : reviewedCount / total;

  // 分母构造审计：只有给了「变更全集」才谈得上「谁被移出了分母」。
  const denominatorAudit = opts.changedFiles
    ? evaluateDenominatorAudit(opts.changedFiles, denom, ledger)
    : { rows: [], undeclared: [], strayDeclarations: [] };

  return {
    rows,
    reviewedCount,
    excludedCount,
    skippedCount,
    unaccounted,
    total,
    coverageRate,
    extraneous,
    extraneousFatal,
    conflicts,
    denominatorAudit,
  };
}

function pct(rate) {
  return `${(rate * 100).toFixed(2)}%`;
}

/** 打印人类可读报告 + 稳定机读行（coverage_rate=<ratio>）。返回是否 pass。 */
export function printReport(result, { quiet = false, notes = [] } = {}) {
  const { rows, reviewedCount, excludedCount, skippedCount, unaccounted, total, coverageRate } = result;
  const audit = result.denominatorAudit || { rows: [], undeclared: [], strayDeclarations: [] };
  if (!quiet) {
    console.log('review_coverage: cap-code-review');
    console.log(`denominator (frozen): ${total} file(s)`);
    for (const r of rows) {
      if (r.status === 'reviewed') console.log(`  [reviewed]  ${r.file}`);
      else if (r.status === 'excluded') console.log(`  [excluded]  ${r.file}  — ${r.reason}`);
      else if (r.status === 'skipped') console.log(`  [skipped ]  ${r.file}  — ${r.reason}`);
      else {
        const why = r.why === 'excluded-trivial-reason' || r.why === 'skipped-trivial-reason'
          ? `${r.why.startsWith('excluded') ? 'excluded' : 'skipped'} 理由空洞（"${r.reason}" 命中平凡词，视同未记账）`
          : r.why === 'excluded-without-reason' ? 'excluded 缺理由'
            : r.why === 'skipped-without-reason' ? 'skipped 缺理由' : '未记账';
        console.log(`  [MISSING ]  ${r.file}  — ${why}`);
      }
    }
    // 分母构造审计：把「被移出分母的文件」连同依据一并列出（可审计，不沉默）。
    for (const a of audit.rows) console.log(`  [not-in-denominator]  ${a.file}  — ${a.reason}（出处：${a.source}）`);
    for (const u of audit.undeclared) {
      const why = u.why === 'declaration-without-reason' ? '排除声明缺理由'
        : u.why === 'declaration-trivial-reason' ? `排除声明理由空洞（"${u.reason}"）`
          : u.why === 'declaration-without-source' ? '排除声明缺出处' : '未声明为何不在分母（静默略过）';
      console.log(`  [UNDECLARED]  ${u.file}  — ${why}`);
    }
    if (result.conflicts.length) console.log(`  WARN conflict(同一文件多处记账，按 reviewed>excluded>skipped 计): ${result.conflicts.join(', ')}`);
    if (result.extraneous.length) {
      const tag = result.extraneousFatal ? 'EXTRANEOUS' : 'WARN extraneous';
      const why = result.extraneousFatal
        ? '账本引用变更全集/分母外的文件——分母可能被缩小或账本与分母不同步（给了变更全集时判失败）'
        : '账本引用分母外文件，已忽略（手写分母，无可对账全集）';
      console.log(`  ${tag}(${why}): ${result.extraneous.join(', ')}`);
    }
    if (audit.strayDeclarations.length) console.log(`  WARN stray-declaration(声明既不在变更全集也不在分母): ${audit.strayDeclarations.join(', ')}`);
  }
  console.log(`reviewed=${reviewedCount} excluded=${excludedCount} skipped=${skippedCount} unaccounted=${unaccounted.length} total=${total}`);
  console.log(`coverage_rate=${coverageRate.toFixed(4)} (${pct(coverageRate)}) = reviewed ${reviewedCount}/${total}`);
  // 提示行**只做告知**，不参与下面任何 PASS/FAIL 分支（见 coverageNotes）。
  for (const note of notes) console.log(note);
  if (unaccounted.length > 0) {
    console.log(`RESULT: FAIL — ${unaccounted.length} unaccounted file(s): ${unaccounted.map((u) => u.file).join(', ')} (exit 1)`);
    return false;
  }
  if (audit.undeclared.length > 0) {
    console.log(`RESULT: FAIL — denominator not auditable: ${audit.undeclared.length} file(s) left the denominator without a verifiable declaration: ${audit.undeclared.map((u) => u.file).join(', ')} (exit 1)`);
    return false;
  }
  if (result.extraneousFatal) {
    console.log(`RESULT: FAIL — ledger references ${result.extraneous.length} file(s) outside the frozen denominator while a changed universe is in effect (denominator may be shrunken): ${result.extraneous.join(', ')} (exit 1)`);
    return false;
  }
  console.log('RESULT: PASS — full coverage (exit 0)');
  return true;
}

/**
 * 分母口径提示（**只提示，绝不参与 PASS/FAIL 判定**）。
 *
 * 两类「分母可能比读者以为的小」的情形各出一行 `NOTE:`：
 *   ① **历史区间对比**（`--from X --to Y`，右端不是当前状态）：工作树另有 N 项未纳入。
 *      不并入工作树是**设计正确**（历史归因不该被此刻的工作区污染），但读者容易误以为已全覆盖。
 *   ② **手写分母**（只用 `--files` / `--files-from`、没给 `--from`）：工作树另有 N 项改动，
 *      请确认是否已全部覆盖（不断言「未纳入」——`--changed-universe` 下可能已全在分母内）。
 *      这正是「手写分母绕法」：有未提交改动时只列 3 个文件即可 PASS 且零提示。
 *
 * 用户 2026-12-04 裁决为**加提示行、不阻断**（O-2 选 B）：硬阻断实测新增 8 红，且非 git 目录会崩。
 * 因此本函数只产出文案，不改任何判定。非 git 目录 / git 不可用时返回 []（提示不得让脚本崩）。
 * 口径表述见 references/coverage.md §7。
 *
 * **N-3**：两处 catch 不再静默——`!quiet` 时打一行 `WARN note-unavailable: <reason>` 再返回 []。
 * 理由：静默缺席会让「git 故障」与「工作树干净 / 非 git 目录」在输出上**不可区分**，读者会
 * 把「没有 NOTE」当成「分母完整」的证据。WARN 仍不改判定、不改 exit（提示层不参与门禁）。
 * `--quiet` 只抑制这行 WARN（它是诊断噪声）；`NOTE:` 本身**不受 quiet 抑制**（机读消费方须知，§7.1）。
 */
export function coverageNotes(opts) {
  // 判据只看「分母是不是手写的」（没给 --from）——**不**因给了 --changed-universe 而豁免：
  // 声明文件本身也可能是手写的（只列 3 个文件的「全集」同样骗过门 ②），豁免它等于把
  // 「手写分母绕法」原样留在原地。提示无成本（不阻断），宁可多吭一声。
  // WARN 行与 NOTE 行同样由 printReport 在 `coverage_rate=` 之后统一输出（顺序稳定）；
  // 区别只在**是否受 quiet 抑制**：WARN 是诊断噪声（quiet 抑制），NOTE 是语义提示（不抑制）。
  // 理由**压成一行**（git 失败时 stderr 可能带整段 usage，多行 WARN 会打乱机读行的行序）。
  const oneLine = (e) => String((e && e.message) || e || 'unknown').split(/\r?\n/)[0].trim().slice(0, 160);
  const warn = (reason) => (opts.quiet ? [] : [`WARN note-unavailable: ${reason}`]);
  const handwritten = !opts.from && opts.sourceProvided;
  let historical = false;
  if (opts.from && opts.toProvided) {
    try {
      historical = !shouldIncludeWorkingTree({ from: opts.from, to: opts.to, mergeBase: opts.mergeBase, toProvided: opts.toProvided });
    } catch (e) {
      // git 不可用 → 无 NOTE（不得因提示而崩），但必须留下可区分的痕迹。
      return warn(`cannot decide whether this is a historical comparison (${oneLine(e)})`);
    }
  }
  if (!handwritten && !historical) return [];
  let n;
  try { n = gitWorkingTreeFiles().length; } catch (e) {
    return warn(`cannot count uncommitted files in the working tree (${oneLine(e)})`);
  }
  if (!n) return []; // 工作树干净 → 没有「未纳入」的东西
  if (historical) {
    return [`NOTE: working tree has ${n} uncommitted file(s) not in this historical comparison`];
  }
  // N-4：手写分母时**不断言「未纳入」**——`--changed-universe` 场景下这 N 项可能已全在分母内。
  // 只陈述可核事实（分母是手写的 + 工作树有 N 项改动）+ 要求结论显式确认。
  return [`NOTE: --files/--files-from set the denominator by hand; working tree has ${n} uncommitted file(s) — confirm they are all covered (declare this in the review conclusion)`];
}

export function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  if (opts.help) { console.log(HELP); return 0; }
  let denominator;
  let ledger;
  let changedFiles;
  try {
    denominator = collectDenominator(opts);
    ledger = loadLedger(opts.ledger);
    changedFiles = collectChangedUniverse(opts);
  } catch (e) {
    die(e.message, 2);
  }
  const result = evaluateCoverage(denominator, ledger, { changedFiles });
  const notes = coverageNotes(opts);
  const pass = printReport(result, { quiet: opts.quiet, notes });
  return pass ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main());
}
