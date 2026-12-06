#!/usr/bin/env node
/**
 * Validate the dsh-olympus bundle (zero dependencies, stdlib only).
 *
 * Checks:
 *   - cordis.patch.yml is in sync with cordis.patch.tmpl.yml + persona/*.md
 *   - 8 agent presets with the expected ids exist
 *   - the leader's 7 delegate tools point at existing member presets
 *   - the 6 P0 capability modules exist under capabilities/, each SKILL.md has a
 *     complete frontmatter (name==dir/kebab, description, whenToUse, metadata.domain,
 *     metadata.priority), and every module's evals cover the 5 categories
 *   - every capabilities/*\/scripts/run_evals.mjs runs deterministically (exit 0) and
 *     the capability-router's validate_selection passes each fixture's expect.exit
 *     (so CI running verify.mjs covers all 6 modules' deterministic evals)
 *   - display metadata (locale en/zh, icon, version, bundle patch) is present
 *   - the skill-description trigger contract holds (check_skill_descriptions.mjs: 22/22
 *     fixture coverage + negative triggers) and every playbook pointer to a bundled
 *     reference doc / script resolves (check_bundled_refs.mjs: no dangling cross-reference)
 *
 * Exit 0 = OK, 1 = problems. Runs in CI via .github/workflows/verify.yml.
 *
 * Byte-for-byte behavior port of the former verify.py: ~60 assertions in 14
 * blocks, errors collected and reported once at the end (never return on first failure).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const EXPECTED_PRESETS = new Set([
  'squad-lead', 'analyst', 'pm', 'po',
  'ux', 'architect', 'dev', 'tea',
])

// The 6 P0 capability modules that must all be present under capabilities/ (ADR-A1).
const REQUIRED_CAPABILITIES = [
  'capability-router',
  'cap-task-coordination',
  'cap-debugging-systematic',
  'cap-code-review',
  'cap-security-baseline',
  'cap-testing-strategy',
]
// Modules that must ship a deterministic run_evals.mjs (router uses validate_selection).
const REQUIRED_RUN_EVAL_MODULES = new Set([
  'cap-debugging-systematic', 'cap-code-review', 'cap-task-coordination',
  'cap-security-baseline', 'cap-testing-strategy',
])
// The 5 fixture categories every eval-bearing module must cover (ARCH §7.2).
const REQUIRED_EVAL_CATEGORIES = ['normal', 'boundary', 'ambiguous', 'negative-trigger', 'regression']
// Fixture filename/kind token -> canonical category. Most modules tag fixtures with an
// explicit `category` field; cap-task-coordination instead encodes the category via its
// filename token + `kind` (see its evals/README.md). Map both to one canonical set so the
// coverage gate enforces all five categories uniformly without editing module fixtures.
const CATEGORY_ALIASES = {
  normal: 'normal',
  boundary: 'boundary',
  ambiguous: 'ambiguous',
  negative: 'negative-trigger',
  'negative-trigger': 'negative-trigger',
  regression: 'regression',
  review: 'regression', // cap-task-coordination kind "review" is its regression case
}

const errors = []

// ---- small stdlib helpers ---------------------------------------------------
const read = (p) => fs.readFileSync(p, 'utf-8')
const exists = (p) => {
  try { fs.accessSync(p); return true } catch { return false }
}
const isDir = (p) => {
  try { return fs.statSync(p).isDirectory() } catch { return false }
}
const listDir = (p) => (isDir(p) ? fs.readdirSync(p) : [])
const join = (...parts) => path.join(...parts)
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Python str.strip("\"'") for scalar YAML values.
const stripQuotes = (s) => s.trim().replace(/^["']+|["']+$/g, '')
const pyRepr = (v) => (typeof v === 'string' ? `'${v}'` : 'None')
const pyList = (arr) => `[${arr.map((x) => `'${x}'`).join(', ')}]`

function check(cond, msg) {
  if (!cond) errors.push(msg)
}

// Render a spawnSync result's termination cause, distinguishing signal kill from exit.
function fmtExit(r) {
  return r.status === null ? `killed by signal ${r.signal}` : `exit ${r.status}`
}
// Python `(r.stdout or r.stderr)` tail, used inside failure messages.
function tail(r, n) {
  const s = r.stdout || r.stderr || ''
  return s.trim().slice(-n)
}

function frontmatterText(skillMd) {
  // Return the leading YAML frontmatter body (between the --- fences), or null.
  let text
  try { text = read(skillMd) } catch { return null }
  if (!text.startsWith('---')) return null
  const end = text.indexOf('\n---', 3)
  if (end === -1) return null
  return text.slice(3, end)
}

function frontmatterField(fm, key) {
  // Return a scalar top-level `key: value` from the frontmatter, or null.
  const m = new RegExp(`^${escapeRe(key)}:\\s*(.+)$`, 'm').exec(fm)
  return m ? stripQuotes(m[1]) : null
}

function metadataFields(fm) {
  // Return the nested `metadata:` mapping (only scalar values) from the frontmatter.
  const out = {}
  let inMeta = false
  for (const line of fm.split(/\r?\n/)) {
    if (/^metadata:\s*$/.test(line)) { inMeta = true; continue }
    if (!inMeta) continue
    if (line.trim() === '') continue
    if (!/^\s/.test(line)) break // dedented out of the metadata block
    const m = /^\s+([A-Za-z_][\w-]*):\s*(.*)$/.exec(line)
    if (m) out[m[1]] = stripQuotes(m[2])
  }
  return out
}

function walkMarkdown(dir) {
  const out = []
  const stack = [dir]
  while (stack.length) {
    const d = stack.pop()
    for (const name of fs.readdirSync(d)) {
      const fp = join(d, name)
      const st = fs.statSync(fp)
      if (st.isDirectory()) stack.push(fp)
      else if (name.endsWith('.md')) out.push(fp)
    }
  }
  return out
}

// ---- main -------------------------------------------------------------------
function main() {
  // 1. generated patch in sync with sources
  const d = fs.mkdtempSync(join(os.tmpdir(), 'dsh-verify-'))
  try {
    const out = join(d, 'cordis.patch.yml')
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build_patch.mjs'), '--out', out],
      { encoding: 'utf-8' })
    if (r.status !== 0) {
      const buildOut = (r.stderr || r.stdout || '').trim()
      errors.push('build_patch.mjs failed: ' + (buildOut || fmtExit(r)))
    } else {
      const committed = read(join(ROOT, 'cordis.patch.yml'))
      check(committed === read(out), 'cordis.patch.yml is out of date — run: node scripts/build_patch.mjs')
    }
  } finally {
    fs.rmSync(d, { recursive: true, force: true })
  }

  const patch = read(join(ROOT, 'cordis.patch.yml'))

  // 2. presets
  const presetRows = [...patch.matchAll(/- id: preset-([a-z][a-z-]*)/g)].map((m) => m[1])
  check(presetRows.length === 8, `expected 8 preset rows, found ${presetRows.length}`)
  const ids = new Set([...patch.matchAll(/^ {8}id: ([a-z][a-z-]*)$/gm)].map((m) => m[1]))
  const missingPresets = [...EXPECTED_PRESETS].filter((p) => !ids.has(p)).sort()
  check(missingPresets.length === 0, `missing preset ids: ${pyList(missingPresets)}`)

  // 3. delegation wiring
  const delegates = [...patch.matchAll(/agentPreset: ([a-z][a-z-]*)/g)].map((m) => m[1])
  check(delegates.length === 7, `expected 7 delegate tools, found ${delegates.length}`)
  for (const ap of delegates) {
    check(ids.has(ap), `delegate agentPreset '${ap}' has no matching preset id`)
  }

  // 3b. per-member model selection: every delegate_* tool exposes optional
  //     provider/model/reasoning_effort (modelSelection), and exactly one instance
  //     per scope registers list_subagent_models (modelDiscovery).
  const nModelSelection = [...patch.matchAll(/^\s+modelSelection: true$/gm)].length
  check(nModelSelection === 7,
    `expected 7 delegate tools with modelSelection: true, found ${nModelSelection}`)
  const nModelDiscovery = [...patch.matchAll(/^\s+modelDiscovery: true$/gm)].length
  check(nModelDiscovery === 1,
    `expected exactly 1 modelDiscovery: true (one per scope), found ${nModelDiscovery}`)

  // 4. playbook + capabilities wiring (vendored reference copies removed — issue #16)
  const nCustomSkillDirs = (patch.match(/customSkillDirs/g) || []).length
  check(nCustomSkillDirs === 8, `expected 8 customSkillDirs rows, found ${nCustomSkillDirs}`)
  const nPlaybookDirs = patch.split("'playbooks')").length - 1
  check(nPlaybookDirs === 8, `expected 8 skill dirs pointing at playbooks, found ${nPlaybookDirs}`)
  const playbooks = join(ROOT, 'playbooks')
  const pb = listDir(playbooks).filter((n) => isDir(join(playbooks, n)) && exists(join(playbooks, n, 'SKILL.md')))
  check(pb.length >= 8, `expected >=8 playbook skills, found ${pb.length}`)
  for (const need of ['olympus-squad-protocol', 'olympus-research', 'olympus-prd', 'olympus-tickets',
    'olympus-ux', 'olympus-architecture', 'olympus-build', 'olympus-test-strategy']) {
    check(exists(join(playbooks, need, 'SKILL.md')), `missing playbook: ${need}`)
  }
  // 4a. every playbooks/*/SKILL.md frontmatter name must exist, equal its dir name, and be
  //     kebab-case — same judgment as the capabilities 4d block, reusing frontmatterText /
  //     frontmatterField. Only `name` is asserted here; other frontmatter fields stay optional.
  for (const pdir of pb) {
    const fm = frontmatterText(join(playbooks, pdir, 'SKILL.md'))
    const nm = fm !== null ? frontmatterField(fm, 'name') : null
    check(nm !== null, `playbooks/${pdir}/SKILL.md missing frontmatter name`)
    check(nm === pdir,
      `playbooks/${pdir}/SKILL.md frontmatter name ${pyRepr(nm)} != dir name ${pyRepr(pdir)}`)
    check(Boolean(nm) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(nm || ''),
      `playbooks/${pdir}/SKILL.md name ${pyRepr(nm)} is not kebab-case`)
  }
  // 4b. olympus-project-context playbook (AGENTS.md capability) present + stays zero-dependency
  const pc = join(playbooks, 'olympus-project-context')
  check(exists(join(pc, 'SKILL.md')), 'missing playbooks/olympus-project-context/SKILL.md')
  check(exists(join(pc, 'references', 'best-practices.md')),
    'missing playbooks/olympus-project-context/references/best-practices.md')
  check(exists(join(pc, 'references', 'template.md')),
    'missing playbooks/olympus-project-context/references/template.md')
  if (exists(join(pc, 'SKILL.md'))) {
    const pcText = read(join(pc, 'SKILL.md'))
    check(!pcText.includes('uv run') && !pcText.includes('_bmad'),
      "playbooks/olympus-project-context/SKILL.md must stay zero-dependency (no 'uv run' or '_bmad')")
  }
  // 4c. modern-web-guidance playbook present, guides/ non-empty, zero-dependency markdown-only.
  const mwg = join(playbooks, 'modern-web-guidance')
  check(exists(join(mwg, 'SKILL.md')), 'missing playbooks/modern-web-guidance/SKILL.md')
  const mwgGuides = join(mwg, 'guides')
  const mwgGuideFiles = isDir(mwgGuides) ? walkMarkdown(mwgGuides) : []
  check(mwgGuideFiles.length > 0,
    'playbooks/modern-web-guidance/guides is empty (expected markdown guides)')
  if (exists(join(mwg, 'SKILL.md'))) {
    const mwgText = read(join(mwg, 'SKILL.md'))
    check(!mwgText.includes('uv run') && !mwgText.includes('_bmad'),
      "playbooks/modern-web-guidance/SKILL.md must stay zero-dependency (no 'uv run' or '_bmad')")
  }
  // 4d. independent capabilities/ second skill root (ADR-A1 option B, Gate 2 decision):
  //     every preset also wires <pkg>/capabilities; each capabilities/*/SKILL.md has a
  //     frontmatter name == its dir name and kebab. Playbooks assertions above stay unchanged.
  const nCapabilityDirs = patch.split("'capabilities')").length - 1
  check(nCapabilityDirs === 8, `expected 8 skill dirs pointing at capabilities, found ${nCapabilityDirs}`)
  const capabilities = join(ROOT, 'capabilities')
  check(isDir(capabilities), 'missing capabilities/ root directory')
  const capSkills = listDir(capabilities)
    .filter((n) => isDir(join(capabilities, n)) && exists(join(capabilities, n, 'SKILL.md')))
  const capNames = new Set(capSkills)
  for (const need of REQUIRED_CAPABILITIES) {
    check(capNames.has(need), `missing P0 capability module: capabilities/${need}/SKILL.md`)
  }
  check(capSkills.length >= 6, `expected >=6 capability skills (6 P0), found ${capSkills.length}`)
  for (const cdir of capSkills) {
    const fm = frontmatterText(join(capabilities, cdir, 'SKILL.md'))
    const nm = fm !== null ? frontmatterField(fm, 'name') : null
    check(nm !== null, `capabilities/${cdir}/SKILL.md missing frontmatter name`)
    check(nm === cdir,
      `capabilities/${cdir}/SKILL.md frontmatter name ${pyRepr(nm)} != dir name ${pyRepr(cdir)}`)
    check(Boolean(nm) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(nm || ''),
      `capabilities/${cdir}/SKILL.md name ${pyRepr(nm)} is not kebab-case`)
    const desc = fm !== null ? frontmatterField(fm, 'description') : null
    check(Boolean(desc && desc.trim()),
      `capabilities/${cdir}/SKILL.md frontmatter missing/empty description ` +
      '(skill would be untriggerable in the catalog)')
    const when = fm !== null ? frontmatterField(fm, 'whenToUse') : null
    check(Boolean(when && when.trim()),
      `capabilities/${cdir}/SKILL.md frontmatter missing/empty whenToUse`)
    const meta = fm !== null ? metadataFields(fm) : {}
    check(Boolean((meta.domain || '').trim()),
      `capabilities/${cdir}/SKILL.md frontmatter missing metadata.domain`)
    check(Boolean((meta.priority || '').trim()),
      `capabilities/${cdir}/SKILL.md frontmatter missing metadata.priority`)
  }

  // 4e. deterministic module evals: run every capabilities/*/scripts/run_evals.mjs so a
  //     green verify.mjs in CI covers ALL capability modules (not just the router).
  const hasNode = spawnSync(process.execPath, ['-v'], { encoding: 'utf-8' }).status === 0
  check(hasNode, 'node is required to run capability module evals (deterministic layer)')
  const ranEvalModules = []
  if (isDir(capabilities) && hasNode) {
    const evalModules = listDir(capabilities)
      .filter((n) => isDir(join(capabilities, n)) && exists(join(capabilities, n, 'scripts', 'run_evals.mjs')))
      .sort()
    const missingRunner = [...REQUIRED_RUN_EVAL_MODULES].filter((m) => !evalModules.includes(m)).sort()
    check(missingRunner.length === 0,
      `missing scripts/run_evals.mjs in capability modules: ${pyList(missingRunner)}`)
    for (const mod of evalModules) {
      const script = join(capabilities, mod, 'scripts', 'run_evals.mjs')
      const rv = spawnSync(process.execPath, [script], { cwd: join(capabilities, mod), encoding: 'utf-8' })
      if (rv.status === 0) {
        ranEvalModules.push(mod)
        console.log(`  [eval-ok] ${mod}/run_evals.mjs (exit 0)`)
      } else {
        check(false, `${mod}/scripts/run_evals.mjs failed ${fmtExit(rv)}: ${tail(rv, 400)}`)
      }
    }
  }

  // 4e-2. upstream drift report self-test: the zero-dependency drift script proves itself on a
  //      throwaway temp git repo (bare origin + clone; upstream ahead 1 => behind=1; aligned => 0/0).
  //      Only --self-test is wired into CI; real-repo scanning stays a manual read-only step.
  const driftScript = join(ROOT, 'scripts', 'upstream_drift.mjs')
  check(exists(driftScript), 'missing scripts/upstream_drift.mjs (upstream drift report)')
  if (exists(driftScript) && hasNode) {
    const dt = spawnSync(process.execPath, [driftScript, '--self-test'], { encoding: 'utf-8' })
    check(dt.status === 0, 'upstream_drift.mjs --self-test failed ' + fmtExit(dt) + ': ' + tail(dt, 600))
  }

  // 4f. capability-router reference module present (SKILL/references/scripts/SOURCE + evals)
  const router = join(capabilities, 'capability-router')
  for (const rel of ['SKILL.md', 'references/capability-index.yaml', 'references/routing-rules.md',
    'scripts/validate_selection.mjs', 'SOURCE.md']) {
    check(exists(join(router, rel)), `missing capabilities/capability-router/${rel}`)
  }
  //     zero-dependency validator: run it on every eval fixture; exit must match expect.exit
  const vsel = join(router, 'scripts', 'validate_selection.mjs')
  const routerEvalsDir = join(router, 'evals')
  let routerFixtureCount = 0
  if (exists(vsel) && hasNode) {
    const fixtures = listDir(routerEvalsDir).filter((n) => n.endsWith('.json')).sort()
    routerFixtureCount = fixtures.length
    check(fixtures.length >= 5,
      `expected >=5 capability-router eval fixtures, found ${fixtures.length}`)
    for (const fx of fixtures) {
      const fxPath = join(routerEvalsDir, fx)
      let exp
      try { exp = (JSON.parse(read(fxPath)).expect || {}).exit } catch { exp = undefined }
      const rv = spawnSync(process.execPath, [vsel, fxPath], { encoding: 'utf-8' })
      if (typeof exp === 'number') {
        check(rv.status !== null && (rv.status === 0) === (exp === 0),
          `validate_selection on ${fx} ${fmtExit(rv)} != expect.exit ${exp}: ${tail(rv, 300)}`)
      } else {
        check(rv.status === 0 || rv.status === 1,
          `validate_selection on ${fx} crashed ${fmtExit(rv)}: ${(rv.stderr || rv.stdout || '').trim().slice(-300)}`)
      }
    }
    console.log(`  [router] validate_selection × ${routerFixtureCount} fixtures (expect.exit asserted)`)
  }

  // 4g. fixture category coverage: every module with an evals/ dir must cover all 5
  //     categories. Category is read from each fixture's `category` field; when absent
  //     (cap-task-coordination encodes it via filename/kind), resolve via CATEGORY_ALIASES.
  if (isDir(capabilities)) {
    for (const cdir of listDir(capabilities).filter((n) => isDir(join(capabilities, n))).sort()) {
      const evd = join(capabilities, cdir, 'evals')
      if (!isDir(evd)) continue
      const fixtures = listDir(evd).filter((n) => n.endsWith('.json')).sort()
      if (fixtures.length === 0) continue
      const seenCats = new Set()
      for (const fx of fixtures) {
        let doc
        try { doc = JSON.parse(read(join(evd, fx))) } catch { continue }
        let cat = doc.category
        if (!REQUIRED_EVAL_CATEGORIES.includes(cat)) {
          const hay = (fx.replace(/\.json$/, '') + ' ' + String(doc.kind || '')).toLowerCase()
          const toks = new Set(hay.split(/[^a-z]+/))
          cat = null
          for (const t of toks) {
            if (t in CATEGORY_ALIASES) { cat = CATEGORY_ALIASES[t]; break }
          }
        }
        if (REQUIRED_EVAL_CATEGORIES.includes(cat)) seenCats.add(cat)
      }
      const missingCats = REQUIRED_EVAL_CATEGORIES.filter((c) => !seenCats.has(c))
      check(fixtures.length >= 5, `capabilities/${cdir}/evals has ${fixtures.length} fixtures (<5)`)
      check(missingCats.length === 0,
        `capabilities/${cdir}/evals missing category coverage: ${pyList(missingCats)} ` +
        `(saw ${pyList([...seenCats].sort())})`)
    }
  }

  // 4h. skill-catalog convergence gate (issue #28): offline structural check that every
  //     shadows/targets.json active target has a disable-model-invocation placeholder and
  //     that 'shadows' is wired into all 8 presets. The LIVE catalog assertion
  //     (--assert against a real session) is a HUMAN release step, never CI (no session in CI).
  const checkSkillCatalog = join(ROOT, 'scripts', 'check_skill_catalog.mjs')
  check(exists(checkSkillCatalog), 'missing scripts/check_skill_catalog.mjs (skill-catalog gate)')
  if (exists(checkSkillCatalog) && hasNode) {
    const sc = spawnSync(process.execPath, [checkSkillCatalog, '--check-files'], { encoding: 'utf-8' })
    check(sc.status === 0, 'check_skill_catalog.mjs --check-files failed ' + fmtExit(sc) + ': ' + tail(sc, 600))
  }

  // 5. display metadata
  for (const loc of ['en', 'zh']) {
    const p = join(ROOT, 'locale', `${loc}.json`)
    check(exists(p), `missing locale/${loc}.json`)
    if (exists(p)) {
      try {
        const meta = JSON.parse(read(p)).meta || {}
        check(Boolean(meta.title) && Boolean(meta.description),
          `locale/${loc}.json missing meta.title/description`)
      } catch (e) {
        errors.push(`locale/${loc}.json invalid JSON: ${e.message}`)
      }
    }
  }
  check(exists(join(ROOT, 'icon.svg')), 'missing icon.svg')
  const pkg = JSON.parse(read(join(ROOT, 'package.json')))
  check(pkg.version === '0.2.6', `unexpected version ${pkg.version} (expected 0.2.6)`)
  check(Boolean(pkg && pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch),
    'package.json missing dsh.bundle.patch')

  // 7. per-row plugin list identity: each preset mounts its own thin module + locale so
  //    DSH's Plugins list shows the role name/description instead of the shared
  //    "@deepseek-ai/dsh-agent-preset" text.
  const expectedRows = {
    'squad-lead': ['squad-lead', 'Olympus Squad · 调度', 'Olympus Squad · Lead'],
    'analyst': ['analyst', 'Olympus · Apollo 业务分析师', 'Olympus · Apollo (Analyst)'],
    'pm': ['pm', 'Olympus · Prometheus 产品经理', 'Olympus · Prometheus (PM)'],
    'po': ['po', 'Olympus · Themis 产品负责人', 'Olympus · Themis (PO)'],
    'ux': ['ux', 'Olympus · Ariadne UX 设计师', 'Olympus · Ariadne (UX)'],
    'architect': ['architect', 'Olympus · Athena 架构师', 'Olympus · Athena (Architect)'],
    'dev': ['dev', 'Olympus · Hephaestus 开发者', 'Olympus · Hephaestus (Dev)'],
    'tea': ['tea', 'Olympus · Argus 测试架构师', 'Olympus · Argus (Test)'],
  }
  const pkgExports = pkg.exports || {}
  const seenTitles = { en: new Set(), zh: new Set() }
  for (const [preset, [role, zhTitle, enTitle]] of Object.entries(expectedRows)) {
    const expectedTitle = { zh: zhTitle, en: enTitle }
    const moduleName = `dsh-olympus/presets/${role}`
    check(patch.includes(`- id: preset-${preset}\n      name: '${moduleName}'`),
      `preset-${preset} should mount ${moduleName}`)
    const idx = join(ROOT, 'presets', role, 'index.js')
    check(exists(idx), `missing presets/${role}/index.js`)
    if (exists(idx)) {
      check(read(idx).includes('export { default }'),
        `presets/${role}/index.js should re-export the preset module`)
    }
    check(`./presets/${role}` in pkgExports, `package.json exports missing ./presets/${role}`)
    check(`./presets/${role}/locale/*.json` in pkgExports,
      `package.json exports missing ./presets/${role}/locale/*.json`)
    check(`./presets/${role}/icon` in pkgExports, `package.json exports missing ./presets/${role}/icon`)
    for (const loc of ['en', 'zh']) {
      const lp = join(ROOT, 'presets', role, 'locale', `${loc}.json`)
      check(exists(lp), `missing presets/${role}/locale/${loc}.json`)
      if (!exists(lp)) continue
      let meta
      try { meta = JSON.parse(read(lp)).meta || {} } catch (e) {
        errors.push(`presets/${role}/locale/${loc}.json invalid JSON: ${e.message}`)
        continue
      }
      const title = meta.title
      check(title === expectedTitle[loc],
        `presets/${role}/locale/${loc}.json title ${pyRepr(title)} != expected ${pyRepr(expectedTitle[loc])}`)
      check(Boolean((meta.description || '').trim()),
        `presets/${role}/locale/${loc}.json missing meta.description`)
      if (title) seenTitles[loc].add(title)
    }
  }
  const nRows = Object.keys(expectedRows).length
  for (const loc of ['en', 'zh']) {
    check(seenTitles[loc].size === nRows,
      `per-row ${loc} titles are not all distinct (${seenTitles[loc].size}/${nRows})`)
  }
  check('@deepseek-ai/dsh-agent-preset' in (pkg.peerDependencies || {}),
    'package.json should declare @deepseek-ai/dsh-agent-preset as a peer dependency')
  check(((pkg.peerDependenciesMeta || {})['@deepseek-ai/dsh-agent-preset'] || {}).optional !== true,
    '@deepseek-ai/dsh-agent-preset must not be an optional peer (rows hard-import it)')

  // 8. client half (picker filter): the only mechanism that hides member presets is
  //    client.js, discovered via the bare-package host row + dsh.client + exports.
  check(patch.includes("- id: agent-teams\n      name: 'dsh-olympus'"),
    "cordis patch missing the bare 'agent-teams' host row that loads client.js")
  check(pkg.dsh && pkg.dsh.client && pkg.dsh.client.platform === 'web',
    "package.json missing dsh.client with platform 'web'")
  check('.' in pkgExports, "package.json exports missing '.'")
  check('./client' in pkgExports, "package.json exports missing './client'")
  const files = pkg.files || []
  for (const need of ['client.js', 'index.js']) {
    check(files.includes(need), `package.json files missing ${need}`)
    check(exists(join(ROOT, need)) && fs.statSync(join(ROOT, need)).size > 0,
      `${need} missing or empty`)
  }
  //    The Host half also auto-enables Agent Teams for the squad-lead preset;
  //    assert its syntax and its zero-dependency behavior test too.
  check(read(join(ROOT, 'index.js')).includes('apply'),
    'index.js should export the auto-enable hook (apply)')
  if (hasNode) {
    const r = spawnSync(process.execPath, ['--check', join(ROOT, 'client.js')], { encoding: 'utf-8' })
    check(r.status === 0, 'client.js failed node --check: ' + (r.stderr || r.stdout || '').trim())
    const t = spawnSync(process.execPath, [join(ROOT, 'scripts', 'test_client.mjs')], { encoding: 'utf-8' })
    check(t.status === 0, 'client.js behavior test failed: ' + (t.stderr || t.stdout || '').trim())
    const hr = spawnSync(process.execPath, ['--check', join(ROOT, 'index.js')], { encoding: 'utf-8' })
    check(hr.status === 0, 'index.js failed node --check: ' + (hr.stderr || hr.stdout || '').trim())
    const ht = spawnSync(process.execPath, [join(ROOT, 'scripts', 'test_host.mjs')], { encoding: 'utf-8' })
    check(ht.status === 0, 'index.js behavior test failed: ' + (ht.stderr || ht.stdout || '').trim())
  }

  // 9. zero-dependency squad kit (R1): validator + protocol playbook, and validator --self-test
  const validator = join(ROOT, 'scripts', 'squad_validate.mjs')
  check(exists(validator), 'missing scripts/squad_validate.mjs')
  check(exists(join(ROOT, 'playbooks', 'olympus-squad-protocol', 'SKILL.md')),
    'missing playbooks/olympus-squad-protocol/SKILL.md')
  if (exists(validator) && hasNode) {
    // removal/hide semantics ↔ 用户授权 rule self-test (story-055): red fixture MUST
    // fail, green MUST pass — its own exit 0 means the red/green pair was asserted.
    const st = spawnSync(process.execPath, [validator, '--self-test'], { encoding: 'utf-8' })
    check(st.status === 0, 'squad_validate.mjs --self-test failed ' + fmtExit(st) + ': ' + tail(st, 600))
  }

  // 10. capability-boundary gate (issue-02b): per-preset fs/bash/jobs/web/control/subagent
  //     matrix. check_presets.mjs parses the GENERATED patch against the single-source
  //     squad.roles.json and exits non-zero on any boundary violation (leader fs three-key
  //     false, no member tool-subagent, etc.). Its non-zero exit is surfaced here so the
  //     entrypoint fails honestly; tolerated KNOWN-GAPs (issue #6 pending) are echoed.
  const checkPresets = join(ROOT, 'scripts', 'check_presets.mjs')
  check(exists(checkPresets), 'missing scripts/check_presets.mjs (capability-boundary gate)')
  if (exists(checkPresets) && hasNode) {
    const cp = spawnSync(process.execPath, [checkPresets], { encoding: 'utf-8' })
    check(cp.status === 0,
      'check_presets.mjs failed ' + fmtExit(cp) + ': ' + tail(cp, 600))
    for (const line of (cp.stdout || '').split('\n')) {
      if (line.includes('KNOWN-GAP')) console.log('  ' + line.trim())
    }
  }

  // 11. reference-integrity gate (issue-11 · 09a): pins the one phase-gate command the
  //     whole squad copies verbatim from the protocol + one pure capability-index set
  //     comparison (index id set == capabilities/<dir>/SKILL.md frontmatter name set).
  //     Deliberately does NOT parse arbitrary Markdown paths/placeholders/links (09b).
  const checkGateCmd = join(ROOT, 'scripts', 'check_gate_cmd.mjs')
  check(exists(checkGateCmd), 'missing scripts/check_gate_cmd.mjs (reference-integrity gate)')
  if (exists(checkGateCmd) && hasNode) {
    const gc = spawnSync(process.execPath, [checkGateCmd], { encoding: 'utf-8' })
    check(gc.status === 0, 'check_gate_cmd.mjs failed ' + fmtExit(gc) + ': ' + tail(gc, 600))
    for (const line of (gc.stdout || '').split('\n')) {
      if (line.trim()) console.log('  ' + line.trim())
    }
  }

  // 12. product-view pack ledger (issue-05 / 03b): npm pack --dry-run asserts the packed
  //     product ⊇ a DERIVED required set and product ∩ {node_modules,.git} = ∅. SKIP (exit 2,
  //     npm unavailable / pack env failure) is surfaced as a failure too — never silently green.
  const checkPack = join(ROOT, 'scripts', 'check_pack.mjs')
  check(exists(checkPack), 'missing scripts/check_pack.mjs (product-view pack ledger)')
  if (exists(checkPack) && hasNode) {
    const pk = spawnSync(process.execPath, [checkPack], { encoding: 'utf-8' })
    if (pk.status === 0) {
      for (const line of (pk.stdout || '').split('\n')) {
        if (line.trim()) console.log('  ' + line.trim())
      }
    } else if (pk.status === 2) {
      check(false, 'check_pack.mjs SKIP (cannot verify product view, treated as NOT green): ' + tail(pk, 400))
    } else {
      check(false, 'check_pack.mjs failed ' + fmtExit(pk) + ': ' + tail(pk, 600))
    }
  }

  // 13. naming gate (issue-12 identity rename): the product identity layer
  //     (package name, preset ids, preset-card titles) must not carry the BMad brand
  //     (upstream TRADEMARK.md: MIT covers code, not the brand). Runs as its own script
  //     so the two negative paths (id back to bmad-, title back to BMAD) are cheap to replay.
  const checkNaming = join(ROOT, 'scripts', 'check_naming.mjs')
  check(exists(checkNaming), 'missing scripts/check_naming.mjs (naming gate)')
  if (exists(checkNaming) && hasNode) {
    const nm = spawnSync(process.execPath, [checkNaming], { encoding: 'utf-8' })
    check(nm.status === 0, 'check_naming.mjs failed ' + fmtExit(nm) + ': ' + tail(nm, 600))
  }

  // 14. prototype verification gate (issue #19 / internal issue-14): the static layer of
  //     check_prototype.mjs is deterministic, offline, zero-dependency and needs neither
  //     Chrome nor olympus-output/ — so CI runs ONLY its --self-test (per-rule red/green
  //     fixtures). The real-prototype static run and the --browser CDP layer are a HUMAN
  //     step (see playbooks/olympus-ux/SKILL.md 原型交付硬 gate), never wired into CI.
  const checkPrototype = join(ROOT, 'scripts', 'check_prototype.mjs')
  check(exists(checkPrototype), 'missing scripts/check_prototype.mjs (prototype verification gate)')
  if (exists(checkPrototype) && hasNode) {
    const pt = spawnSync(process.execPath, [checkPrototype, '--self-test'], { encoding: 'utf-8' })
    check(pt.status === 0, 'check_prototype.mjs --self-test failed ' + fmtExit(pt) + ': ' + tail(pt, 600))
  }
  // 14b. prototype browser-flag pin (issue #36): `--use-mock-keychain` is what keeps real Chrome
  //     from touching the macOS Keychain (and popping the "cannot find keychain" dialog). It is
  //     used only by runBrowser(), which --self-test never reaches, so deleting the flag left the
  //     whole gate green. Pin it statically: the flag must live inside the CHROME_HEADLESS_ARGS
  //     constant, and the Linux-only `password-store` fallback (excluded by the issue) must not.
  //     Scope = the sliced constant block, NOT the whole file: the string also appears in the file
  //     header / --help / comments, so a whole-file grep would pass even after the flag was removed.
  if (exists(checkPrototype)) {
    const protoSrc = read(checkPrototype)
    const argsStart = protoSrc.indexOf('const CHROME_HEADLESS_ARGS = [')
    const argsEnd = argsStart === -1 ? -1 : protoSrc.indexOf(']', argsStart)
    check(argsStart !== -1 && argsEnd !== -1,
      'scripts/check_prototype.mjs: cannot locate the `const CHROME_HEADLESS_ARGS = [ ... ]` block, '
      + 'so the --use-mock-keychain pin cannot be asserted (restore that constant, '
      + 'then re-run: node scripts/verify.mjs)')
    if (argsStart !== -1 && argsEnd !== -1) {
      const argsBlock = protoSrc.slice(argsStart, argsEnd)
      check(argsBlock.includes('--use-mock-keychain'),
        'scripts/check_prototype.mjs: CHROME_HEADLESS_ARGS is missing --use-mock-keychain — without it '
        + 'real Chrome writes to ~/Library and pops the macOS "cannot find keychain" dialog (issue #36). '
        + 'Fix: add \'--use-mock-keychain\' to the CHROME_HEADLESS_ARGS array, then re-run: node scripts/verify.mjs')
      check(!argsBlock.includes('password-store'),
        'scripts/check_prototype.mjs: CHROME_HEADLESS_ARGS must not carry a password-store flag — that is '
        + 'the Linux-side fallback, not the macOS fix, and issue #36 excludes it. '
        + 'Fix: remove it from the CHROME_HEADLESS_ARGS array, then re-run: node scripts/verify.mjs')
      if (argsBlock.includes('--use-mock-keychain') && !argsBlock.includes('password-store')) {
        console.log('  [proto-flags] CHROME_HEADLESS_ARGS: --use-mock-keychain present, no password-store')
      }
    }
  }

  // 15. skill-description trigger-contract gate (story-064 · V0 decision): check_skill_descriptions.mjs
  //     is offline / deterministic / zero-dependency and the same class as check_gate_cmd / check_naming.
  //     It was the only sibling contract gate missing from this sole CI entry, and it is exactly what
  //     caught the f2e-spec/java-guidance fixture drift (story-063) — un-wired, that drift could slide
  //     into a release unnoticed.
  const checkDesc = join(ROOT, 'scripts', 'check_skill_descriptions.mjs')
  check(exists(checkDesc), 'missing scripts/check_skill_descriptions.mjs (trigger-contract gate)')
  if (exists(checkDesc) && hasNode) {
    const ds = spawnSync(process.execPath, [checkDesc], { encoding: 'utf-8' })
    check(ds.status === 0, 'check_skill_descriptions.mjs failed ' + fmtExit(ds) + ': ' + tail(ds, 600))
  }

  // 16. bundled reference-integrity gate (story-064): every playbook pointer to a bundled reference
  //     doc (reference(s)/**.md) or script (**.mjs with a path) must resolve to an existing file.
  //     A renamed/deleted reference file would otherwise leave a playbook telling agents to read or
  //     run something that no longer exists — silent rot that no other gate catches. Narrow scope:
  //     placeholders / URLs / wildcards are skipped, so no false positives.
  const checkBundledRefs = join(ROOT, 'scripts', 'check_bundled_refs.mjs')
  check(exists(checkBundledRefs), 'missing scripts/check_bundled_refs.mjs (bundled reference-integrity gate)')
  if (exists(checkBundledRefs) && hasNode) {
    const br = spawnSync(process.execPath, [checkBundledRefs], { encoding: 'utf-8' })
    check(br.status === 0, 'check_bundled_refs.mjs failed ' + fmtExit(br) + ': ' + tail(br, 600))
    for (const line of (br.stdout || '').split('\n')) {
      if (line.trim()) console.log('  ' + line.trim())
    }
  }

  // 17. upstream v7.2.0 absorbed ideas (A10–A15 · story-113): the six prose ideas landed by
  //     story-110/111/112 are human-read evidence only. Nothing in CI would notice if a later
  //     edit deleted that prose, so this gate would stay green over a hollow playbook — the same
  //     F1 failure mode story-027 fixed for the eval corpus (a check that is not load-bearing).
  //     Zero-dependency: read the four target docs and assert each idea's key judgement tokens are
  //     still literally present. A missing token names the idea + the file + the token, so the
  //     failure is actionable without diffing the docs.
  //
  //     Strength limit — accepted, not a pending defect (review-epic-037.md major, disposition:
  //     accept the ceiling + register it explicitly here). What this assertion proves is that the
  //     wording is still there, NOT that the wording is still correct or complete. If someone keeps
  //     the keywords but hollows out the explanatory prose around them, this gate stays green. That
  //     is the inherent ceiling of a grep-style assertion and it cannot be removed by adding more
  //     tokens — more tokens only widen the keyword net, they still cannot judge whether the prose
  //     between them still carries the idea. So treat this block as a regression guardrail (it
  //     catches silent deletion) and keep judging the quality of the substance through independent
  //     review; do not read a green line here as "the idea is still fully stated".
  const requireTokens = (idea, relPath, tokens) => {
    const abs = join(ROOT, relPath)
    if (!exists(abs)) {
      check(false, `story-113 ${idea}: missing ${relPath} — cannot assert ${pyList(tokens)}. `
        + 'Restore the file (or re-scope this assertion), then re-run: node scripts/verify.mjs')
      return
    }
    const text = read(abs)
    const missing = tokens.filter((t) => !text.includes(t))
    check(missing.length === 0,
      `story-113 ${idea}: ${relPath} no longer states ${pyList(missing)} — that wording is the only `
      + 'carrier of this idea, so deleting it silently hollows the playbook while every other gate '
      + 'stays green. Fix: restore the wording (if the idea legitimately moved, move this assertion '
      + 'with it), then re-run: node scripts/verify.mjs')
  }

  // A10 需求句式：先判触发形态（判形态在前、选句式在后）
  requireTokens('A10 触发形态', 'playbooks/olympus-prd/SKILL.md',
    ['触发形态', '非期望条件', '判不出形态'])
  // A11 受控语言：技术条文 vs 叙事文档（写作规范单一真源）
  requireTokens('A11 受控语言', 'playbooks/authoring-for-agents/SKILL.md',
    ['一词一义', '点名谁在做', '一句一个要求', '可核对的边界', '叙事文档豁免', '自然人声'])
  // A11 AC 层指针（Q2：受控语言只进写作规范；AC 粒度另有判据，两者对象不同）
  requireTokens('A11 AC 层指针', 'playbooks/authoring-for-agents/SKILL.md',
    ['ac-granularity', '不互相替代'])
  // A12 编号即引用契约（稳定编号 + 短标签，跨文档逐字沿用）
  requireTokens('A12 编号契约', 'playbooks/olympus-prd/SKILL.md',
    ['逐字沿用', '2–5 词短标签', '短标签', '废弃的号不复用'])
  // A13 持久能力 ↔ 交付切片（能力矩阵：是功能不是能力）
  requireTokens('A13 能力矩阵', 'playbooks/olympus-prd/SKILL.md',
    ['持久能力', '交付切片', '能力矩阵', '功能不是能力'])
  // A14 检查器分级（可判定项判红、启发式退出码保持 0、严格模式才升级）
  requireTokens('A14 检查器分级', 'playbooks/authoring-for-agents/SKILL.md',
    ['可判定的判红阻断', '退出码保持 0', '严格模式'])
  // A15 推回力度按赌注缩放（先判赌注，再决定问多狠）
  requireTokens('A15 赌注缩放', 'playbooks/olympus-research/SKILL.md',
    ['低赌注', '高赌注', '先判赌注'])
  // 指针组：单一真源 + 指针、不复制规则（访谈门控 ↔ 赌注缩放；架构 ↔ 受控语言）
  requireTokens('指针·cap-requirements-grilling', 'capabilities/cap-requirements-grilling/SKILL.md',
    ['问不问', '问多狠'])
  requireTokens('指针·olympus-architecture', 'playbooks/olympus-architecture/SKILL.md',
    ['authoring-for-agents'])
  // 归属组：上游 v7.2.0 pin 必须留在 ATTRIBUTION.md，否则「已复核至」的结论失去出处
  requireTokens('归属·ATTRIBUTION', 'ATTRIBUTION.md', ['c978bf85'])
  console.log('  CHECK ABSORBED IDEAS: OK (A10–A15 judgement tokens + 2 pointers + attribution pin '
    + 'still present in olympus-prd / authoring-for-agents / olympus-research / olympus-architecture / '
    + 'cap-requirements-grilling / ATTRIBUTION)')

  // 18. skill-layout gate (B1a/B1b): the skill tree must keep one canonical layout — SKILL.md as
  //     the entry, reference(s)/** as bundled docs, workflow.md + step-NN-*.md as the step table —
  //     so a migration cannot leave a skill half-moved (both layouts live, entry pointing nowhere).
  //     check_skill_layout.mjs owns the layout rules and its own red/green fixtures; this block only
  //     asserts its exit code so the single CI entry (node scripts/verify.mjs) fails honestly.
  //     Same shape as the squad_validate.mjs gate above: plain run + --self-test.
  const checkSkillLayout = join(ROOT, 'scripts', 'check_skill_layout.mjs')
  check(exists(checkSkillLayout), 'missing scripts/check_skill_layout.mjs (skill-layout gate)')
  if (exists(checkSkillLayout) && hasNode) {
    const sl = spawnSync(process.execPath, [checkSkillLayout], { encoding: 'utf-8' })
    check(sl.status === 0,
      'check_skill_layout.mjs failed ' + fmtExit(sl) + ': ' + tail(sl, 600))
    for (const line of (sl.stdout || '').split('\n')) {
      if (line.trim()) console.log('  ' + line.trim())
    }
    const slt = spawnSync(process.execPath, [checkSkillLayout, '--self-test'], { encoding: 'utf-8' })
    check(slt.status === 0,
      'check_skill_layout.mjs --self-test failed ' + fmtExit(slt) + ': ' + tail(slt, 600))
  }

  if (errors.length) {
    console.log('VERIFY FAILED:')
    for (const e of errors) console.log('  -', e)
    process.exit(1)
  }
  console.log(`VERIFY OK: ${presetRows.length} presets, ${delegates.length} delegates`)
  console.log(`  deterministic capability evals: run_evals × ${ranEvalModules.length} modules `
    + `${pyList([...ranEvalModules].sort())}; router validate_selection × ${routerFixtureCount} fixtures`)
}

main()
