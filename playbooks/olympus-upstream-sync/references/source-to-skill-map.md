# 源仓库 → 消费 skill 映射表

| 上游源（参考克隆） | 消费落点（哪份 skill 承接其思想 / 快照） |
|---|---|
| `BMAD-METHOD` | 各 `playbooks/olympus-*/`（方法纪律来源）、`capabilities/cap-task-coordination/`（reference 纪律） |
| `bmad-method-test-architecture-enterprise`（TEA） | `capabilities/cap-testing-strategy/`（+ `references/`）、`playbooks/olympus-test-strategy/`、`capabilities/cap-code-review/`（评审相关思想） |
| `bmad-loop` | `capabilities/cap-task-coordination/`（reference：拆解 / 复验纪律） |
| `open-design` | `playbooks/olympus-ux/reference/`（**vendored 快照**；无正文变化则仅登记 pin、不刷快照） |
| `modern-web-guidance-src` | `playbooks/modern-web-guidance/`（正文快照 + 分类索引） |
| `taste-skill` | `playbooks/landing-site-guidance/`（**零逐字蒸馏**，非快照：营销 / 落地页 surface 参照；pin 登记在该目录 `SOURCE.md` = `952435f63acece7d2fcb4b4d3c1786c1c43603e0`，快照 2026-11-29；另衍生 `olympus-ux` 硬 gate 增量化与 L0 `check_prototype` 扩展） |
| `agentic-best-practices` / `open-code-review` 等 | 各自在对应 `capabilities/*/SOURCE.md` 记借鉴思想（零逐字） |

> 映射的唯一真源是各模块 `SOURCE.md` 与 `playbooks/olympus-ux/reference/ATTRIBUTION.md`；本表只是索引，若与 `SOURCE.md` 冲突以 `SOURCE.md` 为准。
