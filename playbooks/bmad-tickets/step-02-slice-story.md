# step-02 · 切 story（Slice Story）

**读取路径**: 本文件是 `workflow.md` 路由表第 2 行选中的 step。

## 先读

- `bmad-output/epics/epic-<nnn>.md`（上一步的产出）
- `bmad-output/index.md`（当前票据真相）

## 做什么

1. 每个 epic 切成**可独立验收**的 story（一个 story 一次能做完、能验证）。切片判据见同目录 `references/story-slicing.md`，**在本 step 内读完它再动手**。
2. 给每个 story 标出**阻塞边**（它依赖哪些 story），落进 story 的「前置 / blocked_by」字段。规则见 `references/story-slicing.md`〈阻塞边 → 依赖字段〉。
3. 落盘到 `bmad-output/stories/story-<nnn>.md`：模板见 `references/story-template.md`，**在本 step 内读完它再动手**。
4. 写需求 / AC 的编号时：编号与 2–5 词短标签**逐字沿用** PRD 原编号。
5. 写需求 / 约束条文时：受控语言（一词一义、点名主体）见 `playbooks/authoring-for-agents/SKILL.md`。

## 边界

- 不排依赖图、不控 writeScopes → 归 `cap-task-coordination`（`check_dag.mjs` 可校验无环）。
- 不实现 story 正文 → 那是 `bmad-build` 的职责。
- 不写 `index.md` 状态行；同步真相在 `step-03-maintain-index.md`。

## 完成判据

- [ ] `bmad-output/stories/story-<nnn>.md` 存在，按模板填齐字段。
- [ ] AC 每条尽量可确定性断言。
- [ ] 「前置 / blocked_by」已填：无前置写「无（可立即开工）」。
- [ ] AC 或实现涉及移除/隐藏/降级既有用户可见元素时，该条 AC 紧跟一行 `用户授权：「<用户原话引用>」`（含轮次/日期）。
