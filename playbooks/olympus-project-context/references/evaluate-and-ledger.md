# 评估与 ledger（台账）

## 评估并报告

读 `AGENTS.md`、harness / agent 专用规则文件、docs 目录、任何带经验教训的笔记。按 `references/best-practices.md` 报告：存在什么、达标如何。

## ledger（台账）规则

既有指令是要被改进的**基线**，绝不是可丢弃的原料。开一个 **ledger（台账）**：每条既有小节、每条独立有意义的指令一条，初始为 `retain` 或 `rewrite`，注明「没有它 agent 会出什么错」。条目随第 2–4 步证据落定——`retain | rewrite | relocate | automate | delete`，每条带：理由、证据、若丢失的风险、relocate 的目标、批准标记。

- 删除必须有 `references/best-practices.md` 里四类依据之一。
- relocate 的目标本身必须会被加载、或处于可观察触发之后（搬进没人读的文件等于删除，需要删除依据）。
- `setup` 无既有可映射，不开 ledger；`refresh` 为它提议改动 / 删除的每一行（含 block 自身）开条目。
- 指令文件之外发现的教训（README 里的警告、notes 文件）是普通候选，不是 ledger 条目。

## children（可分离单元）判定

若 target 含可分离单元（列出成员的 workspace manifest，或各自带 build manifest 的目录），点名并问这次是否只覆盖 root、全部、还是哪些。没有这种证据就别问。兄弟仓库不算 children，各自是独立 target，逐个来。**首版只覆盖仓库 root；monorepo / 子仓 children 先询问用户，不自动展开。**

## children 的文件形状

组件、嵌套仓库、或抽出的规则文件，在工作持续落在那里且以下条件全部成立时，按同样形状得到自己的文件：其规则为子树独占、足够多（少数几条规则不成文件）、拆分实质减小父 block、每种在用 harness 的加载机制都验证过（核实，绝不假设）、且用户批准拆分。即便加载已验证，当某规则必须在会话进入该目录前就生效、或违反它会波及 child 之外时，仍保留在 root。否则规则以路径限定行留在父 block（如「在 `src/importer/` 中：……」），比一个没人加载的文件更省。用 linked file 仅当触发不是路径。选定的 child 若最后没有父 block 尚未说的内容，就不建文件，说明后跳过。**每个 child 在父 block 的 Where things are 用一行 + 其路径列出**；发现永不依赖 harness 是否找到它。
