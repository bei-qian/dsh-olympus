#!/usr/bin/env node
/**
 * check_bundled_refs.mjs — 防静默腐化：被引用的捆绑参照文件/脚本存在性门（零依赖）。
 *
 * 失败模式：playbook 让 agent「去读 reference/<…>.md / 去跑 scripts/<…>.mjs」，但重构时
 * 把被引用的文件改名/删掉了——指令仍指向一个不存在的文件，agent 静默失去指引或命令报
 * 「找不到」。这类腐化不会让任何其它门变红，只能靠显式存在性断言拦住。
 *
 * 保护范围（窄口径、零假阳性）：
 *   - 扫 `playbooks/<dir>/` 与 `capabilities/<dir>/` 下的「文档主体」：`SKILL.md` +
 *     `workflow.md` + `step-NN-*.md`（同一 skill 目录内这三类都参与 token 抽取；解析宇宙
 *     仍是全部 skill 目录）。
 *   - 只取反引号里的 token，且**跳过**所有含占位/通配/URL 的（空格 < > { } * … | ://）。
 *   - 只查三类真实文件引用：
 *       (a) 以 `reference/` 或 `references/` 开头的 .md（捆绑参照文档）；
 *           解析：先按本文档目录找，找不到再在任一 skill 目录下找（跨 skill 引用合法，
 *           如 olympus-test-strategy → cap-testing-strategy/references/test-design.md）。
 *       (b) 同目录兄弟文档名：`workflow.md` 与 `step-\d{2}-[a-z0-9-]+\.md`（按同目录优先
 *           解析，找不到再按跨 skill 找）——workflow 把步骤表拆成 step 文件后，SKILL.md
 *           指向 `workflow.md`、workflow 指向 `step-01-*.md`，这两跳都必须有盘上落点。
 *       (c) 含 '/' 且以 .mjs 结尾（脚本引用，如 scripts/squad_validate.mjs、
 *           cap-task-coordination/scripts/check_dag.mjs）；解析：repo 根 /scripts /
 *           /capabilities /playbooks 之一存在即可。
 *   - R3 双向断言（workflow ↔ step 文件互为真相）：对每个含 `workflow.md` 的 skill 目录——
 *       ① workflow.md 步骤表点名的每个 `step-NN-*.md` 必须在盘上存在；
 *       ② 盘上每个 `step-NN-*.md` 必须被 workflow.md 点名。
 *     只满足一侧就是静默腐化：①漏 = agent 被指向不存在的步骤；②漏 = 步骤文件写好却永不
 *     被路由到（死文件，读者永远读不到）。任一不满足 → exit 1 并点名缺哪个 / 多哪个。
 *   故意**不**解析任意 Markdown 链接、不维护占位/排除表（照 check_gate_cmd.mjs 09a 的边界）。
 *
 * `--self-test`：在 os.tmpdir() 造 fixture，断言绿（step 文件与表一致）/ 红（删掉被点名的
 * step、多出没被点名的 step、参照文档被删）双向都按预期判，跑完清理。exit 0 = 自测通过。
 *
 * Exit 0 = 全部被引用的捆绑文件存在且 workflow/step 双向一致；exit 1 = 有悬空引用或不一致。
 * CI 经 scripts/verify.mjs 覆盖（node scripts/verify.mjs 是唯一 CI 入口）。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const SELF_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const isDir = (p) => { try { return statSync(p).isDirectory() } catch { return false } };

// 反引号 token 中视为「占位/非真实路径」的字符——命中即跳过。
const PLACEHOLDER = /[ <>{}*…|]|:\/\//;
const STEP_DOC = /^step-\d{2}-[a-z0-9-]+\.md$/;
// 同一形态的无锚定版本，用于在 workflow.md 正文里全局找步骤文件名。
const STEP_DOC_ANY = /step-\d{2}-[a-z0-9-]+\.md/g;
const WORKFLOW_DOC = 'workflow.md';
// (a) 参照文档 + (b) 同目录兄弟文档（workflow / step-NN-*.md）。
const isRefDoc = (t) => /^(reference|references)\/.+\.md$/.test(t) || t === WORKFLOW_DOC || STEP_DOC.test(t);
const isScript = (t) => t.includes('/') && /\.mjs$/.test(t);

const tokensOf = (text) => [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1].trim());

/**
 * 对一个仓库根跑完整检查（fixture 自测复用同一份逻辑，保证自测覆盖的就是真实判据）。
 * @returns {{checked:number, dangling:string[], stepIssues:string[], skillDirCount:number, docCount:number, wfDirCount:number}}
 */
function check(root) {
  const SKILL_ROOTS = [join(root, 'playbooks'), join(root, 'capabilities')];

  // 所有 skill 目录（解析跨 skill 引用的宇宙）。
  const skillDirs = [];
  for (const r of SKILL_ROOTS) {
    if (!isDir(r)) continue;
    for (const name of readdirSync(r).sort()) {
      const d = join(r, name);
      if (isDir(d) && existsSync(join(d, 'SKILL.md'))) skillDirs.push(d);
    }
  }

  const dirName = (d) => d.slice(d.lastIndexOf('/') + 1);

  const resolveRef = (ownDir, token) =>
    existsSync(join(ownDir, token)) || skillDirs.some((d) => existsSync(join(d, token)));
  const resolveScript = (token) =>
    [root, join(root, 'scripts'), join(root, 'capabilities'), join(root, 'playbooks')]
      .some((base) => existsSync(join(base, token))) ||
    // 通用写法 `scripts/run_evals.mjs` 指「各能力模块的」脚本：任一 skill 目录下存在即非悬空。
    skillDirs.some((d) => existsSync(join(d, token)));

  const dangling = [];
  const stepIssues = [];
  let checked = 0;
  let docCount = 0;
  let wfDirCount = 0;

  for (const dir of skillDirs) {
    const name = dirName(dir);
    // 文档主体：SKILL.md 入口 + workflow.md + step-NN-*.md（同目录内全部参与 token 抽取）。
    const stepDocs = readdirSync(dir).filter((f) => STEP_DOC.test(f)).sort();
    const docs = ['SKILL.md', ...(existsSync(join(dir, WORKFLOW_DOC)) ? [WORKFLOW_DOC] : []), ...stepDocs];
    const seen = new Set();
    for (const doc of docs) {
      docCount++;
      for (const token of tokensOf(readFileSync(join(dir, doc), 'utf8'))) {
        if (!token || seen.has(token) || PLACEHOLDER.test(token)) continue;
        let ok = false;
        if (isRefDoc(token)) { ok = resolveRef(dir, token); checked++; }
        else if (isScript(token)) { ok = resolveScript(token); checked++; }
        else continue;
        seen.add(token);
        if (!ok) dangling.push(`${name}: ${token} (from ${doc})`);
      }
    }

    // R3 双向断言：workflow.md 步骤表 ↔ 盘上 step-NN-*.md。
    const wf = join(dir, WORKFLOW_DOC);
    if (existsSync(wf)) {
      wfDirCount++;
      const named = [...new Set(readFileSync(wf, 'utf8').match(STEP_DOC_ANY) || [])].sort();
      for (const n of named) {
        if (!stepDocs.includes(n)) {
          stepIssues.push(`${name}: workflow.md 点名 \`${n}\`，但盘上不存在该文件`);
        }
      }
      for (const f of stepDocs) {
        if (!named.includes(f)) {
          stepIssues.push(`${name}: 盘上有 \`${f}\`，但 workflow.md 从未点名它（步骤表漏挂）`);
        }
      }
    }
  }

  return { checked, dangling, stepIssues, skillDirCount: skillDirs.length, docCount, wfDirCount };
}

/** 打印结果并返回 exit code（0 = 全绿）。 */
function report(r, label = 'CHECK BUNDLED REFS') {
  const bad = r.dangling.length + r.stepIssues.length;
  if (bad) {
    console.error(`${label}: FAIL`);
    for (const d of r.dangling) console.error('  ✗ dangling reference: ' + d);
    for (const s of r.stepIssues) console.error('  ✗ workflow/step mismatch: ' + s);
    console.error(`  (${r.dangling.length} dangling of ${r.checked} checked, ${r.stepIssues.length} `
      + `workflow/step mismatch; bundled file/script referenced by a skill is missing or a step file `
      + `is not reachable from workflow.md)`);
    return 1;
  }
  console.log(`${label}: OK (${r.checked} bundled reference/script pointers across ${r.skillDirCount} `
    + `skill dirs all resolve; ${r.docCount} docs scanned, ${r.wfDirCount} workflow step tables consistent)`);
  return 0;
}

// ---------------------------------------------------------------- self-test
function selfTest() {
  const base = mkdtempSync(join(tmpdir(), 'check-bundled-refs-'));
  const mk = (rel, body) => {
    const p = join(base, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, body);
  };
  const rm = (rel) => rmSync(join(base, rel), { force: true });
  const fail = (msg) => { throw new Error(msg) };
  let cases = 0;
  const expect = (cond, msg) => { if (!cond) fail(msg); };

  try {
    mk('playbooks/skill-a/SKILL.md',
      '# A\n\n先读 `references/ref.md`，再按 `workflow.md` 逐步走。\n');
    mk('playbooks/skill-a/references/ref.md', '# ref\n');
    mk('playbooks/skill-a/workflow.md',
      '# 步骤表\n\n| # | 文件 |\n|---|---|\n| 1 | `step-01-alpha.md` |\n| 2 | `step-02-beta.md` |\n');
    mk('playbooks/skill-a/step-01-alpha.md', '# alpha\n\n见 `references/ref.md`。\n');
    mk('playbooks/skill-a/step-02-beta.md', '# beta\n');
    mk('capabilities/cap-b/SKILL.md', '# B\n\n跑 `scripts/noop.mjs`。\n');
    mk('capabilities/cap-b/scripts/noop.mjs', '// noop\n');

    // ① 绿：step 文件与 workflow 步骤表一致，参照文档与脚本都在盘上。
    let r = check(base);
    expect(r.dangling.length === 0, `GREEN 期望 0 悬空，实际 ${JSON.stringify(r.dangling)}`);
    expect(r.stepIssues.length === 0, `GREEN 期望 0 步骤不一致，实际 ${JSON.stringify(r.stepIssues)}`);
    expect(r.checked >= 4, `GREEN 期望至少 4 个指针，实际 ${r.checked}`);
    expect(r.wfDirCount === 1, `GREEN 期望 1 个 workflow 步骤表，实际 ${r.wfDirCount}`);
    cases++; console.log('SELF-TEST R3-①: GREEN ok');

    // ② 红：删掉一个被 workflow 点名的 step（① 侧：点名了却不在盘上）。
    rm('playbooks/skill-a/step-02-beta.md');
    r = check(base);
    expect(r.stepIssues.some((s) => s.includes('step-02-beta.md') && s.includes('不存在')),
      `RED-missing 期望点名 step-02-beta.md 缺失，实际 ${JSON.stringify(r.stepIssues)}`);
    cases++; console.log('SELF-TEST R3-②: RED ok');
    mk('playbooks/skill-a/step-02-beta.md', '# beta\n');

    // ③ 红：盘上多出一个没被 workflow 点名的 step（② 侧：文件写好却永不路由到）。
    mk('playbooks/skill-a/step-03-orphan.md', '# orphan\n');
    r = check(base);
    expect(r.stepIssues.some((s) => s.includes('step-03-orphan.md') && s.includes('从未点名')),
      `RED-orphan 期望点名 step-03-orphan.md 未被点名，实际 ${JSON.stringify(r.stepIssues)}`);
    cases++; console.log('SELF-TEST R3-③: RED ok');
    rm('playbooks/skill-a/step-03-orphan.md');

    // ④ 红：被引用的参照文档被删（既有能力不因扩展而退化）。
    rm('playbooks/skill-a/references/ref.md');
    r = check(base);
    expect(r.dangling.some((d) => d.includes('references/ref.md')),
      `RED-dangling 期望点名 references/ref.md 悬空，实际 ${JSON.stringify(r.dangling)}`);
    cases++; console.log('SELF-TEST R3-④: RED ok');

    // ⑤ 红：SKILL.md 指向不存在的 workflow.md（兄弟文档名也要有盘上落点）。
    rm('playbooks/skill-a/workflow.md');
    r = check(base);
    expect(r.dangling.some((d) => d.includes('workflow.md')),
      `RED-workflow 期望点名 workflow.md 悬空，实际 ${JSON.stringify(r.dangling)}`);
    cases++; console.log('SELF-TEST R3-⑤: RED ok');

    console.log(`SELF-TEST OK (${cases} cases)`);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  process.exit(report(check(SELF_ROOT)));
}
