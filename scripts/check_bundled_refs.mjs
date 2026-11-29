#!/usr/bin/env node
/**
 * check_bundled_refs.mjs — 防静默腐化：被引用的捆绑参照文件/脚本存在性门（零依赖）。
 *
 * 失败模式：playbook 让 agent「去读 reference/<…>.md / 去跑 scripts/<…>.mjs」，但重构时
 * 把被引用的文件改名/删掉了——指令仍指向一个不存在的文件，agent 静默失去指引或命令报
 * 「找不到」。这类腐化不会让任何其它门变红，只能靠显式存在性断言拦住。
 *
 * 保护范围（窄口径、零假阳性）：
 *   - 扫 `playbooks/<dir>/SKILL.md` 与 `capabilities/<dir>/SKILL.md`（流程型 playbook +
 *     能力模块，二者都以 SKILL.md 为入口）。
 *   - 只取反引号里的 token，且**跳过**所有含占位/通配/URL 的（空格 < > { } * … | ://）。
 *   - 只查两类真实文件引用：
 *       (a) 以 `reference/` 或 `references/` 开头的 .md（捆绑参照文档）；
 *           解析：先按本文档目录找，找不到再在任一 skill 目录下找（跨 skill 引用合法，
 *           如 bmad-test-strategy → cap-testing-strategy/references/test-design.md）。
 *       (b) 含 '/' 且以 .mjs 结尾（脚本引用，如 scripts/squad_validate.mjs、
 *           cap-task-coordination/scripts/check_dag.mjs）；解析：repo 根 /scripts /
 *           /capabilities /playbooks 之一存在即可。
 *   故意**不**解析任意 Markdown 链接、不维护占位/排除表（照 check_gate_cmd.mjs 09a 的边界）。
 *
 * Exit 0 = 全部被引用的捆绑文件存在；exit 1 = 有悬空引用。
 * CI 经 scripts/verify.mjs 覆盖（node scripts/verify.mjs 是唯一 CI 入口）。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKILL_ROOTS = [join(ROOT, 'playbooks'), join(ROOT, 'capabilities')];

const isDir = (p) => { try { return statSync(p).isDirectory() } catch { return false } };
const hasSkill = (d) => existsSync(join(d, 'SKILL.md'));

// 所有 skill 目录（解析跨 skill 引用的宇宙）。
const skillDirs = [];
for (const root of SKILL_ROOTS) {
  if (!isDir(root)) continue;
  for (const name of readdirSync(root)) {
    const d = join(root, name);
    if (isDir(d) && hasSkill(d)) skillDirs.push(d);
  }
}

// 反引号 token 中视为「占位/非真实路径」的字符——命中即跳过。
const PLACEHOLDER = /[ <>{}*…|]|:\/\//;
const isRefDoc = (t) => /^(reference|references)\/.+\.md$/.test(t);
const isScript = (t) => t.includes('/') && /\.mjs$/.test(t);

const resolveRef = (playbookDir, token) => {
  if (existsSync(join(playbookDir, token))) return true;
  return skillDirs.some((d) => existsSync(join(d, token)));
};
const resolveScript = (token) =>
  [ROOT, join(ROOT, 'scripts'), join(ROOT, 'capabilities'), join(ROOT, 'playbooks')]
    .some((base) => existsSync(join(base, token))) ||
  // 通用写法 `scripts/run_evals.mjs` 指「各能力模块的」脚本：任一 skill 目录下存在即非悬空。
  skillDirs.some((d) => existsSync(join(d, token)));

// 扫描宇宙 = 所有 skill 目录（playbooks/* 与 capabilities/*，均以 SKILL.md 为入口）。
// skillDirs 已在上面两处根下收集完成，直接复用，无需另建列表。
const scanDirs = skillDirs.slice().sort();

const dangling = [];
let checked = 0;
for (const pbDir of scanDirs) {
  const name = pbDir.slice(pbDir.lastIndexOf('/') + 1);
  const text = readFileSync(join(pbDir, 'SKILL.md'), 'utf8');
  const seen = new Set();
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const token = m[1].trim();
    if (!token || seen.has(token) || PLACEHOLDER.test(token)) continue;
    let ok = false;
    if (isRefDoc(token)) { ok = resolveRef(pbDir, token); checked++; }
    else if (isScript(token)) { ok = resolveScript(token); checked++; }
    else continue;
    seen.add(token);
    if (!ok) dangling.push(`${name}: ${token}`);
  }
}

if (dangling.length) {
  console.error('CHECK BUNDLED REFS: FAIL');
  for (const d of dangling) console.error('  ✗ dangling reference: ' + d);
  console.error(`  (${dangling.length} dangling of ${checked} checked; bundled file/script referenced by a skill is missing)`);
  process.exit(1);
}
console.log(`CHECK BUNDLED REFS: OK (${checked} bundled reference/script pointers across ${scanDirs.length} skill dirs all resolve)`);
