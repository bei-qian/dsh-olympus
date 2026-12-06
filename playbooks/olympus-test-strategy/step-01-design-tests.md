# step-01 · 设计测试（Design Tests）

**读取路径**: 本文件是 `workflow.md` 步骤表第 1 行（条件 = 要按风险排优先级并设计测试与追溯）选中的 step。

## 先读

- `olympus-output/prd.md`、`olympus-output/architecture.md`（需求与约束）。
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（story 与其验收标准；legacy 扁平 `index.md` 老票行仍可读）。
- `references/test-strategy-template.md`：`olympus-output/test-strategy.md` 的固定结构。
- `references/token-discipline.md`：TEA 侧的 token 纪律（证据唯一产出方、摘要化、一次取证多处引用、等待不轮询）。

## 做什么

1. 按风险给 story/功能排测试优先级（高/中/低），写进「风险排序」节。
2. 设计测试：单元/集成/端到端如何分工；每条验收标准对应到测试。
3. 落盘 `olympus-output/test-strategy.md`（本步先落「风险排序 / 测试设计 / 追溯」三节，后续步骤续写同一文件）。
4. AC 粒度：一条 AC 只承载一个可观察响应（判据与自检见 `cap-testing-strategy/references/ac-granularity.md`）。
5. 不可测 AC 显式处理：AC 标注可测/不可测；不可测项保留清单 + 具体理由，**默认 halt**，仅显式受控降级才 `skip-and-report` 并上报被跳过数量；完成前校验每个可测 AC 恰有一个可执行测试（细节见 `cap-testing-strategy` 的 `SKILL.md` 与 `cap-testing-strategy/references/test-design.md`）。
6. 按 `references/test-strategy-template.md` 的结构写满上面三节，别自创小节。
7. 视觉 / E2E 证据按 `references/token-discipline.md` 统一由 TEA 产一次，DEV 不自建一套、Lead 不重复造。

## 边界

- 本步只设计与追溯，不做门禁判定 → 门禁进 `step-03-gate-release.md`。
- 不改实现代码、不改 PRD 条文、不切票据。

## 完成判据

- [ ] `olympus-output/test-strategy.md` 存在，含「风险排序 / 测试设计 / 验收标准 → 测试 追溯」三节。
- [ ] 每个区域标了高 / 中 / 低优先级，且理由可复核。
- [ ] 每个可测 AC 恰有一个可执行测试；不可测 AC 有保留清单 + 具体理由。
- [ ] 每条 AC 只承载一个可观察响应。
