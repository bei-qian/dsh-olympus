# step-01 · 对齐场景与边界

**本步产出**：场景清单 + 参照库深读路径，作为 `olympus-output/design.md` 与 `olympus-output/experience.md` 的输入（不单独落盘）。

## 1. 先读（本步内读完，不要提前读后面的 step）

- 薄 `olympus-output/initiative.md`、`olympus-output/prd.md`（若存在；epic 级则读 `olympus-output/epics/epic-<slug>/` 内对应文档）
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（legacy 扁平 `index.md` 老票行仍可读）
- 参照库索引：`playbooks/olympus-ux/reference/README.md`

## 2. 对齐用户与关键场景

逐个回答，写成本步结论：

- **谁**：目标用户是谁（角色 / 熟练度 / 使用频率）。
- **在什么情境**：设备、环境、时间压力、是否被打断。
- **要完成什么**：一个可判定的任务目标（不是「体验好」这类形容词）。

场景对齐不了 → 停下问 Lead，不要靠猜往下写设计。

## 3. 定实现层边界（重叠处只维护一处）

- **设计决策层 = Ariadne（本技能 + `reference/craft`）**：该不该、做几个、何时做——五态总纲、accent 配额、CJK 行高、laws-of-ux、anti-ai-slop、token 契约、wireframe/prototype 参照。
- **实现层 = Hephaestus（`modern-web-guidance`）**：具体 HTML/CSS/JS、WCAG SC 实现、`color-mix`、forced-colors、reduced-motion 实现、浏览器兼容。
- **重叠处只维护一处**：对比度数值、触控尺寸、WCAG 条款、reduced-motion 等——**实现细节以 `modern-web-guidance` 为准**；本技能清单只保留一句「设计验收底线」，不复制其实现规则；发现重复即删本技能份、链回 `modern-web-guidance`。
- **平台能力事实 = Ariadne（第 1 层，本技能也吃）**：会改变「能不能这么设计」的硬约束与降级路径（触屏拖拽是否可靠、`<dialog>`/top-layer/`inert`/`popover` 可用性、`scroll-snap`、`:focus-visible`、`prefers-reduced-motion`、触摸目标、`color-mix`/`forced-colors` 的支持边界）**归本技能核对**，但只把**结论 + 依据篇目**写进 `olympus-output/experience.md` 的「平台约束与降级」段；**正文一律以 `playbooks/modern-web-guidance/guides/<category>/<slug>.md` 为准，不复制**。定位用 `playbooks/olympus-ux/platform-constraints.md`（只索引）。
- **第 2 层（实现规则）仍不是本技能**：具体 HTML/CSS/JS、CSS 架构、性能、安全、兼容细节归 Hephaestus（`olympus-build`）。凡「同一句话在两边都写」的地方，删本技能那份、链回 `modern-web-guidance`。
- **对外营销 surface = `playbooks/landing-site-guidance`**：产品内 UI（后台 / 控制台 / App 界面 / 设计系统）归本 playbook；落地页 / 官网 / 产品主页 / 单页的站点类型、节奏、文案与收尾门归该库，本技能不复制其规则。

## 4. 参照库按需深读（`reference/`）

**日常只用下面的清单**；遇到下列决策点再按需深读原篇，别整篇搬进产出。本步只决定「要读哪几篇」，读到篇目内容留在写 design / experience 的 step 内做。

| 何时深读 | 去处 |
|---|---|
| 一屏放几个选项、主次编排、分组/节奏/进度感等**编排决策** | `reference/craft/laws-of-ux.md` |
| 字号阶、行高、字距，尤其 **CJK 行高/负字距覆盖**（中文标题 1.3–1.4、正文 1.7–1.8） | `reference/craft/typography.md`、`reference/craft/typography-hierarchy.md`、`reference/craft/typography-hierarchy-editorial.md` |
| 四层调色结构、**accent 每屏 ≤2 次**纪律、暗色主题（对比度数值以实现层为准） | `reference/craft/color.md` |
| 该不该动、时长阈值（默认 150ms）、curve vs spring、reduced-motion | `reference/craft/animation-discipline.md` |
| 输入状态机、校验时机（on blur）、schema 契约 | `reference/craft/form-validation.md` |
| RTL / 双向文本、逻辑属性、`<html dir lang>` | `reference/craft/rtl-and-bidi.md` |
| 需要低保真**分步流程 / 红标注 spec**（greybox、annotated、mobile-flow、sketch） | `reference/templates/wireframes/{wireframe-annotated,wireframe-greybox,wireframe-mobile-flow,wireframe-sketch}/SKILL.md` |
| 需要页面级**结构蓝图 / 可粘贴 section**（landing、dashboard、mobile、onboarding、pricing、web） | `reference/templates/prototypes/{web-prototype,dashboard,mobile-app,mobile-onboarding,saas-landing,pricing-page}/SKILL.md` |
| token 四层模型与包结构契约、9 段式样例 | `reference/design-systems/_schema/AGENTS.md`、`reference/design-systems/samples/DESIGN.sample.md`、`reference/design-systems/samples/default-DESIGN.md` |
| 平台能力 / 交互实现期待（触屏拖拽、dialog 与 top-layer、scroll-snap、焦点可见、系统文字缩放、表单校验时机、响应式断点、`color-mix`/`forced-colors` 支持边界） | `playbooks/olympus-ux/platform-constraints.md`（**只索引**）→ 正文在 `modern-web-guidance` 的 `guides/ui-behaviors/`、`guides/ui-components/`、`guides/forms/`、`guides/css/`、`guides/accessibility/`、`guides/visual-design/` |
| 对外**营销 surface**（落地页 / 官网 / 产品主页 / 单页）的站点类型、屏级节奏、文案事实与 AI 味 tell、性能与收尾门 | `playbooks/landing-site-guidance/SKILL.md`（按需再读其 `references/` 对应篇） |

## 5. 交给下一步

本步结论（场景清单 + 要读的参照篇目 + 边界判定）带进 `step-02-write-design-md.md`；若本次只补行为侧，直接进 `step-03-write-experience-md.md`（本步产出的两份设计文件是 `olympus-output/design.md` / `olympus-output/experience.md`，epic 级则落 `olympus-output/epics/epic-<slug>/` 按需）。
