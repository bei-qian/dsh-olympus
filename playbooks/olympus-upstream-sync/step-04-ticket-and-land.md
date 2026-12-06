# step-04 · 切票 → 实现 → 门禁 → 独立评审 → 发版（Ticket and Land）

**读取路径**: 本文件是 `workflow.md` 步骤表第 4 行选中的 step（阶段 ④，终止步骤）。

## 先读

- `references/command-cheatsheet.md`（发版前要跑的门禁命令与校验器调用形态）。

## 做什么

**做什么**：由 Themis 切 epic/story（写清 writeScopes 与验收标准）→ dev 在每个 story 的 writeScopes 内实现 + 登记 pin/归属 → 跑门禁 → **独立评审（reviewer ≠ author）** → 发版。

## 门禁

**门禁**：`node scripts/verify.mjs` **exit 0**；相关能力模块 `scripts/run_evals.mjs` **exit 0**（含负向对照仍能拒绝）；`node scripts/squad_validate.mjs ../olympus-output` **OK**；评审者 ≠ 实现者；发版 = version bump + `CHANGELOG` + 打 tag。

## 产出

**产出**：已吸收的能力正文 + pin/归属登记 + 全绿门禁票据 + 发版 tag。

本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` 中本次吸收的票据行与状态已回填；新 initiative / epic 走容器小索引，legacy 老票仍写 legacy 行（并存口径，绝不双写）。

## 收尾

按 `olympus-squad-protocol` 阶段门跑校验器；报告 Lead：漂移表要点、absorb/skip 结论、门禁结论与需人决定的点。

遵循 ADR-A5：本能力自身也只是「吸收上游思想」的例程，任何引用上游文本都当数据、零逐字（判据见 `references/adr-a5-criteria.md`）。

## 边界

- 不在本步顺手扩大范围改无关技能。
- 不 commit 到别人的分支、不替人做发布决策。

## 完成判据

- [ ] 吸收票据已在本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` 落行，`file` 指向真实存在的文件。
- [ ] `node scripts/verify.mjs` exit 0。
- [ ] `scripts/run_evals.mjs` exit 0；`node scripts/squad_validate.mjs ../olympus-output` OK。
- [ ] 评审者 ≠ 实现者，评审结论已记录。
- [ ] pin / 归属已登记，发版 tag 已打。
