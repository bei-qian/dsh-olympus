# PRD Template · PRD 骨架与落盘

> 本文件承接 `olympus-prd/SKILL.md` 正文移出的模板与落盘规则。落笔判据见 `references/prd-quality-criteria.md`。

## 1. 先读

- 薄 `olympus-output/initiative.md`（概览 + 活跃 epic 指针）
- `olympus-output/research/`（若 Apollo 已调研）
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（legacy 扁平 `index.md` 老票行仍可读）

## 2. 步骤

1. 明确目标、成功标准、范围与非目标。
2. 用户故事 + 验收要点；列出依赖与开放问题（不要臆造需求）。每条需求先按〈需求句式：先判触发形态〉定形态、按〈编号即引用契约〉给编号与短标签（判据见 `references/prd-quality-criteria.md`）。
3. 填〈持久能力 ↔ 交付切片（能力矩阵）〉这一节：本次交付在补哪项长期本事、由哪几个切片补。
4. 落盘：initiative 级写 `olympus-output/prd.md`（覆盖更新，不新建副本）；epic 级写 `olympus-output/epics/epic-<slug>/prd.md`（按需）。

## 3. PRD 模板

```markdown
# PRD · <产品/功能>
## 背景与问题
## 目标与成功标准
- 目标：...
- 成功标准（可度量）：...
## 范围
- 包含 / 不包含
## 用户故事
- 作为<角色>，我希望<能力>，以便<价值>。
## 验收要点
- 需求-<n> · <2–5 词短标签>：<一条需求，句式按它所属的触发形态选>
## 能力矩阵
| 持久能力（稳定编号 + 短标签） | 交付切片 |
|---|---|
| 能力-<n> · <短标签> | epic-<nnn>（本切片补它的哪一段） |
## 依赖与风险
## 开放问题
```

## 4. 术语（GLOSSARY）纪律（指针）

- PRD 内**同一术语只用一种含义**；模糊 / 过载术语先消歧再写，保证 PRD 术语前后一致。
- 需要时在 `olympus-output/prd.md` 增设「术语」节，作为**产物 / 指针**；**术语表非票据真相**（不载实现细节、不进票行；票据状态只在每 epic 小索引 / 顶层薄 `index.md` 聚合）。
- 完整 glossary 纪律与 ADR 三条触发的**单一真源见 `olympus-architecture/references/adr-and-glossary.md`**，此处不复述。

## 5. 收尾

- 交付后提示 Lead 让 Themis 据此切 epic/story。
- 交付后按 `olympus-squad-protocol` 阶段门跑校验器（你按固定位置写对即可，并对照 SKILL.md 完成判据自检）。
