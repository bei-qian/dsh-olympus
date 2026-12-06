# step-03 · 过门禁并出结论（Gate Release）

**读取路径**: 本文件是 `workflow.md` 步骤表第 3 行（条件 = 证据已齐，要逐项过就绪清单并给门禁结论）选中的 step，也是终止步骤。

## 先读

- `olympus-output/test-strategy.md` 的全部既有内容（step-01 + step-02 的产出）。
- `references/release-readiness-gate.md`：发布前就绪清单、阈值口径、缺陷登记与报告分层。

## 做什么

1. 给出门禁结论：PASS / CONCERNS / FAIL —— 用**发布前就绪清单**承载（见 `references/release-readiness-gate.md`），说明理由与缺口，未满足项显式列 open item。
2. 门禁结论不是一句判定，而是**逐项就绪清单**：每项 = 已跑过的命令 + 证据（输出 / 文件路径）+ **生效阈值及其来源**。未满足项显式记为 `open item`，**不得静默 waiver**。
3. 整体判定取 PASS / CONCERNS / FAIL：**存在 open item 至少 CONCERNS，关键项未满足即 FAIL**。
4. **门禁阈值口径**按 `references/release-readiness-gate.md`：覆盖 / 证据强度等门槛**按风险分级可配置**（高/中/低风险门槛不同）；每项记录**生效阈值及其来源**（默认值 / 配置 / 覆盖）；**非法策略配置须显式拒绝报错**，不得静默回退默认值。
5. 缺陷登记与报告分层按 `references/release-readiness-gate.md`：发现被测对象缺陷先登记为「待处置 finding」（**证据 + 拟改产物 + 严重度**），**不打断**本次测试主循环；收尾**成批拍板**处置（本 PR 修 / 另开 PR 移交 / 拒绝并记理由）并**成批一次验证**，不逐条 `fix-and-rerun`。报告分三层并显式写净改进（改前→改后数字，**抄录**实测、不重算）；无对象缺陷时写「**None found**」。
6. 把门禁结论、就绪清单、剩余缺口写进 `olympus-output/test-strategy.md`。
7. 收尾：① 跑 Gate：按 `olympus-squad-protocol` 阶段门跑校验器；② 报告 Lead：门禁结论与需要人决定的点。

## 边界

- 不静默 waiver：任何未满足项必须出现在 open items 里。
- 不以「人工看过」充当门禁证据。

## 完成判据

- [ ] `olympus-output/test-strategy.md` 含「门禁结论」（判定 + 就绪清单 + 剩余缺口）与一行 `读取路径: workflow.md → step-01,step-02,step-03 (+ references/…)`。
- [ ] 就绪清单每项 = 命令 + 证据 + 生效阈值 / 来源，状态标「满足 / open item」。
- [ ] 判定为 PASS / CONCERNS / FAIL 且与 open items 一致（有 open item 至少 CONCERNS）。
- [ ] 无对象缺陷时已写「None found」；有则 finding 已登记且处置成批拍板。
- [ ] 按 `olympus-squad-protocol` 阶段门跑校验器 exit 0，并已报告 Lead。
