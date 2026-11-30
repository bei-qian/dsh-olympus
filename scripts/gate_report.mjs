#!/usr/bin/env node
/**
 * gate_report.mjs — 阶段门统一测量脚本（story-083）。零依赖，只用 node:child_process + node:fs。
 *
 * 为什么存在：手搓 shell 管道测门禁两次读错——
 *   ① `grep -oE "'.+'"` 贪婪匹配把 37 词读成 6；
 *   ② `printf ... "$(basename "$f")" "$?"` 里命令替换先执行，把 `$?` 重置为 0，
 *      导致 router 负例 fixture 被读成 exit 0，险些误判「风险门失效」。
 * 因此：每项用 spawnSync 单独起进程、单独取 `status`（绝不用 shell 命令替换拼串），
 * 退出码只来自子进程 status，不从 stdout 文本里反推。
 *
 * 门禁项（各自独立捕 exit）：
 *   1) scripts/verify.mjs                                  期望 exit 0
 *   2) scripts/squad_validate.mjs <bmad-output>             期望 exit 0（默认 ../bmad-output，可用 --bmad-output 覆盖）
 *   3) scripts/check_prototype.mjs --self-test              期望 exit 0
 *   4) capabilities/capability-router/evals/*.json 逐个跑 validate_selection.mjs，
 *      与 fixture 的 expect.exit 比对（fixture 是 {expect, record} 包装）
 * 关键计数（只读、非门禁，结果列显示 INFO）：playbook / skill 目录 / trigger fixture 条目 / SLOP tell 词表。
 *
 * node 解析：子进程一律用 process.execPath（本脚本自身就是 node），不依赖 PATH。
 *
 * 用法：
 *   node scripts/gate_report.mjs                 人读表格；全 PASS → exit 0，任一 FAIL → exit 1
 *   node scripts/gate_report.mjs --json          机读对象（同一份结果）：`verdict`（整体结论）/ `fail_count`（失败门禁项数）/
 *                                                `exit` / `items[]`（门禁项 `expect_exit`+`actual_exit`，计数项 `value`）/ `counts`
 *   node scripts/gate_report.mjs --self-test     用桩命令证明「子项失败能被识别、整体 exit 1」
 *   node scripts/gate_report.mjs --bmad-output <dir>
 *   node scripts/gate_report.mjs --help
 *
 * 本机 PATH 无 node 时：用 node 绝对路径调用，例如
 *   "$(command -v node)" scripts/gate_report.mjs  或 DSH 自带 runtime 的 node 绝对路径。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const NODE = process.execPath
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROUTER = path.join(ROOT, 'capabilities/capability-router')
const VALIDATE_SELECTION = path.join(ROUTER, 'scripts/validate_selection.mjs')
const CHECK_PROTOTYPE = path.join(ROOT, 'scripts/check_prototype.mjs')

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = {
    json: false,
    selfTest: false,
    help: false,
    bmadOutput: path.resolve(ROOT, '..', 'bmad-output'),
    error: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--json') opts.json = true
    else if (a === '--self-test') opts.selfTest = true
    else if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--bmad-output') {
      const v = argv[++i]
      if (!v) opts.error = '--bmad-output requires a directory'
      else opts.bmadOutput = path.resolve(v)
    } else opts.error = `unknown argument: ${a}`
  }
  return opts
}

// ---------------------------------------------------------------------------
// 子进程执行：一次 spawnSync = 一次独立 exit 捕获
// ---------------------------------------------------------------------------
function runNode(script, args = [], cwd = ROOT) {
  // 子进程再 spawn `node` 时（如 verify.mjs 自身探测 PATH）也能找到同一个 node：
  // 把 process.execPath 所在目录前置进子进程 PATH，调用方无需预先配 PATH。
  const env = { ...process.env, PATH: `${path.dirname(NODE)}${path.delimiter}${process.env.PATH || ''}` }
  const r = spawnSync(NODE, [script, ...args], { cwd, encoding: 'utf8', env })
  return {
    status: r.status, // number | null（null = 被信号杀掉 / 起不来）
    signal: r.signal || null,
    error: r.error ? (r.error.code || r.error.message) : null,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
  }
}

function actualOf(r) {
  if (r.error) return `spawn error: ${r.error}`
  if (r.status === null) return `killed by ${r.signal}`
  return String(r.status)
}

function tailOf(r, n = 240) {
  const s = (r.stderr || r.stdout || '').trim()
  return s.length > n ? '…' + s.slice(-n) : s
}

// 单个门禁项的判定：pass 只看「子进程 status === 期望 exit」，不看输出文本。
function gateResult(item) {
  const r = item.run()
  const actual = actualOf(r)
  const pass = !r.error && r.status !== null && r.status === item.expect
  return {
    id: item.id,
    kind: 'gate',
    label: item.label,
    expect: item.expect,
    actual,
    pass,
    output: pass ? '' : tailOf(r),
  }
}

// ---------------------------------------------------------------------------
// 关键计数（只读、非门禁）：稳健解析，不用贪婪正则
// ---------------------------------------------------------------------------
function countDirsWithFile(dir, fileName) {
  if (!existsSync(dir)) return null
  let n = 0
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    try {
      if (statSync(full).isDirectory() && existsSync(path.join(full, fileName))) n++
    } catch {
      /* unreadable entry: not a counted dir */
    }
  }
  return n
}

function countTriggerEntries() {
  const file = path.join(ROOT, 'evals/trigger/fixture.json')
  if (!existsSync(file)) return null
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const skills = Array.isArray(data.skills) ? data.skills : []
  const pos = skills.reduce((a, s) => a + (Array.isArray(s.should_trigger) ? s.should_trigger.length : 0), 0)
  const neg = skills.reduce((a, s) => a + (Array.isArray(s.should_not_trigger) ? s.should_not_trigger.length : 0), 0)
  return { skills: skills.length, entries: pos + neg, pos, neg }
}

// SLOP 默认词表在 scripts/check_prototype.mjs 的 `const SLOP_WORDS_DEFAULT = [` 块内。
// 逐行解析、按行内成对引号计数（`/'[^']*'/g` 是线性、不吃跨引号内容），不整体贪婪匹配。
function countSlopWords() {
  const file = CHECK_PROTOTYPE
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
  const marker = 'const SLOP_WORDS_DEFAULT = ['
  const start = text.indexOf(marker)
  if (start < 0) return null
  const end = text.indexOf('\n]', start)
  if (end < 0) return null
  let total = 0
  let cjk = 0
  for (const line of text.slice(start + marker.length, end).split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('//')) continue
    for (const m of t.matchAll(/'([^']*)'/g)) {
      total++
      if (/[\u4e00-\u9fff]/.test(m[1])) cjk++
    }
  }
  return { total, cjk }
}

function countResult(item) {
  let value = null
  let detail = ''
  try {
    const v = item.count()
    if (v && typeof v === 'object') {
      value = Object.values(v)[0]
      detail = Object.entries(v).map(([k, n]) => `${k}=${n}`).join(' · ')
    } else {
      value = v
    }
  } catch (e) {
    detail = `count error: ${e.message}`
  }
  return {
    id: item.id,
    kind: 'count',
    label: item.label,
    expect: null,
    actual: value === null ? 'n/a' : String(value),
    detail,
    pass: true,
  }
}

// ---------------------------------------------------------------------------
// 门禁清单
// ---------------------------------------------------------------------------
function relDisplay(p) {
  const rel = path.relative(ROOT, p)
  return rel && !rel.startsWith('..') ? rel : p
}

function readFixture(fixture) {
  try {
    const data = JSON.parse(readFileSync(fixture, 'utf8'))
    const exit = data && data.expect && data.expect.exit
    if (typeof exit !== 'number') return { expect: null, why: 'fixture has no expect.exit number' }
    return { expect: exit, why: '' }
  } catch (e) {
    return { expect: null, why: `fixture unreadable: ${e.message}` }
  }
}

function routerFixtureItems() {
  if (!existsSync(ROUTER)) return []
  const evalsDir = path.join(ROUTER, 'evals')
  if (!existsSync(evalsDir)) return []
  const files = readdirSync(evalsDir).filter((n) => n.endsWith('.json')).sort()
  return files.map((name) => {
    const fixture = path.join(evalsDir, name)
    const { expect, why } = readFixture(fixture)
    return {
      id: `router:${name.replace(/\.json$/, '')}`,
      label: `router fixture ${name}`,
      expect,
      invalid: why,
      run: () => runNode(VALIDATE_SELECTION, [fixture]),
    }
  })
}

function buildItems(opts) {
  const items = [
    {
      id: 'verify',
      label: 'scripts/verify.mjs',
      expect: 0,
      run: () => runNode(path.join(ROOT, 'scripts/verify.mjs')),
    },
    {
      id: 'squad_validate',
      label: `scripts/squad_validate.mjs ${relDisplay(opts.bmadOutput)}`,
      expect: 0,
      run: () => runNode(path.join(ROOT, 'scripts/squad_validate.mjs'), [opts.bmadOutput]),
    },
    {
      id: 'check_prototype',
      label: 'scripts/check_prototype.mjs --self-test',
      expect: 0,
      run: () => runNode(CHECK_PROTOTYPE, ['--self-test']),
    },
    ...routerFixtureItems(),
  ]
  const counts = [
    { id: 'count:playbooks', label: 'playbook 目录数', count: () => countDirsWithFile(path.join(ROOT, 'playbooks'), 'SKILL.md') },
    { id: 'count:skills', label: 'capability skill 目录数', count: () => countDirsWithFile(path.join(ROOT, 'capabilities'), 'SKILL.md') },
    { id: 'count:trigger', label: 'trigger fixture 条目数', count: countTriggerEntries },
    { id: 'count:slop', label: 'SLOP tell 词表条数', count: countSlopWords },
  ]
  return { gateItems: items, countItems: counts }
}

function evaluate(gateItems) {
  const results = []
  for (const item of gateItems) {
    if (item.invalid) {
      // fixture 本身读不出 expect.exit：不能静默跳过，算 FAIL（测量缺失 = 红）。
      const r = item.run()
      results.push({
        id: item.id,
        kind: 'gate',
        label: item.label,
        expect: null,
        actual: `${actualOf(r)} (expect unreadable)`,
        pass: false,
        output: item.invalid,
      })
      continue
    }
    results.push(gateResult(item))
  }
  return results
}

// ---------------------------------------------------------------------------
// 渲染
// ---------------------------------------------------------------------------
function displayWidth(s) {
  let w = 0
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0)
    w += (cp >= 0x1100 && (cp <= 0x115f || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f))) ? 2 : 1
  }
  return w
}

function pad(s, width) {
  return String(s) + ' '.repeat(Math.max(0, width - displayWidth(s)))
}

function renderTable(rows) {
  const header = ['项', '期望', '实际', '结果']
  const body = rows.map((r) => [
    r.label,
    r.kind === 'count' ? '—' : r.expect === null ? 'expect.exit' : String(r.expect),
    r.actual,
    r.kind === 'count' ? 'INFO' : r.pass ? 'PASS' : 'FAIL',
  ])
  const widths = header.map((h, i) => Math.max(displayWidth(h), ...body.map((b) => displayWidth(b[i]))))
  const line = (cells) => '  ' + cells.map((c, i) => (i === cells.length - 1 ? c : pad(c, widths[i]))).join('  ')
  const sep = '  ' + widths.map((w) => '-'.repeat(w)).join('  ')
  const out = [line(header), sep, ...body.map(line)]
  return out.join('\n')
}

function stripFooter(r) {
  // 去掉子脚本自己的尾部状态行，只留第一处不匹配的证据行。
  return r.output.split('\n').filter((l) => l.trim()).slice(-3).join(' | ')
}

function reportText(rows) {
  const fails = rows.filter((r) => r.kind === 'gate' && !r.pass)
  const counts = rows.filter((r) => r.kind === 'count')
  const lines = [renderTable(rows)]
  for (const c of counts) if (c.detail) lines.push(`  · ${c.label}: ${c.detail}`)
  for (const f of fails) {
    lines.push(`  ✗ ${f.label} — expect ${f.expect === null ? 'expect.exit' : f.expect}, got ${f.actual}`)
    const d = stripFooter(f)
    if (d) lines.push(`    ${d}`)
  }
  lines.push('')
  lines.push(fails.length ? `GATE: FAIL (${fails.length})` : 'GATE: PASS')
  return lines.join('\n')
}

function reportJson(opts, rows, bmadOutput) {
  const counts = {}
  for (const r of rows) if (r.kind === 'count') counts[r.id.replace(/^count:/, '')] = r.actual
  const fails = rows.filter((r) => r.kind === 'gate' && !r.pass)
  return {
    schema_version: 1,
    generator: 'scripts/gate_report.mjs',
    story: 'story-083',
    node: process.version,
    node_exec_path: NODE,
    bmad_output: bmadOutput,
    verdict: fails.length ? 'FAIL' : 'PASS', // 整体结论（只由门禁项决定）
    fail_count: fails.length, // 失败门禁项数，与 verdict 分开表达
    exit: fails.length ? 1 : 0,
    items: rows.map((r) =>
      r.kind === 'count'
        ? // 计数项不是子进程，没有 exit/期望值，用 value 表达读数
          {
            id: r.id,
            kind: r.kind,
            label: r.label,
            value: r.actual,
            status: 'INFO',
            detail: r.detail || r.output || '',
          }
        : {
            id: r.id,
            kind: r.kind,
            label: r.label,
            expect_exit: r.expect,
            actual_exit: r.actual,
            status: r.pass ? 'PASS' : 'FAIL',
            detail: r.detail || r.output || '',
          },
    ),
    counts,
  }
}

// ---------------------------------------------------------------------------
// --self-test：只用桩命令，证明「子项失败 → 被识别 → 整体 exit 1」
// ---------------------------------------------------------------------------
function selfTest() {
  const cases = [
    {
      name: '桩命令 exit 0，期望 0',
      expect: 0,
      code: 'process.exit(0)',
      want: true,
    },
    {
      name: '桩命令 stdout 打印 "GATE: PASS" 但 exit 1，期望 0',
      expect: 0,
      code: "console.log('GATE: PASS'); process.exit(1)",
      want: false,
    },
    {
      name: '桩命令 exit 0，期望 1（期望比对生效）',
      expect: 1,
      code: 'process.exit(0)',
      want: false,
    },
  ]
  const results = cases.map((c) => {
    const r = runNode('-e', [c.code])
    const actual = actualOf(r)
    const pass = !r.error && r.status !== null && r.status === c.expect
    return { ...c, actual, pass }
  })
  const gateExit = results.every((r) => r.pass) ? 0 : 1
  const asserts = [
    ['子项成功被识别为 PASS', results[0].pass === true],
    ['子项失败被识别（不看 stdout 文本，只看 status）', results[1].pass === false && results[1].actual === '1'],
    ['期望 exit 比对生效', results[2].pass === false && results[2].actual === '0'],
    ['整体 exit 由子项结果算出 = 1', gateExit === 1],
  ]

  const rows = [
    ['桩命令 exit 0（期望 0）', '0', results[0].actual, results[0].pass ? 'PASS' : 'FAIL'],
    ['桩命令 exit 1 + stdout "GATE: PASS"（期望 0）', '0', results[1].actual, results[1].pass ? 'PASS' : 'FAIL'],
    ['桩命令 exit 0（期望 1）', '1', results[2].actual, results[2].pass ? 'PASS' : 'FAIL'],
    ['整体退出码（任一项 FAIL → 1）', '1', String(gateExit), gateExit === 1 ? 'PASS' : 'FAIL'],
  ]
  const width = Math.max(...rows.map((r) => displayWidth(r[0])))
  const out = ['GATE SELF-TEST（桩命令，不跑真实门禁）']
  for (const r of rows) out.push(`  ${pad(r[0], width)}  期望 ${r[1]}  实际 ${r[2]}  ${r[3]}`)
  const bad = asserts.filter(([, ok]) => !ok)
  for (const [name] of bad) out.push(`  ✗ ${name}`)
  out.push(bad.length ? 'GATE SELF-TEST: FAIL' : 'GATE SELF-TEST: PASS（失败识别 + 期望比对 + 整体 exit 均成立）')
  return { ok: bad.length === 0, text: out.join('\n') }
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------
function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.error) {
    console.error(`gate_report: ${opts.error}`)
    console.error('usage: node scripts/gate_report.mjs [--json] [--self-test] [--bmad-output <dir>] [--help]')
    process.exit(2)
  }
  if (opts.help) {
    console.log('usage: node scripts/gate_report.mjs [--json] [--self-test] [--bmad-output <dir>] [--help]')
    console.log('  runs verify / squad_validate / check_prototype --self-test / router fixtures, each with its own captured exit')
    console.log('  exit 0 = all PASS, exit 1 = any FAIL')
    return 0
  }
  if (opts.selfTest) {
    const st = selfTest()
    console.log(st.text)
    return st.ok ? 0 : 1
  }

  const { gateItems, countItems } = buildItems(opts)
  const rows = [...evaluate(gateItems), ...countItems.map(countResult)]
  const fails = rows.filter((r) => r.kind === 'gate' && !r.pass)

  if (opts.json) {
    console.log(JSON.stringify(reportJson(opts, rows, opts.bmadOutput), null, 2))
  } else {
    console.log(`节点: ${NODE}`)
    console.log(`bmad-output: ${opts.bmadOutput}`)
    console.log(reportText(rows))
  }
  return fails.length ? 1 : 0
}

process.exit(main())
