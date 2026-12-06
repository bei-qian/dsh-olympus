# story 模板与字段约定

## story 模板（内联）

```markdown
# story-<slug> · <标题>
- **所属 epic 目录**: epics/epic-<slug>/
- **前置 / blocked_by**: 无（可立即开工） | story-<slug>, ...
- **diff 基线**: <完整、逐字、来自版本控制的版本标识>（所有 diff 对照此）
- **归档标记**: 未归档 | 已归档（done 票行 → archive/index-archive.md；完成后所在 epic 目录整体移 archive/epics-done/）
## 验收标准
- ...
- <涉及移除/隐藏某既有用户可见元素的可断言 AC>
  用户授权：「<用户原话引用>」（<轮次/日期>）
## 实现
（待填）
## 验证
（待填）
```

## 模板约定：所属 epic 目录

方案 B 下每张 story 落在其所属 epic 目录容器内（`epics/epic-<slug>/stories/story-<slug>.md`），故模板固定记录「**所属 epic 目录**」= `epics/epic-<slug>/`。`file` 字段（写在本 epic 小索引行里）相对 `olympus-output/` 指向该 story，如 `epics/epic-<slug>/stories/story-<slug>.md`。

## 模板约定：归档标记

「**归档标记**」显式记录该票的归档状态：`未归档`（仍在活跃小索引）或 `已归档`（done 票行搬 `archive/index-archive.md`、所在 epic 目录整体移 `archive/epics-done/`）。归档是搬运不是删除：truth 仍在纯 Markdown 归档索引里。

## 模板约定：前置 / blocked_by

`前置 / blocked_by` 表达阻塞边（无前置即「可立即开工」）；「验收标准」每条尽量可确定性断言；「实现 / 验证」收尾时回填命令与结果。字段名沿用现有票据约定（story-036 等已用「前置 / blocked_by」），不要另起重复字段。

## 模板约定：diff 基线

`diff 基线` 记**本次工作从哪个版本起算**，格式形如 `dsh-olympus checkpoint \`<sha>\`（所有 diff 对照此 sha）`——取**完整、逐字、来自版本控制**的标识（checkpoint / commit sha），开工**动手前**填；**resume 时保留原值、不刷新成当前值**（刷新等于丢掉原始改动面）。取不到时写 `TODO(待 Lead 补)`（沿用 `olympus-project-context` 先例）。字段名沿用现有票据约定（story-074~081 等已用「diff 基线」），不另造重复字段。评审侧消费方式见 `capabilities/cap-code-review/SKILL.md` 第 0 步。

## 模板约定：用户授权行

AC 或实现涉及**移除 / 隐藏 / 降级既有用户可见元素**时，该条 AC 必须紧跟一行 `用户授权：<用户原话引用>`（原话加引号，注明轮次/日期）。缺这一行即视为未获授权，由 `scripts/squad_validate.mjs` 判定不合规。授权原话由 Lead 在向用户确认时取得，Themis 不得代写、不得事后补写一段并不存在的原话。

## 本 epic 小索引契约（务必遵守）

新票走方案 B：每张票的真相行写进**所属 epic 目录小索引** `epics/epic-<slug>/index.md`，表格列固定 `id | type | title | status | file`；`file` 相对 `olympus-output/` 且必须存在；状态 ∈ `todo|in_progress|in_review|done|blocked`。done 票行搬 `archive/index-archive.md`，不在活跃小索引留存。顶层薄 `index.md` 只做活跃集聚合指针；legacy 扁平 `index.md` 老票行冻结、不再新增新票行，按布局 / 日期判定归属、绝不双写。
