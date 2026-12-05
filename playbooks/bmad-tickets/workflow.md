# bmad-tickets · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。

| 条件 | step | 产出 |
| --- | --- | --- |
| 需要从 initiative / PRD 建立或调整 epic | `step-01-create-epic.md` | `bmad-output/epics/epic-<nnn>.md` |
| epic 已就位，需要切成可独立验收的 story 并标出阻塞边 | `step-02-slice-story.md` | `bmad-output/stories/story-<nnn>.md` |
| 票据已落盘，需要同步票据真相并跑收尾校验 | `step-03-maintain-index.md` | `bmad-output/index.md` |

## 产出清单

- `bmad-output/epics/epic-<nnn>.md` —— 每张 epic 一个文件（step-01）。
- `bmad-output/stories/story-<nnn>.md` —— 每张 story 一个文件（step-02）。
- `bmad-output/index.md` —— 票据真相，列固定 `id | type | title | status | file`（step-03，终止步骤）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03`（按实际读到的 step 写）。
