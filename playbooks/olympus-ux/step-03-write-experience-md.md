# step-03 · 写 experience.md（行为）

**本步产出**：`olympus-output/experience.md`（initiative 级）；epic 级落 `olympus-output/epics/epic-<slug>/experience.md`（按需）。

## 1. 骨架与硬 gate 清单

按 `references/experience-md-skeleton.md` 复制骨架并逐段填写：主流程（分步）/ 屏幕与状态 / 边界与失败态 / 无障碍与一致性 / 平台约束与降级 + 三组硬 gate 勾选。

**先读** `references/experience-md-skeleton.md`，再动手写。

## 2. 平台约束与降级（本技能的第 1 层职责）

会改变「能不能这么设计」的硬约束与降级路径归本技能核对，但只写**结论 + 依据篇目**，正文一律以 `playbooks/modern-web-guidance/guides/<category>/<slug>.md` 为准。定位篇目用 `playbooks/olympus-ux/platform-constraints.md`（只索引）。

每条一行：`交互 → 触屏行为 / 键盘行为 / 无 JS 时 / prefers-reduced-motion 时 → 依据篇目`。核对不了的写「未核对 + 原因」，**不得留空**。

## 3. 一次性逻辑 / 状态原型（回答逻辑 / 状态设计问题，结论留存）

有的设计问题不是「长什么样」，而是「这样流转 / 这个状态机 / 这段并发 / 这条数据流对不对」。这类**逻辑 / 状态**问题可用**一次性原型**快速回答，结论沉淀下来供后续引用；它**不是产品代码**，也**不是 UI 外观原型**。

**何时用**：要验证状态机 / 状态转移 / 并发竞态 / 数据流与不变量 / 边界分支等**逻辑正确性**或「状态模型是否顺手」，且纸面推演不够、直接上生产代码又太重时。

**形态（throwaway，用完即弃）**：

- 单文件脚本 / 伪代码 / 状态表 / 小状态机 demo 均可；**显式标注 throwaway / PROTOTYPE**。
- **不并入产品代码库、不写测试、不做生产级错误处理与抽象**——只为回答那一个问题。
- 临时原型文件放一次性位置（如 `/tmp/`，或 `olympus-output/` 下可清理目录），用完可删，不长留仓库主路径。

**结论留存为 primary source**：

- 原型跑完，把**结论**（问题 / 关键原型要点 / 得到的答案或决策 / 遗留不确定）写成 `olympus-output/` 下的**结论产物或指针**（如 `research/proto-<问题>.md`，或 architecture / design 文档对应小节）；后续**引用这份结论**，而不是反复重造原型。
- **结论非票据真相**：结论产物是证据 / 指针，**不新增第二真相源**；票据状态 / 范围 / 依赖仍只在本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` / `olympus-output/initiative.md`，结论不承载票据状态字段。

**与 UX 原型模板去重（关键）**：

- **UI 外观原型**（长什么样、变体、页面级结构蓝图）仍归 `reference/templates/prototypes/*`（及 `reference/templates/wireframes/*`）；本小节**不重复**定义任何 UI 变体 / 页面模板，**只补逻辑 / 状态这一未覆盖增量，用指针引用既有模板**。
- UI 原型的**交付硬 gate**（`scripts/check_prototype.mjs` 等，见 `references/experience-md-skeleton.md` 的「原型交付硬 gate」）只适用于**要交付的 UI 原型**；本节的一次性逻辑原型**用完即弃、不交付**，不走该 gate。

**何时不该做原型**：

- 问题已清楚、直接实现更快 → 别为原型而原型。
- 原型成本高于直接实现 / 直接读代码就能回答 → 直接做。
- 属于 **UI 外观**问题 → 走既有 UX 原型模板（`reference/templates/prototypes/*`），不用本节。
- 不把 throwaway 原型当交付代码留存：结论留下，原型本身可弃。

## 4. 本步硬 gate（写不完不算写完）

- [ ] 五段齐全（主流程 / 屏幕与状态 / 边界与失败态 / 无障碍与一致性 / 平台约束与降级）。
- [ ] 每个关键界面都有状态矩阵，五态判据见 `reference/craft/state-coverage.md`。
- [ ] 无障碍底线（WCAG 2.2 AA）逐条勾选，判据见 `reference/craft/accessibility-baseline.md`；实现细节以 `modern-web-guidance` 为准，不在此复写。
- [ ] 平台约束与降级段每条都带依据篇目，无空行。
- [ ] 逻辑 / 状态原型的结论已留存到 `olympus-output/` 产物或指针。

## 5. 交给下一步

experience.md（initiative 级 `olympus-output/experience.md` 或 epic 级 `olympus-output/epics/epic-<slug>/experience.md`）落盘后进 `step-04-run-hard-gates.md`：跑全部硬 gate 并收尾。
