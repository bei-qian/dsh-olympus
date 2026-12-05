---
name: olympus-build
description: Olympus Squad 实现流程（Hephaestus）。端到端实现一个 story：计划、编码、测试、自检，更新所属 epic 目录的 story 文件与本 epic 小索引，按 olympus-squad-protocol 落盘并过校验。当要把一张 story 端到端实现（计划/编码/测试/自检并回填 story+小索引）时使用（Use when…）。
---
# 实现一个 story（Hephaestus）

## 何时用

- 拿到一个验收标准清晰的 story，要把它端到端做出来（计划 → 编码 → 测试 → 自检）时。
- 要给某张 story 回填 `## 实现` / `## 验证` 并把**本 epic 小索引** `index.md` 该行 status 推到 `in_review` 时。
- 要按后端设计规范判断「该不该引入某个设计模式」并在代码里落地时。

## 何时不用

- story 还没切出来、AC 不清楚 → 去 `olympus-tickets`（先有票据再实现）。
- 要定架构方向、技术选型或 ADR → 去 `olympus-architecture`。
- 要做视觉 / 交互设计决策（外观与行为）→ 去 `olympus-ux`。
- 要独立评审别人的改动（评审者 ≠ 实现者）→ 去 `cap-code-review`。
- 要做发布 / merge 决策 → 人来做，本技能不碰。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- `olympus-output/epics/epic-<slug>/stories/story-<slug>.md`（本 epic 目录内的 story 文件）—— 回填 `**diff 基线**`、`## 实现`、`## 验证`（写清命令与结果）。
- `olympus-output/epics/epic-<slug>/index.md` —— **本 epic 小索引**，该 story 行 status 从 `in_progress` 推到 `in_review`（实现者能写到的最高一档）；顶层 `olympus-output/index.md` 只做活跃集聚合（legacy 扁平 index 老票行仍可读、不新增新票行）。

## 完成判据

- [ ] story 的 `**diff 基线**` 是完整、逐字、来自版本控制的标识（resume 时保留原值，不刷新）。
- [ ] 改动只落在该 story 范围内，未擅自扩大；未碰别人票据范围内的文件。
- [ ] 新增 / 改动的行为有对应测试，且实际跑过（红→绿有记录），不是「应通过」。
- [ ] story 的 `## 实现` 与 `## 验证` 已回填，验证段含可复跑的命令与真实结果。
- [ ] 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` 该行 status 已推到 `in_review`；`done` 留给 Lead。
- [ ] `node scripts/squad_validate.mjs` exit 0。
