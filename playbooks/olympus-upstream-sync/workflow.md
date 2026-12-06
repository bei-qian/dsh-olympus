# olympus-upstream-sync · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

本技能是**阶段型**：四阶段例程（每阶段写清「做什么 / 产出 / 门禁」）是严格顺序链，没有可跳过的步，也没有「按情形选一条分支」。从 `step-01` 起按编号逐个读并执行，走完四步。

| 条件 | step | 产出 |
| --- | --- | --- |
| 阶段 ① · 更新上游参考克隆：有新提交，需要对每个克隆 fetch + 只 ff 对齐 | `step-01-fetch-upstream.md` | 各克隆已对齐上游 HEAD（或记录无法 ff 的原因与当前/目标 commit） |
| 阶段 ② · 跑漂移脚本，出漂移表：克隆已对齐 | `step-02-detect-drift.md` | 漂移表（每克隆 ahead/behind + 本地 tip + 新提交标题） |
| 阶段 ③ · 差距分类 absorb / skip（ADR-A5）：漂移表已就位 | `step-03-classify-gap.md` | 差距分类表（每条上游提交 → absorb/skip + 理由 + 拟落消费 skill） |
| 阶段 ④ · 切票 → 实现 → 门禁 → 独立评审 → 发版：分类表已定 | `step-04-ticket-and-land.md` | 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（吸收票据行）+ 已吸收正文 + pin 登记 + 发版 tag |

## 产出清单

- 各克隆的对齐状态与无法 ff 的原因（step-01）。
- 漂移表：每参考克隆的 `ahead/behind`、本地 tip、`HEAD..@{u}` 新提交标题（step-02）。
- 差距分类表：每条上游提交 → `absorb` / `skip` + 理由 + 拟落消费 skill（step-03）。
- 吸收票据（epic/story）、已吸收的能力正文、`ATTRIBUTION.md` / `SOURCE.md` 的 pin 与归属登记、发版 tag（step-04，终止步骤）。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01,step-02,step-03,step-04`（按实际读到的 step 写）。
