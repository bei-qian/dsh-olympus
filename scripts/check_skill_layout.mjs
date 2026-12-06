#!/usr/bin/env node
/**
 * check_skill_layout.mjs — skill layout gate (issue #116 · B1a). Zero deps.
 *
 * Pins the *shape* of a skill directory, so a skill cannot silently regress
 * into a 300-line SKILL.md, an off-by-one step numbering, or a
 * workflow table whose terminal step points at a file nobody is told to write.
 *
 * Six rules (R3 lives in check_bundled_refs, not here):
 *   R1  SKILL.md physical lines <= 60.
 *   R2  step-*.md names match `step-NN-slug.md`; numbers are exactly 01..N;
 *       N equals the data-row count of the workflow step table.
 *   R4  SKILL.md four independent criteria, each reported on its own:
 *       (1) the verbatim read-first sentinel line is present;
 *       (2) the longest *consecutive* ordered-list block is <= 6 lines;
 *       (3) no single fenced code block exceeds 15 lines;
 *       (4) at most 8 `## ` second-level headings.
 *   R5  Directory shape by tier: T2 must own workflow.md, T0/T3 must not.
 *       Plus repo hygiene: `reference/` only holds vendored files (attribution
 *       marker present), and `references/` holds no misc.md / other.md / tmp.md.
 *   R6  If workflow.md exists: a step table (header has 条件 + step + 产出) whose
 *       LAST data row is terminal — the path in its 产出 cell must appear as a
 *       substring inside SKILL.md's 「本技能产出写到哪」 section.
 *
 * No whitelist (B6): every discovered skill is judged by R1 / R2 / R4 / R6
 * unconditionally. R5 judges the tier half for any skill that has a tier
 * registered in TIER (an unregistered skill gets a SKIP note, not a verdict).
 * R2 / R6 stay self-gating: they only fire for a skill that already carries
 * workflow.md or step-*.md.
 *
 * Why the whitelist went away instead of being emptied: R1/R4/R5 used to be
 * gated on `MIGRATED.includes(name)`, so setting `MIGRATED = []` would have
 * *disabled* those rules for all 23 skills — a gate that always passes. B6
 * therefore drops the MIGRATED concept outright: the default is "judge
 * everything", and `--migrated` survives only as a test hook that narrows the
 * judged set to an explicit list (used by --self-test fixtures).
 *
 * One script, one entry, one exit code. Exit 0 = OK, exit 1 = violation.
 * `--self-test` builds a throwaway repo under os.tmpdir() and proves every rule
 * goes red then green. `--json` emits machine-readable findings.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(dirname(SCRIPT_PATH), '..');
const SKILL_GROUPS = ['playbooks', 'capabilities'];

// Tier registry: R5 needs it to tell T2 (must own workflow.md) from T0/T3
// (must not). It is the single source of tier truth; a skill missing here is
// skipped by R5 with a note, never judged red.
const TIER = {
  'olympus-tickets': 'T2',
  'capability-router': 'T0',
  'cap-task-coordination': 'T0',
  'cap-debugging-systematic': 'T0',
  'cap-security-baseline': 'T0',
  'landing-site-guidance': 'T0',
  'modern-web-guidance': 'T0',
  'f2e-spec': 'T0',
  'cap-testing-strategy': 'T1',
  'authoring-for-agents': 'T1',
  'olympus-prd': 'T1',
  'olympus-architecture': 'T1',
  'cap-requirements-grilling': 'T1',
  'cap-code-review': 'T1',
  'olympus-research': 'T2',
  'olympus-retro': 'T2',
  'olympus-test-strategy': 'T2',
  'olympus-upstream-sync': 'T2',
  'olympus-project-context': 'T2',
  'olympus-ux': 'T2',
  'olympus-build': 'T2',
  'olympus-squad-protocol': 'T3',
  'java-guidance': 'T3',
};

const SENTINEL = '读完下面的文件之前，不许动手做任何实质工作';
const OUTPUT_SECTION = '本技能产出写到哪';
const R1_MAX_LINES = 60;
const R4_MAX_ORDERED_RUN = 6;
const R4_MAX_CODE_BLOCK_LINES = 15;
const R4_MAX_H2 = 8;
const STEP_RE = /^step-(\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const BANNED_REFERENCE_NAMES = new Set(['misc.md', 'other.md', 'tmp.md']);
const VENDOR_MARKERS = ['ATTRIBUTION', 'SOURCE', 'vendored'];

/**
 * Parse argv into flags; `--root/--judged/--tier` exist for --self-test only.
 * `judged: null` (the default) means "judge every discovered skill".
 */
function parseArgs(argv) {
  const opts = {
    selfTest: false,
    json: false,
    root: REPO_ROOT,
    judged: null,
    tier: TIER,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--self-test') opts.selfTest = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--root') opts.root = resolve(argv[++i] ?? '');
    else if (arg === '--migrated') opts.judged = splitList(argv[++i] ?? '');
    else if (arg === '--tier') opts.tier = parseTierMap(argv[++i] ?? '');
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return opts;
}

function splitList(value) {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseTierMap(value) {
  const map = {};
  for (const entry of splitList(value)) {
    const [name, tier] = entry.split('=').map((s) => s.trim());
    if (name && tier) map[name] = tier;
  }
  return map;
}

/** Physical line count, ignoring the single trailing newline of a text file. */
function countLines(text) {
  if (text.length === 0) return 0;
  return text.replace(/\n+$/, '').split('\n').length;
}

function readText(file) {
  return readFileSync(file, 'utf8');
}

/** Skill dirs = `<group>/<name>/` that actually contain a SKILL.md. */
function discoverSkills(root) {
  const skills = [];
  for (const group of SKILL_GROUPS) {
    const groupDir = join(root, group);
    if (!existsSync(groupDir) || !statSync(groupDir).isDirectory()) continue;
    for (const entry of readdirSync(groupDir).sort()) {
      const dir = join(groupDir, entry);
      if (!statSync(dir).isDirectory()) continue;
      const skillFile = join(dir, 'SKILL.md');
      if (!existsSync(skillFile)) continue;
      skills.push({ name: entry, group, dir, skillFile });
    }
  }
  return skills;
}

/** Parse the step table of workflow.md (header must carry 条件 / step / 产出). */
function parseStepTable(workflowText) {
  const lines = workflowText.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim().startsWith('|')) continue;
    const header = splitRow(line);
    const hasAll = ['条件', 'step', '产出'].every((cell) => header.some((h) => h.includes(cell)));
    if (!hasAll) continue;
    let cursor = i + 1;
    // Skip the `| --- | --- |` separator row.
    if (cursor < lines.length && isSeparatorRow(lines[cursor])) cursor += 1;
    const rows = [];
    while (cursor < lines.length && lines[cursor].trim().startsWith('|')) {
      rows.push(splitRow(lines[cursor]));
      cursor += 1;
    }
    return { header, rows };
  }
  return null;
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isSeparatorRow(line) {
  return /^\s*\|[\s:|-]+\|\s*$/.test(line) && line.includes('-');
}

/** The path-looking token inside a 产出 cell, e.g. `olympus-output/index.md`. */
function extractPath(cell) {
  const match = cell.match(/[\w.{}<>-]+(?:\/[\w.{}<>-]+)+(?:\.[A-Za-z0-9]+)?/);
  return match ? match[0] : null;
}

/** Body of the 「本技能产出写到哪」 section (until the next heading). */
function extractOutputSection(skillText) {
  const lines = skillText.split('\n');
  const start = lines.findIndex((line) => line.startsWith('#') && line.includes(OUTPUT_SECTION));
  if (start === -1) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (lines[i].startsWith('#')) break;
    body.push(lines[i]);
  }
  return body.join('\n');
}

function listStepFiles(dir) {
  return readdirSync(dir)
    .filter((entry) => /^step-.*\.md$/.test(entry) && statSync(join(dir, entry)).isFile())
    .sort();
}

function maxOrderedRun(lines) {
  let best = 0;
  let run = 0;
  for (const line of lines) {
    if (/^\s*\d+\./.test(line)) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 0;
    }
  }
  return best;
}

function longestCodeBlock(lines) {
  let best = 0;
  let openAt = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\s*```/.test(lines[i])) continue;
    if (openAt === -1) {
      openAt = i;
    } else {
      best = Math.max(best, i - openAt - 1);
      openAt = -1;
    }
  }
  return best;
}

/** R1 — SKILL.md physical line ceiling. */
function checkR1(skill, findings) {
  const lines = countLines(readText(skill.skillFile));
  if (lines > R1_MAX_LINES) {
    findings.push({
      rule: 'R1',
      message: `${skill.name}/SKILL.md ${lines} lines > ${R1_MAX_LINES}`,
    });
  }
}

/** R2 — step file naming / numbering / count parity with the workflow table. */
function checkR2(skill, findings) {
  const stepFiles = listStepFiles(skill.dir);
  if (stepFiles.length === 0) return;
  const numbers = [];
  for (const file of stepFiles) {
    const match = file.match(STEP_RE);
    if (!match) {
      findings.push({
        rule: 'R2',
        message: `${skill.name}/${file} does not match step-NN-slug.md`,
      });
      continue;
    }
    numbers.push(match[1]);
  }
  const unique = new Set(numbers);
  if (unique.size !== numbers.length) {
    findings.push({ rule: 'R2', message: `${skill.name}: duplicate step number in ${numbers.join(',')}` });
  }
  const workflowFile = join(skill.dir, 'workflow.md');
  if (!existsSync(workflowFile)) {
    findings.push({ rule: 'R2', message: `${skill.name}: step-*.md present but workflow.md missing` });
    return;
  }
  const table = parseStepTable(readText(workflowFile));
  const expected = table ? table.rows.length : 0;
  const sorted = [...unique].sort();
  const wanted = Array.from({ length: expected }, (_, i) => String(i + 1).padStart(2, '0'));
  if (sorted.join(',') !== wanted.join(',')) {
    findings.push({
      rule: 'R2',
      message: `${skill.name}: step numbers [${sorted.join(',')}] != [${wanted.join(',')}] (workflow rows=${expected})`,
    });
  }
}

/** R4 — four independent SKILL.md criteria; each reports separately. */
function checkR4(skill, findings) {
  const text = readText(skill.skillFile);
  const lines = text.split('\n');

  if (!text.includes(SENTINEL)) {
    findings.push({ rule: 'R4-①', message: `${skill.name}/SKILL.md missing read-first sentinel line` });
  }
  const orderedRun = maxOrderedRun(lines);
  if (orderedRun > R4_MAX_ORDERED_RUN) {
    findings.push({
      rule: 'R4-②',
      message: `${skill.name}/SKILL.md ordered list run ${orderedRun} > ${R4_MAX_ORDERED_RUN}`,
    });
  }
  const codeBlock = longestCodeBlock(lines);
  if (codeBlock > R4_MAX_CODE_BLOCK_LINES) {
    findings.push({
      rule: 'R4-③',
      message: `${skill.name}/SKILL.md code block ${codeBlock} lines > ${R4_MAX_CODE_BLOCK_LINES}`,
    });
  }
  const h2 = lines.filter((line) => line.startsWith('## ')).length;
  if (h2 > R4_MAX_H2) {
    findings.push({ rule: 'R4-④', message: `${skill.name}/SKILL.md ${h2} '## ' headings > ${R4_MAX_H2}` });
  }
}

/** R5 — tier directory shape + repo-level reference/ hygiene. */
function checkR5(skill, opts, findings, notes) {
  const tier = opts.tier[skill.name];
  if (!tier) {
    notes.push(`SKIP R5 ${skill.name} (no tier registered in TIER)`);
    return;
  }
  const hasWorkflow = existsSync(join(skill.dir, 'workflow.md'));
  if (tier === 'T2' && !hasWorkflow) {
    findings.push({ rule: 'R5', message: `${skill.name}: T2 skill must own workflow.md` });
  }
  if ((tier === 'T0' || tier === 'T3') && hasWorkflow) {
    findings.push({ rule: 'R5', message: `${skill.name}: ${tier} skill must not have workflow.md` });
  }
}

/** Repo hygiene: `reference/` = vendored only, `references/` = no junk names. */
function checkReferenceHygiene(root, findings, notes) {
  const git = spawnSync('git', ['-C', root, 'diff', '--name-only', '--diff-filter=A'], {
    encoding: 'utf8',
  });
  if (git.status !== 0) {
    notes.push('SKIP reference/ vendored check (git unavailable)');
  } else {
    for (const rel of git.stdout.split('\n').map((s) => s.trim()).filter(Boolean)) {
      if (!rel.includes('/reference/')) continue;
      const abs = join(root, rel);
      if (!existsSync(abs)) continue;
      const body = readText(abs);
      if (!VENDOR_MARKERS.some((marker) => body.includes(marker))) {
        findings.push({ rule: 'R5', message: `${rel}: reference/ file has no ATTRIBUTION/SOURCE/vendored marker` });
      }
    }
  }
  for (const skill of discoverSkills(root)) {
    const refsDir = join(skill.dir, 'references');
    if (!existsSync(refsDir) || !statSync(refsDir).isDirectory()) continue;
    for (const entry of readdirSync(refsDir).sort()) {
      if (BANNED_REFERENCE_NAMES.has(entry)) {
        findings.push({ rule: 'R5', message: `${skill.name}/references/${entry}: placeholder file not allowed` });
      }
    }
  }
}

/** R6 — the workflow table's last data row is terminal and lands in SKILL.md. */
function checkR6(skill, findings) {
  const workflowFile = join(skill.dir, 'workflow.md');
  if (!existsSync(workflowFile)) return;
  const table = parseStepTable(readText(workflowFile));
  if (!table) {
    findings.push({ rule: 'R6', message: `${skill.name}/workflow.md has no step table (条件 + step + 产出)` });
    return;
  }
  const outIndex = table.header.findIndex((cell) => cell.includes('产出'));
  const lastRow = table.rows[table.rows.length - 1];
  const cell = lastRow && outIndex >= 0 ? (lastRow[outIndex] ?? '') : '';
  const path = extractPath(cell);
  if (!path) {
    findings.push({ rule: 'R6', message: `${skill.name}/workflow.md terminal row has no path in 产出: "${cell}"` });
    return;
  }
  const section = extractOutputSection(readText(skill.skillFile));
  if (section === null) {
    findings.push({ rule: 'R6', message: `${skill.name}/SKILL.md has no 「${OUTPUT_SECTION}」 section` });
    return;
  }
  if (!section.includes(path)) {
    findings.push({
      rule: 'R6',
      message: `${skill.name}: terminal 产出 path "${path}" not found in SKILL.md 「${OUTPUT_SECTION}」: ${section.trim()}`,
    });
  }
}

/** Run every applicable rule; returns findings, scan counts and SKIP notes. */
function runChecks(opts) {
  const findings = [];
  const notes = [];
  const skills = discoverSkills(opts.root);
  // `opts.judged === null` = judge everything (production). A list narrows the
  // judged set to those names — test hook for --self-test fixtures only.
  const judged = opts.judged === null ? skills : skills.filter((skill) => opts.judged.includes(skill.name));
  for (const skill of judged) {
    checkR1(skill, findings);
    checkR4(skill, findings);
    checkR2(skill, findings);
    checkR5(skill, opts, findings, notes);
    checkR6(skill, findings);
  }
  checkReferenceHygiene(opts.root, findings, notes);
  return { findings, notes, scanned: skills.length, judged: judged.length };
}

function report(result, opts) {
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    for (const note of result.notes) process.stdout.write(`${note}\n`);
    for (const finding of result.findings) {
      process.stderr.write(`[${finding.rule}] ${finding.message}\n`);
    }
  }
  if (result.findings.length > 0) {
    if (!opts.json) {
      process.stderr.write(`CHECK SKILL LAYOUT: ${result.findings.length} violation(s)\n`);
    }
    return 1;
  }
  if (!opts.json) {
    process.stdout.write(`CHECK SKILL LAYOUT: OK (${result.scanned} skills scanned)\n`);
  }
  return 0;
}

// ---------------------------------------------------------------------------
// --self-test: build a throwaway repo, then prove each rule goes red then green.
// ---------------------------------------------------------------------------

const MINI_SKILL_MD = [
  '---',
  'name: mini-skill',
  'description: self-test fixture (Use when running check_skill_layout --self-test).',
  '---',
  '',
  '# mini-skill',
  '',
  SENTINEL,
  '',
  '## 1. 何时用',
  '自测。',
  '## 2. 怎么读',
  '先读 references/topic.md。',
  '## 3. 硬约束',
  '无。',
  '## 4. 收尾',
  '跑脚本。',
  '',
  `## ${OUTPUT_SECTION}`,
  'olympus-output/index.md',
];

const MINI_WORKFLOW_MD = [
  '# mini-skill workflow',
  '',
  '| 条件 | step | 产出 |',
  '| --- | --- | --- |',
  '| 需要写 story | step-01-x.md | olympus-output/other.md |',
  '| 收尾 | step-02-y.md | olympus-output/index.md |',
  '',
];

const ZERO_SKILL_MD = MINI_SKILL_MD.map((line) => line.replace('name: mini-skill', 'name: zero-skill'));

const ZERO_WORKFLOW_MD = [
  '# zero-skill workflow',
  '',
  '| 条件 | step | 产出 |',
  '| --- | --- | --- |',
  '| 开始 | 无 | olympus-output/index.md |',
  '',
];

function writeFileAt(root, rel, body) {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, `${body.join('\n')}\n`);
  return abs;
}

/** Wipe and rebuild the fixture; every case starts from the same green base. */
function buildFixture(root) {
  rmSync(join(root, 'playbooks'), { recursive: true, force: true });
  writeFileAt(root, 'playbooks/mini-skill/SKILL.md', MINI_SKILL_MD);
  writeFileAt(root, 'playbooks/mini-skill/workflow.md', MINI_WORKFLOW_MD);
  writeFileAt(root, 'playbooks/mini-skill/step-01-x.md', ['# step 01', '', '写 story。']);
  writeFileAt(root, 'playbooks/mini-skill/step-02-y.md', ['# step 02', '', '收尾。']);
  writeFileAt(root, 'playbooks/mini-skill/references/topic.md', ['# topic', '', '说明。']);
}

function runSelfCheck(root, judged, tier) {
  const args = [
    SCRIPT_PATH,
    '--root',
    root,
    '--migrated',
    judged.join(','),
    '--tier',
    Object.entries(tier)
      .map(([name, value]) => `${name}=${value}`)
      .join(','),
  ];
  const out = spawnSync(process.execPath, args, { encoding: 'utf8' });
  return { status: out.status, output: `${out.stdout ?? ''}${out.stderr ?? ''}` };
}

function selfTest() {
  const tmp = mkdtempSync(join(tmpdir(), 'check-skill-layout-'));
  const miniDir = join(tmp, 'playbooks/mini-skill');
  const cases = [];
  let failed = 0;

  const greenTier = { 'mini-skill': 'T2' };

  const assertGreen = (label) => {
    const result = runSelfCheck(tmp, ['mini-skill'], greenTier);
    const ok = result.status === 0 && result.output.includes('CHECK SKILL LAYOUT: OK');
    process.stdout.write(`SELF-TEST ${label}: GREEN ${ok ? 'ok' : `FAILED (exit ${result.status})`}\n`);
    if (!ok) {
      failed += 1;
      process.stderr.write(result.output);
    }
  };

  const assertRed = (label, marker, judged, tier) => {
    const result = runSelfCheck(tmp, judged, tier);
    const named = result.output.includes(marker);
    const ok = result.status === 1 && named;
    process.stdout.write(
      `SELF-TEST ${label}: RED ${ok ? 'ok' : `FAILED (exit ${result.status}, named=${named})`}\n`,
    );
    if (!ok) {
      failed += 1;
      process.stderr.write(result.output);
    }
  };

  try {
    // `judged` = the fixture skills this case wants the gate to look at.
    const define = (label, marker, mutate, judged = ['mini-skill'], tier = greenTier) => {
      cases.push({ label, marker, mutate, judged, tier });
    };

    define('R1', '[R1]', () => {
      // 20 fixture lines + 41 filler = exactly 61 (> 60).
      const extra = Array.from({ length: 41 }, (_, i) => `填充行 ${i + 1}`);
      writeFileAt(tmp, 'playbooks/mini-skill/SKILL.md', [...MINI_SKILL_MD, ...extra]);
    });

    define('R2', '[R2]', () => {
      renameSync(join(miniDir, 'step-02-y.md'), join(miniDir, 'step-03-y.md'));
    });

    define('R4-①', '[R4-①]', () => {
      writeFileAt(
        tmp,
        'playbooks/mini-skill/SKILL.md',
        MINI_SKILL_MD.filter((line) => line !== SENTINEL),
      );
    });

    define('R4-②', '[R4-②]', () => {
      const list = Array.from({ length: 8 }, (_, i) => `${i + 1}. 第 ${i + 1} 项`);
      writeFileAt(tmp, 'playbooks/mini-skill/SKILL.md', [...MINI_SKILL_MD, '', ...list]);
    });

    define('R4-③', '[R4-③]', () => {
      const block = ['```js', ...Array.from({ length: 16 }, (_, i) => `// 行 ${i + 1}`), '```'];
      writeFileAt(tmp, 'playbooks/mini-skill/SKILL.md', [...MINI_SKILL_MD, '', ...block]);
    });

    define('R4-④', '[R4-④]', () => {
      const headings = ['## 5. 附加一', '## 6. 附加二', '## 7. 附加三', '## 8. 附加四'];
      writeFileAt(tmp, 'playbooks/mini-skill/SKILL.md', [...MINI_SKILL_MD, '', ...headings]);
    });

    define(
      'R5',
      '[R5]',
      () => {
        writeFileAt(tmp, 'playbooks/zero-skill/SKILL.md', ZERO_SKILL_MD);
        writeFileAt(tmp, 'playbooks/zero-skill/workflow.md', ZERO_WORKFLOW_MD);
      },
      ['mini-skill', 'zero-skill'],
      { 'mini-skill': 'T2', 'zero-skill': 'T0' },
    );

    define('R6', '[R6]', () => {
      writeFileAt(tmp, 'playbooks/mini-skill/workflow.md', MINI_WORKFLOW_MD.slice(0, 5));
    });

    for (const testCase of cases) {
      buildFixture(tmp);
      testCase.mutate();
      assertRed(testCase.label, testCase.marker, testCase.judged, testCase.tier);
      buildFixture(tmp);
      assertGreen(testCase.label);
    }

    // Baseline must be green before any mutation — proves the fixture itself is legal.
    buildFixture(tmp);
    assertGreen('baseline');

    if (failed > 0) {
      process.stderr.write(`SELF-TEST FAILED (${failed} case(s))\n`);
      return 1;
    }
    process.stdout.write(`SELF-TEST OK (${cases.length} cases)\n`);
    return 0;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`check_skill_layout: ${error.message}\n`);
    return 1;
  }
  if (opts.help) {
    process.stdout.write(
      [
        'usage: node scripts/check_skill_layout.mjs [--self-test] [--json]',
        '',
        '  --self-test   build a temp repo and prove R1/R2/R4/R5/R6 red-then-green',
        '  --json        machine-readable findings',
        '',
        '  exit 0 = clean, exit 1 = violation. Every discovered skill is judged (no whitelist).',
        '',
      ].join('\n'),
    );
    return 0;
  }
  if (opts.selfTest) return selfTest();
  return report(runChecks(opts), opts);
}

process.exit(main(process.argv.slice(2)));
