# step-01 · 切 epic（Create Epic）

**读取路径**: 本文件是 `workflow.md` 路由表第 1 行选中的 step。

## 先读

- `olympus-output/initiative.md`、`olympus-output/prd.md`（若存在）
- 顶层薄 `olympus-output/index.md` 与相关 `epics/epic-<slug>/index.md`（活跃 epic 指针，若存在）

## 做什么

1. 把举措切成若干 epic，每个 epic 写清**目标**与**范围**。
2. 切 epic 时：回指它补的是哪个**持久能力**，见 `olympus-prd/SKILL.md`〈持久能力 ↔ 交付切片（能力矩阵）〉。
3. 写需求 / AC 的编号时：编号与 2–5 词短标签**逐字沿用** PRD 原编号，见 `olympus-prd/SKILL.md`〈编号即引用契约〉。
4. 写需求 / 约束条文时：受控语言（一词一义、点名主体）见 `playbooks/authoring-for-agents/SKILL.md`。
5. 落盘到目录容器 `olympus-output/epics/epic-<slug>/epic-<slug>.md`：每张 epic 一个文件夹，「目标」「范围」两节必须齐全；需要的 PRD / 架构 / 设计文档按需落同目录。

## 纵切片定位（只引用，不展开）

本技能负责**票据层**的切片判据（怎么把工作切成一张能独立验收的 story）。调度层的依赖图 / writeScopes / 宽改执行序列归 `cap-task-coordination`，此处只引用、不重复。

## 边界

- 不写 PRD 正文、不改 PRD 编号语义 → 那是 `olympus-prd` 的职责。
- 不在本步切 story；切 epic 完成后进 `step-02-slice-story.md`。

## 完成判据

- [ ] `olympus-output/epics/epic-<slug>/epic-<slug>.md` 存在，「目标」「范围」两节齐全。
- [ ] 每张 epic 回指了它补的持久能力。
- [ ] 编号与短标签逐字沿用 PRD 原编号。
