# step-02 · 吸收既有指令（Adopt）

**读取路径**: 本文件是 `workflow.md` 路由表第 2 行选中的 step（模式 `adopt`）。

## 先读

- `references/executor-and-intermediary.md`（执行者与中介、解析口径、取 SHA 的代理方式）。
- `references/best-practices.md`（准入 / 排除 / 退役 / 规模 / 检索 / 维护 / 判断既有文件的规则）。
- `references/template.md`（受管 block 的形状、6 小节顺序、provenance 行示例）。

**先读这两份 references 再做任何决定**——下文所有判断都以它们为准。

适用前提：项目根有 `AGENTS.md` 但**无受管 block**；或拿不准（吸收近空文件只多一条 ledger，而把有内容的文件当 setup 会丢指令）。

## 做什么

1. **解析**：同 `references/executor-and-intermediary.md`。
2. **对「本技能从未碰过的指令」做 refresh**：上次 run 什么都没定，所以完整访谈适用——而文件本身就是维护者的证词，**ledger 是本次 run 的主要产出**：用户应能读懂它并看到自己每条指令去了哪。ledger 规则见 `references/evaluate-and-ledger.md`。
3. **Migration**：若 target 有旧技能留下的 `project-context.md`（常见于 `olympus-output/project-context.md`），第 1 步读它并提议吸收其内容。未经同意不删、不静默遗弃。
4. **共享管线**：走 `references/authoring-pipeline.md` 的第 2–5 步。**第 5 步之前不写任何东西。**
5. **跨文件去重与提案**：按 `references/managed-block.md` 的「跨文件去重」——提案要说明「指令被移出的每个文件」还剩下什么。

## 产出

项目根 `./AGENTS.md` 的受管 block（吸收既有指令），外加一份可读的 ledger（每条既有指令 → 决策 + 理由 + 批准标记）。

## 边界

- 既有指令是**基线**，不是可丢弃的原料；删除必须有 `references/best-practices.md` 四类依据之一并单独逐条批准。
- 不改标记之外的文本，除非有已落定 ledger 条目或用户已见的修复提议。
- **Never commit.**

## 完成判据

- [ ] ledger 覆盖每条既有小节 / 每条独立有意义的指令，每条带决策、理由、丢失风险、批准标记。
- [ ] 完整 block **连同 ledger** 一起经 Lead 呈报用户并获批准。
- [ ] 旧 `project-context.md`（若存在）已提议吸收，未静默删除或遗弃。
- [ ] 没有指令同时存在于两个被加载的文件；移出文件的残留内容已说明。
