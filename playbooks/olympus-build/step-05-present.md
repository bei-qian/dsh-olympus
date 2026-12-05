# step-05 · 交报告并推票据状态

**本步产出**：本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` 的该 story 行 status → `in_review`。

## 1. 写交付报告

按 `references/delivery-report.md` 的四栏硬栏模板写：`Summary`（含改动分区三行）/ `Evidence`（before-after 可复跑）/ `Merge Danger`（Door + Blast Radius）。

纯文档 / 无行为改动的精简态写法也在 `references/delivery-report.md`，但四栏的「有 / 无」仍须显式交代。

## 2. 推票据状态（实现者能写到的最高一档）

把本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md` 该 story 的 status 从 `in_progress` 推到 `in_review`（已构建 / 待评审）——这是实现者能写到的最高一档；顶层 `olympus-output/index.md` 只做活跃集聚合，不在此写新票行。

**`done` 由 Lead 在验收后给，实现者不得自封**；测试 / 构建 / 门禁全绿只够进 `in_review`（权责表见 `olympus-squad-protocol` 的「状态权责」节）。

## 3. 收尾

- 跑 Gate：按 `olympus-squad-protocol` 阶段门跑校验器（`node scripts/squad_validate.mjs`，退出码 0 才过）。
- 在交付物里写一行读取路径证据：`读取路径: workflow.md → step-01,step-02,step-03,step-04,step-05`（按实际读到的 step 写；只跑了部分 step 就照实写）。
- 报告 Lead：改了什么、验证命令与结果、剩余风险、哪些是「未完成的草稿」。
- 不 commit / 不 tag / 不 push；merge 与发布决策由人做。
