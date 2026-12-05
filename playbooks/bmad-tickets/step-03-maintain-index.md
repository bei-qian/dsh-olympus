# step-03 · 维护 index.md（Maintain Index）

**读取路径**: 本文件是 `workflow.md` 路由表第 3 行选中的 step，也是终止步骤。

## 先读

- `bmad-output/index.md`（当前票据真相）
- 本次新增 / 修改的 `bmad-output/epics/epic-<nnn>.md`、`bmad-output/stories/story-<nnn>.md`

## 做什么

1. **更新 `bmad-output/index.md`**：新增/修改对应行，状态从 `todo` 起。
2. 遵守 index.md 契约：表格列固定 `id | type | title | status | file`；`file` 相对 `bmad-output/` 且必须存在；状态 ∈ `todo|in_progress|in_review|done|blocked`。
3. **不引入外部 tracker、不新增第二真相源**：依赖关系只落在 story 的「前置 / blocked_by」字段 + `index.md` 票据行里，不另建依赖清单文件、不同步到外部 issue 系统。
4. 交付后按 `bmad-squad-protocol` 阶段门跑校验器，并对照本文件自检清单复核。

## 边界

- 不改已有票据的状态语义（如把 `in_review` 直接改成 `done` 需有验收证据）。
- 不在本步改 story / epic 正文；发现不一致回到对应 step 修。

## 完成判据

- [ ] `bmad-output/index.md` 对应行已新增/更新，`file` 指向的文件真实存在。
- [ ] 每行 status ∈ `todo|in_progress|in_review|done|blocked`。
- [ ] 表头逐字为 `id | type | title | status | file`。
- [ ] `node scripts/squad_validate.mjs` exit 0。
- [ ] 交付物里有 `读取路径: workflow.md → step-01,step-02,step-03` 一行证据。
