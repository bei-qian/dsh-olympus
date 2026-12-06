#!/usr/bin/env node
/**
 * check_gate_cmd.mjs — reference-integrity gate (GitHub issue #11 · 09a). Zero deps.
 *
 * Pins exactly two things — nothing more:
 *   1) The ONE phase-gate command every squad member copies verbatim from the
 *      protocol (`playbooks/olympus-squad-protocol/SKILL.md`) is still valid:
 *        - scripts/gate_report.mjs (story-083: the single gate entry) exists and is
 *          executable (`--help` exits 0);
 *        - scripts/squad_validate.mjs (the validator gate_report wraps) exists and is
 *          executable (`--help` exits 0);
 *        - the protocol body still contains BOTH full relative paths
 *          `../../scripts/gate_report.mjs` and `../../scripts/squad_validate.mjs`
 *          (exact substrings, so a scattered `scripts/...` mention in prose cannot
 *          mask a rewrite).
 *   2) One pure set comparison: the `id` set parsed line-by-line from
 *      capabilities/capability-router/references/capability-index.yaml equals the
 *      frontmatter `name` set of every capabilities/<module>/SKILL.md.
 *
 * Deliberately does NOT extract arbitrary Markdown paths, resolve relative links,
 * or keep a placeholder/exclusion table (`<dir>`, `{project-root}`, `{{...}}`, `…`,
 * URLs, `uv run`, ...). That is issue #11 · 09b and is out of scope here — the gate
 * matches one constant and does one set comparison, so it has no false positives.
 *
 * One script, one entry, one exit code. Exit 0 = OK, exit 1 = drift / set mismatch.
 * CI covers it via scripts/verify.mjs (node scripts/verify.mjs is the sole CI entry).
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GATE_REL = '../../scripts/gate_report.mjs';
const REL = '../../scripts/squad_validate.mjs';
const GATE_SCRIPT = join(ROOT, 'scripts/gate_report.mjs');
const VALIDATOR = join(ROOT, 'scripts/squad_validate.mjs');
const PROTOCOL = join(ROOT, 'playbooks/olympus-squad-protocol/SKILL.md');
const CAPABILITIES = join(ROOT, 'capabilities');
const INDEX = join(CAPABILITIES, 'capability-router/references/capability-index.yaml');

const errors = [];

// ---- assertion group 1: pin the copied phase-gate command --------------------
if (!existsSync(GATE_SCRIPT)) errors.push(`missing ${GATE_REL}`);
if (!existsSync(VALIDATOR)) errors.push(`missing ${REL}`);

let protocolText = '';
if (!existsSync(PROTOCOL)) {
  errors.push(`missing protocol ${PROTOCOL}`);
} else {
  protocolText = readFileSync(PROTOCOL, 'utf8');
  for (const rel of [GATE_REL, REL]) {
    if (!protocolText.includes(rel)) {
      errors.push(`protocol no longer contains ${rel} (gate command drifted)`);
    }
  }
}

for (const [rel, abs] of [[GATE_REL, GATE_SCRIPT], [REL, VALIDATOR]]) {
  if (errors.length === 0 && spawnSync(process.execPath, [abs, '--help']).status !== 0) {
    errors.push(`${rel} --help exited non-zero`);
  }
}

// ---- assertion group 2: capability-index set equality ------------------------
// Only `^  - id:` lines from the index and the first `---` block's `^name:` from
// each SKILL.md are read. No YAML library, no generic YAML validation.
const indexIds = new Set();
if (!existsSync(INDEX)) {
  errors.push(`missing ${INDEX}`);
} else {
  for (const line of readFileSync(INDEX, 'utf8').split(/\r?\n/)) {
    if (/^  - id:/.test(line)) indexIds.add(line.slice('  - id:'.length).trim());
  }
}

function frontmatterName(text) {
  if (!text.startsWith('---')) return null;
  const end = text.indexOf('\n---', 3);
  if (end === -1) return null;
  const fm = text.slice(3, end);
  const m = /^name:\s*(.+)$/m.exec(fm);
  return m ? m[1].trim().replace(/^["']+|["']+$/g, '') : null;
}

const skillNames = new Set();
for (const name of (existsSync(CAPABILITIES) ? readdirSync(CAPABILITIES) : [])) {
  let isDir = false;
  try { isDir = statSync(join(CAPABILITIES, name)).isDirectory() } catch { isDir = false }
  if (!isDir) continue;
  const skill = join(CAPABILITIES, name, 'SKILL.md');
  if (!existsSync(skill)) continue;
  const nm = frontmatterName(readFileSync(skill, 'utf8'));
  if (nm) skillNames.add(nm);
}

// A capability dir/SKILL.md whose name is not registered in the index.
const missingInIndex = [...skillNames].filter((n) => !indexIds.has(n)).sort();
// An index id with no matching capabilities/*/SKILL.md (registration gone stale).
const staleInIndex = [...indexIds].filter((n) => !skillNames.has(n)).sort();

if (errors.length || missingInIndex.length || staleInIndex.length) {
  const lines = [...errors];
  if (missingInIndex.length) {
    lines.push(`missingInIndex (capabilities/*/SKILL.md name not registered in capability-index.yaml): ${missingInIndex.join(', ')}`);
  }
  if (staleInIndex.length) {
    lines.push(`staleInIndex (capability-index.yaml id has no capabilities/*/SKILL.md): ${staleInIndex.join(', ')}`);
  }
  console.error('CHECK GATE CMD: FAIL');
  for (const l of lines) console.error('  ✗ ' + l);
  process.exit(1);
}

console.log(`CHECK GATE CMD: OK (gate cmds ${GATE_REL} + ${REL} pinned; capability-index ${indexIds.size} ids == ${skillNames.size} SKILL.md names)`);
