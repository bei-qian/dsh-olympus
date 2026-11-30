#!/usr/bin/env node
/**
 * check_prototype.mjs — 原型可验证门（GitHub issue #19 / internal issue-14）。零依赖，
 * 只用 node:* stdlib（fs / os / path / process / url / child_process）。
 *
 * 把「原型交付 = 可跑 + 有证据」变成确定性断言：
 *   - 静态层（常开、离线、无 Chrome、无第三方依赖）：P1–P6 六条规则；
 *   - 运行时层（--browser，可选）：起 headless Chrome，用 CDP（Node>=22 全局 WebSocket）
 *     在 1440/768/390/320 四档截图 + 收 console error + 校验五态开关 + 无横向溢出。
 *
 * 用法：
 *   node scripts/check_prototype.mjs <prototype-dir> [--html index.html] [--out <dir>]
 *   node scripts/check_prototype.mjs <prototype-dir> --browser [--widths 1440,768,390,320] [--chrome <path>]
 *   node scripts/check_prototype.mjs --self-test
 *
 * 钥匙串边界（issue #36）：本脚本**不会触碰系统钥匙串**。`--browser` 拉起的 headless Chrome
 * 固定带 `--use-mock-keychain`（macOS 用内存假钥匙串，不读写系统 Keychain）并使用独立临时
 * `--user-data-dir`，因此不会触发 macOS「找不到钥匙串」弹窗，也不会改动任何钥匙串设置。
 * 验收要浏览器证据时只用本脚本，不要裸起真实 Chrome（见 SETUP.md「macOS 钥匙串弹窗」）。
 *
 * 退出码：
 *   0 = 通过（含「运行时层未请求」）
 *   1 = 任一断言失败（逐条打印 `rule-id ✗ 说明（文件:行）`）
 *   2 = SKIP：`--browser` 被请求但找不到 Chrome（语义同 scripts/check_pack.mjs:28 的 SKIP；
 *       人工验收时必须原样转述 SKIP — 「没跑」与「跑了通过」不得混为一谈）
 *
 * 静态规则（常开，12 条；P13 需 --surface landing）：
 *   P1 external-url     全文不出现 http:// / https://（白名单 http://www.w3.org/ 的 XML 命名空间）、
 *                       不出现 @import、url() 里不出现带协议或协议相对的外链
 *   P2 external-img     <img>/<source> 的 src/srcset 不含 http(s)://、不含 // 协议相对地址
 *   P3 hex-outside-root 去掉所有 :root { … } 块后，裸 hex (#rgb/#rrggbb/#rrggbbaa) ≤ 12 个
 *   P4 emoji-icon       全文不出现 \p{Extended_Pictographic}（--allow-emoji 可放行，须在交付说明写理由）
 *   P5 od-id            data-od-id 出现 ≥1 次且值不重复；每个顶层 header/main/footer/section
 *                       （行首缩进 ≤2 空格的开始标签）都带 data-od-id（--od-ignore <子串> 可精确豁免）
 *   P6 content          去标签后的可见文本 ≥ 200 个字符，且不含 lorem ipsum / Feature one /
 *                       Sample content / TODO / 占位文案
 *
 * 落地页扩展（story-075 · epic-026，蒸馏自 taste-skill，零逐字；思想来源见
 * playbooks/landing-site-guidance/SOURCE.md）：
 *   P7 copy-residue     FAIL    AI/模板残留：[Company Name] / {{…}} / [NEED …] / 对话残留
 *                               （Certainly! / Here's the / As an AI …）/ 渲染页 markdown 记号
 *   P8 slop-word        WARN    AI 味词表（--slop-words 可替换；脚本内默认表为单一真源，
 *                               中文初版「待校准」）；含 two-fragment heading（`1. X. Y.` 形
 *                               标题 >1 个）子项
 *   P9 stale-year       WARN    版权年份 < 当前年份
 *   P10 img-dimensions  <img> 无 width/height（且 class 无 aspect-ratio 保护）：1–3 WARN、≥4 FAIL
 *   P11 lang-head       WARN    缺 <html lang> / 非空 <title> / meta description
 *   P12 one-system      WARN    按钮（button/.btn 选择器 + 内联 style）border-radius 种类 >1
 *                               （静态源码近似）
 *   P13 kind-effect     WARN    （仅 --surface landing）声明 data-page-type = product/service/place
 *                               的页面出现 <canvas> 或 WebGL（与 site-kind-routing.md §2 一致）
 *
 * 运行时规则（--browser）：
 *   R1 console-error    FAIL    console error / 未捕获异常
 *   R2 no-h-overflow    FAIL    各宽度 scrollWidth > innerWidth + 1
 *   R3 states           FAIL    五态开关缺失
 *   R4 320-overflow     FAIL    默认 widths 加 320 档；320 宽横向溢出
 *   R5 reduced-motion   FAIL    （仅 --surface landing）prefers-reduced-motion 下仍有运行中动画
 *   R6 landing-rhythm   WARN    （仅 --surface landing）hero 底 ≤ 1×viewport 且下一 section 顶
 *                               ≥ viewport；各 section 高 ∈ [1,2]×viewport
 *
 * 证据边界（如实标注）：浏览器层 R4–R6 在本机**未获得实跑证据**（CDP 握手失败，日志为
 * `RB ✗ CDP socket closed before reply`），其行为未验证，需在可完成握手的环境补跑红/绿。
 * 规则判据 / severity / 退出码语义不因此改动，`--browser` 被请求时也不静默跳过（照样执行并如实报错）。
 *
 * severity：FAIL ✗ 计入退出码 1；WARN ⚠ 只提示不影响退出码（落地页规则以「提示优先」为主）。
 *
 * 明确不做：不算对比度、不跑 axe、不做视觉 diff（当日那套 4 档/6 态/对比度取值是人工复跑，
 * 本脚本只固化「可重复的最小集」；要扩就另立）。
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RULES = [
  { id: 'P1', name: 'external-url' },
  { id: 'P2', name: 'external-img' },
  { id: 'P3', name: 'hex-outside-root' },
  { id: 'P4', name: 'emoji-icon' },
  { id: 'P5', name: 'od-id' },
  { id: 'P6', name: 'content' },
  { id: 'P7', name: 'copy-residue' },
  { id: 'P8', name: 'slop-word' },
  { id: 'P9', name: 'stale-year' },
  { id: 'P10', name: 'img-dimensions' },
  { id: 'P11', name: 'lang-head' },
  { id: 'P12', name: 'one-system' },
  { id: 'P13', name: 'kind-effect' },
]

// P8 slop-word 默认词表 = 单一真源（AC7）：不落第二份词表文件；--slop-words 可整体替换。
// 英文取「AI 味高频词」思想自写；中文为 2026-11 初版，**待校准**（票 story-075）。
// 规模如实记账：英文 15 + 中文 22 = 37 词；中文初版目标 20–30，本次补至 22（story-079）。
const SLOP_WORDS_DEFAULT = [
  // 英文（15）
  'unlock', 'unleash', 'elevate', 'seamless', 'effortless', 'empower', 'supercharge',
  'game-changer', 'cutting-edge', 'revolutionary', 'dive into', 'delve into',
  'tapestry', 'testament to', 'fast-paced',
  // 中文初版（22）· 待校准
  '赋能', '匠心', '焕新', '启航', '智汇', '一站式', '全方位', '无缝衔接', '臻选', '重新定义',
  '抓手', '闭环', '生态位', '护城河', '极致体验', '数字化转型', '新范式', '颠覆',
  '王炸', '天花板', '破圈', '出圈',
]

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function normalize(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function lineAt(text, index) {
  let line = 1
  const end = Math.min(index, text.length)
  for (let i = 0; i < end; i++) if (text[i] === '\n') line++
  return line
}

/** 把匹配到的块替换成等长空白（保留换行），使后续 index/行号仍指向原文。 */
function blankOut(text, regex) {
  return text.replace(regex, (block) => block.replace(/[^\n]/g, ' '))
}

// ---------------------------------------------------------------------------
// 静态层：返回 findings[]（每条含 id / rule / msg / line），空数组即全绿。
// ---------------------------------------------------------------------------
function runStatic(rawText, opts = {}) {
  const allowEmoji = !!opts.allowEmoji
  const odIgnore = Array.isArray(opts.odIgnore) ? opts.odIgnore.filter(Boolean) : []
  const surface = opts.surface === 'landing' ? 'landing' : 'default'
  const slopWords = (Array.isArray(opts.slopWords) && opts.slopWords.length)
    ? opts.slopWords.map((w) => String(w).trim()).filter(Boolean)
    : SLOP_WORDS_DEFAULT
  const text = normalize(rawText)
  const findings = []
  const add = (id, msg, index, sev = 'fail') => {
    const rule = RULES.find((r) => r.id === id)
    findings.push({ id, rule: `${id} ${rule.name}`, msg, line: lineAt(text, index), sev })
  }

  // ---- P1 external-url -----------------------------------------------------
  let m
  const urlRe = /https?:\/\/[^\s"'<>()]*/g
  while ((m = urlRe.exec(text)) !== null) {
    if (m[0].startsWith('http://www.w3.org/')) continue // XML/SVG 命名空间白名单
    add('P1', `外部 URL：${m[0].slice(0, 80)}`, m.index)
  }
  const importRe = /@import\b/g
  while ((m = importRe.exec(text)) !== null) add('P1', '@import 外链样式', m.index)
  const urlFnRe = /url\(\s*['"]?\s*(?:https?:)?\/\//g
  while ((m = urlFnRe.exec(text)) !== null) {
    if (/url\(\s*['"]?\s*https?:/i.test(m[0])) continue // 已由上面的 https 规则覆盖
    add('P1', 'url() 里引用协议相对外链', m.index)
  }

  // ---- P2 external-img -----------------------------------------------------
  const tagRe = /<(img|source)\b[^>]*>/gi
  while ((m = tagRe.exec(text)) !== null) {
    const tag = m[0]
    const attrRe = /\b(src|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi
    let a
    while ((a = attrRe.exec(tag)) !== null) {
      const attr = (a[1] || '').toLowerCase()
      const val = a[2] ?? a[3] ?? a[4] ?? ''
      const external = /https?:\/\//i.test(val) || /^\s*\/\//.test(val) || /[\s,]\/\//.test(val)
      if (external) add('P2', `<${m[1].toLowerCase()}> ${attr} 指向外链：${val.slice(0, 60)}`, m.index)
    }
  }

  // ---- P3 hex-outside-root -------------------------------------------------
  const withoutRoot = blankOut(text, /:root\b[^{]*\{[\s\S]*?\}/g)
  const hexRe = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g
  const hexes = []
  while ((m = hexRe.exec(withoutRoot)) !== null) hexes.push(m)
  if (hexes.length > 12) {
    add('P3', `:root 外裸 hex ${hexes.length} 个（阈值 ≤12）`, hexes[12].index)
  }

  // ---- P4 emoji-icon -------------------------------------------------------
  if (!allowEmoji) {
    const emojiRe = /\p{Extended_Pictographic}/gu
    while ((m = emojiRe.exec(text)) !== null) add('P4', `发现 emoji 图标：${m[0]}`, m.index)
  }

  // ---- P5 od-id ------------------------------------------------------------
  const odRe = /data-od-id\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
  const odValues = []
  while ((m = odRe.exec(text)) !== null) odValues.push(m[1] ?? m[2] ?? m[3] ?? '')
  if (odValues.length === 0) {
    add('P5', '全文没有任何 data-od-id', 0)
  } else {
    const seen = new Set()
    const dup = new Set()
    for (const v of odValues) {
      if (seen.has(v)) dup.add(v)
      seen.add(v)
    }
    if (dup.size) add('P5', `data-od-id 值重复：${[...dup].join(', ')}`, text.indexOf('data-od-id'))
  }
  // 顶层区域近似判据：行首缩进 ≤2 空格的 header/main/footer/section 开始标签必须带 data-od-id
  const offsets = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') offsets.push(i + 1)
  const lineArr = text.split('\n')
  for (let li = 0; li < lineArr.length; li++) {
    const line = lineArr[li]
    const ws = line.match(/^[ \t]*/)[0]
    const indent = ws.replace(/\t/g, '  ').length
    if (indent > 2) continue
    const afterWs = line.slice(ws.length)
    const tm = afterWs.match(/^<(header|main|footer|section)\b/i)
    if (!tm) continue
    const region = tm[1].toLowerCase()
    const tagStart = offsets[li] + ws.length
    const gt = text.indexOf('>', tagStart)
    const tagText = gt >= 0 ? text.slice(tagStart, gt + 1) : afterWs
    if (/data-od-id/.test(tagText)) continue
    if (odIgnore.some((s) => tagText.includes(s) || afterWs.includes(s))) continue
    add('P5', `顶层 <${region}> 缺 data-od-id`, tagStart)
  }

  // ---- P6 content ----------------------------------------------------------
  const stripped = text
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  // 去标签后的可见文本：visibleNL 保留换行（P7 markdown 记号用），visible 压成一行（P6/P8 用）
  const visibleNL = stripped
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
  const visible = visibleNL.replace(/\s+/g, ' ').trim()
  const compact = visible.replace(/\s+/g, '')
  if (compact.length < 200) {
    add('P6', `去标签后可见文本仅 ${compact.length} 字符（阈值 ≥200）`, 0)
  }
  const forbidden = [
    [/lorem ipsum/i, 'lorem ipsum'],
    [/feature one/i, 'Feature one'],
    [/sample content/i, 'Sample content'],
    [/\bTODO\b/, 'TODO'],
    [/占位文案/, '占位文案'],
  ]
  for (const [re, label] of forbidden) {
    const mm = re.exec(text)
    if (mm) add('P6', `含占位文案「${label}」`, mm.index)
  }

  // ---- P7 copy-residue（FAIL）-----------------------------------------------
  // AI/模板残留：占位符、对话残留、渲染页不应出现的 markdown 记号（匹配去标签后的可见文本）
  const residue = [
    [/\[Company Name\]/gi, '模板占位 [Company Name]'],
    [/\[公司名称\]/g, '模板占位 [公司名称]'],
    [/\{\{[^}\n]{1,80}\}\}/g, '模板占位 {{…}}'],
    [/\[NEED[^\]\n]{0,60}\]/g, '占位 [NEED …]'],
    [/Certainly[!,]/g, '对话残留（Certainly!）'],
    [/\bSure!,/g, '对话残留（Sure!,）'],
    [/Here's (the|your|a) /g, "对话残留（Here's the/your/a）"],
    [/\bI've (created|generated|built) /g, "对话残留（I've created/…）"],
    [/\bAs an AI\b/g, '对话残留（As an AI）'],
    [/\bHope this helps\b/g, '对话残留（Hope this helps）'],
    [/已为您(创建|生成|搭建)/g, '对话残留（已为您创建…）'],
    [/以下是(我|为您)(创建|生成|准备|搭建)/g, '对话残留（以下是我为您…）'],
    [/希望这(个|篇|段)?(对你|能)(有所)?帮助/g, '对话残留（希望这能帮到你）'],
  ]
  for (const [re, label] of residue) {
    const mm = re.exec(visible)
    if (mm) add('P7', label, Math.max(0, text.indexOf(mm[0].slice(0, 24))))
  }
  const mdMarks = [
    [/\*\*[^*\n]{1,60}\*\*/, '渲染页 markdown 加粗记号 **…**'],
    [/^\s*#{1,6} +\S/m, '渲染页 markdown 标题记号 #'],
    [/```/, '渲染页 markdown 代码围栏 ```'],
  ]
  for (const [re, label] of mdMarks) {
    const mm = re.exec(visibleNL)
    if (mm) add('P7', label, 0)
  }

  // ---- P8 slop-word（WARN；词表默认表 = SLOP_WORDS_DEFAULT，单一真源·待校准）----
  const slopHit = []
  for (const w of slopWords) {
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const re = /^[a-z]/i.test(w) ? new RegExp(`\\b${esc}\\b`, 'i') : new RegExp(esc)
    if (re.test(visible)) slopHit.push(w)
  }
  if (slopHit.length) {
    add('P8',
      `AI 味词命中 ${slopHit.length} 个（${slopHit.slice(0, 6).join('、')}${slopHit.length > 6 ? '…' : ''}；默认词表 ${slopWords.length} 词·待校准）`,
      Math.max(0, text.indexOf(slopHit[0])),
      'warn')
  }
  // 子项：two-fragment heading（形如「1. X. Y.」的双片段标题）> 1 个
  const hTagRe = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi
  let fragCount = 0
  let fragFirst = -1
  while ((m = hTagRe.exec(text)) !== null) {
    const t = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    if (/^\d{1,2}\.\s*\S.+?\.\s*\S/.test(t)) {
      fragCount++
      if (fragFirst < 0) fragFirst = m.index
    }
  }
  if (fragCount > 1) {
    add('P8', `two-fragment 标题 ${fragCount} 个（形如「1. X. Y.」，阈值 ≤1）`, fragFirst, 'warn')
  }

  // ---- P9 stale-year（WARN）--------------------------------------------------
  const thisYear = new Date().getFullYear()
  const cpRe = /(?:©|&copy;|Copyright|版权所有)[^<>\n]{0,40}?((?:19|20)\d{2})/gi
  while ((m = cpRe.exec(text)) !== null) {
    const y = parseInt(m[1], 10)
    if (y < thisYear) add('P9', `版权年份 ${y} 早于当前年份 ${thisYear}`, m.index, 'warn')
  }

  // ---- P10 img-dimensions（1–3 WARN、≥4 FAIL）--------------------------------
  const imgTagRe2 = /<img\b[^>]*>/gi
  const unguarded = []
  while ((m = imgTagRe2.exec(text)) !== null) {
    const tag = m[0]
    if (/\bwidth\s*=/i.test(tag) && /\bheight\s*=/i.test(tag)) continue
    const clsM = tag.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
    const classes = (clsM ? (clsM[1] ?? clsM[2]) : '').split(/\s+/).filter(Boolean)
    const guarded = classes.some((c) => {
      const esc = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`\\.${esc}[^{]*\\{[^}]*aspect-ratio`, 'i').test(text)
    })
    if (!guarded) unguarded.push(m.index)
  }
  if (unguarded.length >= 4) {
    add('P10', `无尺寸保护的 <img> ${unguarded.length} 个（阈值 ≥4 → FAIL）`, unguarded[0])
  } else if (unguarded.length >= 1) {
    add('P10', `无尺寸保护的 <img> ${unguarded.length} 个（1–3 → WARN）`, unguarded[0], 'warn')
  }

  // ---- P11 lang-head（WARN）--------------------------------------------------
  const headMissing = []
  if (!/<html\b[^>]*\blang\s*=\s*["']?[^\s"'>]+/i.test(text)) headMissing.push('<html lang>')
  if (!/<title\b[^>]*>[^<]*\S[^<]*<\/title>/i.test(text)) headMissing.push('<title>')
  if (!/(<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["'][^"']*\S[^"']*["']|<meta\b[^>]*content\s*=\s*["'][^"']*\S[^"']*["'][^>]*name\s*=\s*["']description["'])/i.test(text)) {
    headMissing.push('meta description')
  }
  if (headMissing.length) add('P11', `缺 ${headMissing.join('、')}`, 0, 'warn')

  // ---- P12 one-system（WARN；静态源码近似：button/.btn 选择器 + 内联 style）----
  const cssAll = [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((x) => x[1]).join('\n')
  const radii = new Set()
  let rr
  const cssRuleRe = /([^{}]+)\{([^}]*)\}/g
  while ((rr = cssRuleRe.exec(cssAll)) !== null) {
    if (!/\b(button|\.btn)\b/i.test(rr[1])) continue
    const br = rr[2].match(/border-radius\s*:\s*([^;]+)/i)
    if (br) radii.add(br[1].trim().toLowerCase().replace(/\s+/g, ' '))
  }
  const btnInlineRe = /<button\b[^>]*style\s*=\s*"([^"]*)"/gi
  while ((m = btnInlineRe.exec(text)) !== null) {
    const br = m[1].match(/border-radius\s*:\s*([^;]+)/i)
    if (br) radii.add(br[1].trim().toLowerCase().replace(/\s+/g, ' '))
  }
  if (radii.size > 1) {
    add('P12', `按钮 border-radius 出现 ${radii.size} 种（${[...radii].join(' / ')}）`, 0, 'warn')
  }

  // ---- P13 kind-effect（WARN；仅 --surface landing）---------------------------
  // page-type 声明：data-page-type 属性（单一真源 = story-074 site-kind-routing.md §2）
  if (surface === 'landing') {
    const kindM = text.match(/data-page-type\s*=\s*["']([a-z-]+)["']/i)
    const kind = kindM ? kindM[1].toLowerCase() : null
    if (kind && ['product', 'service', 'place'].includes(kind)) {
      const cv = /<canvas\b/i.exec(text)
      const gl = /getContext\(\s*['"]webgl2?['"]|WebGLRenderingContext/i.exec(text)
      if (cv || gl) {
        add('P13', `page-type=${kind} 的页面出现 ${cv ? '<canvas>' : 'WebGL'}（声明了实体类 page-type 就别上重特效）`, (cv || gl).index, 'warn')
      }
    }
  }

  findings.sort((a, b) => (a.id === b.id ? a.line - b.line : a.id < b.id ? -1 : 1))
  return findings
}

// ---------------------------------------------------------------------------
// --self-test：合法 fixture 应全绿；对 P1–P6 各注入一次违规，每次都必须在目标规则上变红
// （且只为该规则变红，证明规则互不串味）。这是静态层「红/绿都被证明过」的确定性证据。
// ---------------------------------------------------------------------------
function baseFixture() {
  return `<!DOCTYPE html>
<html lang="zh">
<head>
<meta charset="UTF-8">
<meta name="description" content="脚本确定性自测用最小原型页，含足够可见正文，不引用任何外部资源。">
<title>原型自测 fixture</title>
<style>
:root { --bg:#ffffff; --fg:#222222; --accent:#0066cc; --muted:#6b7280; }
body { margin:0; background:var(--bg); color:var(--fg); font-family:system-ui,sans-serif; }
</style>
</head>
<body>
<header data-od-id="hdr">
  <h1>看板原型自测页</h1>
  <p>这是一个用于脚本确定性自测的最小原型页面，包含足够数量的可见正文，用来验证静态检查脚本在合法输入下能够全部通过。</p>
</header>
<main data-od-id="main">
  <section data-od-id="sec-a">
    <h2>任务列表</h2>
    <p>第一列承载待办事项，第二列承载进行中的工作，第三列承载已经完成的条目。</p>
    <p>本页不引用任何外部资源，不使用表情符号作为图标，颜色尽量收敛在根变量里，并且每个顶层区域都带有可溯源的标识。</p>
    <p>补充说明：这一页同时用于演示三个宽度下的布局，但脚本本身只做离线的静态断言，不依赖浏览器、不访问网络、也不读取任何第三方依赖。</p>
  </section>
</main>
<footer data-od-id="ftr">
  <p>页脚说明：本页仅用于检查脚本自身的红绿自测，不面向真实用户，也不构成任何产品交付内容。</p>
</footer>
</body>
</html>
`
}

function selfTest() {
  console.log('SELF-TEST: check_prototype 静态层（合法 fixture 应绿；P1–P6 各注入一次应红在该规则上）')
  let ok = true
  const base = baseFixture()

  const baseFindings = runStatic(base)
  if (baseFindings.length === 0) {
    console.log('  legal fixture: PASS ✓（P1–P6 全绿）')
  } else {
    ok = false
    console.log('  legal fixture: FAIL ✗ — 期望 0 条，实得：')
    for (const f of baseFindings) console.log(`    ${f.rule} ✗ ${f.msg}（line ${f.line}）`)
  }

  const injections = [
    {
      id: 'P1',
      label: 'external-url（注入 https 外链 script）',
      text: base.replace('</body>', '<script src="https://example.com/x.js"></script>\n</body>'),
    },
    {
      id: 'P2',
      label: 'external-img（注入协议相对 img）',
      text: base.replace('</body>', '<img src="//example.com/x.png" alt="x" width="80" height="80">\n</body>'),
    },
    {
      id: 'P3',
      label: 'hex-outside-root（:root 外注入 13 个 hex）',
      text: base.replace(
        '</style>',
        '.x{color:#111111;background:#222222;border-color:#333333;outline-color:#444444;fill:#555555;'
          + 'stroke:#666666;box-shadow:0 0 0 #777777;text-shadow:0 0 0 #888888;caret-color:#999999;'
          + 'accent-color:#aaaaaa;--a:#bbbbbb;--b:#cccccc;--c:#dddddd}\n</style>',
      ),
    },
    {
      id: 'P4',
      label: 'emoji-icon（注入一个 🚀）',
      text: base.replace('看板原型自测页', '看板原型自测页 🚀'),
    },
    {
      id: 'P5',
      label: 'od-id（删掉 header/footer 的 data-od-id）',
      text: base.replace(' data-od-id="hdr"', '').replace(' data-od-id="ftr"', ''),
    },
    {
      id: 'P6',
      label: 'content（正文换成 lorem ipsum）',
      text: base
        .replace(/<header[\s\S]*?<\/header>/, '<header data-od-id="hdr"><p>lorem ipsum</p></header>')
        .replace(/<main[\s\S]*?<\/main>/, '<main data-od-id="main"><section data-od-id="sec-a"><p>lorem ipsum dolor sit amet</p></section></main>')
        .replace(/<footer[\s\S]*?<\/footer>/, '<footer data-od-id="ftr"><p>lorem ipsum</p></footer>'),
    },
  ]

  for (const inj of injections) {
    const f = runStatic(inj.text)
    const ids = new Set(f.map((x) => x.id))
    if (ids.has(inj.id) && ids.size === 1) {
      const first = f.find((x) => x.id === inj.id)
      console.log(`  inject ${inj.label}: RED on ${inj.id} ✓（${first.msg}）`)
    } else if (ids.has(inj.id)) {
      ok = false
      console.log(`  inject ${inj.label}: RED on ${inj.id} 但误伤其它规则 ${[...ids].filter((i) => i !== inj.id).join(',')} ✗`)
    } else {
      ok = false
      console.log(`  inject ${inj.label}: 未在 ${inj.id} 变红（实得 ${[...ids].join(',') || 'none'}）✗`)
    }
  }

  // ---- story-075 新规则段（追加在 P1–P6 对照之后，不动上方任何旧行）-----------
  console.log('SELF-TEST: 落地页扩展（story-075）：P7–P13 各注入一次应红在该规则上；R4–R6 见 --browser 实跑')
  const NEW_IDS = ['P7', 'P8', 'P9', 'P10', 'P11', 'P12', 'P13']
  const newBase = baseFindings.filter((f) => NEW_IDS.includes(f.id))
  if (newBase.length === 0) {
    console.log('  legal fixture (P7–P12 默认面): PASS ✓（新增规则 0 条）')
  } else {
    ok = false
    console.log('  legal fixture (P7–P12 默认面): FAIL ✗ — 期望 0 条，实得：')
    for (const f of newBase) console.log(`    ${f.rule} ✗ ${f.msg}（line ${f.line}）`)
  }
  const p13Base = runStatic(base, { surface: 'landing' }).filter((f) => f.id === 'P13')
  if (p13Base.length === 0) {
    console.log('  legal fixture (P13, --surface landing): PASS ✓（无 page-type 声明即不触发）')
  } else {
    ok = false
    console.log('  legal fixture (P13, --surface landing): FAIL ✗ — 期望 0 条，实得：')
    for (const f of p13Base) console.log(`    ${f.rule} ✗ ${f.msg}（line ${f.line}）`)
  }

  const newInjections = [
    {
      id: 'P7',
      label: 'copy-residue（注入 {{user_name}} / Certainly! / **重点**）',
      text: base.replace('</body>', '<p>{{user_name}}</p><p>Certainly!</p><p>**重点**</p>\n</body>'),
    },
    {
      id: 'P8',
      label: 'slop-word（注入「赋能」「无缝衔接」「极致体验」）',
      text: base.replace('</body>', '<p>赋能千行百业，无缝衔接，打造极致体验。</p>\n</body>'),
    },
    {
      id: 'P9',
      label: 'stale-year（注入 Copyright 2024）',
      text: base.replace('</footer>', '  <p>Copyright 2024 Example Studio</p>\n</footer>'),
    },
    {
      id: 'P10',
      label: 'img-dimensions（注入 4 个无尺寸 <img>，≥4 → FAIL）',
      text: base.replace('</body>', '<img src="a.png" alt="a"><img src="b.png" alt="b"><img src="c.png" alt="c"><img src="d.png" alt="d">\n</body>'),
    },
    {
      id: 'P11',
      label: 'lang-head（去掉 <html lang>）',
      text: base.replace('<html lang="zh">', '<html>'),
    },
    {
      id: 'P12',
      label: 'one-system（注入两种按钮 border-radius）',
      text: base.replace('</style>', 'button.primary{border-radius:4px}\nbutton.ghost{border-radius:9999px}\n</style>'),
    },
    {
      id: 'P13',
      label: 'kind-effect（--surface landing：data-page-type=product + <canvas>）',
      surface: 'landing',
      text: base.replace('<html lang="zh">', '<html lang="zh" data-page-type="product">').replace('</body>', '<canvas id="fx"></canvas>\n</body>'),
    },
  ]

  for (const inj of newInjections) {
    const f = runStatic(inj.text, { surface: inj.surface })
    const ids = new Set(f.map((x) => x.id))
    if (ids.has(inj.id) && ids.size === 1) {
      const first = f.find((x) => x.id === inj.id)
      console.log(`  inject ${inj.label}: RED on ${inj.id} ✓（${first.msg}）`)
    } else if (ids.has(inj.id)) {
      ok = false
      console.log(`  inject ${inj.label}: RED on ${inj.id} 但误伤其它规则 ${[...ids].filter((i) => i !== inj.id).join(',')} ✗`)
    } else {
      ok = false
      console.log(`  inject ${inj.label}: 未在 ${inj.id} 变红（实得 ${[...ids].join(',') || 'none'}）✗`)
    }
  }

  // P13 双面对照：同注入在默认面必须 0 条（P13 仅 --surface landing 生效）
  const p13Inj = newInjections.find((x) => x.id === 'P13')
  const defIds = new Set(runStatic(p13Inj.text).map((x) => x.id))
  if (defIds.size === 0 && !defIds.has('P13')) {
    console.log('  kind-effect 默认面对照: PASS ✓（同 fixture 默认面 0 条 —— P13 仅 --surface landing）')
  } else {
    ok = false
    console.log(`  kind-effect 默认面对照: FAIL ✗（默认面实得 ${[...defIds].join(',')}）`)
  }

  console.log('  browser rules R4–R6: SKIPPED in --self-test（离线静态层不启动浏览器；浏览器层需 --browser 实跑，见 story-075 验证节）')

  console.log(ok ? 'SELF-TEST PASS' : 'SELF-TEST FAIL')
  return ok
}

// ---------------------------------------------------------------------------
// 运行时层（--browser，可选）：Chrome 四级回退 → CDP（Node>=22 全局 WebSocket）。
// 找不到 Chrome 时 exit 2 SKIP（不硬编码单一路径）。
// ---------------------------------------------------------------------------

// headless 启动 flag 的单一真源（调用方不得各自拼）：runBrowser() 只在此之上追加
// `--user-data-dir=<临时目录>` 与 `about:blank`。
//
// `--use-mock-keychain`（issue #36 防复发点）：在 macOS 上让 Chromium 用**内存假钥匙串**，
// 完全不触碰系统 Keychain（OSCrypt / `Chrome Safe Storage`）。缺了它，真实 Chrome 在 DSH 的
// workspace-write 沙箱里会因 `~/Library` 写入被拒而触发 SecurityAgent「找不到钥匙串」弹窗，
// 且主按钮「还原为默认」会破坏本机本来健康的默认钥匙串设置。
// 注：Linux 侧的「密码存储回退」开关不是 macOS 的修法，故不在此列（issue #36 明确排除）。
const CHROME_HEADLESS_ARGS = [
  '--headless=new',
  '--use-mock-keychain',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-gpu',
]

function findChrome(explicit) {
  const tried = []
  const candidates = []
  if (explicit) candidates.push(explicit)
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH)
  if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium')
    candidates.push('/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary')
  } else if (process.platform === 'win32') {
    const bases = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env['LOCALAPPDATA']]
    for (const b of bases.filter(Boolean)) {
      candidates.push(path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      candidates.push(path.join(b, 'Chromium', 'Application', 'chrome.exe'))
    }
  } else {
    candidates.push('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser')
  }
  for (const c of candidates) {
    tried.push(c)
    if (c.includes('/') || c.includes('\\')) {
      try {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) return { path: c, tried }
      } catch { /* ignore */ }
    } else {
      const which = spawnSync('which', [c], { encoding: 'utf-8' })
      if (which.status === 0 && which.stdout.trim()) return { path: which.stdout.trim(), tried }
    }
  }
  return { path: null, tried }
}

/**
 * 极简 CDP over WebSocket 客户端（零依赖，Node>=22 全局 WebSocket）。
 * 每条命令带超时；socket 关闭/报错时把未决命令全部 reject —— 这样渲染进程崩溃
 * （Inspector.targetCrashed）时脚本会**如实失败**而不是静默挂起/退出 0。
 */
function cdpClient(wsUrl, { timeoutMs = 8000 } = {}) {
  const ws = new WebSocket(wsUrl)
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()
  const rejectAll = (err) => {
    for (const { reject } of pending.values()) reject(err)
    pending.clear()
  }
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve())
    ws.addEventListener('error', () => reject(new Error('CDP WebSocket error')))
  })
  ws.addEventListener('close', () => rejectAll(new Error('CDP socket closed before reply')))
  ws.addEventListener('message', (ev) => {
    let msg
    try { msg = JSON.parse(ev.data) } catch { return }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'))
      else resolve(msg.result)
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) || []) fn(msg.params)
    }
  })
  const send = (method, params = {}) => {
    const id = nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending.has(id)) { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }
      }, timeoutMs)
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v) },
        reject: (e) => { clearTimeout(timer); reject(e) },
      })
      ws.send(JSON.stringify({ id, method, params }))
    })
  }
  const on = (method, fn) => {
    const arr = listeners.get(method) || []
    arr.push(fn)
    listeners.set(method, arr)
  }
  const once = (method) => new Promise((resolve) => {
    const fn = (p) => {
      listeners.set(method, (listeners.get(method) || []).filter((f) => f !== fn))
      resolve(p)
    }
    on(method, fn)
  })
  const close = () => { try { ws.close() } catch { /* ignore */ } }
  return { ready, send, on, once, close }
}

async function runBrowser(opts, htmlPath) {
  const found = findChrome(opts.chrome)
  if (!found.path) {
    console.log(`SKIP: 找不到 Chrome（尝试过：${found.tried.join(', ')}）`)
    return { skip: true, reason: 'chrome-missing' }
  }
  if (typeof WebSocket === 'undefined') {
    console.log('SKIP: 当前 Node 无全局 WebSocket（需 Node >= 22）')
    return { skip: true, reason: 'no-websocket' }
  }

  const widths = String(opts.widths || '1440,768,390,320')
    .split(',').map((w) => parseInt(w.trim(), 10)).filter((n) => Number.isFinite(n) && n > 0)
  const states = String(opts.states || 'normal,loading,error,readonly,empty')
    .split(',').map((s) => s.trim()).filter(Boolean)
  const demoAttr = opts.demoAttr || 'data-demo'
  const protoName = path.basename(path.dirname(htmlPath)) || 'prototype'
  const outDir = opts.out ? path.resolve(opts.out) : path.join(os.tmpdir(), 'prototype-shots', protoName)
  fs.mkdirSync(outDir, { recursive: true })
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'proto-cdp-'))
  const fileUrl = pathToFileURL(htmlPath).href

  // flag 只在 CHROME_HEADLESS_ARGS 里维护；此处仅拼接本次运行特有的参数
  // （临时 profile 目录 + CDP 端口 + 空白起始页）。
  const args = [
    ...CHROME_HEADLESS_ARGS,
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ]
  const child = spawn(found.path, args, { stdio: 'ignore' })
  const findings = []
  const consoleErrors = []
  let client = null
  let crashed = false
  try {
    // 1) 等 DevToolsActivePort 出现并读端口
    const portFile = path.join(userDataDir, 'DevToolsActivePort')
    const deadline = Date.now() + 15000
    let port = null
    while (Date.now() < deadline) {
      if (fs.existsSync(portFile)) {
        const first = fs.readFileSync(portFile, 'utf-8').split('\n')[0].trim()
        if (first) { port = parseInt(first, 10); break }
      }
      await delay(150)
    }
    if (!port) throw new Error('Chrome 未在 15s 内暴露 DevToolsActivePort')

    // 2) 取 page target
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    const target = list.find((t) => t.type === 'page')
    if (!target || !target.webSocketDebuggerUrl) throw new Error('/json/list 无可用 page target')

    // 3) 连 CDP 并启用域
    client = cdpClient(target.webSocketDebuggerUrl)
    await client.ready
    await client.send('Page.enable')
    await client.send('Runtime.enable')
    await client.send('Log.enable')
    client.on('Runtime.exceptionThrown', (p) => {
      const d = p && p.exceptionDetails
      consoleErrors.push((d && (d.exception && d.exception.description)) || (d && d.text) || 'exception')
    })
    client.on('Log.entryAdded', (p) => {
      const e = p && p.entry
      if (e && e.level === 'error') consoleErrors.push(`${e.source || ''} ${e.text || ''}`.trim())
    })
    client.on('Inspector.targetCrashed', () => { crashed = true })

    // 4) 逐宽度：切设备指标 → 导航 → 等 load → 断言 → 截图（含五态）
    for (const width of widths) {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width, height: 900, deviceScaleFactor: 1, mobile: width < 640,
      })
      const loaded = client.once('Page.loadEventFired')
      await client.send('Page.navigate', { url: fileUrl })
      await Promise.race([loaded, delay(8000)])

      // R2 no-h-overflow（320 档溢出单列为 R4）
      const ov = await client.send('Runtime.evaluate', {
        expression: 'document.documentElement.scrollWidth <= window.innerWidth + 1',
        returnByValue: true,
      })
      if (!(ov && ov.result && ov.result.value === true)) {
        const id = width === 320 ? 'R4' : 'R2'
        findings.push({ id, msg: `宽度 ${width} 出现横向溢出（scrollWidth > innerWidth + 1）`, sev: 'fail' })
      }

      // R6 landing-rhythm（首档桌面宽度度量一次；WARN）
      if (opts.surface === 'landing' && width === widths[0]) {
        const geo = await client.send('Runtime.evaluate', {
          expression: `(() => {
            const vh = window.innerHeight
            const secs = Array.from(document.querySelectorAll('body section'))
            if (!secs.length) return { noSection: true, vh }
            const rect = (el) => el.getBoundingClientRect()
            return {
              vh,
              heroBottom: rect(secs[0]).bottom + window.scrollY,
              nextTop: secs[1] ? rect(secs[1]).top + window.scrollY : null,
              heights: secs.map((s) => rect(s).height),
            }
          })()`,
          returnByValue: true,
        })
        const g = (geo && geo.result && geo.result.value) || {}
        if (g.noSection) {
          findings.push({ id: 'R6', msg: '未找到 <body> 下的 <section>，无法度量 landing 节奏', sev: 'warn' })
        } else {
          if (g.heroBottom > g.vh + 2) findings.push({ id: 'R6', msg: `hero 底 ${(g.heroBottom / g.vh).toFixed(2)}×viewport，超过 1×viewport（${Math.round(g.vh)}px）`, sev: 'warn' })
          if (g.nextTop !== null && g.nextTop < g.vh - 2) findings.push({ id: 'R6', msg: `下一 section 顶 ${(g.nextTop / g.vh).toFixed(2)}×viewport，侵入首屏（应 ≥ 1×viewport）`, sev: 'warn' })
          const bad = g.heights.map((h, i) => ({ h, i })).filter((x) => x.h < g.vh - 2 || x.h > 2 * g.vh + 2)
          if (bad.length) findings.push({ id: 'R6', msg: `${bad.length} 个 section 高不在 [1,2]×viewport（如 #${bad[0].i} = ${Math.round(bad[0].h)}px / ${Math.round(g.vh)}px）`, sev: 'warn' })
        }
      }

      // R3 states 开关存在性
      const stExpr = `Array.from(document.querySelectorAll('[${demoAttr}]')).map(e => e.getAttribute('${demoAttr}'))`
      const st = await client.send('Runtime.evaluate', { expression: stExpr, returnByValue: true })
      const present = (st && st.result && st.result.value) || []
      const missing = states.filter((s) => !present.includes(s))
      if (missing.length) findings.push({ id: 'R3', msg: `宽度 ${width} 缺状态开关：${missing.join(', ')}` })

      // 默认态截图 + 逐态点击截图
      const shot = await client.send('Page.captureScreenshot', { format: 'png' })
      fs.writeFileSync(path.join(outDir, `${width}.png`), Buffer.from(shot.data, 'base64'))
      for (const s of states) {
        if (!present.includes(s)) continue
        await client.send('Runtime.evaluate', {
          expression: `(() => { const el = document.querySelector('[${demoAttr}="${s}"]'); if (el) el.click(); })()`,
        })
        await delay(150)
        const ssh = await client.send('Page.captureScreenshot', { format: 'png' })
        fs.writeFileSync(path.join(outDir, `${width}-${s}.png`), Buffer.from(ssh.data, 'base64'))
      }
    }

    // R5 reduced-motion（--surface landing）：emulate 后仍不得有运行中动画（FAIL）
    if (opts.surface === 'landing') {
      await client.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
      })
      const an = await client.send('Runtime.evaluate', {
        expression: 'document.getAnimations().filter((a) => a.playState === "running").length',
        returnByValue: true,
      })
      const n = (an && an.result && an.result.value) || 0
      if (n > 0) findings.push({ id: 'R5', msg: `prefers-reduced-motion 下仍有 ${n} 个运行中动画`, sev: 'fail' })
    }

    // R1 console-error
    if (consoleErrors.length) {
      findings.push({ id: 'R1', msg: `console/exception error × ${consoleErrors.length}：${consoleErrors.slice(0, 3).join(' | ')}` })
    }
  } catch (e) {
    const why = crashed ? '（检测到 Inspector.targetCrashed：渲染进程崩溃，多为无头环境限制）' : ''
    findings.push({ id: 'RB', msg: 'browser 运行失败' + why + '：' + e.message })
  } finally {
    if (client) client.close()
    try { child.kill('SIGKILL') } catch { /* ignore */ }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    } catch { /* Chrome 退出时目录可能仍被占用，忽略 */ }
  }
  return { skip: false, findings, outDir, widths }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const opts = {
    dir: null, html: 'index.html', out: null, browser: false,
    widths: '1440,768,390,320', chrome: null, allowEmoji: false, odIgnore: [],
    states: null, demoAttr: 'data-demo', selfTest: false, help: false, bad: null,
    surface: null, slopWords: null,
  }
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--self-test') opts.selfTest = true
    else if (a === '--browser') opts.browser = true
    else if (a === '--allow-emoji') opts.allowEmoji = true
    else if (a === '--html') opts.html = argv[++i]
    else if (a === '--out') opts.out = argv[++i]
    else if (a === '--widths') opts.widths = argv[++i]
    else if (a === '--chrome') opts.chrome = argv[++i]
    else if (a === '--demo-attr') opts.demoAttr = argv[++i]
    else if (a === '--states') opts.states = argv[++i]
    else if (a === '--od-ignore') opts.odIgnore.push(argv[++i])
    else if (a === '--surface') opts.surface = argv[++i]
    else if (a === '--slop-words') opts.slopWords = argv[++i].split(',').map((w) => w.trim()).filter(Boolean)
    else if (a === '--help' || a === '-h') opts.help = true
    else if (a.startsWith('--')) opts.bad = a
    else positional.push(a)
  }
  if (positional.length) opts.dir = positional[0]
  return opts
}

function printUsage() {
  console.log('用法：')
  console.log('  node scripts/check_prototype.mjs <prototype-dir> [--html index.html] [--out <dir>]')
  console.log('  node scripts/check_prototype.mjs <prototype-dir> --browser [--widths 1440,768,390,320] [--surface landing] [--chrome <path>]')
  console.log('  node scripts/check_prototype.mjs <prototype-dir> --slop-words <a,b,c>（整体替换 P8 默认词表）')
  console.log('  node scripts/check_prototype.mjs --self-test')
  console.log('')
  console.log('--browser 说明：headless Chrome 固定带 --use-mock-keychain 与独立临时 --user-data-dir，')
  console.log('本脚本不会触碰系统钥匙串（不改 macOS Keychain、不弹「找不到钥匙串」）。')
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) { printUsage(); process.exit(0) }
  if (opts.bad || (!opts.selfTest && !opts.dir)) {
    if (opts.bad) console.error(`未知参数：${opts.bad}`)
    printUsage()
    process.exit(1)
  }
  if (opts.surface && opts.surface !== 'landing') {
    console.error(`未知 --surface 值：${opts.surface}（仅支持 landing）`)
    process.exit(1)
  }
  if (opts.selfTest) { process.exit(selfTest() ? 0 : 1) }

  const dir = path.resolve(opts.dir)
  const htmlPath = path.resolve(dir, opts.html || 'index.html')
  if (!fs.existsSync(htmlPath)) {
    console.log('PROTOTYPE CHECK: FAIL')
    console.log(`  - 找不到 html：${htmlPath}`)
    process.exit(1)
  }
  const text = fs.readFileSync(htmlPath, 'utf-8')
  const rel = path.relative(process.cwd(), htmlPath) || htmlPath
  const staticFindings = runStatic(text, {
    allowEmoji: opts.allowEmoji, odIgnore: opts.odIgnore,
    surface: opts.surface, slopWords: opts.slopWords,
  })

  console.log(`PROTOTYPE CHECK (static)：${rel}`)
  for (const r of RULES) {
    if (r.id === 'P13' && opts.surface !== 'landing') {
      console.log(`  ${r.id} ${r.name} -（未跑：仅 --surface landing）`)
      continue
    }
    const group = staticFindings.filter((f) => f.id === r.id)
    if (group.length === 0) console.log(`  ${r.id} ${r.name} ✓`)
    else for (const f of group) console.log(`  ${f.rule} ${f.sev === 'warn' ? '⚠' : '✗'} ${f.msg}（${rel}:${f.line}）`)
  }

  let findings = staticFindings.slice()
  let browserSkip = false
  if (opts.browser) {
    console.log('PROTOTYPE CHECK (browser/CDP)：')
    const res = await runBrowser(opts, htmlPath)
    if (res.skip) {
      browserSkip = true
    } else {
      if (res.findings.length === 0) {
        console.log('  R1 console-error ✓  R2 no-h-overflow ✓  R3 states ✓')
        if (res.widths.includes(320)) console.log('  R4 no-overflow@320 ✓')
        if (opts.surface === 'landing') console.log('  R5 reduced-motion ✓  R6 landing-rhythm ✓')
      } else {
        for (const f of res.findings) console.log(`  ${f.id} ${f.sev === 'warn' ? '⚠' : '✗'} ${f.msg}`)
      }
      console.log(`  screenshots → ${res.outDir}`)
      findings = findings.concat(res.findings)
    }
  }

  const hard = findings.filter((f) => f.sev !== 'warn')
  if (hard.length) {
    console.log('PROTOTYPE CHECK: FAIL')
    process.exit(1)
  }
  if (findings.length) {
    console.log(`PROTOTYPE CHECK: WARN × ${findings.length}（仅警告项 ⚠，不影响退出码；人工验收须逐条过目）`)
  }
  if (browserSkip) {
    console.log('PROTOTYPE CHECK: SKIPPED（Chrome 缺失）— 静态层已通过；人工验收须原样转述 SKIP')
    process.exit(2)
  }
  console.log('PROTOTYPE CHECK: OK')
  process.exit(0)
}

main().catch((e) => {
  console.error('check_prototype fatal:', (e && e.stack) || e)
  process.exit(1)
})
