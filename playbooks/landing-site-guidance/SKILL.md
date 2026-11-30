---
name: landing-site-guidance
description: 落地页/官网/产品页的品味参照（站点类型路由、屏级节奏、动效预算、文案事实与语域、AI 味 tell、性能预算、交付收尾门）；做落地页、官网、产品主页、活动单页、餐厅/门店页的视觉与文案决策时按篇查阅。
---
# landing-site-guidance（落地页品味参照）

做**落地页 / 官网 / 产品主页 / 单页活动页**时的设计决策参照。全部正文为本队自写中文（零逐字蒸馏，思想来源与许可见 `SOURCE.md`）。纯 markdown、零运行时依赖、不联网、不执行任何代码。

## 何时加载

- brief 里出现落地页、官网、产品页、homepage、landing page、单页、门店/餐厅页这类 **marketing surface**。
- 要决定：这门生意该长什么样、每屏放什么、动效多少、文案从哪来、怎么算做完。
- 要评审别人的落地页：用同一套判据指出**哪一条规则被破坏**，而不是「感觉不对」。

**不加载**：产品内 UI（后台、控制台、App 界面、设计系统）→ `bmad-ux`；纯实现 how-to（CSS 布局、动画 API、可访问性手法）→ `modern-web-guidance`。

## 索引（9 个文件，逐条一行）

| 文件 | 一句话 |
|---|---|
| `references/site-kind-routing.md` | 先定站点类型（software/gaming/tech/product/service/place），类型错则整页视觉词汇跟着错 |
| `references/page-rhythm.md` | 屏级节奏：hero 独占首屏、每个 section 常数倍屏高、左右内容边全线对齐 |
| `references/motion-budget.md` | 每页动效三层配额（hero 入场 / 1–2 个时刻 / hover 层）与数值表，非 tech 页零 WebGL |
| `references/copy-facts-and-voice.md` | 文案从十项事实清单起手 → 语域卡 → 页面形状来自读者问题 → 每设备预算 → 朗读检查 |
| `references/copy-tells.md` | 两代 AI 味 tell（词层 / 结构层）+ 矫枉过正表 + 「成簇才是信号」判据 |
| `references/perf-budget.md` | 性能预算表（指标 / WARN / FAIL）：体积、图片、请求、字体、WebGL、FCP/LCP/CLS、溢出 |
| `references/finish-gate.md` | 交付收尾门：开工即 arm、最多 3 轮、WARN 不阻断、豁免 ≤5 条、「没检查到」不算通过 |
| `SKILL.md` | 本篇：何时加载、索引、与其它 playbook 的边界 |
| `SOURCE.md` | 来源 repo / pin / MIT / © 2026 Leonxlnx、未纳入清单与 Limitations |

## 用法顺序（默认流程）

1. **定类型**：`site-kind-routing.md` §1–2，计划第一行写类型，页面也要声明类型。
2. **排屏**：`page-rhythm.md` + `site-kind-routing.md` 的类型补充，先排屏再谈细节。
3. **写文案**：`copy-facts-and-voice.md` 先做事实清单；事实缺 → 最多问 6 个问题。
4. **清 tell**：`copy-tells.md`，成簇才改；词表以检查脚本默认表为单一真源。
5. **配动效与性能**：`motion-budget.md`（配额）+ `perf-budget.md`（阈值）。
6. **收尾**：`finish-gate.md`，首行写状态词，未覆盖项记 `OPEN`。

## 标注约定（全目录通用）

- `L0:P13` / `L0:R6` / `L0:R5` = 可转确定性检查，落 `scripts/check_prototype.mjs`（落地页规则挂 `--surface landing`，默认关、不进 CI）。
- `judgment-only` = 只能靠设计判断，机器检不了。
- 「上游自述」= 数据来自上游调研文案，本队未复测。
- 「默认值」= house taste 的口味默认数，项目 brief 可覆盖。

## 与相邻 playbook 的边界

- **`bmad-ux`（产品 UI）**：负责产品内的界面与体验（流程、状态、无障碍、token 契约）。本目录只负责**对外营销 surface**；两者都要用时，先 ux 定组件与 token，再本篇定页面形状与文案。
- **`modern-web-guidance`（实现 how-to）**：回答「这个 CSS / 动画 / 可访问性手法怎么写」。本篇回答「该不该放、放多少、做完没有」；**不复制**实现细节。
- 检查器与阈值：本篇只给判据与被检对象；**检查实现的单一真源**在 `scripts/check_prototype.mjs`，不在本目录。

## 常见误用（先自查）

- 拿本篇当产品 UI 规范用：后台、控制台、App 内的界面不适用（走 `bmad-ux`）。
- 只改文案的词、不补事实：`copy-facts-and-voice.md` §1 缺项时，先问再改。
- 把阈值当目标：`perf-budget.md` 的 WARN 是记账线，不是「压到这里就行」。
- 拿「没测 / 没覆盖」当通过：该类结果只能记 `OPEN`（`finish-gate.md` §7）。

## 纪律

- 不编造：客户、评价、引语、案例、数字来源——命中即 FAIL，不适用宽容度（见 `copy-tells.md` §3、`finish-gate.md` §4）。
- 不为过检改检查基准，也不用代码探测无头浏览器来绕过浏览器侧检查（见 `finish-gate.md` §5）。
- 门困不住 agent：轮次用尽就带未修项收尾（`finish-gate.md` §3）。
