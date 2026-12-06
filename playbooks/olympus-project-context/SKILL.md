---
name: olympus-project-context
description: '项目级 agent 指令（AGENTS.md 受管 block）能力：为项目根 AGENTS.md 做 setup / adopt / refresh / record / audit。小队内由 architect（Athena）执行，访谈与写前批准经 Lead 中介；条件触发——无 / 空 / 无受管 block 时 setup/adopt，已有 `<!-- olympus:context -->` 时按需 refresh/audit。Use when invoked by name.'
---
# 项目级 agent 指令（AGENTS.md）

把一份「已验证的受管 block」写进项目的 `AGENTS.md`：用户带来他要求遵守的规则（治理、安全、标准），仓库提供其余可核实的内容。**对话始终进行；每次写入都由用户批准（经 Lead 呈报）。**

**Args（intent）**：`setup` | `adopt` | `refresh` | `record` | `audit`；一个目标 repo 或路径；可选的额外来源路径或 URL。

## 何时用

- 项目根**没有 `AGENTS.md` / 为空 / 有内容但无受管 block** → 走 `setup` / `adopt`（建 / 吸收）。
- **已有受管 `<!-- olympus:context -->` block** → **不静默跳过**，按需 `refresh` / `audit`（不强制每次跑，防止指令腐烂）。
- 用户点名要用（含 `record`）时随时可跑。

**判定口径**：脚手架空文件（空标题、注释、孤立 import 行）不算 meaningful → `setup`；拿不准时按 `adopt`（吸收近空文件只多一条 ledger，而把有内容的文件当 setup 会丢指令）。用户给的 intent 与探测结果矛盾时（例如对已有内容的文件下 `setup`）要上报确认，绝不静默照办。

## 何时不用

- 要产出 `architecture.md` 的架构脊 / ADR → 去 `olympus-architecture`。
- 要写 PRD、切票据、实现 story → 去 `olympus-prd` / `olympus-tickets` / `olympus-build`。
- 要写 `olympus-output/` 下的任何产物 → 不用本技能（本技能是那条「一切产出写 `olympus-output/`」契约的唯一例外）。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- 目标仓库**项目根** `./AGENTS.md`——受管 block 成对标记 `<!-- olympus:context -->` … `<!-- /olympus:context -->` 之间，唯一允许的落点（例外于「一切产出写 `olympus-output/`」）。
- 冲突时向该文件提出的修复提议（如把 `CLAUDE.md` 缩减为 `@AGENTS.md`）也记在同一份提案里，**不 commit**。

## 完成判据

- [ ] `AGENTS.md` 的受管 block 在成对标记之间，小节顺序按 `references/template.md`，**无空节**。
- [ ] provenance 行含日期 + 核实过的 SHA（取不到写 `TODO(待 Lead 补)`）。
- [ ] ledger 与完整 block 一起展示过，每条既有指令都有决策 + 理由 + 批准标记。
- [ ] 每条删除都有 `references/best-practices.md` 四类依据之一，并单独逐条批准。
- [ ] 未 commit；改动经 Lead 交用户复核。
