# 受管 block 的形状与写法

写入目标仓库**项目根**的 `AGENTS.md`（这是「一切产出写 `olympus-output/`」契约的唯一例外）。按 `references/template.md` 的 block 形状，小节顺序如下（无内容则省略，**绝不写空节**）：

1. **Orientation** —— 3~4 句：是什么、技术栈、规划与更深文档在哪。
2. **Policy** —— 组织要求。
3. **Where things are** —— 入口点，及指向 children 与 linked files 的指针。
4. **Running and verifying** —— 该跑的命令与必需工具版本，以及 `package.json` / `pyproject.toml` / `Makefile` / CI 配置没说明的内容。
5. **Conventions that differ from defaults**
6. **Known pitfalls**

受管标记成对包裹：`<!-- olympus:context -->` … `<!-- /olympus:context -->`；provenance 行含日期 + SHA（取不到写 `TODO(待 Lead 补)`）。写法要求（平实祈使句、不写散文、最多两个强调标记等）见 `references/template.md`。

## 跨文件去重

**没有指令同时存在于两个被加载的文件**（会被付两遍代价）；重复（逐字或改写）只保留一处——block 保留存活者——并同时了结两条条目。提案要说明「指令被移出的每个文件」还剩下什么——通常是 `CLAUDE.md` 缩减为 `@AGENTS.md`（在每种在用 harness 都验证过该 import 之后，如同任何加载机制）。
