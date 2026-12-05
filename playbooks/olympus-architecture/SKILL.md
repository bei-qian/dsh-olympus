---
name: olympus-architecture
description: Olympus Squad 架构流程（Athena）。产出 architecture.md（架构脊 + ADR 摘要），让各部分保持一致，按 olympus-squad-protocol 的固定目录落盘。当需要产出/更新 architecture.md（架构脊 + ADR 摘要）、为某 epic 定架构方向或做技术选型时使用（Use when…）。
---
# 架构（Athena）

## 何时用

- 需要定技术选型、模块边界、接口 / 数据流，让分开构建的部分保持一致时。
- 需要产出 / 更新 `olympus-output/architecture.md`（架构脊 + ADR 摘要）时。
- 系统涉及认证、授权、密钥、敏感数据，需要在架构层落安全与非功能风险结论时。

## 何时不用

- 要把已确认想法落成 PRD / 需求条文 → 不用本技能，去 `olympus-prd`。
- 要切 epic / story、维护票据真相 → 不用本技能，去 `olympus-tickets`。
- 要写实现代码 / 落地某个设计模式 → 不用本技能，去 `olympus-build`（选型归本技能，落地归它）。
- 要做威胁建模的逐条技术约束清单 → 不用本技能，去 `cap-security-baseline`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 按下面 `references/` 索引，选本次任务需要的那几篇，逐篇读完再动手。
2. 正文点名的每一篇 `references/<topic>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## references/ 索引

| 篇目 | 一句话说明 |
|---|---|
| `references/architecture-spine.md` | 先读清单、架构脊四步（决策点 → ADR → 边界 / 失败模式 → 落盘）、`architecture.md` 模板、安全与非功能风险分析的产出要求。 |
| `references/adr-and-glossary.md` | 〈术语与 ADR 纪律〉正文：GLOSSARY 纪律（一词一义、落点、非票据真相）与 ADR 三条触发 + 反例。 |
| `references/architecture-patrol-and-selection.md` | 架构巡检（深化候选清单，不改码）、一次性逻辑 / 状态原型、模式选型的交叉引用与 retro 边界。 |

## 本技能产出写到哪

- **initiative 级**：`olympus-output/architecture.md`（架构脊：概览与约束 / 关键决策 ADR / 模块与接口 / 数据流 / 失败模式与测试含义 / 待定，模板见 `references/architecture-spine.md`）；**epic 级**：落对应 epic 目录 `olympus-output/epics/epic-<slug>/architecture.md`（按需）。
- 术语条目写到 `olympus-output/research/glossary.md` 或 architecture 的「术语」节；架构巡检候选清单写进 `olympus-output/` 产物或转 ticket（见 `references/architecture-patrol-and-selection.md`）。

## 完成判据

- [ ] 每个关键决策点（技术选型 / 边界 / 接口 / 数据流）都有 ADR 形式的背景 / 选项 / 选择 / 后果；开 ADR 前已过三条触发（见 `references/adr-and-glossary.md`）。
- [ ] 边界情况、失败模式、测试与验收的架构含义已覆盖，模板各节无空缺或标「待定」。
- [ ] 涉及认证 / 授权 / 密钥 / 敏感数据时，已产出安全与风险分析并标注每条约束的验收方式，残余风险显式记录。
- [ ] 术语一术语一含义、与代码行为不矛盾（受控语言见 `playbooks/authoring-for-agents/SKILL.md`）；术语表不承载实现细节与票据状态字段，本 epic 小索引与顶层 `index.md` 均无指向 glossary 的票行。
- [ ] 巡检场景下只产出候选清单（现状 → before/after 理由 → 预期收益 → 风险 → 推荐强度），`git diff` 无源码改动。
- [ ] `node scripts/squad_validate.mjs ../olympus-output` exit 0。
