# olympus-ux · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。

| 条件 | step | 产出 |
| --- | --- | --- |
| 有 UX 任务要开工：要对齐用户与关键场景、定参照库与实现层边界 | `step-01-review-design-and-experience.md` | 场景清单 + 参照库深读路径（作为 design.md / experience.md 的输入；epic 级落 `olympus-output/epics/epic-<slug>/` 按需） |
| 外观未定：要产出 9 段式 design.md 与 token 契约 | `step-02-write-design-md.md` | `olympus-output/design.md`（initiative 级）或 `olympus-output/epics/epic-<slug>/design.md`（epic 级，按需） |
| 行为未定：要产出 experience.md 的流程 / 状态 / 无障碍 / 平台约束 | `step-03-write-experience-md.md` | `olympus-output/experience.md`（initiative 级）或 `olympus-output/epics/epic-<slug>/experience.md`（epic 级，按需） |
| 两份文件已就位：要跑五态 / 无障碍 / 反 AI 味 / 原型交付硬 gate 并收尾 | `step-04-run-hard-gates.md` | `olympus-output/design.md` 与 `olympus-output/experience.md`（initiative 级）；epic 级落 `olympus-output/epics/epic-<slug>/`（按需）（硬 gate 全绿） |

## 产出清单

- `olympus-output/design.md`（initiative 级；epic 级落 `olympus-output/epics/epic-<slug>/design.md` 按需）—— 外观：9 段式 + token 契约（step-02）。
- `olympus-output/experience.md`（initiative 级；epic 级落 `olympus-output/epics/epic-<slug>/experience.md` 按需）—— 行为：流程 / 状态 / 无障碍 / 平台约束（step-03）。
- 硬 gate 勾选结果与读取路径证据 —— 落在上面两份文件末尾（step-04，终止步骤）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03,step-04`（按实际读到的 step 写）。
