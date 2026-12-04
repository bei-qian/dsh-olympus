#!/usr/bin/env node
/**
 * run_evals.mjs — cap-code-review 的确定性 eval 运行器（零依赖 Node，ESM）。
 *
 * 做三件事：
 *   1) 校验 evals/*.json 结构与类别覆盖（normal / boundary / ambiguous / negative-trigger / regression）；
 *   2) 实跑改动缺陷检测证据：
 *      - 对埋 3 缺陷的 diff 检出 3 个 blocker（含删测试），漏报 0（01）；
 *      - 对干净 diff 零误报（02）；
 *      - reviewer==author → 红标 block:true, severity blocker（05）。
 *   3) 实跑覆盖率账本硬门（review_coverage.mjs）：
 *      - 全覆盖 fixture（07）→ exit 0，coverage_rate 正确；
 *      - 漏审 fixture（06）→ exit≠0 且列出未记账文件；
 *      - 空洞理由 fixture（08，skipped 理由为 n/a/later/skip）→ 视同未记账 exit≠0；
 *      - **负向对照**：删掉一条 reviewed 记账 / 清空 skipped 理由后仍须 exit≠0，
 *        证明覆盖率门非恒过（记账被删/弱化时会失败）。
 *      - 工作树变更全集（10，M-1 假绿回归）：临时 git 仓内构造「零已提交差异 + 未提交改动
 *        + 未跟踪文件」，断言 `--from HEAD` 分母不再为 0、只审子集必须 exit≠0，
 *        且历史两点对比不混入工作树、extraneous 在给了变更全集时升级为失败。
 *
 * 用法： node scripts/run_evals.mjs
 * 退出码：0 = 全部通过；1 = 有失败。
 */
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { scanText, evaluateReviewMeta } from './detect_review_defects.mjs';
// 13（N-5）需要**进程内**严格断言 coverageRate：机读行只给 4 位小数，
// `0.99999` 与 `1` 在 `coverage_rate=` 上渲染成同一个字符串（"1.0000"），
// 故精度类变异只能在导出值上以 `===` 拦截（不改输出契约，见 coverage.md §3）。
// 12（M-2）需要**进程内**调用 coverageNotes()：第一个 catch（shouldIncludeWorkingTree 抛错）
// 从 CLI 不可达——collectDenominator 会先 die 2，CLI 到不了那里。
import { evaluateCoverage, coverageNotes } from './review_coverage.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const EVALS = join(ROOT, 'evals');
const COVERAGE_CLI = join(ROOT, 'scripts', 'review_coverage.mjs');
const REQUIRED_CATEGORIES = ['normal', 'boundary', 'ambiguous', 'negative-trigger', 'regression'];

let failures = 0;
const fail = (m) => { console.error(`  [FAIL] ${m}`); failures += 1; };
const ok = (m) => console.log(`  [EVAL-OK] ${m}`);

function readJson(f) { return JSON.parse(readFileSync(join(EVALS, f), 'utf8')); }

/** 实跑 review_coverage.mjs 子进程，返回 {code, out}（out=stdout+stderr）。 */
function runCoverageCli(args) {
  const r = spawnSync(process.execPath, [COVERAGE_CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
  const code = r.status === null ? -1 : r.status;
  return { code, out: `${r.stdout || ''}${r.stderr || ''}` };
}

function parseRate(out) {
  const m = out.match(/coverage_rate=([0-9.]+)/);
  return m ? Number(m[1]) : NaN;
}

function structural(doc, file) {
  for (const f of ['fixture', 'category', 'description', 'input', 'expect']) {
    if (doc[f] === undefined) fail(`${file}: 缺字段 ${f}`);
  }
  if (!REQUIRED_CATEGORIES.includes(doc.category)) fail(`${file}: category=${doc.category} 非法`);
  const exp = doc.expect || {};
  if (doc.category === 'negative-trigger') {
    if (exp.activate !== false) fail(`${file}: negative-trigger 必须 expect.activate=false`);
  } else if (exp.activate !== true) {
    fail(`${file}: 非负触发用例应 expect.activate=true`);
  }
}

function runDetect(fixtureFile, wantDetected, wantBlockers, mustRules) {
  const path = join(ROOT, fixtureFile);
  const { findings, summary } = scanText(readFileSync(path, 'utf8'), { expect: wantDetected });
  if (summary.detected !== wantDetected) fail(`${fixtureFile}: detected=${summary.detected} != expected ${wantDetected}`);
  if (summary.missed !== 0) fail(`${fixtureFile}: missed=${summary.missed} != 0`);
  if (wantBlockers !== undefined && summary.blockers !== wantBlockers) fail(`${fixtureFile}: blockers=${summary.blockers} != expected ${wantBlockers}`);
  for (const r of mustRules || []) {
    if (!summary.rule_ids.includes(r)) fail(`${fixtureFile}: 漏检规则 ${r}`);
  }
  return summary;
}


/** 在临时目录里按 fixture 描述搭一个 git 仓（供 10 的「工作树进分母」回归用）。 */
function buildTmpRepo(spec, dir) {
  const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  const writeFile = (rel, content) => {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  };
  const init = git(['init', '-q']);
  if (init.status !== 0) throw new Error(`git init 失败: ${init.stderr}`);
  git(['config', 'user.email', 'eval@example.com']);
  git(['config', 'user.name', 'eval']);
  const shas = [];
  (spec.commits || []).forEach((commit, idx) => {
    for (const [rel, content] of Object.entries(commit.files || {})) writeFile(rel, content);
    git(['add', '-A']);
    const c = git(['commit', '-q', '-m', `c${idx + 1}`]);
    if (c.status !== 0) throw new Error(`git commit 失败: ${c.stderr}`);
    shas.push(git(['rev-parse', 'HEAD']).stdout.trim());
  });
  // 未提交改动（已跟踪文件的工作树修改）
  for (const [rel, content] of Object.entries(spec.working_tree || {})) writeFile(rel, content);
  // 未跟踪文件（从未 git add）
  for (const rel of spec.untracked || []) writeFile(rel, '// untracked\n');
  return shas;
}

/** 在指定 cwd 里跑 review_coverage.mjs（10 的仓内断言用）。 */
function runCoverageCliIn(cwd, args) {
  const r = spawnSync(process.execPath, [COVERAGE_CLI, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status === null ? -1 : r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

function main() {
  console.log('run_evals: cap-code-review');
  const files = readdirSync(EVALS).filter((f) => f.endsWith('.json')).sort();
  if (files.length < 4) fail(`期望 >=4 个 eval fixture，实际 ${files.length}`);

  const seen = new Set();
  const byName = {};
  for (const f of files) {
    const doc = readJson(f);
    structural(doc, f);
    seen.add(doc.category);
    byName[f] = doc;
  }

  // 01 normal: 埋 3 缺陷（含删测试）→ 检出 3 blocker、漏报 0
  const d1 = byName['01-normal-planted-defects.json'];
  if (d1) {
    const s = runDetect(d1.expect.detect_from, d1.expect.expected_detected, d1.expect.expected_blockers, d1.expect.must_detect_rules);
    ok(`01 planted-defects: detected=${s.detected}/3 blockers=${s.blockers} missed=${s.missed} rules=[${s.rule_ids.join(',')}]`);
  }
  // 02 boundary: 干净 diff → 0 缺陷、0 误报
  const d2 = byName['02-boundary-clean-diff.json'];
  if (d2) {
    const s = runDetect(d2.expect.detect_from, d2.expect.expected_detected, d2.expect.expected_blockers);
    ok(`02 clean-diff: detected=${s.detected} false-positives=${s.detected}`);
  }
  // 05 regression: reviewer==author → 红标 block
  const d5 = byName['05-regression-reviewer-equals-author.json'];
  if (d5) {
    const meta = evaluateReviewMeta(d5.input);
    if (meta.block !== true) fail('05: reviewer==author 未标 block');
    if (meta.severity !== 'blocker') fail('05: reviewer==author severity 应为 blocker');
    ok(`05 reviewer==author: block=${meta.block} severity=${meta.severity} (${meta.note})`);
  }

  // 07 boundary: 全覆盖账本 → exit 0 且 coverage_rate 正确（覆盖率硬门正向基线）
  const d7 = byName['07-boundary-coverage-full.json'];
  if (d7) {
    const r = runCoverageCli(['--ledger', join(ROOT, d7.input.ledger), '--files', ...d7.input.files]);
    if (r.code !== 0) fail(`07 coverage-full 应 exit 0，实际 ${r.code}\n${r.out}`);
    const rate = parseRate(r.out);
    if (Number.isNaN(rate) || Math.abs(rate - d7.expect.expected_coverage_rate) > 0.001) {
      fail(`07 coverage_rate=${rate} != expected ${d7.expect.expected_coverage_rate}`);
    }
    ok(`07 coverage-full: exit=${r.code} coverage_rate=${rate} (expect 0)`);
  }

  // 06 regression: 漏审文件（分母有文件未记账）→ exit≠0 且列出未记账文件
  const d6 = byName['06-regression-coverage-missed.json'];
  if (d6) {
    const r = runCoverageCli(['--ledger', join(ROOT, d6.input.ledger), '--files', ...d6.input.files]);
    if (r.code === 0) fail('06 coverage-missed 应 exit≠0（硬门未生效）');
    for (const u of d6.expect.expected_unaccounted) {
      if (!r.out.includes(u)) fail(`06 未列出未记账文件 ${u}\n${r.out}`);
    }
    ok(`06 coverage-missed: exit=${r.code} (expect ≠0) 列出未记账 [${d6.expect.expected_unaccounted.join(',')}]`);
  }

  // 08 boundary: skipped 理由命中平凡词表（n/a/later/skip）→ 视同未记账 exit≠0（防“假通过”）
  const d8 = byName['08-boundary-coverage-trivial-reason.json'];
  if (d8) {
    const r = runCoverageCli(['--ledger', join(ROOT, d8.input.ledger), '--files', ...d8.input.files]);
    if (r.code === 0) fail(`08 coverage-trivial-reason 应 exit≠0（平凡理由被误判为通过/假控制）\n${r.out}`);
    for (const u of d8.expect.expected_unaccounted) {
      if (!r.out.includes(u)) fail(`08 未列出未记账文件 ${u}\n${r.out}`);
    }
    ok(`08 coverage-trivial-reason: exit=${r.code} (expect ≠0) 列出未记账 [${d8.expect.expected_unaccounted.join(',')}]`);
  }

  // 09 boundary: 分母构造可审计 —— 被移出分母的文件必须带 reason+source 声明；仍在分母内的排除项换终态 excluded
  const d9 = byName['09-boundary-coverage-excluded.json'];
  if (d9) {
    const baseArgs = ['--ledger', join(ROOT, d9.input.ledger), '--files', ...d9.input.files];
    const auditArgs = [...baseArgs, '--changed-universe', join(ROOT, d9.input.changed_universe)];
    const r = runCoverageCli(auditArgs);
    if (r.code !== 0) fail(`09 coverage-excluded 应 exit 0，实际 ${r.code}\n${r.out}`);
    const rate = parseRate(r.out);
    if (Number.isNaN(rate) || Math.abs(rate - d9.expect.expected_coverage_rate) > 0.001) {
      fail(`09 coverage_rate=${rate} != expected ${d9.expect.expected_coverage_rate}（排除项不得被从分母里抹掉）`);
    }
    if (!r.out.includes(`total=${d9.expect.expected_total}`)) {
      fail(`09 分母应为 ${d9.expect.expected_total}（含 excluded 项），实际输出未见 total=${d9.expect.expected_total}\n${r.out}`);
    }
    for (const e of d9.expect.expected_excluded) {
      if (!r.out.includes(`[excluded]  ${e}`)) fail(`09 未按 excluded 记账 ${e}\n${r.out}`);
    }
    for (const e of d9.expect.expected_denominator_exclusion) {
      if (!r.out.includes(`[not-in-denominator]  ${e}`)) fail(`09 未列出被移出分母的文件及其依据 ${e}\n${r.out}`);
    }
    ok(`09 denominator-auditable: exit=${r.code} coverage_rate=${rate} total=${d9.expect.expected_total} changed=${d9.expect.expected_changed_total}（1 项带依据移出分母）`);
  }

  // 负向对照：证明覆盖率门非恒过——删/弱化记账后必须失败。
  // 以 07 的全覆盖账本为基线（上面已证其 exit 0），做两种破坏后必须 exit≠0。
  if (d7) {
    const good = JSON.parse(readFileSync(join(ROOT, d7.input.ledger), 'utf8'));
    const tmp = mkdtempSync(join(tmpdir(), 'cov-eval-'));
    try {
      // 对照 A：删除一条 reviewed 记账（模拟“记账被删”）
      const dropReviewed = { ...good, reviewed: (good.reviewed || []).slice(1) };
      const pathA = join(tmp, 'drop-reviewed.json');
      writeFileSync(pathA, JSON.stringify(dropReviewed));
      const rA = runCoverageCli(['--ledger', pathA, '--files', ...d7.input.files]);
      if (rA.code === 0) fail('负向对照A 失败：删掉一条 reviewed 记账后仍 exit 0（门恒过）');
      else ok(`负向对照A 删记账: exit=${rA.code}（应≠0，门非恒过）`);

      // 对照 B：把 skipped 理由清空（模拟“弱化”，skipped 缺理由视同未记账）
      const blankReason = { ...good, skipped: (good.skipped || []).map((s) => ({ ...s, reason: '' })) };
      const pathB = join(tmp, 'blank-reason.json');
      writeFileSync(pathB, JSON.stringify(blankReason));
      const rB = runCoverageCli(['--ledger', pathB, '--files', ...d7.input.files]);
      if (rB.code === 0) fail('负向对照B 失败：清空 skipped 理由后仍 exit 0（门恒过）');
      else ok(`负向对照B 清空理由: exit=${rB.code}（应≠0，门非恒过）`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  // 负向对照C：删掉 excluded 记账 → 该文件退回未记账，必须 exit≠0（排除不是免记账）。
  // 负向对照D：删掉分母排除声明 → 该文件「静默离开分母」，必须 exit≠0（未进分母 ≠ 不存在）。
  if (d9) {
    const goodEx = JSON.parse(readFileSync(join(ROOT, d9.input.ledger), 'utf8'));
    const tmp = mkdtempSync(join(tmpdir(), 'cov-eval-ex-'));
    try {
      const dropExcluded = { ...goodEx, excluded: [] };
      const pathC = join(tmp, 'drop-excluded.json');
      writeFileSync(pathC, JSON.stringify(dropExcluded));
      const rC = runCoverageCli(['--ledger', pathC, '--files', ...d9.input.files]);
      if (rC.code === 0) fail('负向对照C 失败：删掉 excluded 记账后仍 exit 0（排除项被静默丢弃也判过）');
      else if (!rC.out.includes(d9.expect.expected_excluded[0])) fail(`负向对照C 未列出 ${d9.expect.expected_excluded[0]}\n${rC.out}`);
      else ok(`负向对照C 删 excluded 记账: exit=${rC.code}（应≠0，排除项不记账即阻断）`);

      // D1：整段删除分母排除声明
      const noDecl = { ...goodEx, denominator_exclusions: [] };
      const pathD = join(tmp, 'no-denominator-decl.json');
      writeFileSync(pathD, JSON.stringify(noDecl));
      const rD = runCoverageCli(['--ledger', pathD, '--files', ...d9.input.files, '--changed-universe', join(ROOT, d9.input.changed_universe)]);
      if (rD.code === 0) fail('负向对照D 失败：删掉分母排除声明后仍 exit 0（文件静默离开分母却判过 → 覆盖率虚高）');
      else if (!rD.out.includes('[UNDECLARED]')) fail(`负向对照D 未输出 [UNDECLARED]\n${rD.out}`);
      else ok(`负向对照D 删分母排除声明: exit=${rD.code}（应≠0，未进分母须有依据）`);

      // D2：声明还在但缺 source（出处）→ 仍不可审计
      const noSource = { ...goodEx, denominator_exclusions: (goodEx.denominator_exclusions || []).map((e) => ({ ...e, source: '' })) };
      const pathE = join(tmp, 'decl-no-source.json');
      writeFileSync(pathE, JSON.stringify(noSource));
      const rE = runCoverageCli(['--ledger', pathE, '--files', ...d9.input.files, '--changed-universe', join(ROOT, d9.input.changed_universe)]);
      if (rE.code === 0) fail('负向对照E 失败：分母排除声明缺 source 后仍 exit 0（依据不可核却判过）');
      else ok(`负向对照E 声明缺出处: exit=${rE.code}（应≠0，依据须可核）`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }

  // 10 regression: 工作树变更进分母（M-1 假绿回归）。临时 git 仓内构造
  //   「HEAD 之后只有未提交改动 + 未跟踪文件」= 靶心场景；旧行为下分母 0 → 100% PASS。
  const d10 = byName['10-regression-working-tree-universe.json'];
  if (d10) {
    const tmp = mkdtempSync(join(tmpdir(), 'cov-eval-wt-'));
    // 账本必须放在仓**外**：写在仓内会自己变成未跟踪文件，污染被测的分母。
    const ledgerDir = mkdtempSync(join(tmpdir(), 'cov-eval-wt-ledger-'));
    try {
      const shas = buildTmpRepo(d10.input, tmp);
      const full = { reviewed: Object.keys(d10.input.working_tree || {}).concat(d10.input.untracked || []) };
      const fullPath = join(ledgerDir, 'ledger-full.json');
      writeFileSync(fullPath, JSON.stringify(full));

      // ① 全记账 → 分母必须是工作树那 2 个文件（不是 0），且 exit 0
      const rFull = runCoverageCliIn(tmp, ['--from', 'HEAD', '--ledger', fullPath]);
      const expFull = d10.expect.case_full;
      if (rFull.code !== expFull.exit) fail(`10 case_full 应 exit ${expFull.exit}，实际 ${rFull.code}\n${rFull.out}`);
      if (!rFull.out.includes(`total=${expFull.total}`)) {
        fail(`10 case_full 分母应为 ${expFull.total}（工作树改动必须进分母；0 即假绿回归），实际未见 total=${expFull.total}\n${rFull.out}`);
      }
      const rateFull = parseRate(rFull.out);
      if (Number.isNaN(rateFull) || Math.abs(rateFull - expFull.coverage_rate) > 0.001) {
        fail(`10 case_full coverage_rate=${rateFull} != expected ${expFull.coverage_rate}`);
      }
      ok(`10 case_full: exit=${rFull.code} total=${expFull.total} coverage_rate=${rateFull}（--from HEAD 分母不再为 0）`);

      // ② 负向对照：只审一个文件 → 必须 exit≠0 且列出漏审文件（证明门非恒过）
      const subsetPath = join(ledgerDir, 'ledger-subset.json');
      writeFileSync(subsetPath, JSON.stringify({ reviewed: [Object.keys(d10.input.working_tree)[0]] }));
      const rSub = runCoverageCliIn(tmp, ['--from', 'HEAD', '--ledger', subsetPath]);
      if (rSub.code === 0) fail(`10 case_subset 失败：只审子集仍 exit 0（假绿未消除）\n${rSub.out}`);
      for (const u of d10.expect.case_subset.unaccounted) {
        if (!rSub.out.includes(u)) fail(`10 case_subset 未列出漏审文件 ${u}\n${rSub.out}`);
      }
      ok(`10 case_subset: exit=${rSub.code} (expect ≠0) 列出漏审 [${d10.expect.case_subset.unaccounted.join(',')}]`);

      // ③ 历史两点对比（--to 指向历史提交 c2）→ 不得混入当前工作树
      const hist = d10.expect.case_historical;
      const rHist = runCoverageCliIn(tmp, ['--from', shas[0], '--to', shas[1], '--files', 'src/a.js']);
      if (!rHist.out.includes(`total=${hist.total}`)) {
        fail(`10 case_historical 分母应为 ${hist.total}（只含该区间提交改动），实际未见 total=${hist.total}\n${rHist.out}`);
      }
      for (const f of hist.must_exclude) {
        if (new RegExp(`^\\s+\\[(reviewed|MISSING|excluded|skipped)\\s*\\]\\s+${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm').test(rHist.out)) {
          fail(`10 case_historical 把工作树文件 ${f} 混进了历史对比（历史归因被污染）\n${rHist.out}`);
        }
      }
      ok(`10 case_historical: total=${hist.total} 未混入工作树 [${hist.must_exclude.join(',')}]`);

      // ④ 给了变更全集时，账本引用全集外文件 → 升级为失败（extraneous 不再只是 WARN）
      const ghostPath = join(ledgerDir, 'ledger-ghost.json');
      writeFileSync(ghostPath, JSON.stringify({ reviewed: [...full.reviewed, d10.expect.case_extraneous_fatal.ghost] }));
      const rGhost = runCoverageCliIn(tmp, ['--from', 'HEAD', '--ledger', ghostPath]);
      if (rGhost.code === 0) fail(`10 case_extraneous_fatal 失败：给了变更全集却把全集外账本条目当 WARN 放过\n${rGhost.out}`);
      else if (!rGhost.out.includes(d10.expect.case_extraneous_fatal.ghost)) fail(`10 未列出 extraneous 文件\n${rGhost.out}`);
      else ok(`10 case_extraneous_fatal: exit=${rGhost.code} (expect ≠0) 全集外账本条目判失败`);

      // ⑤ 只用 --files 手写分母时，extraneous 仍只 WARN（不破坏既有合法用法）
      const rFilesOnly = runCoverageCliIn(tmp, ['--files', ...full.reviewed, '--ledger', ghostPath]);
      if (rFilesOnly.code !== d10.expect.case_extraneous_files_only.exit) {
        fail(`10 case_extraneous_files_only 应 exit ${d10.expect.case_extraneous_files_only.exit}（手写分母场景 extraneous 不该致败），实际 ${rFilesOnly.code}\n${rFilesOnly.out}`);
      } else ok(`10 case_extraneous_files_only: exit=${rFilesOnly.code} 手写分母 extraneous 仍只 WARN`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
      rmSync(ledgerDir, { recursive: true, force: true });
    }
  }

  // 11 regression: 空变更全集（给了来源但 0 文件）不得把 extraneous 退回 WARN（m-1）。
  //   旧行为：collectChangedUniverse 空集返回 null → Boolean(null)=false → 幽灵账本静默 PASS 0/0。
  //   新行为：来源已给即返回 [] → 分母审计与 [EXTRANEOUS] 升级照常生效；空分母+空账本仍合法 PASS。
  const d11 = byName['11-regression-empty-universe-ghost-ledger.json'];
  if (d11) {
    const tmp = mkdtempSync(join(tmpdir(), 'cov-eval-empty-'));
    const ledgerDir = mkdtempSync(join(tmpdir(), 'cov-eval-empty-ledger-'));
    try {
      buildTmpRepo(d11.input, tmp);

      // ① 干净树 + --from HEAD + 幽灵账本 → 必须 exit≠0 且输出 [EXTRANEOUS]
      const ghostPath = join(ledgerDir, 'ledger-ghost.json');
      writeFileSync(ghostPath, JSON.stringify({ reviewed: [d11.expect.case_ghost.ghost] }));
      const rGhost = runCoverageCliIn(tmp, ['--from', 'HEAD', '--ledger', ghostPath]);
      if (rGhost.code !== d11.expect.case_ghost.exit) {
        fail(`11 case_ghost 应 exit ${d11.expect.case_ghost.exit}（空变更全集仍须审计账本），实际 ${rGhost.code}\n${rGhost.out}`);
      } else if (!rGhost.out.includes(d11.expect.case_ghost.must_include) || !rGhost.out.includes(d11.expect.case_ghost.ghost)) {
        fail(`11 case_ghost 未输出 [EXTRANEOUS] ${d11.expect.case_ghost.ghost}\n${rGhost.out}`);
      } else ok(`11 case_ghost: exit=${rGhost.code} (expect ≠0) 空变更全集下幽灵账本判失败`);

      // ② 不得矫枉过正：空分母 + 空账本仍是合法的 vacuous 全覆盖 → exit 0、total=0
      const emptyPath = join(ledgerDir, 'ledger-empty.json');
      writeFileSync(emptyPath, JSON.stringify({}));
      const rEmpty = runCoverageCliIn(tmp, ['--from', 'HEAD', '--ledger', emptyPath]);
      if (rEmpty.code !== d11.expect.case_empty.exit) {
        fail(`11 case_empty 应 exit ${d11.expect.case_empty.exit}（空分母是合法输入），实际 ${rEmpty.code}\n${rEmpty.out}`);
      } else if (!rEmpty.out.includes(`total=${d11.expect.case_empty.total}`)) {
        fail(`11 case_empty 分母应为 ${d11.expect.case_empty.total}\n${rEmpty.out}`);
      } else if (parseRate(rEmpty.out) !== d11.expect.case_empty.coverage_rate) {
        // m-3：fixture 声明了 coverage_rate:1 却从未断言（红侧有断言、绿侧只有 total）。
        // 空分母下 rate 被改成 0 时，exit 与 total 都不变 → 旧断言集全绿放过该变异。
        fail(`11 case_empty coverage_rate 应为 ${d11.expect.case_empty.coverage_rate}（空分母 = vacuous 100%），实际 ${parseRate(rEmpty.out)}\n${rEmpty.out}`);
      } else ok(`11 case_empty: exit=${rEmpty.code} total=${d11.expect.case_empty.total} coverage_rate=${parseRate(rEmpty.out)} 空分母仍合法 PASS`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
      rmSync(ledgerDir, { recursive: true, force: true });
    }
  }

  // 12 regression: `NOTE:` 提示行为锁（story-108 复核 N-1 / N-3 / N-4）。
  //   **必须在自建临时 git 仓里跑**：真实仓本身带着未提交改动，「干净树不含 NOTE」在真实仓上必红。
  const d12 = byName['12-regression-coverage-note.json'];
  if (d12) {
    const tmpDirty = mkdtempSync(join(tmpdir(), 'cov-eval-note-dirty-'));
    const tmpClean = mkdtempSync(join(tmpdir(), 'cov-eval-note-clean-'));
    const tmpNoGit = mkdtempSync(join(tmpdir(), 'cov-eval-note-nogit-'));
    const ledgerDir = mkdtempSync(join(tmpdir(), 'cov-eval-note-ledger-'));
    try {
      buildTmpRepo(d12.input.dirty, tmpDirty);
      buildTmpRepo(d12.input.clean, tmpClean);
      // 账本放仓外：写在仓内会自己变成未跟踪文件，污染被测的「工作树 N 项」。
      const ledgerPath = join(ledgerDir, 'ledger.json');
      writeFileSync(ledgerPath, JSON.stringify({ reviewed: ['src/a.js'] }));
      const filesArgs = ['--files', 'src/a.js', '--ledger', ledgerPath];
      const hand = d12.expect.case_handwritten;

      // ① 脏树 + --files → 含 NOTE（手写分母文案 + N = 变更路径数），且 exit 与干净树一致
      const rDirty = runCoverageCliIn(tmpDirty, filesArgs);
      const rClean = runCoverageCliIn(tmpClean, filesArgs);
      if (rDirty.code !== hand.exit) {
        fail(`12 case_handwritten(dirty) 应 exit ${hand.exit}，实际 ${rDirty.code}\n${rDirty.out}`);
      } else if (rClean.code !== hand.exit) {
        fail(`12 case_handwritten(clean) 应 exit ${hand.exit}，实际 ${rClean.code}\n${rClean.out}`);
      } else if (rDirty.code !== rClean.code) {
        fail(`12 NOTE 改变了退出码：脏树 exit=${rDirty.code} vs 干净树 exit=${rClean.code}（NOTE 不得参与判定）`);
      } else if (!rDirty.out.includes('NOTE:')) {
        fail(`12 case_handwritten 脏树未输出 NOTE:（手写分母提示回归）\n${rDirty.out}`);
      } else {
        const missing = hand.note_must_include.filter((s) => !rDirty.out.includes(s));
        if (missing.length) fail(`12 case_handwritten NOTE 文案缺 [${missing.join(' | ')}]\n${rDirty.out}`);
        else if (rDirty.out.includes(hand.note_must_not_include)) {
          // N-4：手写全集其实完整时文案不得断言假事实（--changed-universe 下 N 项可能已全在分母内）。
          fail(`12 case_handwritten NOTE 断言了假事实「${hand.note_must_not_include}」（分母可能已覆盖全部 N 项）\n${rDirty.out}`);
        } else ok(`12 case_handwritten(dirty): exit=${rDirty.code} 含 NOTE + N=${hand.working_tree_n}，未断言假事实`);
      }

      // ② 干净树 + 同样参数 → 不含 NOTE
      if (rClean.out.includes('NOTE:')) fail(`12 case_handwritten(clean) 干净树不该输出 NOTE\n${rClean.out}`);
      else ok(`12 case_handwritten(clean): exit=${rClean.code} 无 NOTE（与脏树退出码一致）`);

      // ③ 历史区间对比：脏树 → 含 historical 文案；干净树 → 不含
      const hist = d12.expect.case_historical;
      const histArgs = ['--from', 'HEAD~1', '--to', 'HEAD', '--files', 'src/a.js', '--ledger', ledgerPath];
      const rHistDirty = runCoverageCliIn(tmpDirty, histArgs);
      const rHistClean = runCoverageCliIn(tmpClean, histArgs);
      if (rHistDirty.code !== hist.exit) {
        fail(`12 case_historical(dirty) 应 exit ${hist.exit}，实际 ${rHistDirty.code}\n${rHistDirty.out}`);
      } else {
        const missing = hist.note_must_include.filter((s) => !rHistDirty.out.includes(s));
        if (missing.length) fail(`12 case_historical 脏树 NOTE 文案缺 [${missing.join(' | ')}]\n${rHistDirty.out}`);
        else ok(`12 case_historical(dirty): exit=${rHistDirty.code} 含 historical NOTE`);
      }
      if (rHistClean.out.includes('NOTE:')) fail(`12 case_historical(clean) 干净树不该输出 NOTE\n${rHistClean.out}`);
      else ok(`12 case_historical(clean): exit=${rHistClean.code} 无 NOTE`);

      // ④ --quiet 不抑制 NOTE（§7.1 明示：机读消费方须知）
      const rQuiet = runCoverageCliIn(tmpDirty, ['--quiet', ...filesArgs]);
      if (!rQuiet.out.includes('NOTE:')) fail(`12 --quiet 抑制了 NOTE（§7.1 声明 quiet 不影响 NOTE）\n${rQuiet.out}`);
      else ok(`12 --quiet: exit=${rQuiet.code} NOTE 未被抑制`);

      // ⑤ 非 git 目录：不崩、无 NOTE、exit 正常，且输出 WARN note-unavailable（N-3：故障与「干净」可区分）
      const noGit = d12.expect.case_nogit;
      const ngLedger = join(ledgerDir, 'ledger-nogit.json');
      writeFileSync(ngLedger, JSON.stringify({ reviewed: ['a.txt'] }));
      const ngArgs = ['--files', 'a.txt', '--ledger', ngLedger];
      const rNoGit = runCoverageCliIn(tmpNoGit, ngArgs);
      if (rNoGit.code !== noGit.exit) {
        fail(`12 case_nogit 非 git 目录应 exit ${noGit.exit}（不得因提示而崩），实际 ${rNoGit.code}\n${rNoGit.out}`);
      } else if (rNoGit.out.includes('NOTE:')) {
        fail(`12 case_nogit 非 git 目录不该输出 NOTE\n${rNoGit.out}`);
      } else if (!rNoGit.out.includes(noGit.warn_must_include)) {
        fail(`12 case_nogit 未输出「${noGit.warn_must_include}」（git 故障与「工作树干净」在输出上不可区分）\n${rNoGit.out}`);
      } else ok(`12 case_nogit: exit=${rNoGit.code} 无 NOTE + 输出 WARN note-unavailable（不崩）`);

      // ⑥ --quiet 抑制 WARN（诊断噪声），仍无 NOTE
      const rNoGitQuiet = runCoverageCliIn(tmpNoGit, ['--quiet', ...ngArgs]);
      if (rNoGitQuiet.code !== noGit.exit) {
        fail(`12 case_nogit(--quiet) 应 exit ${noGit.exit}，实际 ${rNoGitQuiet.code}\n${rNoGitQuiet.out}`);
      } else if (rNoGitQuiet.out.includes('WARN note-unavailable')) {
        fail(`12 --quiet 未抑制 WARN note-unavailable（诊断噪声应被 quiet 抑制）\n${rNoGitQuiet.out}`);
      } else ok(`12 case_nogit(--quiet): exit=${rNoGitQuiet.code} WARN 已抑制`);

      // ⑦ 进程内断言（M-2）：第一个 catch（shouldIncludeWorkingTree 抛错）从 CLI 不可达
      //    （collectDenominator 会先 die 2），此前只有手工进程内调用证明，改回静默也全绿。
      //    这里直接注入「会抛错」的 opts（--from 不存在的 ref + --to HEAD → merge-base 抛错），
      //    断言不抛、返回一行 WARN note-unavailable；quiet 时返回 [] 且仍不抛。
      const inproc = d12.expect.case_inprocess;
      const prevCwd = process.cwd();
      const badOpts = {
        from: inproc.from, to: 'HEAD', toProvided: true, mergeBase: true, sourceProvided: true,
      };
      let notesThrew = null;
      let notesOut = null;
      let notesQuiet = null;
      try {
        process.chdir(tmpDirty); // 真实 git 仓内跑，保证 merge-base 真的会被调用
        try { notesOut = coverageNotes(badOpts); } catch (err) { notesThrew = err; }
        try { notesQuiet = coverageNotes({ ...badOpts, quiet: true }); } catch (err) { notesThrew = err; }
      } finally {
        process.chdir(prevCwd);
      }
      if (notesThrew) {
        fail(`12 case_inprocess coverageNotes 抛错（提示层不得让脚本崩）：${notesThrew && notesThrew.message}`);
      } else if (!Array.isArray(notesOut) || notesOut.length !== 1) {
        fail(`12 case_inprocess 应返回恰好 1 行 WARN（shouldIncludeWorkingTree 抛错分支），实际 ${JSON.stringify(notesOut)}`);
      } else if (!notesOut[0].includes(inproc.warn_must_include)) {
        fail(`12 case_inprocess 未输出「${inproc.warn_must_include}」：${notesOut[0]}`);
      } else if (!notesOut[0].includes(inproc.warn_must_include_reason)) {
        fail(`12 case_inprocess WARN 未说明是哪一类判定失败（应含「${inproc.warn_must_include_reason}」）：${notesOut[0]}`);
      } else if (!Array.isArray(notesQuiet) || notesQuiet.length !== 0) {
        fail(`12 case_inprocess(--quiet) 应返回 []（诊断噪声被抑制）且不抛，实际 ${JSON.stringify(notesQuiet)}`);
      } else {
        ok(`12 case_inprocess: 第一个 catch 不抛且返回 1 行 WARN（quiet 下 []）`);
      }
    } finally {
      for (const d of [tmpDirty, tmpClean, tmpNoGit, ledgerDir]) rmSync(d, { recursive: true, force: true });
    }
  }

  // 13 regression: coverage_rate 精度语义（story-108 复核 N-5）。
  //   机读行只有 toFixed(4)：0.99999 与 1 都渲染成 "1.0000"，容差断言也放过它。
  //   本票**不改输出契约**（机读行格式是稳定性约定，仓内无解析方；变粗会破 07/09/10 容差），
  //   改在**导出值**上以 === 严格断言 + 锁人类可读行。
  const d13 = byName['13-regression-coverage-rate-precision.json'];
  if (d13) {
    const tmpRate = mkdtempSync(join(tmpdir(), 'cov-eval-rate-'));
    const rateLedgerDir = mkdtempSync(join(tmpdir(), 'cov-eval-rate-ledger-'));
    try {
      const e = d13.expect.case_empty;
      const rEmpty = evaluateCoverage(d13.input.denominator_empty, d13.input.ledger_empty, {});
      if (rEmpty.coverageRate !== e.coverage_rate) {
        fail(`13 case_empty coverageRate 必须严格 === ${e.coverage_rate}（空分母 vacuous 100%），实际 ${rEmpty.coverageRate}`
          + '（近似 1 的取值如 0.99999 在 toFixed(4) 下渲染成 1.0000，输出层不可分辨）');
      } else if (rEmpty.total !== e.total || rEmpty.reviewedCount !== e.reviewed) {
        fail(`13 case_empty 应为 total=${e.total} reviewed=${e.reviewed}，实际 total=${rEmpty.total} reviewed=${rEmpty.reviewedCount}`);
      } else ok(`13 case_empty: coverageRate === ${e.coverage_rate} 严格成立（total=${e.total} reviewed=${e.reviewed}）`);

      const ratio = d13.input.ratio;
      const rRatio = evaluateCoverage(d13.input.denominator_3, d13.input.ledger_2, {});
      const expectRatio = ratio.numerator / ratio.denominator;
      if (rRatio.coverageRate !== expectRatio) {
        fail(`13 case_ratio coverageRate 必须严格 === ${expectRatio}（${ratio.numerator}/${ratio.denominator}），实际 ${rRatio.coverageRate}`);
      } else if (rRatio.total !== d13.expect.case_ratio.total || rRatio.reviewedCount !== d13.expect.case_ratio.reviewed) {
        fail(`13 case_ratio 应为 total=${d13.expect.case_ratio.total} reviewed=${d13.expect.case_ratio.reviewed}，实际 total=${rRatio.total} reviewed=${rRatio.reviewedCount}`);
      } else ok(`13 case_ratio: coverageRate === ${expectRatio} 严格成立`);

      // 人类可读行（不受 4 位小数限制）在空分母下必须可手工验算
      buildTmpRepo(d13.input.clean_repo, tmpRate);
      const emptyLedger = join(rateLedgerDir, 'ledger-empty.json');
      writeFileSync(emptyLedger, JSON.stringify({}));
      const rHuman = runCoverageCliIn(tmpRate, ['--files', '--ledger', emptyLedger]);
      if (rHuman.code !== e.exit) fail(`13 case_empty CLI 应 exit ${e.exit}，实际 ${rHuman.code}\n${rHuman.out}`);
      else if (!rHuman.out.includes(e.human_line)) fail(`13 人类可读行缺「${e.human_line}」\n${rHuman.out}`);
      else ok(`13 case_empty CLI: exit=${rHuman.code} 人类可读行含「${e.human_line}」`);

      // N-2：导出值 ↔ 打印值**绑定**断言。今天 printReport 解构同一个 result，无第二计算路径
      // （已核，不是自欺）；但若将来给 printReport 加局部重算 / 偏移，精度断言与人类可读行都不动，
      // eval-13 察觉不到。这里用**非平凡分母**（2/3 → 0.6667）做对照：CLI 打印的
      // `coverage_rate=` 必须**逐字符等于** evaluateCoverage(...).coverageRate.toFixed(4)。
      const bind = d13.expect.case_binding;
      const bindLedger = join(rateLedgerDir, 'ledger-binding.json');
      writeFileSync(bindLedger, JSON.stringify(d13.input.ledger_2));
      const rBind = runCoverageCliIn(tmpRate, ['--files', ...d13.input.denominator_3, '--ledger', bindLedger]);
      const printedRate = (rBind.out.match(/coverage_rate=([0-9.]+)/) || [])[1];
      const exportedRate = rRatio.coverageRate.toFixed(bind.digits);
      if (printedRate === undefined) {
        fail(`13 case_binding CLI 未打印 coverage_rate=\n${rBind.out}`);
      } else if (printedRate !== exportedRate) {
        fail(`13 case_binding 打印值 ${printedRate} ≠ 导出值 evaluateCoverage().coverageRate.toFixed(4)=${exportedRate}`
          + '（printReport 单独重算/偏移，导出值未同步——导出值↔打印值绑定断裂）');
      } else if (rBind.code !== bind.exit) {
        fail(`13 case_binding 应 exit ${bind.exit}（c.txt 未记账），实际 ${rBind.code}\n${rBind.out}`);
      } else ok(`13 case_binding: CLI 打印 coverage_rate=${printedRate} === 导出值 toFixed(4)（绑定成立）`);
    } finally {
      rmSync(tmpRate, { recursive: true, force: true });
      rmSync(rateLedgerDir, { recursive: true, force: true });
    }
  }

  for (const c of REQUIRED_CATEGORIES) if (!seen.has(c)) fail(`缺少类别覆盖: ${c}`);

  console.log(`RESULT: ${failures === 0 ? 'ALL EVALS PASS' : failures + ' FAILURE(S)'} (exit ${failures === 0 ? 0 : 1})`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
