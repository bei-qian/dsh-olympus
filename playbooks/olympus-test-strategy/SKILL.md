---
name: olympus-test-strategy
description: Olympus Squad 测试流程（Argus）。按风险产出测试策略与门禁，维护测试用例与追溯，按 olympus-squad-protocol 的固定目录落盘。当要按风险产出测试策略与门禁、维护用例与追溯时使用（Use when…）。
---
# 测试策略与门禁（Argus）

## 何时用

- 需要测试策略、测试设计、发布前门禁或追溯时。
- 要把 story 的验收标准逐条落到具体测试、并给出 PASS / CONCERNS / FAIL 结论时。
- 要为布局 / 视觉类 AC 定可确定性断言的判据时。

## 何时不用

- 要写实现代码或补测试代码本身 → 不用本技能，去 `olympus-build`。
- 要写需求条文 / AC → 不用本技能，去 `olympus-prd`。
- 要切票 / 维护 `index.md` → 不用本技能，去 `olympus-tickets`。
- 要做代码评审（评审者≠实现者） → 不用本技能，去 `cap-code-review`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- `olympus-output/test-strategy.md`：测试策略 + 追溯 + finding + 报告分层 + 门禁结论。

## 完成判据

- [ ] `olympus-output/test-strategy.md` 存在，含风险排序、测试设计、AC→测试追溯、门禁结论，以及一行 `读取路径: …`。
- [ ] 每条可测 AC 恰有一个可执行测试；不可测 AC 保留清单 + 具体理由。
- [ ] 发布前就绪清单每项 = 命令 + 证据 + 生效阈值及其来源。
- [ ] 无「删测试 / 放宽断言 / 重试掩盖 / 弱隔离冒充隔离」换来的绿；若有则记 open item。
- [ ] 门禁结论取 PASS / CONCERNS / FAIL，存在 open item 至少 CONCERNS。
- [ ] 按 `olympus-squad-protocol` 阶段门跑校验器 exit 0。
