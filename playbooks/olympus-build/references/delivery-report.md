# 交付报告模板（Summary · Evidence · Merge Danger）

> 「交付需带证据 + 风险门」：dev **不 merge**（人决策），但交付时必须给出可复核的证据与风险判断。本模板是**通用交付报告**（平台无关，不绑定任何代码托管平台的评审 / 标签 / 合并等专属流程）；四栏为硬栏，缺一不可（可 grep 断言）。

## 四栏硬栏模板

```markdown
## Summary
<最小可视化：一句话结论 + 关键 diff 摘要 / 调用树 / 组件树 / 状态流之一；只画回答本次改动所需的部分>

**改动分区（三行必填，无内容写「无」）**：
- 新增：<新增了什么用户可感知的东西；无则写「无」>
- 修改：<改了什么；无则写「无」>
- 删除 / 隐藏：<删掉或藏起了什么既有可见内容；附「用户授权：<原话引用>」；无则写「无」>

## Evidence
- **Before:** <命令 + 结果：改前失败 / 旧行为>
  **After:**  <同一命令 + 结果：改后通过 / 新行为>
（必须是可复跑的证据命令 + 真实结果，不是「应通过」这类形容词）

## Merge Danger
**Door:** <one-way | two-way>（可回滚 = two-way；破坏性 / 难逆 = one-way）
**Blast Radius:** <影响面：哪些模块 / 调用方 / 数据 / 用户可见行为>
<判断理由：为何是这扇门、影响面为何大 / 小>
```

## 每栏要求

- **Summary（最小可视化）**：一句话讲清改了什么 + 一个最小视图（diff 摘要 / 调用树 / 组件树 / 流程图任选其一，够用即可）；不为凑图增 token。
- **Summary · 改动分区（三行必填）**：`新增` / `修改` / `删除 / 隐藏` 三段逐行必填，无内容写「无」；`删除 / 隐藏` 段须附「用户授权：<原话引用>」，无则写「无」；`删除 / 隐藏` 单独成行呈现，与其它改动分区分列，不混进同一编号列表。
- **Evidence（before/after 可复跑）**：给**能被他人原样复跑**的命令 + 结果，成对给出 before（改前红 / 旧行为）与 after（改后绿 / 新行为）；禁只写形容词。
- **Evidence · 覆盖率结论**：涉及代码评审的交付，Evidence 段须含 `coverage_rate`、账本终态分布、排除/跳过清单及理由、以及被移出分母的清单与出处——判据与账本模板见 `capabilities/cap-code-review/references/coverage.md`（单一真源，此处不复述）。
- **Merge Danger · Door**：显式判定 **one-way door（不可逆：破坏性迁移、删数据、改公共契约等）** 还是 **two-way door（可回滚）**，并给判断理由。
- **Merge Danger · Blast Radius**：写清影响面——哪些模块 / 调用方 / 数据 / 用户行为会受影响；粒度到模块级即可（无需每票大段）。

## 精简态（负路径 / 边界：纯文档 / 无行为改动）

可只写 `Summary` + 一句「无行为变化」声明 + `Door = two-way` 及其理由，**不硬塞 before/after 性能证据**（避免形式主义）；但四栏的「有 / 无」仍须显式交代（如 Evidence 写「无行为变化，无新增可复跑证据」）；`Summary` 的**改动分区三行仍须显式交代**（`新增` / `修改` / `删除 / 隐藏`），无内容写「无」。

## 样例（story-040 自身的交付报告）

```markdown
## Summary
olympus-build 新增「交付报告模板」节：Summary / Evidence / Merge Danger（Door + Blast Radius）四栏硬栏；纯文档改动，无运行时行为。

## Evidence
- **Before:** `grep -c "Merge Danger" playbooks/olympus-build/SKILL.md` → 0（改前无模板）
  **After:**  `node scripts/verify.mjs` → exit 0；`grep -c "Merge Danger" playbooks/olympus-build/SKILL.md` → ≥1（改后模板含四栏）

## Merge Danger
**Door:** two-way（纯新增文档节，回滚即删该节，无数据 / 契约破坏）
**Blast Radius:** 仅 playbooks/olympus-build/SKILL.md 的读者流程（dev 交付报告写法）；无代码 / 调用方 / 数据影响。
```

> 平台无关：本模板只承载「证据化交付 + 风险门」内核，不写任何特定代码托管平台的评审 / 标签 / 合并等专属流程用语。
