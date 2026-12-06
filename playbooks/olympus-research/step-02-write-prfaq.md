# step-02 · 写 PRFAQ（Write PRFAQ）

**读取路径**: 本文件是 `workflow.md` 路由表第 2 行（条件 = 要对外语气的 PRFAQ）选中的 step。

## 先读

- 薄 `olympus-output/initiative.md`（目标与范围）、本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（已有票据，避免重复；legacy 扁平 `index.md` 仍可读）。
- `references/research-discipline.md`：推回力度按赌注缩放、术语消歧纪律。
- `references/prfaq-template.md`：PRFAQ 的结构模板，照此写。
- 举措「超过一个会话装不下」时，另读 `references/large-initiative-scoping.md`。

## 做什么

1. 写清要回答的**决策问题**（给谁、要做什么决定、多快）——PRFAQ 也要先答这个，只是答案用「终局」讲。
2. 用 web 工具检索证据，**每条结论带来源链接**，区分事实与假设。
3. 结论先行：先写新闻稿（做完之后用户世界长什么样），再写问答把「为什么可信」补上。
4. 按 `references/prfaq-template.md` 的结构落盘到 `olympus-output/research/prfaq-<slug>.md`。
5. 新闻稿里每一句可被质疑的主张，都要在问答里给出处或标为假设。
6. 术语有歧义时按 `references/research-discipline.md` 的术语纪律先消歧，定案的条目落 `olympus-output/research/glossary.md`。
7. 超大举措按 `references/large-initiative-scoping.md` 的 destination / fog / frontier / 一次解一个决策走，决策记录落 `olympus-output/research/scoping-<举措>.md`。

## 边界

- PRFAQ 不是 PRD：不写需求条文、不写编号契约、不切票据。
- 不把 PRFAQ 当承诺书：没定的写成「待定」，不写成肯定句。

## 完成判据

- [ ] `olympus-output/research/prfaq-<slug>.md` 存在，含「新闻稿 / 问答 / 关键假设与风险 / 下一步建议」。
- [ ] 新闻稿里的每条外部主张都能在问答里找到出处或被标为假设。
- [ ] 不确定点已显式列出，没有含糊带过。
- [ ] 交付物含一行 `读取路径: workflow.md → step-02 (+ references/…)`。
- [ ] 若调研引出新工作，已提示 Lead 让 Themis 建票据（不自建小索引行）。
