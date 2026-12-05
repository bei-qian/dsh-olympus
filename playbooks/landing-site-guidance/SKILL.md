---
name: landing-site-guidance
description: 落地页/官网/产品页的品味参照（站点类型路由、屏级节奏、动效预算、文案事实与语域、AI 味 tell、性能预算、交付收尾门）；做落地页、官网、产品主页、活动单页、餐厅/门店页的视觉与文案决策时按篇查阅。
---
# landing-site-guidance（落地页品味参照）

做**落地页 / 官网 / 产品主页 / 单页活动页**时的设计决策参照。全部正文为本队自写中文（零逐字蒸馏，思想来源与许可见 `SOURCE.md`）。纯 markdown、零运行时依赖、不联网、不执行任何代码。

## 何时用

- brief 里出现落地页、官网、产品页、homepage、landing page、单页、门店/餐厅页这类 **marketing surface**。
- 要决定：这门生意该长什么样、每屏放什么、动效多少、文案从哪来、怎么算做完。
- 要评审别人的落地页：用同一套判据指出**哪一条规则被破坏**，而不是「感觉不对」。

## 何时不用

- 产品内 UI（后台、控制台、App 界面、设计系统）→ 不用本技能，去 `olympus-ux`。
- 纯实现 how-to（CSS 布局、动画 API、可访问性手法）→ 不用本技能，去 `modern-web-guidance`。
- 要检查器与阈值的**实现**（`scripts/check_prototype.mjs` 的代码）→ 本篇只给判据与被检对象，不改检查器。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 本技能无步骤序；先读完 SKILL.md 全部正文，再按正文点名的 `references/` 按需取用。
2. 正文点名的每一篇 `references/<topic>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 用法顺序（默认流程）

1. **定类型**：`references/site-kind-routing.md` §1–2（software/gaming/tech/product/service/place），计划第一行写类型，页面也要声明类型；类型错则整页视觉词汇跟着错。
2. **排屏**：`references/page-rhythm.md` + 类型补充——hero 独占首屏、每个 section 常数倍屏高、左右内容边全线对齐；先排屏再谈细节。
3. **写文案**：`references/copy-facts-and-voice.md` 从十项事实清单起手 → 语域卡 → 页面形状来自读者问题 → 每设备预算 → 朗读检查；事实缺 → 最多问 6 个问题。
4. **清 tell**：`references/copy-tells.md` 两代 AI 味 tell（词层 / 结构层）+ 矫枉过正表，「成簇才是信号」，词表以检查脚本默认表为单一真源。
5. **配动效与性能**：`references/motion-budget.md`（每页三层配额：hero 入场 / 1–2 个时刻 / hover 层，非 tech 页零 WebGL）+ `references/perf-budget.md`（指标 / WARN / FAIL 阈值表）。
6. **收尾**：`references/finish-gate.md`——开工即 arm、最多 3 轮、WARN 不阻断、豁免 ≤5 条、「没检查到」不算通过；首行写状态词，未覆盖项记 `OPEN`。

## 标注约定（全目录通用）

- `L0:P13` / `L0:R6` / `L0:R5` = 可转确定性检查，落 `scripts/check_prototype.mjs`（落地页规则挂 `--surface landing`，默认关、不进 CI）。
- `judgment-only` = 只能靠设计判断，机器检不了；「上游自述」= 数据来自上游调研文案、本队未复测；「默认值」= house taste 的口味默认数，项目 brief 可覆盖。

## 与相邻 playbook 的边界

- **`olympus-ux`（产品 UI）**：负责产品内界面与体验（流程、状态、无障碍、token 契约）。本目录只负责**对外营销 surface**；两者都要用时，先 ux 定组件与 token，再本篇定页面形状与文案。
- **`modern-web-guidance`（实现 how-to）**：回答「这个 CSS / 动画 / 可访问性手法怎么写」。本篇回答「该不该放、放多少、做完没有」，**不复制**实现细节。
- 检查实现的单一真源在 `scripts/check_prototype.mjs`，不在本目录。

## 本技能产出写到哪

- 本技能不产文件；产出是**被引用的判据**——落地页计划与评审意见写进对应 story 的「实现 / 验证」段：类型声明、屏序、文案事实来源、动效配额、`references/finish-gate.md` 的状态词与 `OPEN` 项。

## 完成判据

- [ ] 页面类型已声明（`references/site-kind-routing.md` §1–2 的六类之一），计划第一行与页面本身都写了类型。
- [ ] 屏序、文案、动效、性能四篇的判据都已对照，结论能指回具体篇目与章节号，未用「感觉不对」下判断。
- [ ] 不编造客户 / 评价 / 引语 / 案例 / 数字来源——命中即 FAIL，无宽容度（`references/copy-tells.md` §3、`references/finish-gate.md` §4）。
- [ ] `references/finish-gate.md` 首行状态词已写；「没测 / 没覆盖」只记 `OPEN`，不当作通过；未为过检改检查基准。
