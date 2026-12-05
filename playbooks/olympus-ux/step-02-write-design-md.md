# step-02 · 写 design.md（外观）

**本步产出**：`olympus-output/design.md`（initiative 级）；epic 级落 `olympus-output/epics/epic-<slug>/design.md`（按需）。

## 1. 骨架与硬 gate 清单

按 `references/design-md-skeleton.md` 复制骨架并逐段填写：9 段式（视觉主题 / 配色角色 / 排版 / 组件 / 布局 / 层次阴影 / 该做不该做 / 响应式 / 给实现 agent 的提示）+ 状态覆盖自查 + 反 AI 味质量门。

**先读** `references/design-md-skeleton.md`，再动手写；不要凭记忆拼 9 段。

## 2. token 契约

design.md 第 2 / 3 / 5 段的颜色、排版、布局必须落成**工程可消费的 token**，并按 A1-identity / A1-structure / A2 / B-slot 四层标归属；C-extension 与「何时不该新增 token」的判据在 `references/design-md-skeleton.md` 的 token 契约节。

结构契约原篇：`reference/design-systems/_schema/AGENTS.md`；样例：`reference/design-systems/samples/DESIGN.sample.md`、`reference/design-systems/samples/default-DESIGN.md`。

## 3. 不确定的审美 / 方向：列选项让 Lead 拍板

对不确定的审美或方向决策，**列选项（≥2，含利弊）让 Lead 或用户拍板**，不擅自重设计。写法：

```
选项 A：<做法>｜利：…｜弊：…
选项 B：<做法>｜利：…｜弊：…
建议：<哪个>，理由：<一句>
```

## 4. 本步硬 gate（写不完不算写完）

- [ ] 九段齐全，段名与骨架一致（可加英文对照，不删段）。
- [ ] 颜色 / 排版 / 布局均已落成 token，且每 token 标了四层归属。
- [ ] 反 AI 味质量门逐条勾选；P0 七宗罪有任何一条未过 → 改到过为止，不得带病进下一步。
- [ ] 状态覆盖自查勾选（五态判据见 `reference/craft/state-coverage.md`）。

## 5. 交给下一步

design.md（initiative 级 `olympus-output/design.md` 或 epic 级 `olympus-output/epics/epic-<slug>/design.md`）落盘后进 `step-03-write-experience-md.md`：外观定了，再定行为。
