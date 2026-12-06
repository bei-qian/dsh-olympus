---
name: olympus-prd
description: Olympus Squad PRD 流程（Prometheus）。把已确认的想法/调研写成结构化 PRD，按 olympus-squad-protocol 的固定目录落盘。当要把已确认的想法/调研落成结构化 PRD 时使用（Use when…）。
---
# PRD（Prometheus）

## 何时用

- 想法已成形、需要一份团队可据此实现的 PRD 时。
- 需要把已确认的调研结论转成可度量目标、范围、用户故事与验收要点时。
- 需要为下游切 epic / story 提供稳定编号与能力矩阵（本次交付在补哪项长期本事）时。

## 何时不用

- 想法还没确认、需要调研 / 竞品 / 可行性证据 → 不用本技能，去 `olympus-research`。
- 需求含糊、隐含假设多、需要先澄清决策 → 不用本技能，去 `cap-requirements-grilling`。
- 要把 PRD 切成 epic / story、维护票据真相 → 不用本技能，去 `olympus-tickets`。
- 要定架构方向或技术选型 → 不用本技能，去 `olympus-architecture`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 按下面 `references/` 索引，选本次任务需要的那几篇，逐篇读完再动手。
2. 正文点名的每一篇 `references/<topic>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## references/ 索引

| 篇目 | 一句话说明 |
|---|---|
| `references/prd-template.md` | PRD 骨架模板（背景与问题 / 目标与成功标准 / 范围 / 用户故事 / 验收要点 / 能力矩阵 / 依赖与风险 / 开放问题）与先读清单、落盘规则。 |
| `references/prd-quality-criteria.md` | 三条落笔判据与反模式：〈需求句式：先判触发形态〉六形态表、〈编号即引用契约〉、〈持久能力 ↔ 交付切片（能力矩阵）〉。 |

## 本技能产出写到哪

- **initiative 级**：`olympus-output/prd.md`（**覆盖更新**，不新建副本）；**epic 级**：落对应 epic 目录 `olympus-output/epics/epic-<slug>/prd.md`（按需）。骨架见 `references/prd-template.md`。
- 术语条目按需增设「术语」节（产物 / 指针，非票据真相）；完整 glossary 纪律见 `olympus-architecture/references/adr-and-glossary.md`。

## 完成判据

- [ ] 对应层级 PRD 存在（initiative 级 `olympus-output/prd.md` 或 epic 级 `olympus-output/epics/epic-<slug>/prd.md`），骨架各节齐全或显式标「无 / 待定」；目标可度量，范围含「不包含」。
- [ ] 每条需求先判触发形态再落笔（六形态含「非期望条件」出现时，见 `references/prd-quality-criteria.md`）；判不出形态的已退回 `cap-requirements-grilling`。
- [ ] 凡会被引用的条目都有「短前缀-数字」编号 + 2–5 词短标签，下游逐字沿用；新增号从最大号往上续，废弃的号不复用。
- [ ] 能力矩阵已填：持久能力编号稳定、交付切片可独立验收，且至少一条一对多或多对一；做完即完结的是功能不是能力，已挪进切片栏。
- [ ] 依赖与开放问题逐条列出，未臆造需求；术语一词一义，PRD 内前后一致。
- [ ] 交付后已提示 Lead 让 Themis 据此切 epic / story，并按 `olympus-squad-protocol` 阶段门跑校验器。
