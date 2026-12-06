# step-01 · 建受管 block（Setup）

**读取路径**: 本文件是 `workflow.md` 路由表第 1 行选中的 step（模式 `setup`）。

## 先读

- `references/executor-and-intermediary.md`（执行者与中介、解析口径、取 SHA 的代理方式）。
- `olympus-output/initiative.md`（greenfield 播种口径）。
- 目标仓库现有的 `AGENTS.md`、`CLAUDE.md` 及同类 harness / agent 规则文件、docs 目录、任何含经验教训的笔记。
- `references/best-practices.md`（准入 / 排除 / 退役 / 规模 / 检索 / 维护 / 判断既有文件的规则）。
- `references/template.md`（受管 block 的形状、6 小节顺序、provenance 行示例）。

**先读这两份 references 再做任何决定**——下文所有判断都以它们为准。

适用前提：项目根没有 `AGENTS.md` / 为空 / 只是脚手架空文件（空标题、注释、孤立 import 行）。**无既有可映射，因此不开 ledger。**

## 做什么

1. **解析**：按 `references/executor-and-intermediary.md` 解析 `customize.toml` 与 `{output_folder}` / `{skill-root}` / `{project-root}`；Target 默认 `{project-root}`。
2. **Greenfield 播种**：从 initiative 票据（读全 `olympus-output/initiative.md`）、规划文档、或纯访谈播种。尚不存在的命令写成显式 TODO、点名已定的技术栈，**绝不把猜的命令写成事实**，并在代码出现后的首次 refresh 核实。真正有争议的设计决策（真实权衡、多种可行形态）交给 `olympus-architecture`。
3. **共享管线**：走 `references/authoring-pipeline.md` 的第 2–5 步（问他们带来什么 → 发现与核实 → 访谈缺口 → 展示整块然后写）。**第 5 步之前不写任何东西。**
4. 按 `references/managed-block.md` 组织 block 并写入。

## 产出

项目根 `./AGENTS.md` 的受管 block（新建），成对标记 `<!-- olympus:context -->` … `<!-- /olympus:context -->`。

## 边界

- 不在标记之外写任何东西（标记外文本只能通过已落定 ledger 条目或用户已见的修复提议改动）。
- 不写空节；无内容的小节直接省略。
- **Never commit.**

## 完成判据

- [ ] `./AGENTS.md` 已建，受管 block 在成对标记之间，小节顺序按 `references/template.md`，无空节。
- [ ] provenance 行含日期 + 核实过的 SHA（取不到写 `TODO(待 Lead 补)`）。
- [ ] 尚不存在的命令写成显式 TODO 并点名技术栈，没有猜的命令被写成事实。
- [ ] 完整 block 写前经 Lead 呈报用户并获批准。
