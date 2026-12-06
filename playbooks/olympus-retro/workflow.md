# olympus-retro · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。本技能的三步是**顺序链**：①→②→③，前一步的产出是后一步的输入。

| 条件 | step | 产出 |
| --- | --- | --- |
| 手上有一手现象（会话记录 / 日志 / 失败命令输出），要逐条记成可复核事实 | `step-01-collect-observations.md` | `olympus-output/research/retro-<slug>.md`（现象清单节） |
| 现象已列出，要判类（机械 / 判断）并定落点 | `step-02-classify-and-land.md` | `olympus-output/research/retro-<slug>.md`（分类 + 落法节） |
| 分类与落法已定，要产出改进项并转 story / 本 epic 小索引行 | `step-03-file-improvements.md` | 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（转 story 或小索引行） |

## 共用前置

- 本次要复盘的**一手现象**：会话记录 / 日志 / 交付产物 / 失败命令输出（找不到就默认复盘当前会话）。
- 复盘记录落点：`olympus-output/` 下的产物或 story 的「验证」节（**不新增第二真相源**；改进项状态只在本 epic 小索引）。
- 对应 playbook / capability 现状（改进要落到哪里）；`SOURCE.md` 记录来源与局限。
- `references/retro-scenario-checklist.md`：复盘必看的五类场景 + 与 upstream-sync 的边界 + 负路径。

## 产出清单

- `olympus-output/research/retro-<slug>.md` —— 复盘记录（step-01 起草，step-02 补分类与落法）。
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` —— 每条改进项对应的 story 行（step-03，终止步骤）。
- 对应 playbook / capability 的标准段落与 `scripts/` 下的确定性检查 —— 改进的实际落地处（step-03 之后按 ticket 执行）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03 (+ references/retro-scenario-checklist.md)`（按实际读到的写）。
