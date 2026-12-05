# step-03 · 产出改进项并转 ticket（File Improvements）

> 对应原流程 ④ 产出改进项清单；⑤ 每条改进转 ticket（在 `index.md` 记录）。

**读取路径**: 本文件是 `workflow.md` 步骤表第 3 行（条件 = 分类与落法已定，要转 ticket）选中的 step，也是终止步骤。

## 先读

- `bmad-output/research/retro-<slug>.md` 的「分类 + 落法」节（step-02 的产出）。
- `references/improvement-to-ticket.md`：改进项五要素与 `index.md` 表行格式。
- `bmad-output/index.md`（当前票据真相；新行只在这里加）。

## 做什么

1. 每条改进项写清五要素：**现象 → 类别 → 落点（哪条检查 / 哪个标准的哪一处）→ 预期拦截什么 → 下一轮如何验证它真能拦截**（可复核的通过 / 失败判据，如「把缺陷重新注入，检查应退出 1」）。
2. 机械检查 / 标准 / 清理类改动**各开一条 ticket**（story 或 task 行），写清 writeScopes 与验收标准（含上一条的「如何验证能拦截」）。
3. 按 `references/improvement-to-ticket.md` 的表行格式写进 `bmad-output/index.md`。
4. 改进项状态**只在 `index.md`** 记录，复盘记录本身只是 `bmad-output/` 下的产物 / 指针，**不作为票据真源**。
5. 转换样例（`index.md` 表行格式，`type` 可为 `story` 或 `task`）：

   ```
   | task-0xx | task | retro 改进：给 verify.mjs 补 X 检查（拦截 Y 类错误） | todo | tasks/task-0xx.md |
   ```

6. 收尾跑 `node scripts/squad_validate.mjs ./bmad-output` 确认 `index.md` 一致、exit 0。

## 边界

- 不擅自改别人票据范围内的文件；不改 DSH 内核 / 权限；不运行时 fetch / 执行外部代码。
- 逐类扫过后若确实没有可提炼、可复核的改进，**明确写「本轮无改进」**收尾，**不硬造改进项刷量**。
- 需要「吸收某条上游更新」时只把它作为改进项**转成 ticket**，执行仍走 `bmad-upstream-sync`。

## 完成判据

- [ ] 每条改进项五要素齐全，「下一轮如何验证它真能拦截」可复核。
- [ ] `bmad-output/index.md` 有对应 ticket 行（含 writeScopes 与验收标准），或明确写「本轮无改进」。
- [ ] 复盘记录已落到 `bmad-output/research/retro-<slug>.md`，含一行 `读取路径: workflow.md → step-01,step-02,step-03 (+ references/…)`。
- [ ] 复盘记录落到 `bmad-output/`（或 story「验证」节）；每条改进项在 `index.md` 有对应 ticket 行（或明确「本轮无改进」）。
- [ ] 按 `bmad-squad-protocol` 阶段门跑校验器（`node <技能目录>/../../scripts/squad_validate.mjs ./bmad-output`），确保 `index.md` 一致、exit 0。
