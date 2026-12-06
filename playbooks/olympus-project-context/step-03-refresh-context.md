# step-03 · 更新受管 block（Refresh）

**读取路径**: 本文件是 `workflow.md` 路由表第 3 行选中的 step（模式 `refresh`）。

## 先读

- `references/best-practices.md`（准入 / 排除 / 退役 / 规模 / 检索 / 维护 / 判断既有文件的规则）。
- `references/template.md`（受管 block 的形状、6 小节顺序、provenance 行示例）。
- `references/evaluate-and-ledger.md`（ledger 规则）。

**先读这两份 references 再做任何决定**——下文所有判断都以它们为准。

适用前提：**已有 `<!-- olympus:context -->` block**，团队工作方式变了或需按新证据更新。**不静默跳过，也不强制每次跑。**

## 做什么

1. **第 1 步做成 diff**：读 provenance 行，重新核实每条路径与注意事项，并对每一行检查自记录 SHA 以来的删除 / 改名（原技能的 `git log --diff-filter=DR --name-only`：**请 Lead 代跑 / 读 `.git`，拿不到就标 `TODO(待 Lead 补)`**），更新或移除证据已消失的行。
2. 每个提议的移除都是第 5 步展示的 **ledger 条目**，绝不静默改；block 之外手写的指令按 adoption 处理——任何触及它们的提议都进 ledger。
3. **绝不重问上一次 run 已定的事**；访谈缩小到「团队工作方式有什么变化」。
4. **共享管线**：走 `references/authoring-pipeline.md` 的第 2–5 步（第 5 步 = 展示 diff 然后 splice）。**第 5 步之前不写任何东西。**

## 产出

项目根 `./AGENTS.md` 的受管 block（按 diff 更新）。

## 边界

- **block 只因新证据而增长**；「最近没失败」不是删除依据。
- 只在标记之间 splice，不碰标记之外的任何东西。
- **Never commit.**

## 完成判据

- [ ] 每条路径与注意事项都已重新核实，provenance 的 SHA 已更新（或标 `TODO(待 Lead 补)`）。
- [ ] 自记录 SHA 以来的删除 / 改名已核对，证据消失的行已更新或移除。
- [ ] 每个移除都是 ledger 条目并在写前展示，未静默改动。
- [ ] 未重问上次 run 已定的事；block 只因新证据而增长。
