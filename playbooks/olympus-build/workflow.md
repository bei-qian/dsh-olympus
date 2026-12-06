# olympus-build · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。

| 条件 | step | 产出 |
| --- | --- | --- |
| 拿到 story 要开工：要先锚 diff 基线、定范围、选任务入口 | `step-01-plan.md` | story 文件的 `**diff 基线**` 字段 + 本次范围与入口清单 |
| 计划已定：要读 story / 架构 / PRD 与相关代码，并为后端选定设计模式 | `step-02-read-context.md` | 上下文结论 + 选定的模式（或「不引入模式」的判定） |
| 上下文已读齐：要写实现与测试（红→绿→重构，每轮一次；循环内不重读其它 step） | `step-03-implement.md` | 改动代码 + 测试（loop: 本步内循环） |
| 实现完成：要实跑测试 / 构建、复核最终 diff、回填 story | `step-04-review.md` | story 文件的 `## 实现` 与 `## 验证` |
| 测试与复核全绿：要交交付报告并把票据推到 in_review | `step-05-present.md` | 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（status → in_review） |

## 产出清单

- story 文件的 `**diff 基线**`（step-01）。
- 改动代码 + 测试（step-03，TDD 循环在本步内跑完）。
- story 文件的 `## 实现` / `## 验证`（step-04）。
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` 的 status → `in_review`（step-05，终止步骤）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03,step-04,step-05`（按实际读到的 step 写）。
