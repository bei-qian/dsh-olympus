---
name: olympus-squad-protocol
description: Olympus Squad 的零依赖运行协议：固定 olympus-output/ 目录、index.md 票据真相、squad_validate 确定性校验。Lead 与成员开工/收尾时加载。
---
# Olympus Squad · 零依赖运行协议
## 何时用 / 何时不用
开工、派活、改票据状态、跑阶段门、收尾时加载——它只回答「小队怎么协作」；**不用它**回答具体流程（去 `olympus-*` playbook）与能力细则（去 `capabilities/`），两者引用本协议而不复述。
## 输出目录（固定契约）
一切产出都写到当前工作区的 `olympus-output/` 下，路径固定、不得自创；新票走**每 epic 目录容器 + 每目录纯 Markdown 小索引**、done 搬 `archive/`（格式与状态权责见 `references/index-and-status-authority.md`），顶层 `index.md` 只做活跃集聚合、保留 legacy 扁平 index 为归档真相。
```
olympus-output/                              # 根名保留（零依赖 / 纯 Markdown 单真相）；research/ 调研沿用现状
  initiative.md · index.md                # 薄：概览+活跃 epic 指针 / 活跃集聚合（legacy 扁平 index 保留为归档真相）
  epics/epic-<slug>/                      # 目录容器：epic-<slug>.md（spec）· index.md（本 epic 小索引 id|type|title|status|file）· stories/story-<slug>.md
  archive/index-archive.md · epics-done/  # done 票归档索引（纯 Markdown）/ 已完成 epic 目录整体挪入
```
**第 0 步 · AGENTS.md（条件触发）**：项目根 `AGENTS.md` 只由 architect（Athena）用 `olympus-project-context` playbook 维护，是「只写 `olympus-output/`」契约的唯一例外、不进 `index.md`：无 / 空 / 无受管 block → `setup` / `adopt`；已有 `<!-- olympus:context -->` → 按需 `refresh` / `audit`，不静默跳过。派活前 Lead 用 `ask_user` 访谈，**写入前必须用户确认**，任务标 `writeScopes=[AGENTS.md]`，**不 commit**。
## 阶段门（Gate，强制）
每完成一个阶段、或把 story 置为 `done` 之前，**必须**跑同一个测量脚本并让它通过；**禁手搓多命令 shell 管道**（贪婪正则读错计数、命令替换把 `$?` 重置为 0，读数不可信）。门禁脚本 `../../scripts/gate_report.mjs` 内部仍跑 `../../scripts/squad_validate.mjs`，逐项各自独立捕 exit 后汇总成表，末尾给 `GATE: PASS` / `GATE: FAIL (n)`；`--json` 机读、`--self-test` 验证门本身。
```
node scripts/gate_report.mjs
```
- 退出码 **0 = 全 PASS**，可继续/收尾；退出码 **1 = 有 FAIL**（哪项红修哪项），**修好再跑**，不得跳过；警告不阻断但收尾前补齐；**可判定的判红阻断，启发式的只提示**（判据见 `playbooks/authoring-for-agents/SKILL.md` 的〈检查器分级〉节）；由 **Lead** 在每个阶段门执行，`dev`/`tea` 完成自己阶段可自行执行。
## Token 纪律（每个成员、每一步）
成本 ≈ 步数 × 每步上下文；三条是硬规则，违反算流程错误。细则与**每票步数预算表**（dev ≤60 / tea ≤40 / po ≤20，超预算停手回报）见 `references/token-discipline.md`。
- **A · 日志摘要化**：长输出一律重定向到文件，回传只给状态行 + 错误行 + 行号（单次工具输出 ≤ 40 行）。
- **B · 等待不轮询**：等端口 / 构建 / 后台进程用「后台 job + 一次有界等待」，禁 `sleep` / `while true` 轮询循环。
- **C · 段读**：单次读文件 ≤ 200 行，先 `grep` 定位再按行段读，同一张票内不重复整读同一文件。
## 读取协议
本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。** 本技能正文点名这 5 篇：`references/index-and-status-authority.md`、`references/delegation-and-continuation.md`、`references/roster-and-naming.md`、`references/token-discipline.md`、`references/scale-routing.md`。
1. 本技能无步骤序；先读完 SKILL.md 全部正文，再按正文点名的 `references/` 按需取用。
2. 正文点名的每一篇 `references/<topic>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表未覆盖 → 停下问 Lead；读满本次路径上的**全部** step 与点名的 references 后再产出。
4. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。
### references/ 索引
| 篇目 | 一句话说明 |
|---|---|
| `references/index-and-status-authority.md` | 每目录小索引格式 + 顶层薄聚合 + done 归档 + 状态权责全表 + 三条硬纪律（`done` ≠ 测试通过、评审永不改 status、确认痕迹复用 `用户授权：` 行）+ 防双真相。 |
| `references/delegation-and-continuation.md` | 委派四纪律（先落盘 / 续跑三态取证 / 越界停手四步 / 自述可复现）各配可复核判据 + 安全与非功能约束转写成可测验收标准。 |
| `references/roster-and-naming.md` | **全队单一真源**：Roster 前缀表、`<角色前缀>-<序号>` 命名规则、花名 ↔ id ↔ 上游角色唯一映射表。 |
| `references/token-discipline.md` | Token 纪律 A/B/C 三节执行细则 + 每票步数预算表与超预算回报要求。 |
| `references/scale-routing.md` | 小任务 → 单票（standalone epic / backlog）跳过 PRD 的**可判定路由规则**：尺寸门槛（≤3 文件 + 单窗口 + 无跨 epic 依赖）+ 路径 + 升级判据；明写不依赖目录布局。 |
## 角色命名 / Roster 约定
**Roster 角色前缀**（与 `persona/squad-lead.md` 的 Roster 对齐）：
| 角色 | 预设（preset id） | 显示名 |
|---|---|---|
| 调度 / 负责人 Lead | `squad-lead` | （自身，不代为命名） |
| 业务分析师 Apollo | `analyst` | `apollo-1`（之后递增） |
| 产品经理 Prometheus | `pm` | `prometheus-1`（之后递增） |
| 产品负责人 Themis | `po` | `themis-1`（之后递增） |
| UX 设计师 Ariadne | `ux` | `ariadne-1`（之后递增） |
| 架构师 Athena | `architect` | `athena-1`（之后递增） |
| 开发者 Hephaestus | `dev` | `hephaestus-1`（之后递增） |
| 测试架构师 Argus | `tea` | `argus-1`（之后递增） |
**命名规则**：Lead 派活与派生帮手时**必须传 `name`**（`<角色前缀>-<序号>`，首次 `-1`、第 k 次 `-k`；不确定先 `list_agents`，报 `DUPLICATE_AGENT_NAME` 则顺延）——**不命名即不可辨**。完整规则与**花名 ↔ id ↔ 上游角色唯一映射表**见 `references/roster-and-naming.md`（全队单一真源），其它 playbook / prompt 只引用不复述。
## 本技能产出写到哪
- 不产出业务文档，它管协作契约本身：票据与状态写**所属 epic 目录小索引** / 顶层薄 `olympus-output/index.md` / `olympus-output/archive/`；**去 `tasks/`**（task 层并入 story「实现/验证」节，不单列票行）；权责见 `references/index-and-status-authority.md`，命名与花名唯一真源见 `references/roster-and-naming.md`，跨 agent 交接包 schema 在 `capabilities/cap-task-coordination/references/handoff-contract.md` §B。
## 完成判据
- [ ] 开工只读**本 epic 目录 spec / 小索引** + 薄 `initiative.md`（不再全量读 51KB initiative / 20KB index）；只改自己票据在所属小索引的那一行，产出只写固定位置，新目录先与 Lead 确认。
- [ ] 交付前跑 `node scripts/gate_report.mjs` 并 exit 0（不通过不算完成）；整队达成时由 Lead 跑一次并确保 0 警告再交付「可评审」。
- [ ] `in_review` 是实现者能写到的最高一档；`done` 只由人给并留 `用户授权：` 行；跨角色通信 CC Lead，委派与续跑守 `references/delegation-and-continuation.md` 的四条判据。
