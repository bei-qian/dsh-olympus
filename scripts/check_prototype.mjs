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
 *   R2 no-h-overflow    FAIL    768/390/1440 档 scrollWidth > max(设定宽度, clientWidth) + 1
 *                               （story-087 起基准全档位泛化，不再随内容膨胀）
 *   R3 states           FAIL    五态开关缺失
 *   R4 320-overflow     FAIL    320 档横向溢出；基准 = max(设定宽度, clientWidth)，不随内容膨胀。
 *                               只在 `--widths` 含 320 时实测；不含 320 时输出
 *                               `R4 SKIPPED（本次 --widths 不含 320 …）`——**没测就不许算绿**
 *   R5 reduced-motion   FAIL    （仅 --surface landing）prefers-reduced-motion 下仍有运行中动画
 *   R6 landing-rhythm   WARN    （仅 --surface landing）hero 底 ≤ 1×viewport 且下一 section 顶
 *                               ≥ viewport；各 section 高 ∈ [1,2]×viewport
 *
 * 证据边界（如实标注，story-085 实测更新）：
 *   - **握手已可用**：修复前 `--browser` 恒失败于 `RB ✗ CDP socket closed before reply`，根因是
 *     headless Chrome 的 GPU 进程崩溃（`FATAL:gpu_data_manager_impl_private.cc:385] GPU process
 *     isn't usable`、`exit_code=6`）。`CHROME_HEADLESS_ARGS` 补 `--no-sandbox
 *     --disable-dev-shm-usage` 后，本机 Chrome 158.0.8127.37 上握手成功、四档截图落盘、R1–R6
 *     均出结论。
 *   - **R4 红/绿双向已取得（story-086 修复 + story-080 AC2 独立复核）**：旧判据 `scrollWidth <= innerWidth + 1`
 *     在 320 档恒真（内容溢出同步撑大 innerWidth，story-080 AC2 实测 900/900、980/980）⇒ 假绿。现判据把
 *     320 档基准改为 `max(Emulation.setDeviceMetricsOverride 的 width, clientWidth)`，与内容无关：
 *     实测 320 档 900px 溢出 fixture → `R4 ✗ scrollWidth 924 > 可视宽 320 + 1`（exit 1）；
 *     合法响应式 fixture → 无 R4 finding（exit 0）。本票（story-086）当时 R2 基准仍为 `innerWidth`，
 *     已由 story-087 全档位统一为 `max(设定宽度, clientWidth)`（见下条）；768 档既有溢出行为保持原判。
 *     R1–R3/R5/R6 的实跑结论以每次运行的输出为准，脚本不替它们背书。
 *   - **390 档假绿已修（story-087）**：旧 R2 基准 `innerWidth` 在 mobile 模拟（width<640）下同样会被
 *     内容撑大——390 档 900px 块实测 `scrollWidth=908 / innerWidth=908 / clientWidth=390`（同源于
 *     320 档的 900/900）⇒ `scrollWidth ≈ innerWidth` ⇒ 判据恒真。现基准全档位统一为
 *     `max(设定宽度, clientWidth)`：实测同一 fixture 390 档 → `R2 ✗ scrollWidth 908 > 可视宽 390 + 1`
 *     （修复前该档**无 R2 finding**）；合法 fixture → 无 R2 finding；768 档仍红（908 > 768+1）、
 *     1440 档仍绿（装得下）。320 档 R4 红/绿双向未变（story-086 成果不回退）。
 *     注：本票反转了 story-086 的 1 条 self-test 用例（原「R2 基准不变对照 390」断言的正是本票要
 *     消灭的假绿，与新基准互斥），其余 9 条逐字未动，详见 story-087「实现」节。
 *   - **R4 只在 320 档实测，未测即 SKIPPED（story-088）**：R4 的判据对象是 320 档，`--widths`
 *     不含 320 时该规则**没有被执行**。旧实现对此完全静默（既不报红也不报绿，`R4 ✓` 的打印条件
 *     `res.widths.includes(320)` 与「零 finding」分支叠加）⇒ 读者把「没测」读成「通过」。现实现显式
 *     输出 `R4 SKIPPED（本次 --widths 不含 320 …）`，`R4 ✓` 只在 320 档真测过且通过时出现；
 *     R4 的 severity 仍为 FAIL，红侧判据与 story-086 一致。
 *   - **空/非法 `--widths` 不再静默判绿（story-093）**：`--widths` 解析后无有效档位（如 `--widths abc`）
 *     时，旧实现 `for (const width of widths)` 的循环体一次都不执行 ⇒ R2 / R3 **从未实测**，却被零
 *     finding 分支打印成 `R2 no-h-overflow ✓  R3 states ✓` 并 exit 0。现解析抽成 `parseWidths()`、
 *     结论抽成 `widthsVerdict()`，在启动 Chrome **之前**判：无有效档位 → `--widths ✗ …` +
 *     `PROTOTYPE CHECK: FAIL` + exit 1（不打印任何 ✓）；部分非法（`--widths 1440,abc`）→ 合法档照跑、
 *     非法档逐条点名告警，退出码与只跑合法档时一致。合法档位（`1440,768,390,320`）不新增任何输出。
 *     本票不改 R4 的 SKIPPED 语义与任何规则判据 / severity。
 *   - **R4/R5/R6 三规则均已取得红/绿实跑证据（story-080 重跑，argus-2，基线 a8b5956）**：独立 fixture
 *     `/tmp/argus2-fx/{green,r4red,r5red,r6red}` 各只注入一条违规 → `r4red` 仅 `R4 ✗`、`r5red` 仅
 *     `R5 ✗`、`r6red` 仅 `R6 ⚠`、`green` 零 finding；去掉 `--surface landing` 后 R5/R6 命中 0 次
 *     （flag 隔离成立）。Chrome 158.0.8127.37，`--browser` exit 0/1 与各规则判定一致，每 fixture 24 张截图。
 *     残余：story-080 重跑当时 R2 基准仍为 `innerWidth`、390 档存在同源膨胀假绿（story-086 记账）；
 *     该假绿**已由 story-087 修复**，现基准全档位统一为 `max(设定宽度, clientWidth)`（见上）。
 *   - 失败时不再折叠成通用文案：错误会带上 `Inspector.targetCrashed` / Chrome exit code / signal
 *     等可定位证据，且**不会**被 try/catch 吞成 exit 0。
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

// ---------------------------------------------------------------------------
// R2 / R4 横向溢出判据（单一真源，纯函数，--self-test 可离线断言）
//
// 两者共用同一断言语义 `scrollWidth <= 基准 + 1`，**基准也共用同一条公式**（story-087 起）：
//
//   基准 = max(Emulation.setDeviceMetricsOverride 下发的设定宽度, clientWidth)
//
//   设定宽度由脚本下发、不由文档内容决定，内容再宽也抬不高基准 ⇒ 基准不随内容膨胀。
//   clientWidth 取较大者是为了容忍移动模拟下的可视宽度失配（缺 <meta viewport> 时布局视口为
//   980，那是可视宽度失配而非内容溢出，不该误报）。
//
//   历史：story-086 只把 R4（320 档）切到该基准，R2（768/390/1440）仍比 innerWidth。而 mobile
//   模拟（width<640 ⇒ Emulation mobile:true）下 innerWidth 同样会被内容撑大——390 档 900px 块
//   实测 scrollWidth=908 / innerWidth=908 / clientWidth=390 ⇒ 判据恒真（假绿）。story-087 因此
//   把基准全档位泛化；320 档行为不变（story-086 成果不回退）。
//   实测 320 档红 fixture：scrollWidth=900 / innerWidth=900（膨胀）/ clientWidth=320 ⇒ 红。
//   实测 390 档红 fixture：scrollWidth=908 / innerWidth=908（膨胀）/ clientWidth=390 ⇒ 红。
//
// +1 沿用原亚像素容差；度量缺失判 FAIL（fail-closed），拿不到数不许静默判绿。
// ---------------------------------------------------------------------------
// 基准选择也是判据的一部分（红侧可达性全靠它），故一并抽成纯函数供 --self-test 断言。
//
// story-087（本票）把基准**全档位泛化**为 `max(设定宽度, clientWidth)`，不再分 320 / 非 320：
//   旧式非 320 档 `return innerWidth` 在 mobile 模拟（width<640 ⇒ Emulation mobile:true）下
//   会被内容横向溢出同步撑大（390 档 900px 块实测 innerWidth 也被撑到 900）⇒ scrollWidth ≈
//   innerWidth ⇒ 判据恒真 ⇒ 假绿。设定宽度由脚本下发、内容抬不高它，故基准不随内容膨胀。
//   为什么 1440 仍绿：桌面档无内容溢出时 clientWidth ≤ 设定宽度（纵向滚动条只会让 clientWidth
//   更小，不会更大），`max` 取设定宽度 ⇒ 基准与旧 innerWidth 同值（innerWidth 含滚动条），
//   结论原判；该结论由实跑证明，不靠推理（见 story-087 验证节）。
//   为什么 768 仍红：内容 908 > max(768, 768)=768 ⇒ 红，与改动前同结论。
//   缺 clientWidth 时回退设定宽度（而非 innerWidth），保持「基准不随内容膨胀」这一不变量。
function overflowBase(width, measured) {
  const m = measured && typeof measured === 'object' ? measured : {}
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const client = num(m.clientWidth)
  return client === null ? width : Math.max(width, client)
}

function overflowVerdict(measured, baseWidth) {
  const m = measured && typeof measured === 'object' ? measured : {}
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const scrollWidth = num(m.scrollWidth)
  const base = num(baseWidth)
  const measuredOk = base !== null && scrollWidth !== null
  const pass = measuredOk && scrollWidth <= base + 1
  return {
    ok: pass,
    reason: !measuredOk ? 'unmeasured' : pass ? 'ok' : 'overflow',
    scrollWidth,
    base,
  }
}

// ---------------------------------------------------------------------------
// R4 与 320 档的解耦（story-088）
//
// R4 = 「320 档横向溢出」，它只在 320 档有定义。此前派发写死 `width === 320`、打印写死
// `res.widths.includes(320)`，于是 `--widths 1440` 这类**没测 320** 的运行完全静默：
// 输出里既无 `R4 ✓` 也无任何「未测」信号，读者只能读成「R4 通过」⇒ 假绿。
//
// 本票选**路线 B（显式 SKIPPED）**：不偷偷补测（补测会让同一命令多跑一档、改变其它规则的
// 输出与结论，超出本票范围），而是把「没测」写成结论——`R4 SKIPPED`，并禁止出现 `✓`。
// 结论由下面的纯函数产出，`--self-test` 直接断言，不靠读 main() 的输出字符串。
const R4_WIDTH = 320

/** 该宽度是否属于 R4 的判据范围（只有 320 档）。 */
function isR4Width(width) {
  return width === R4_WIDTH
}

/** 溢出 finding 的规则归属：320 档记 R4，其它档记 R2（与改动前逐字等价）。 */
function r4RuleId(width) {
  return isR4Width(width) ? 'R4' : 'R2'
}

/**
 * R4 的结论行（纯函数，供 --self-test 断言）。
 * - 本次 `--widths` 含 320 → `{ tested: true, status: 'pass', text: 'R4 no-overflow@320 ✓' }`
 *   （`✓` 只在真测过、且由零 finding 分支调用时才打印，与改动前一致）；
 * - 不含 320 → `{ tested: false, status: 'skipped', text: 'R4 SKIPPED（…）' }`，文案里**不含 `✓`**，
 *   且显式说明原因，避免「无信号」被读成通过。
 */
function r4Conclusion(widths) {
  const list = Array.isArray(widths) ? widths : []
  if (!list.includes(R4_WIDTH)) {
    return {
      tested: false,
      status: 'skipped',
      text: `R4 SKIPPED（本次 --widths 不含 ${R4_WIDTH}，该档未实测 ⇒ 不得读作 R4 通过）`,
    }
  }
  return { tested: true, status: 'pass', text: `R4 no-overflow@${R4_WIDTH} ✓` }
}

// ---------------------------------------------------------------------------
// `--widths` 解析与结论可得性（story-093）
//
// 旧实现把解析写在 runBrowser() 内，非法 token 被 `.filter()` 静默丢掉：`--widths abc` 解析成
// `[]`，随后 `for (const width of widths)` 的循环体一次都不执行 ⇒ R2 / R3 **从未实测**，却由
// main() 的零 finding 分支打印 `R2 no-h-overflow ✓  R3 states ✓` 并 exit 0（假绿）。
//
// 现把解析与「能不能得结论」抽成纯函数，由 main() 在启动 Chrome **之前**判：
//   - 无任何有效档位 ⇒ 显式报错 + 非 0 退出（不打印任何 ✓、不启动浏览器）；
//   - 部分非法 ⇒ 合法档照跑，非法档逐条点名（非静默），退出码与只跑合法档时一致；
//   - 全部合法 ⇒ 不产生任何新增输出（正常档位行为逐字不变）。
const DEFAULT_WIDTHS = '1440,768,390,320'

/**
 * 解析 `--widths`（纯函数，供 --self-test 断言）。
 * 判据与改动前逐字等价：`parseInt(token, 10)` 且 `Number.isFinite && > 0` 才算有效档位
 * （故 `1440px` 仍算 1440）；唯一新增是把被丢弃的 token 记账到 `invalid`，不再静默。
 */
function parseWidths(raw) {
  const source = String(raw || DEFAULT_WIDTHS)
  const widths = []
  const invalid = []
  for (const token of source.split(',')) {
    const trimmed = token.trim()
    const n = parseInt(trimmed, 10)
    if (Number.isFinite(n) && n > 0) widths.push(n)
    else invalid.push(trimmed === '' ? '(空)' : trimmed)
  }
  return { raw: source, widths, invalid }
}

/**
 * `--widths` 的结论可得性（纯函数，供 --self-test 断言**结论本身**，不 grep 主流程打印串）。
 * - 无有效档位 → `{ ok:false, code:1, status:'no-widths', text:'…' }`：一次没实测 ⇒ 不得判绿；
 * - 有有效档位 → `{ ok:true, code:0, status:'ok'|'partial', text }`：`partial` 时 text 点名非法档位，
 *   `ok` 时 text 为空串（正常档位不新增任何输出）。
 */
function widthsVerdict(parsed) {
  const widths = (parsed && parsed.widths) || []
  const invalid = (parsed && parsed.invalid) || []
  const raw = (parsed && parsed.raw) || ''
  if (widths.length === 0) {
    return {
      ok: false,
      code: 1,
      status: 'no-widths',
      text: `--widths 解析后无有效档位（收到「${raw}」）⇒ R2 / R3 一次都没实测，不得判绿；修正 --widths 后重跑`,
    }
  }
  if (invalid.length === 0) return { ok: true, code: 0, status: 'ok', text: '' }
  return {
    ok: true,
    code: 0,
    status: 'partial',
    text: `--widths 忽略非法档位：${invalid.join(', ')}（有效档位 ${widths.join(',')}；合法档照跑，非法档不计入实测）`,
  }
}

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

  // ---- story-086 · R2/R4 横向溢出判据双向断言（纯函数，离线可跑）-----------
  // 反向对照是本段的核心：只加绿侧用例 = 假绿。红侧必须能返回 false（会 FAIL）。
  console.log('SELF-TEST: R2/R4 横向溢出判据（story-086）：红侧必红 + 绿侧必绿')
  // 每条用例同时断言「基准怎么选」与「结论」，两者都是判据的一部分。
  const overflowCases = [
    {
      // story-080 AC2 实测：320 档 900px 块级子元素 → scrollWidth=900 / innerWidth=900（膨胀）/
      // clientWidth=320。旧判据比 innerWidth ⇒ 恒绿（假绿）；新判据比设定宽度 ⇒ 红。
      label: 'R4 红侧 320：实测 scrollWidth=900 / innerWidth=900 / clientWidth=320',
      measured: { scrollWidth: 900, innerWidth: 900, clientWidth: 320 },
      width: 320, expectBase: 320, expect: false,
    },
    {
      // 可视宽度失配变体：无 <meta viewport> ⇒ 布局视口 980，内容 1200 仍超出可视宽。
      label: 'R4 红侧 320：可视宽度失配（布局视口 980）+ 内容 1200',
      measured: { scrollWidth: 1200, innerWidth: 1200, clientWidth: 980 },
      width: 320, expectBase: 980, expect: false,
    },
    {
      label: 'R4 红侧 320：clientWidth 读不到时回退设定宽度，仍能判红',
      measured: { scrollWidth: 400, innerWidth: 400 },
      width: 320, expectBase: 320, expect: false,
    },
    {
      label: 'R4 绿侧 320：内容正好落在 320 内',
      measured: { scrollWidth: 320, innerWidth: 320, clientWidth: 320 },
      width: 320, expectBase: 320, expect: true,
    },
    {
      label: 'R4 绿侧 320：1px 亚像素容差仍算通过',
      measured: { scrollWidth: 321, innerWidth: 321, clientWidth: 320 },
      width: 320, expectBase: 320, expect: true,
    },
    {
      label: 'R2 绿侧 1440：内容 1440 = 视口 1440',
      measured: { scrollWidth: 1440, innerWidth: 1440, clientWidth: 1440 },
      width: 1440, expectBase: 1440, expect: true,
    },
    {
      label: 'R2 红侧 768：内容 1200 > 视口 768（该红仍红）',
      measured: { scrollWidth: 1200, innerWidth: 768, clientWidth: 768 },
      width: 768, expectBase: 768, expect: false,
    },
    {
      label: 'R2 红侧 390：内容 1200 > 视口 390（该红仍红）',
      measured: { scrollWidth: 1200, innerWidth: 390, clientWidth: 390 },
      width: 390, expectBase: 390, expect: false,
    },
    {
      // story-087 反转：本票把 390 档基准从「被内容撑大的 innerWidth」改为「设定宽度」，
      // 故原「基准不变对照」用例的预期必须随之反转——否则它断言的正是本票要消灭的假绿。
      // 实测依据（/tmp/heph3-390red，900px 块）：scrollWidth 900 / innerWidth 900 / clientWidth 390。
      label: 'R2 红侧 390（story-087 反转旧「基准不变对照」）：innerWidth 被撑到 1200，基准仍取 390 ⇒ 判红',
      measured: { scrollWidth: 1200, innerWidth: 1200, clientWidth: 390 },
      width: 390, expectBase: 390, expect: false,
    },
    {
      // story-087 红侧（本票核心）：真实 390 档横向溢出的三值形态——innerWidth 被同步撑大。
      // 旧式比 innerWidth（900）⇒ 900 <= 900+1 恒真（假绿）；新式比设定宽度 390 ⇒ 红。
      label: 'R2 红侧 390：实测 scrollWidth=900 / innerWidth=900（膨胀）/ clientWidth=390',
      measured: { scrollWidth: 900, innerWidth: 900, clientWidth: 390 },
      width: 390, expectBase: 390, expect: false,
    },
    {
      // story-087 绿侧（不得误报）：合法页面内容落在 390 内，三值同为 390。
      label: 'R2 绿侧 390：内容正好落在 390 内',
      measured: { scrollWidth: 390, innerWidth: 390, clientWidth: 390 },
      width: 390, expectBase: 390, expect: true,
    },
    {
      // story-087 绿侧（滚动条形态）：桌面档 innerWidth 含滚动条 > clientWidth，
      // max(设定宽度, clientWidth) 仍取设定宽度 ⇒ 基准不被滚动条抬高，绿侧不误伤。
      label: 'R2 绿侧 390：带滚动条形态（innerWidth 405 > clientWidth 390，内容 390）',
      measured: { scrollWidth: 390, innerWidth: 405, clientWidth: 390 },
      width: 390, expectBase: 390, expect: true,
    },
    {
      label: 'fail-closed：度量缺失（scrollWidth 读不到）→ 判 FAIL 而非静默绿',
      measured: { scrollWidth: null, innerWidth: 320, clientWidth: 320 },
      width: 320, expectBase: 320, expect: false,
    },
  ]
  for (const c of overflowCases) {
    const baseWidth = overflowBase(c.width, c.measured)
    const v = overflowVerdict(c.measured, baseWidth)
    const pass = v.ok === c.expect && baseWidth === c.expectBase
    if (!pass) ok = false
    const tag = c.expect ? '绿侧应通过' : '红侧应 FAIL'
    console.log(`  ${pass ? '✓' : '✗'} ${c.label}（${tag}；实得 base=${baseWidth} ok=${v.ok} scrollWidth=${v.scrollWidth}）`)
  }

  // ---- story-088 · R4 与 320 档解耦：没测 320 不得产出「通过」结论 ------------
  // 反向对照：若哪天有人把结论行改回 `widths.includes(320) ? '✓' : <沉默>`，本段必须变红。
  console.log('SELF-TEST: R4 档位解耦（story-088）：不含 320 的运行不得产生 R4 通过结论')
  const r4Cases = [
    {
      label: 'R4 未测：--widths 1440（不含 320）⇒ SKIPPED，且文案不得含 ✓',
      widths: [1440], expectTested: false, expectStatus: 'skipped', forbidPassMark: true,
    },
    {
      label: 'R4 未测：--widths 1440,768,390（裁掉 320）⇒ SKIPPED',
      widths: [1440, 768, 390], expectTested: false, expectStatus: 'skipped', forbidPassMark: true,
    },
    {
      label: 'R4 未测：空 widths（解析后无有效档位）⇒ SKIPPED 而非静默',
      widths: [], expectTested: false, expectStatus: 'skipped', forbidPassMark: true,
    },
    {
      label: 'R4 已测：--widths 320 ⇒ 允许 ✓（真测过才许出现通过标记）',
      widths: [320], expectTested: true, expectStatus: 'pass', forbidPassMark: false,
    },
    {
      label: 'R4 已测：默认档位 1440,768,390,320 ⇒ 允许 ✓',
      widths: [1440, 768, 390, 320], expectTested: true, expectStatus: 'pass', forbidPassMark: false,
    },
  ]
  for (const c of r4Cases) {
    const r = r4Conclusion(c.widths)
    const hasMark = String(r.text).includes('✓')
    const pass = r.tested === c.expectTested
      && r.status === c.expectStatus
      && (c.forbidPassMark ? !hasMark : hasMark)
    if (!pass) ok = false
    console.log(`  ${pass ? '✓' : '✗'} ${c.label}（实得 tested=${r.tested} status=${r.status} 文案=「${r.text}」）`)
  }
  // 派发归属：320 档记 R4、其它档记 R2；R4 的 severity 仍是 fail（不许因本票降级）。
  const dispatchCases = [
    { label: '320 档溢出归 R4', width: 320, expectId: 'R4' },
    { label: '390 档溢出归 R2（不被 R4 吞并）', width: 390, expectId: 'R2' },
    { label: '1440 档溢出归 R2', width: 1440, expectId: 'R2' },
  ]
  for (const c of dispatchCases) {
    const id = r4RuleId(c.width)
    const pass = id === c.expectId && isR4Width(c.width) === (c.expectId === 'R4')
    if (!pass) ok = false
    console.log(`  ${pass ? '✓' : '✗'} ${c.label}（实得 ${id}）`)
  }

  // ---- story-093 · 空/非法 widths 不得产生「R2 / R3 通过」结论 ------------------
  // 断言**结论本身**（parseWidths / widthsVerdict 两个纯函数），不去 grep main() 的打印字符串。
  // 反向对照：若哪天有人把解析改回「filter 掉非法 token 后照常跑」，第一条用例必变红。
  console.log('SELF-TEST: 空/非法 --widths（story-093）：没实测任何档位不得判绿')
  const widthCases = [
    {
      label: '--widths abc ⇒ 无有效档位，且不得判绿（非 0 退出）',
      raw: 'abc', expectWidths: [], expectInvalid: ['abc'],
      expectOk: false, expectStatus: 'no-widths', forbidPassMark: true,
    },
    {
      label: '--widths 1440,abc ⇒ 有效档位 [1440] 且非法档被点名（非静默）',
      raw: '1440,abc', expectWidths: [1440], expectInvalid: ['abc'],
      expectOk: true, expectStatus: 'partial', forbidPassMark: true, mustMention: 'abc',
    },
    {
      label: '--widths 0,-5,abc ⇒ 全非法（0 / 负数不是有效档位），不得判绿',
      raw: '0,-5,abc', expectWidths: [], expectInvalid: ['0', '-5', 'abc'],
      expectOk: false, expectStatus: 'no-widths', forbidPassMark: true,
    },
    {
      label: '--widths 空串 ⇒ 回落到默认档位（与改动前 opts.widths || 默认 一致）',
      raw: '', expectWidths: [1440, 768, 390, 320], expectInvalid: [],
      expectOk: true, expectStatus: 'ok', forbidPassMark: true, expectSilent: true,
    },
    {
      label: '--widths 1440,768,390,320（默认）⇒ 无新增输出（正常档位行为不变）',
      raw: '1440,768,390,320', expectWidths: [1440, 768, 390, 320], expectInvalid: [],
      expectOk: true, expectStatus: 'ok', forbidPassMark: true, expectSilent: true,
    },
  ]
  for (const c of widthCases) {
    const parsed = parseWidths(c.raw)
    const v = widthsVerdict(parsed)
    const hasMark = String(v.text).includes('✓')
    const sameWidths = JSON.stringify(parsed.widths) === JSON.stringify(c.expectWidths)
    const sameInvalid = JSON.stringify(parsed.invalid) === JSON.stringify(c.expectInvalid)
    const silent = c.expectSilent ? v.text === '' : true
    const mentioned = c.mustMention ? String(v.text).includes(c.mustMention) : true
    const pass = sameWidths && sameInvalid && v.ok === c.expectOk && v.status === c.expectStatus
      && (c.forbidPassMark ? !hasMark : true) && silent && mentioned
      && (!c.expectOk ? v.code !== 0 : v.code === 0)
    if (!pass) ok = false
    console.log(`  ${pass ? '✓' : '✗'} ${c.label}（实得 widths=[${parsed.widths.join(',')}] invalid=[${parsed.invalid.join(',')}] ok=${v.ok} status=${v.status} code=${v.code}）`)
  }
  // 未测档位不得产出 R2 / R3 通过结论：空档位下 R4 仍按 story-088 语义 SKIPPED（不回归）。
  const emptyParsed = parseWidths('abc')
  const emptyVerdict = widthsVerdict(emptyParsed)
  const emptyR4 = r4Conclusion(emptyParsed.widths)
  const emptyPass = emptyVerdict.ok === false
    && emptyR4.status === 'skipped'
    && !String(emptyR4.text).includes('✓')
  if (!emptyPass) ok = false
  console.log(`  ${emptyPass ? '✓' : '✗'} 空档位：widths 结论为 FAIL 且 R4 仍 SKIPPED（实得 widths.ok=${emptyVerdict.ok} r4.status=${emptyR4.status}）`)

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
//
// `--no-sandbox` / `--disable-dev-shm-usage`（story-085）：本机（macOS + DSH workspace-write 沙箱）
// 下 headless Chrome 的 GPU 进程会崩——`FATAL:gpu_data_manager_impl_private.cc:385] GPU process
// isn't usable. Goodbye.` + `GPU process exited unexpectedly: exit_code=6`，表现为 CDP 握手后立刻
// `Inspector.targetCrashed` + socket close 1006（旧文案只剩 `CDP socket closed before reply`）。
// 这两条让 Chrome 不依赖 setuid sandbox / 小容量 /dev/shm，握手恢复；实测缺任一条仍复现崩溃。
// 实测无效故不加：`--in-process-gpu` / `--disable-crashpad` / 去掉 `--disable-gpu`。
// 安全性：`--no-sandbox` 只用于**本地一次性取证**（独立临时 profile + 本地 file:// 原型 + 脚本自己
// 拼的固定 flag），不接受不可信输入；不因此放开任何生产路径。
const CHROME_HEADLESS_ARGS = [
  '--headless=new',
  '--use-mock-keychain',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-gpu',
  '--no-sandbox',
  '--disable-dev-shm-usage',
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
 *
 * 崩溃取证（story-085）：`Inspector.targetCrashed` 在客户端内部**先于**调用方监听器被观测，
 * 一旦命中就立刻以真实原因 reject 所有未决命令；socket 关闭时也把 close code 与已观测到的
 * 崩溃写进文案。这样即使崩溃发生在调用方注册监听之前，也不会退化成通用
 * `CDP socket closed before reply`。
 */
function cdpClient(wsUrl, { timeoutMs = 8000 } = {}) {
  const ws = new WebSocket(wsUrl)
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()
  const crash = { hit: false }
  const rejectAll = (err) => {
    for (const { reject } of pending.values()) reject(err)
    pending.clear()
  }
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve())
    ws.addEventListener('error', () => reject(new Error('CDP WebSocket error')))
  })
  ws.addEventListener('close', (ev) => {
    const code = ev && ev.code != null ? `（close code=${ev.code}${ev.reason ? ` ${ev.reason}` : ''}）` : ''
    const why = crash.hit ? '；此前已收到 Inspector.targetCrashed：渲染进程崩溃' : ''
    rejectAll(new Error(`CDP socket closed before reply${code}${why}`))
  })
  ws.addEventListener('message', (ev) => {
    let msg
    try { msg = JSON.parse(ev.data) } catch { return }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message || 'CDP error'))
      else resolve(msg.result)
    } else if (msg.method) {
      if (msg.method === 'Inspector.targetCrashed') {
        crash.hit = true
        rejectAll(new Error('Inspector.targetCrashed：渲染进程崩溃（headless 下多为 GPU / sandbox 受限）'))
      }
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

  // 解析已抽到 parseWidths()（story-093）：被丢弃的非法 token 不再静默，由 widthsVerdict() 记账上报。
  const { widths } = parseWidths(opts.widths)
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
  // 崩溃取证：Chrome 进程退出码/信号是 GPU 崩溃最直接的证据（原实现 stdio:ignore 直接丢弃）
  const childExit = { code: null, signal: null }
  child.on('exit', (code, signal) => { childExit.code = code; childExit.signal = signal })
  child.on('error', (e) => { childExit.error = e.message })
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
    if (!port) {
      const exitInfo = childExit.code !== null ? `，Chrome exit code=${childExit.code}` : ''
      throw new Error(`Chrome 未在 15s 内暴露 DevToolsActivePort${exitInfo}`)
    }

    // 2) 取 page target
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
    const target = list.find((t) => t.type === 'page')
    if (!target || !target.webSocketDebuggerUrl) throw new Error('/json/list 无可用 page target')

    // 3) 连 CDP 并启用域
    client = cdpClient(target.webSocketDebuggerUrl)
    await client.ready
    await client.send('Page.enable')
    // Inspector 域需显式 enable 才会推送 Inspector.targetCrashed（崩溃取证的前提，story-085）
    await client.send('Inspector.enable')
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

      // R2/R4 横向溢出（320 档溢出单列为 R4，见 r4RuleId()）。基准按同一公式取（见 overflowVerdict 注释）：
      //   max(设定宽度, clientWidth)：设定宽度不随内容膨胀 ⇒ 各档红侧可达；
      //   320 档行为与 story-086 一致（未回退），768/1440 结论原判（实跑见 story-087）。
      const ov = await client.send('Runtime.evaluate', {
        expression: `(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          clientWidth: document.documentElement.clientWidth,
        }))()`,
        returnByValue: true,
      })
      const metrics = (ov && ov.result && ov.result.value) || {}
      const baseWidth = overflowBase(width, metrics)
      const verdict = overflowVerdict(metrics, baseWidth)
      if (!verdict.ok) {
        const detail = verdict.reason === 'unmeasured'
          ? `度量缺失（基准=${baseWidth} scrollWidth=${verdict.scrollWidth}）`
          : `scrollWidth ${verdict.scrollWidth} > 可视宽 ${verdict.base} + 1（设定宽度 ${width}）`
        findings.push({ id: r4RuleId(width), msg: `宽度 ${width} 出现横向溢出：${detail}`, sev: 'fail' })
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
    // 失败一律如实上报（不吞、不改 exit 0）：文案优先给**可定位的真实原因**。
    const facts = []
    if (crashed) facts.push('Inspector.targetCrashed（渲染进程崩溃）')
    if (childExit.code !== null) facts.push(`Chrome exit code=${childExit.code}`)
    if (childExit.signal) facts.push(`Chrome signal=${childExit.signal}`)
    if (childExit.error) facts.push(`spawn error: ${childExit.error}`)
    const hint = /GPU|gpu|sandbox|targetCrashed|crash/i.test(e.message)
      ? ''
      : '；如为无头环境限制，检查 Chrome 是否因 GPU / sandbox 受限崩溃（--no-sandbox --disable-dev-shm-usage 已在 flag 中）'
    findings.push({
      id: 'RB',
      msg: `browser 运行失败：${e.message}` + (facts.length ? `［${facts.join(' · ')}］` : '') + hint,
    })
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
  console.log('    --widths：本次实测的档位列表。R4（320 档横向溢出）只在列表含 320 时实测；')
  console.log('              不含 320 时该规则不执行，输出 `R4 SKIPPED（本次 --widths 不含 320 …）`，')
  console.log('              不会出现 `R4 ✓`——「没测」不等于「通过」。')
  console.log('              解析后**无任何有效档位**（如 `--widths abc`）⇒ R2 / R3 一次都没实测，')
  console.log('              直接 `--widths ✗ …` + `PROTOTYPE CHECK: FAIL` 并 exit 1，不打印任何 ✓。')
  console.log('              部分非法（如 `--widths 1440,abc`）⇒ 合法档照跑，非法档逐条点名告警。')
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
    // 无有效档位必须在启动 Chrome **之前**拦下（story-093）：否则 R2 / R3 一次没实测，
    // 零 finding 分支仍会打印 `R2 ✓ / R3 ✓` 并 exit 0（旧假绿）。
    const wv = widthsVerdict(parseWidths(opts.widths))
    if (!wv.ok) {
      console.log(`  --widths ✗ ${wv.text}`)
      console.log('PROTOTYPE CHECK: FAIL')
      process.exit(wv.code)
    }
    if (wv.text) console.log(`  --widths ⚠ ${wv.text}`)
    const res = await runBrowser(opts, htmlPath)
    if (res.skip) {
      browserSkip = true
    } else {
      const r4 = r4Conclusion(res.widths)
      if (res.findings.length === 0) {
        console.log('  R1 console-error ✓  R2 no-h-overflow ✓  R3 states ✓')
        if (r4.tested) console.log(`  ${r4.text}`)
        if (opts.surface === 'landing') console.log('  R5 reduced-motion ✓  R6 landing-rhythm ✓')
      } else {
        for (const f of res.findings) console.log(`  ${f.id} ${f.sev === 'warn' ? '⚠' : '✗'} ${f.msg}`)
      }
      // 未测 320 的运行必须留下显式结论（story-088）：零 finding 与有 finding 两条分支都要打，
      // 否则「没测」又会退回沉默，被读成 R4 通过。
      if (!r4.tested) console.log(`  ${r4.text}`)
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
