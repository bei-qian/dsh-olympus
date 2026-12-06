# step-03 · 产出改进项并转 ticket（File Improvements）

> 对应原流程 ④ 产出改进项清单；⑤ 每条改进转 **story**（落对应 epic 目录）或写**本 epic 小索引行**（去 task 层，不产 `task-0xx` 独立票据行）。

**读取路径**: 本文件是 `workflow.md` 步骤表第 3 行（条件 = 分类与落法已定，要转 ticket）选中的 step，也是终止步骤。

## 先读

- `olympus-output/research/retro-<slug>.md` 的「分类 + 落法」节（step-02 的产出）。
- `references/improvement-to-ticket.md`：改进项五要素与本 epic 小索引行格式（转 story 或小索引行）。
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（当前票据真相；新行只在这里加）。

## 做什么

1. 每条改进项写清五要素：**现象 → 类别 → 落点（哪条检查 / 哪个标准的哪一处）→ 预期拦截什么 → 下一轮如何验证它真能拦截**（可复核的通过 / 失败判据，如「把缺陷重新注入，检查应退出 1」）。
2. 机械检查 / 标准 / 清理类改动**各开一条 story**（落对应 epic 目录）或写本 epic 小索引行（**不开 task 行**），写清 writeScopes 与验收标准（含上一条的「如何验证能拦截」）。
3. 按 `references/improvement-to-ticket.md` 的行格式写进本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（或由 Themis 切成 story 落对应 epic 目录）。
4. 改进项状态**只在本 epic 小索引**记录，复盘记录本身只是 `olympus-output/` 下的产物 / 指针，**不作为票据真源**。
5. 转换样例（本 epic 小索引行格式，`type` 为 `story`；**不再产 `task-0xx` 行**）：

   ```
   | story-<slug> | story | retro 改进：给 verify.mjs 补 X 检查（拦截 Y 类错误） | todo | epics/epic-<slug>/stories/story-<slug>.md |
   ```

6. 收尾跑 `node scripts/squad_validate.mjs ./olympus-output` 确认小索引一致、exit 0。

## 边界

- 不擅自改别人票据范围内的文件；不改 DSH 内核 / 权限；不运行时 fetch / 执行外部代码。
- 逐类扫过后若确实没有可提炼、可复核的改进，**明确写「本轮无改进」**收尾，**不硬造改进项刷量**。
- 需要「吸收某条上游更新」时只把它作为改进项**转成 ticket**，执行仍走 `olympus-upstream-sync`。

## 完成判据

- [ ] 每条改进项五要素齐全，「下一轮如何验证它真能拦截」可复核。
- [ ] 本 epic 小索引有对应 story 行（含 writeScopes 与验收标准），或明确写「本轮无改进」。
- [ ] 复盘记录已落到 `olympus-output/research/retro-<slug>.md`，含一行 `读取路径: workflow.md → step-01,step-02,step-03 (+ references/…)`。
- [ ] 复盘记录落到 `olympus-output/`（或 story「验证」节）；每条改进项在本 epic 小索引有对应 story 行（或明确「本轮无改进」）。
- [ ] 按 `olympus-squad-protocol` 阶段门跑校验器（`node <技能目录>/../../scripts/squad_validate.mjs ./olympus-output`），确保小索引一致、exit 0。
