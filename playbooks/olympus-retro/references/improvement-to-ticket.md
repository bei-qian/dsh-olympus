# 改进项转 ticket

## 五要素（每条改进项）

**现象 → 类别 → 落点（哪条检查 / 哪个标准的哪一处）→ 预期拦截什么 → 下一轮如何验证它真能拦截**

最后一条必须是**可复核的通过 / 失败判据**，例如「把缺陷重新注入，检查应退出 1」；写不出可复核判据的，退回判类步骤重判。

## 转 ticket 规则

- 机械检查 / 标准 / 清理类改动**各开一条 story**（落对应 epic 目录）或写本 epic 小索引行；**禁止再落独立 `task-0xx` 票据行（去 task 层）**。
- 每条 story 写清 writeScopes 与验收标准（含五要素里的「如何验证能拦截」）。
- 改进项状态**只在本 epic 小索引**记录；复盘记录本身只是 `olympus-output/` 下的产物 / 指针，**不作为票据真源**。

## 本 epic 小索引行格式（`type` 为 `story`；不再产 `task-0xx` 行）

```
| story-<slug> | story | retro 改进：给 verify.mjs 补 X 检查（拦截 Y 类错误） | todo | epics/epic-<slug>/stories/story-<slug>.md |
```

- `id` / `type` / `title` / `status` / `file` 五列顺序固定，`file` 相对 `olympus-output/` 且文件必须真实存在。
- `status` ∈ `todo | in_progress | in_review | done | blocked`。
- 转 story / 小索引行的落盘与校验口径归 `olympus-squad-protocol`（票据真相）与 `olympus-tickets`（切票），本技能只负责把改进项写清、写对。
