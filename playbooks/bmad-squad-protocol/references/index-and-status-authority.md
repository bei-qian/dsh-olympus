# index.md 与状态权责（票据真相）

> 本文件是 `bmad-squad-protocol` 的**票据真相 facet** 细则：`index.md` 的固定格式，以及「谁能写哪个 status」的权责表与三条硬纪律。

## index.md 格式（票据真相）

Markdown 表格，列顺序固定 `id | type | title | status | file`：

```
| id | type | title | status | file |
|---|---|---|---|---|
| epic-001 | epic | 周报自动汇总 | in_progress | epics/epic-001.md |
| story-001 | story | 收集来源数据 | done | stories/story-001.md |
```

- `type` ∈ `epic|story|task`；`status` ∈ `todo|in_progress|in_review|done|blocked`。
- `file` 相对 `bmad-output/`，必须真实存在。
- 任何票据状态变化，**改 index.md 的那一行**，不要新建第二份索引。

### 状态权责（谁能写哪个 status）

状态不是「进度条的当前位置」，是**谁有资格下的结论**。下表逐档写明写者；不在表内的人写该档 = 流程错误。

| status | 含义 | 谁能写 | 依据 / 纪律 |
|---|---|---|---|
| `todo` | 未开工 | Themis（票据角色）建票时写；Lead 派活时可指定 | 票拆好即登记，别提前置为进行中 |
| `in_progress` | 已开工 | 实现者（dev / tea）认领后自己写；Themis 可代为登记 | 开工即改，不攒到收尾一起改 |
| `in_review` | 已构建 / 待评审 | **实现者收尾时写**——这是实现者能写到的最高一档 | 回填「实现 / 验证」并跑通门禁之后才改；测试通过只够进这一档 |
| `done` | 已验收 | **只能由人给**：Lead 转述用户确认，或用户当轮明说后由 Themis 落行 | 票内须有 `用户授权：<用户原话>` 行作为确认痕迹；**实现者不得自封**，评审不得代给 |
| `blocked` | 卡点 | 实现者或测试角色（tea）发现卡点时写 | 票内写明卡点与解除条件，解除后由实现者改回 `in_progress` |
| `dropped` | 废弃 | **只由 Themis 在用户明说后给** | 当前枚举未启用，语义暂由 `blocked` + 票内「已废弃」注记承载；将来启用仍守此权责 |

三条硬纪律：

- **`done` ≠ 测试通过**。测试 / 构建 / 门禁全绿只证明「已构建」，只够写 `in_review`；`done` 是**人的验收结论**，与测试结果不是同一件事。
- **评审永不改 status**。评审只出结论（PASS / 需改 + 证据），不碰 `index.md` 的状态列；评审认为状态写错，报 Lead 由该档权责人去改。
- **确认痕迹复用既有约定**：`done` 的人确认就是票内那行 `用户授权：<用户原话>`（与「移除 / 隐藏既有可见元素」共用同一行格式，不另造新字段）。`scripts/squad_validate.mjs` 对缺这行痕迹的 `done` 给 WARN，不阻断。
