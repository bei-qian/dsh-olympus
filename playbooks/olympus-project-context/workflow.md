# olympus-project-context · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

本技能是**路由型**：五种模式（setup / adopt / refresh / record / audit）互不包含、不分先后，是模式路由而非线性步骤。按「条件」列选中属于本次任务的**那一行**，得到唯一一个 step 文件；不要按编号顺读五步。

| 条件 | step | 产出 |
| --- | --- | --- |
| 项目根**没有 `AGENTS.md` / 为空 / 只是脚手架空文件**（无既有可映射）→ 模式 `setup` | `step-01-setup-context.md` | 项目根 `AGENTS.md` 的受管 block（新建） |
| 项目根**有内容但无受管 block**，或拿不准 → 模式 `adopt` | `step-02-adopt-context.md` | 项目根 `AGENTS.md` 的受管 block（吸收既有指令，ledger 为主产出） |
| **已有 `<!-- olympus:context -->` block**，团队工作方式变了 / 需按新证据更新 → 模式 `refresh` | `step-03-refresh-context.md` | 项目根 `AGENTS.md` 的受管 block（diff 化更新） |
| agent 犯错当下，要捕获一条观察到的错误 → 模式 `record` | `step-04-record-pitfall.md` | 项目根 `AGENTS.md` 的受管 block（新增 pitfall / 精确调用） |
| **已有 block**，要重新核实每条注意事项 / 路径 / 命令断言 → 模式 `audit` | `step-05-audit-context.md` | 项目根 `./AGENTS.md`（核实后修复或变小的受管 block） |

## 产出清单

- 项目根 `AGENTS.md` 的受管 block——五个模式同一个落点，区别只在「新建 / 吸收 / 更新 / 追加 / 核实」。
- ledger（台账）与写前展示：每次写入前连同 block 一起经 Lead 呈报用户（见 `references/evaluate-and-ledger.md` 与 `references/authoring-pipeline.md`）。
- 冲突文件的修复提议（如 `CLAUDE.md` → `@AGENTS.md`）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-0N-…`（只写本次路由到的那一个 step，按实际读到的写）。
