# step-05 · 重新核实受管 block（Audit）

**读取路径**: 本文件是 `workflow.md` 路由表第 5 行选中的 step（模式 `audit`）。

## 先读

- `references/best-practices.md`（准入 / 排除 / 退役 / 规模 / 检索 / 维护 / 判断既有文件的规则）。
- `references/template.md`（受管 block 的形状、6 小节顺序、provenance 行示例）。
- `references/evaluate-and-ledger.md`（ledger 规则）。

## 做什么

1. 重新核实**每条注意事项**、对每个文件做**路径核对**、跟随每个指针，并对每一行问「删掉它会不会改变 agent 行为」。
2. 对真正执行命令的 target 或脚本核实每条**命令断言**。
3. 检查与其他指令文件的**矛盾**。
4. 失败的行：修复、移到可观察触发之后、或变成 ledger 条目——删除需要 `references/best-practices.md` 四类依据之一，并在移除任何东西前按第 5 步展示、落定（`references/authoring-pipeline.md`）。
## 产出

项目根 `./AGENTS.md`（核实后修复或变小的受管 block）。

## 边界

- **政策或 pitfall 只在其守护之物消失、或用户退役它时才走；「最近没失败」不是依据。**
- Audit 结束时应**更小或相等**。
- **Never commit.**

## 完成判据

- [ ] 每条注意事项已重新核实，每个文件做过路径核对，每个指针已跟随。
- [ ] 每条命令断言已对真正执行它的 target 或脚本核实。
- [ ] 与其他指令文件的矛盾已检查，冲突行已提议修复。
- [ ] 每条删除都有 `references/best-practices.md` 四类依据之一，并写前展示、落定。
- [ ] block 体量更小或相等。
