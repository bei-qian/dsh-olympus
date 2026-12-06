# olympus-research · 步骤表与路由

**硬纪律：若某步让你去读另一个文件，完整读完再照做，无例外。**

## 步骤表

先读本表：按「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件，再按编号顺序读并执行。**本技能是路由型**——两条条件互斥，一次只走一条。

| 条件 | step | 产出 |
| --- | --- | --- |
| 要的是一页结论先行的简报（值不值得做 / 推荐方向） | `step-01-write-brief.md` | `olympus-output/research/brief-<slug>.md` |
| 要的是对外语气的 PRFAQ（新闻稿 + 问答，把终局写出来） | `step-02-write-prfaq.md` | `olympus-output/research/prfaq-<slug>.md` |

## 路由判定

- 两者都像时，按**读者**定：决策者是本方 Lead / Themis → brief；读者是外部用户 / 客户、要把「做完之后世界长什么样」讲出来 → PRFAQ。
- 判定不了就停下来问 Lead，不要两条都写、也不要自选折中形态。
- 走完选中的那一条即结束，**不**串行跑另一条；另一条属于下一次调研。

## 共用前置（两条路由都要读）

- 薄 `olympus-output/initiative.md`（目标与范围 + 活跃 epic 指针）
- 本 epic 小索引 `olympus-output/epics/epic-<slug>/index.md`（已有票据，避免重复；legacy 扁平 `index.md` 老票行仍可读）
- 写作纪律见 `references/research-discipline.md`（推回力度按赌注缩放、术语消歧、超大举措 scoping）。

## 产出清单

- `olympus-output/research/brief-<slug>.md` —— 一页简报（step-01，终止步骤之一）。
- `olympus-output/research/prfaq-<slug>.md` —— PRFAQ（step-02，终止步骤之一）。
- `olympus-output/research/<slug>.md` —— 调研笔记，两条路由都按需产出。
- `olympus-output/research/glossary.md` —— 术语条目，按需产出。
- `olympus-output/research/scoping-<举措>.md` —— 超大举措决策记录，按需产出。

## 读取路径证据

收尾时在交付物里写一行：`读取路径: workflow.md → step-01 (+ references/research-discipline.md)`（按实际读到的 step 与 references 写）。
