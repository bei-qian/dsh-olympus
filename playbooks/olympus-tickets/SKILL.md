---
name: olympus-tickets
description: Olympus Squad 票据流程（Themis）。把 initiative/PRD 切成 epic 与 story，按方案 B 落 epic 目录容器 + 每目录小索引 + archive 归档、去 task 层，维护票据真相。当要把 initiative/PRD 切成 epic 与 story、维护票据真相时使用（Use when…）。
---
# 票据：epic / story（Themis）

## 何时用

- 需要从 PRD / 简报建立或调整票据树（epic、story）时。
- 需要把一张 epic 切成可独立验收的 story、并标出阻塞边时。
- 需要维护票据真相（本 epic 小索引行、done 归档、顶层薄 index 聚合指针）时。

## 何时不用

- 要写 PRD / 需求条文 / 编号契约 → 不用本技能，去 `olympus-prd`。
- 要定架构方向或技术选型 → 不用本技能，去 `olympus-architecture`。
- 要实现某张已切好的 story → 不用本技能，去 `olympus-build`。
- 要排依赖图 / 控 writeScopes / 宽改 expand-contract 序列 → 不用本技能，去 `cap-task-coordination`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

新票走**方案 B 目录容器**，均在 `olympus-output/` 下、`file` 相对 `olympus-output/`：

- `olympus-output/epics/epic-<slug>/epic-<slug>.md`：一张 epic 一个目录容器，spec 写清目标与范围。
- `olympus-output/epics/epic-<slug>/stories/story-<slug>.md`：story 落所属 epic 目录内，AC / 前置 / 实现 / 验证齐全。
- `olympus-output/epics/epic-<slug>/index.md`：本 epic 纯 Markdown 小索引，列固定 `id | type | title | status | file`。
- `olympus-output/archive/index-archive.md` 与 `archive/epics-done/`：done 票行归档 / 完成 epic 目录整体移入。
- **去 task 层**：实现 / 验证内联在 story，不产独立 task 票据；顶层薄 `index.md` 只做活跃集聚合指针。

## 小任务直出票（票侧执行口径）

判定细则（尺寸门槛 N=3 / 路径 / 升级判据）的单一真源见 `olympus-squad-protocol/references/scale-routing.md`；本处只给票据侧执行口径：**小任务（改动 ≤ 3 文件 且 单窗口可完成 且 无跨 epic 依赖）直接出单张 story 票**，落在 **standalone epic** 目录容器或 **backlog / `archive`** 目录，**跳过 PRD / initiative 级规划**；命中断「跨多 epic / 需架构决策 / 需求有歧义需访谈」→ 不得跳过，先走 `olympus-prd` / `olympus-research`。这是一条**流程规则**，与目录布局无关。

## 完成判据

- [ ] `olympus-output/epics/epic-<slug>/epic-<slug>.md` 存在，且「目标」「范围」两节齐全。
- [ ] `olympus-output/epics/epic-<slug>/stories/story-<slug>.md` 存在，AC 每条可确定性断言、「前置 / blocked_by」已填（无前置写「无（可立即开工）」）。
- [ ] 本 epic 小索引 `epics/epic-<slug>/index.md` 对应行已新增/更新，`file` 相对 `olympus-output/` 且该文件真实存在；done 票行已搬 `archive/index-archive.md`。
- [ ] 小索引每行 status ∈ `todo|in_progress|in_review|done|blocked`；legacy 扁平 `index.md` 老票行冻结不动。
- [ ] `node scripts/squad_validate.mjs` exit 0。
