# step-04 · 记录观察到的错误（Record）

**读取路径**: 本文件是 `workflow.md` 路由表第 4 行选中的 step（模式 `record`）。

## 先读

- `references/best-practices.md`（准入 / 排除 / 退役 / 规模 / 检索 / 维护 / 判断既有文件的规则）。
- `references/template.md`（受管 block 的形状、6 小节顺序、provenance 行示例）。
- `references/evaluate-and-ledger.md`（ledger 规则）。

## 做什么

在 agent 犯错**当下**捕获一条观察到的错误——这是 pitfall 唯一可采纳的来源。

1. 取**任务、错误、纠正、证据**四件。
2. 检查 block 是否已有条目覆盖该错误（覆盖则不新增）。
3. **出现一次记下；反复或代价高的错误现在就挣一行**——命令错误写成 **Running and verifying** 下的精确调用，否则写成 pitfall。
4. 写完**展示 diff**（经 Lead 呈报用户批准）。
5. 若可机械防止，提议 hook / lint 规则 / CI 检查代替该行（该行作为用户拒绝时的兜底）。

## 产出

项目根 `./AGENTS.md` 的受管 block（新增一条 pitfall 或一条精确调用），附 diff。

## 边界

- 只记**观察到的**错误；不把传闻、猜测、审查清单式条目写成 pitfall。
- 不改标记之外的文本。
- **Never commit.**

## 完成判据

- [ ] 四件要素（任务 / 错误 / 纠正 / 证据）齐全，且该错误确实在本次会话发生过。
- [ ] 已检查 block 是否已有条目覆盖，未重复新增。
- [ ] 命令类错误写成 Running and verifying 下的精确调用，而非模糊描述。
- [ ] diff 已经 Lead 呈报用户并获批准；可机械防止的已提议检查。
