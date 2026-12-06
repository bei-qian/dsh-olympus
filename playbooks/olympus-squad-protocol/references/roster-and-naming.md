# 角色命名 / Roster 约定与花名映射表（全队单一真源）

> 本文件是 `olympus-squad-protocol` 的**命名 facet** 细则，也是全队的**唯一引用目标**：Roster 角色前缀、命名规则、花名 ↔ id ↔ 上游角色映射表只在此维护。其它 playbook / prompt 只写「命名遵循 `olympus-squad-protocol` 约定」，不复述。

## 角色命名 / Roster 约定（唯一真源）

小队成员与子代理一律按「**`<角色前缀>-<序号>`**」命名；命名规则只在此处维护，其它 playbook / prompt 只引用本节。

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

> `name` 必须传具体数字，首次 `-1`、第 k 次 `-k`，不要把 `-n` 占位当字面量。

**命名规则**：

- **Lead 委派时指定显示名**：Lead 用 `delegate_*` 派活时**必须传 `name`**，取「该队员前缀-序号」（如 `apollo-1`、`prometheus-2`）。序号 `n` 按本会话该队员第几次被委派递增，首次为 1。**每次委派前都必须先 `list_agents`**，取该队员**下一个未占用**序号（`<前缀>-<k>`）；**禁止硬编码 `-1`**（跨轮次不记忆已用次数，硬编码必撞名）；报 `DUPLICATE_AGENT_NAME` 立即 `+1` 顺延重试。
  为什么要每次查：子代理 `name` 在一个会话内全局唯一，轮次之间不保留「某角色已派几次」的记忆，必须每次以 `list_agents` 实时结果为准。例：`list_agents` 显示已有 `themis-1`、`themis-2` → 本次用 `themis-3`；若仍重名 → `themis-4`。
- **派生帮手同样传 `name`**：成员若被授予委派 / 子代理工具，派生下属时也必须传 `name`（同一前缀，序号在其名下递增），不要省略。
- **不命名即不可辨**：省略 `name` 会让编队面板只显示 `agent-1` / `agent-2`，无法辨认执行者，务必按此命名。

> 角色 prompt 只写「命名遵循 `olympus-squad-protocol` 约定」，不重复本节规则；`persona/squad-lead.md` 的 Roster 也是本节的前缀来源之一。

## 花名 ↔ id ↔ 上游角色（唯一映射表）

**id = 地址，花名 = 称呼。** id 里绝不出现神话名；换花名只改人读层（`persona/*.md`、`locale/*.json`、本表），不动 id。

| 花名 | preset id | 上游 BMad 角色（仅来源说明） | 座位 | 状态 |
|---|---|---|---|---|
| Hermes 赫尔墨斯 | `squad-lead` | （上游无对应，队长） | 调度 | 已建 |
| Apollo 阿波罗 | `analyst` | Mary | 分析 | 已建 |
| Prometheus 普罗米修斯 | `pm` | John | 产品 | 已建 |
| Themis 忒弥斯 | `po` | Sofia | 票据 | 已建 |
| Ariadne 阿里阿德涅 | `ux` | Sally | 体验 | 已建 |
| Athena 雅典娜 | `architect` | Winston | 架构 | 已建 |
| Hephaestus 赫菲斯托斯 | `dev` | Amelia | 开发 | 已建 |
| Argus 阿耳戈斯 | `tea` | Murat | 测试 | 已建 |
| Nemesis 涅墨西斯 | —（占位，无 preset） | reviewer | 评审 | **未开**（用户明确「先不开」；不建 preset、不配工具、不进 `squad.roles.json`） |

- `squad-lead` 不叫裸 `lead`：DSH 运行时的根 agent 就叫 `lead`，裸 `lead` 会让 `list_agents` 寻址混淆。
- 本小队的方法参考 BMad Method（MIT © BMad Code, LLC）；花名是自有品牌，与上游人名不是同一身份。
