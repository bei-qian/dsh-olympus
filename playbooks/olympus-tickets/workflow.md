# olympus-tickets · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。

| 条件 | step | 产出 |
| --- | --- | --- |
| 需要从 initiative / PRD 建立或调整 epic | `step-01-create-epic.md` | `olympus-output/epics/epic-<slug>/epic-<slug>.md` |
| epic 已就位，需要切成可独立验收的 story 并标出阻塞边 | `step-02-slice-story.md` | `olympus-output/epics/epic-<slug>/stories/story-<slug>.md` |
| 票据已落盘，需要同步本 epic 小索引 / 归档并跑收尾校验 | `step-03-maintain-index.md` | `epics/epic-<slug>/index.md`（本 epic 小索引）+ `archive/index-archive.md` |

## 产出清单

新票走方案 B 目录容器（`file` 相对 `olympus-output/`）；legacy 扁平 `olympus-output/index.md` 老票行冻结、保留为归档真相，不再新增新票行。

- `olympus-output/epics/epic-<slug>/epic-<slug>.md` —— 每张 epic 一个目录容器 spec（step-01）。
- `olympus-output/epics/epic-<slug>/stories/story-<slug>.md` —— 每张 story 落所属 epic 目录内（step-02）。
- `olympus-output/epics/epic-<slug>/index.md` —— 本 epic 小索引，列固定 `id | type | title | status | file`（step-03，终止步骤）。
- `olympus-output/archive/index-archive.md` / `archive/epics-done/` —— done 票行归档 / 完成 epic 目录整体移入。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03`（按实际读到的 step 写）。
