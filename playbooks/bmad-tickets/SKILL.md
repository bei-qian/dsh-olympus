---
name: bmad-tickets
description: Olympus Squad 票据流程（Themis）。把 initiative/PRD 切成 epic 与 story，维护 index.md 票据真相，按 bmad-squad-protocol 的固定目录落盘。当要把 initiative/PRD 切成 epic 与 story、维护 index.md 票据真相时使用（Use when…）。
---
# 票据：epic / story（Themis）

## 何时用

- 需要从 PRD / 简报建立或调整票据树（epic、story）时。
- 需要把一张 epic 切成可独立验收的 story、并标出阻塞边时。
- 需要维护 `bmad-output/index.md` 票据真相（新增行、改状态）时。

## 何时不用

- 要写 PRD / 需求条文 / 编号契约 → 不用本技能，去 `bmad-prd`。
- 要定架构方向或技术选型 → 不用本技能，去 `bmad-architecture`。
- 要实现某张已切好的 story → 不用本技能，去 `bmad-build`。
- 要排依赖图 / 控 writeScopes / 宽改 expand-contract 序列 → 不用本技能，去 `cap-task-coordination`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- `bmad-output/epics/epic-<nnn>.md`：一张 epic 一个文件，写清目标与范围。
- `bmad-output/stories/story-<nnn>.md`：一张 story 一个文件，AC / 前置 / 实现 / 验证齐全。
- `bmad-output/index.md`：票据真相，列固定 `id | type | title | status | file`。

## 完成判据

- [ ] `bmad-output/epics/epic-<nnn>.md` 存在，且「目标」「范围」两节齐全。
- [ ] `bmad-output/stories/story-<nnn>.md` 存在，AC 每条可确定性断言、「前置 / blocked_by」已填（无前置写「无（可立即开工）」）。
- [ ] `bmad-output/index.md` 对应行已新增/更新，`file` 相对 `bmad-output/` 且该文件真实存在。
- [ ] `index.md` 每行 status ∈ `todo|in_progress|in_review|done|blocked`。
- [ ] `node scripts/squad_validate.mjs` exit 0。
