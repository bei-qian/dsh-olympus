---
name: olympus-ux
description: Olympus Squad UX 流程（Ariadne）。产出 design.md（外观：9 段式 + token 契约）与 experience.md（行为：流程/状态/无障碍），内嵌五态/无障碍/反 AI 味硬 gate 勾选项，按 olympus-squad-protocol 的固定目录落盘。当要产出 design.md（9 段式+token 契约）与 experience.md（流程/状态/无障碍）时使用（Use when…）。
---
# UX：外观与行为（Ariadne）

## 何时用

- 需要明确**界面长什么样**（`olympus-output/design.md`）或**交互怎么走**（`olympus-output/experience.md`）时。
- 为 story 补设计决策、状态与边界、无障碍底线，或给工程可实现的界面结构时。
- 要回答「这样流转 / 这个状态机 / 这段并发对不对」的**逻辑 / 状态**设计问题时（一次性原型，结论留存）。

## 何时不用

- 要做技术架构、技术选型或 ADR → 去 `olympus-architecture`。
- 要写前端代码、实现交互细节 → 去 `olympus-build`（实现层归 Hephaestus）。
- 要做对外营销 surface（落地页 / 官网 / 产品主页 / 单页活动页）→ 先读 `playbooks/landing-site-guidance/SKILL.md`；产品内 UI 才归本技能。
- 要写 PRD 条文或切票据 → 去 `olympus-prd` / `olympus-tickets`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- `olympus-output/design.md`（initiative 级）或对应 epic 目录 `olympus-output/epics/epic-<slug>/design.md`（epic 级，按需）—— 外观：9 段式骨架 + token 契约 + 状态覆盖 / 反 AI 味硬 gate 勾选。
- `olympus-output/experience.md`（initiative 级）或对应 epic 目录 `olympus-output/epics/epic-<slug>/experience.md`（epic 级，按需）—— 行为：主流程 + 状态矩阵 + 边界失败态 + 无障碍 + 平台约束与降级 + 原型交付硬 gate 勾选。

## 完成判据

- [ ] 对应层级 `design.md`（initiative 级或 epic 目录）九段齐全，颜色 / 排版 / 布局落成 token 并标四层归属（A1-identity / A1-structure / A2 / B-slot）。
- [ ] 对应层级 `experience.md`（initiative 级或 epic 目录）的主流程、屏幕与状态、边界与失败态、无障碍、平台约束与降级五段齐全。
- [ ] 两份文件的硬 gate 勾选项逐条勾上；未勾项写明理由，不留空。
- [ ] 不确定的审美 / 方向已列 ≥2 选项（含利弊）交 Lead 或用户拍板，未擅自重设计。
- [ ] 一次性逻辑原型的结论已留存在 `olympus-output/` 产物或指针里，原型本体不入库。
- [ ] `node scripts/squad_validate.mjs` exit 0。
