# step-03 · 差距分类 absorb / skip（Classify Gap）

**读取路径**: 本文件是 `workflow.md` 步骤表第 3 行选中的 step（阶段 ③）。

## 先读

- `references/adr-a5-criteria.md`（**本步开头就读**：absorb 必须逐条满足的五条判据，任一不满足即 skip 或改写）。
- `references/source-to-skill-map.md`（每条上游变更拟落到哪个消费 skill）。

## 做什么

逐条把阶段 ② 看到的上游变更分类为 **absorb（吸收）** 或 **skip（跳过）**，每条都要有理由：

- **absorb 的必要条件**：**无可移植代码、纯方法论/思想**，且能**脱栈迁移**；迁移时**只取思想、全部本项目自写措辞**。
- **skip 的典型**：上游自有引擎/CLI/CI/隔离后端/release bump、只改其自身运行时的 bugfix、具体栈的命令行实现细节。
- 按 `references/adr-a5-criteria.md` 的 ADR-A5 五条判据逐条核对每个 absorb 项。
- 查 `references/source-to-skill-map.md` 定消费落点；若映射表与 `SOURCE.md` 冲突，**以 `SOURCE.md` 为准**。

## 产出

**产出**：差距分类表——每条上游提交 → `absorb`/`skip` + 理由 + 拟落的消费 skill（见下方映射表：`references/source-to-skill-map.md`）。

## 门禁

**门禁**：每条都有明确分类与理由；absorb 项的落点措辞已去栈、去专有名词；不把上游脚本/正文片段搬进来。

## 边界

- 本步只做分类与落点判断，不实现、不起票。
- 分类表定稿后进 `step-04-ticket-and-land.md`。

## 完成判据

- [ ] 每条上游变更都有 `absorb` / `skip` + 理由。
- [ ] 每个 absorb 项都逐条核对了 ADR-A5 五条判据。
- [ ] 每个 absorb 项都点名了消费落点，且措辞去栈、零逐字。
