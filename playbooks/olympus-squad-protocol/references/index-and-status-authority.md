# index.md 与状态权责（票据真相）

> 本文件是 `olympus-squad-protocol` 的**票据真相 facet** 细则：方案 B 的**每目录小索引**格式、顶层薄聚合与 done 归档，以及「谁能写哪个 status」的权责表与三条硬纪律。

## 真相载体：每目录小索引 + 顶层薄聚合 + done 归档

方案 B 把票据真相从「一张中央大表」改为「每 epic 目录一份纯 Markdown 小索引」，仍守零依赖 / 纯 Markdown / 单真相，只是按目录切分并归档：

- **本 epic 小索引** `epics/epic-<slug>/index.md`：本 epic 子票的真相载体；Markdown 表格，列顺序固定 `id | type | title | status | file`（与 legacy 同列格式）。
- **顶层薄 `index.md`**：只聚合「活跃集」指针（不含 done 行）；**legacy 扁平 `index.md` 老票行冻结不动、保留为归档真相**（老票状态若变仍改老行）。
- **done 归档**：done 票行搬 `archive/index-archive.md`；完成 epic 目录整体移入 `archive/epics-done/`（仍是纯 Markdown）。

小索引格式（每目录一份；`file` 相对 `olympus-output/`，必须真实存在）：

```
| id | type | title | status | file |
|---|---|---|---|---|
| epic-040 | epic | 票据树对齐 v7.2 方案 B | in_progress | epics/epic-040/epic-040.md |
| story-122 | story | 协议层目录容器 | in_review | epics/epic-040/stories/story-122.md |
```

- `type` ∈ `epic|story|task`；`status` ∈ `todo|in_progress|in_review|done|blocked`。
- `file` 相对 `olympus-output/`，必须真实存在。
- 任何票据状态变化，**改所属小索引的那一行**，不要新建第二份索引、也不要在多个载体重复登记。

## 防双真相（硬纪律）

一张票**只属一个真相载体**：**legacy 扁平票与容器票互不引用、互不双写**；**同一 `id` 双载（同时出现在 legacy 扁平 `index.md` 与新容器小索引）→ `squad_validate` 判硬错并点名该 id**。按布局 / 日期判定归属、绝不双写，否则产生双真相（两份各自漂移、无法归因）。老 160 票一律不迁移；新票只走容器载体。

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
