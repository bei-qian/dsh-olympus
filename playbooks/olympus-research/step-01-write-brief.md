# step-01 · 写一页 brief（Write Brief）

**读取路径**: 本文件是 `workflow.md` 路由表第 1 行（条件 = 要一页结论先行的简报）选中的 step。

## 先读

- 薄 `olympus-output/initiative.md`（目标与范围）、本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（已有票据，避免重复；legacy 扁平 `index.md` 仍可读）。
- `references/research-discipline.md`：推回力度按赌注缩放、术语消歧纪律。
- `references/brief-template.md`：Brief 模板（原内联，直接照此结构写）。
- 举措「超过一个会话装不下」时，另读 `references/large-initiative-scoping.md`。

## 做什么

1. 写清要回答的**决策问题**（给谁、要做什么决定、多快）。
2. 用 web 工具检索证据，**每条结论带来源链接**，区分事实与假设。
3. 结论先行：先给判断，再给支撑；列出不确定点。
4. 落盘到固定位置：按 `references/brief-template.md` 的结构写到 `olympus-output/research/brief-<slug>.md`。
5. 需要留原始笔记时另写 `olympus-output/research/<slug>.md`，brief 只留结论与证据。
6. 术语有歧义时按 `references/research-discipline.md` 的术语纪律先消歧，定案的条目落 `olympus-output/research/glossary.md`。
7. 超大举措按 `references/large-initiative-scoping.md` 的 destination / fog / frontier / 一次解一个决策走，决策记录落 `olympus-output/research/scoping-<举措>.md`。

## 边界

- 不写 PRD 正文、不切票据、不改本 epic 小索引 → 分别归 `olympus-prd` / `olympus-tickets`。
- 不把决策记录当第二真相源：票据状态只在本 epic 小索引。

## 完成判据

- [ ] `olympus-output/research/brief-<slug>.md` 存在，含「问题 / 结论（先行）/ 证据 / 关键假设与风险 / 下一步建议」。
- [ ] 每条证据带来源链接，事实与假设分开。
- [ ] 不确定点已显式列出，没有含糊带过。
- [ ] 交付物含一行 `读取路径: workflow.md → step-01 (+ references/…)`。
- [ ] 若调研引出新工作，已提示 Lead 让 Themis 建票据（不自建小索引行）。
