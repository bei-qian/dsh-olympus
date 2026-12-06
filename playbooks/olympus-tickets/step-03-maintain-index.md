# step-03 · 维护票据真相（本 epic 小索引 + archive）

**读取路径**: 本文件是 `workflow.md` 路由表第 3 行选中的 step，也是终止步骤。

## 先读

- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（当前票据真相）
- 本次新增 / 修改的 `epics/epic-<slug>/epic-<slug>.md`、`epics/epic-<slug>/stories/story-<slug>.md`
- `olympus-output/archive/index-archive.md`（若存在）、顶层薄 `olympus-output/index.md`（若存在）

## 做什么

1. **更新本 epic 目录小索引** `olympus-output/epics/epic-<slug>/index.md`：新增/修改对应行，状态从 `todo` 起。
2. 小索引契约：列固定 `id | type | title | status | file`；`file` 相对 `olympus-output/` 且必须存在；状态 ∈ `todo|in_progress|in_review|done|blocked`。
3. **done 票行搬 `archive/index-archive.md`**；**完成 epic 目录整体移 `archive/epics-done/`**。
4. **legacy 扁平票冻结不动**：老 `olympus-output/index.md` 老票行保留为归档真相，不新增新票行；老票状态若变仍改老行。顶层薄 `index.md` 只做活跃集聚合指针（不含 done 行）。
5. **不引入外部 tracker、不新增第二真相源**：依赖关系只落在 story 的「前置 / blocked_by」字段 + 本 epic 小索引行里，不另建依赖清单文件、不同步到外部 issue 系统。
6. 交付后按 `olympus-squad-protocol` 阶段门跑校验器，并对照本文件自检清单复核。

## 边界

- 不改已有票据的状态语义（如把 `in_review` 直接改成 `done` 需有验收证据）。
- 不在本步改 story / epic 正文；发现不一致回到对应 step 修。
- 一张票只属一个真相载体：legacy 扁平票与容器票互不引用、互不双写。

## 完成判据

- [ ] 本 epic 小索引 `epics/epic-<slug>/index.md` 对应行已新增/更新，`file` 指向的文件真实存在。
- [ ] done 票行已搬 `archive/index-archive.md`；完成 epic 目录已移 `archive/epics-done/`。
- [ ] legacy 扁平 `index.md` 老票行冻结（未改老行、未新增新票行）。
- [ ] 每行 status ∈ `todo|in_progress|in_review|done|blocked`；表头逐字为 `id | type | title | status | file`。
- [ ] `node scripts/squad_validate.mjs` exit 0。
- [ ] 交付物里有 `读取路径: workflow.md → step-01,step-02,step-03` 一行证据。
