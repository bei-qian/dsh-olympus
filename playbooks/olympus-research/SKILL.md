---
name: olympus-research
description: Olympus Squad 调研/简报流程（Apollo）。做市场/竞品/技术可行性调研，产出 brief 或 PRFAQ，按 olympus-squad-protocol 的固定目录落盘。当要做市场/竞品/技术可行性调研、产出 brief 或 PRFAQ 时使用（Use when…）。
---
# 调研 / Brief（Apollo）

## 何时用

- 需要外部事实、可行性判断、竞品/市场分析，或要把想法变成一页 brief / PRFAQ 时。
- 举措「超过一个会话装不下」、路还没看清，需要先定方向再动手时。

## 何时不用

- 要写 PRD 正文、需求条文或编号契约 → 不用本技能，去 `olympus-prd`。
- 要切 epic / story、维护 `index.md` 票据真相 → 不用本技能，去 `olympus-tickets`。
- 要定架构方向或技术选型 → 不用本技能，去 `olympus-architecture`。
- 纯内部实现、不需要外部证据 → 不用本技能，去 `olympus-build`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

产出位置：

- 调研笔记：`olympus-output/research/<slug>.md`
- 一页简报：`olympus-output/research/brief-<slug>.md`（路由 `step-01-write-brief.md`）
- PRFAQ：`olympus-output/research/prfaq-<slug>.md`（路由 `step-02-write-prfaq.md`）
- `olympus-output/research/glossary.md`：定案的术语条目（按需）。
- `olympus-output/research/scoping-<举措>.md`：超大举措的决策记录（按需）。

## 完成判据

- [ ] 决策问题写清：给谁看、要决定什么、多快。
- [ ] 每条结论带来源链接，事实与假设分开标注。
- [ ] 结论先行：先给判断，再给支撑，并列出不确定点。
- [ ] 推回力度按赌注缩放：**先判赌注**再开口，**低赌注**允许想得更大、**高赌注**收紧到要出处（判据见 `references/research-discipline.md`〈推回力度按赌注缩放〉）。
- [ ] 落盘路径与所选路由一致（brief 或 PRFAQ），文件名符合上面的命名。
- [ ] 交付物含一行 `读取路径: …` 证据。
- [ ] `node scripts/squad_validate.mjs` exit 0。
