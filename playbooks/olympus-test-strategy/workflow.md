# olympus-test-strategy · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。本技能的三步是**顺序链**：①→②→③，前一步的产出是后一步的输入。

| 条件 | step | 产出 |
| --- | --- | --- |
| 要按风险给 story / 功能排测试优先级，并定单测 / 集成 / E2E 分工与 AC 追溯 | `step-01-design-tests.md` | `olympus-output/test-strategy.md`（风险排序 + 测试设计 + 追溯节） |
| 测试已设计，要查非功能 / 安全维度与「弱化机制不得冒充保证」 | `step-02-audit-nonfunctional.md` | `olympus-output/test-strategy.md`（非功能 / 安全覆盖 + 反向断言节） |
| 证据已齐，要逐项过发布前就绪清单并给出门禁结论 | `step-03-gate-release.md` | `olympus-output/test-strategy.md`（门禁结论 + open items） |

## 共用前置

- `olympus-output/prd.md`、`olympus-output/architecture.md`（需求与约束）。
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（story 与其验收标准；legacy 扁平 `index.md` 老票行仍可读）。
- `references/test-strategy-template.md`：`olympus-output/test-strategy.md` 的固定结构，照此写。

## 产出清单

- `olympus-output/test-strategy.md` —— 单一交付物：风险排序、测试设计、AC→测试追溯、对象缺陷与处置、报告分层、门禁结论（step-01 起草，step-02 补非功能与反向断言，step-03 补门禁结论，终止步骤）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03 (+ references/…)`（按实际读到的写）。
