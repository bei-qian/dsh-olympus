# Architecture Spine · 架构脊：先读、四步、模板与安全风险分析

> 本文件承接 `olympus-architecture/SKILL.md` 正文移出的架构脊判据。深模块词汇 / deletion test 见 vendored `reference/deep-modules.md`（单数目录，只读引用、不改）。

## 1. 先读

- 薄 `olympus-output/initiative.md`、`olympus-output/prd.md`、`olympus-output/design.md`（initiative 级；epic 级读 `olympus-output/epics/epic-<slug>/` 内对应文档）
- 现有代码 / 文档（先复用既有模式，不无谓造新机器）
- 深模块词汇 / deletion test 见 `reference/deep-modules.md`（判断模块深度 / seam 时按需深读，此处不复述）
- 工程结构 / 应用分层 / 设计规约 checklist 见 `java-guidance`；`http-json-api` / `git` 工程约定见 `f2e-spec`（架构分层 / API 契约 / 工程结构决策时按需查；单一真源在两库，此处不复制规则）。

## 2. 步骤

1. 列出关键决策点（技术选型、边界、接口、数据流）。
2. 每个决策给背景 / 选项 / 选择 / 后果（ADR 形式，可多条）。
3. 覆盖边界情况、失败模式、测试与验收的架构含义。
4. initiative 级落盘 `olympus-output/architecture.md`；epic 级落对应 epic 目录 `olympus-output/epics/epic-<slug>/architecture.md`（按需）。

## 3. 安全与非功能风险分析（认证 / 授权 / 密钥 / 敏感数据）

当系统涉及认证、授权、密钥或凭据管理、密码、或任何敏感数据时，架构必须在常规边界与失败模式之外，显式产出一份**安全与风险分析**，作为 ADR 的一部分，并满足：

- **产出要求**：明确信任边界、认证 / 授权模型、密钥与凭据管理、密码学原语、账号枚举面、时序 / 侧信道等非功能风险的**架构结论**（不在此逐条展开技术约束清单）。
- **每条安全决策落成可测试的约束**：标注对应验收方式（供票据 AC 与测试用例直接引用）；无法自动测试的残余风险须显式记录、说明理由并给出缓解或监控手段。
- **威胁建模深度 / 具体技术约束归能力**：威胁建模方法（STRIDE）、认证与输入校验细节、供应链检查等**深度内容见 `cap-security-baseline`**（`capabilities/cap-security-baseline/references/*`）；本技能只负责「架构需产出安全分析」这一骨架与产出要求，不复制逐条约束。

## 4. architecture.md 模板

```markdown
# Architecture · <系统/功能>
## 概览与约束
## 关键决策（ADR）
### ADR-1 <决策名>
- 背景 / 选项 / 选择 / 后果
## 模块与接口
## 数据流
## 失败模式与测试含义
## 待定
```

ADR 的书写结构沿用本模板的 ADR 小节；`references/adr-and-glossary.md` 只回答「**何时该开 ADR**」，不改写模板本身。

## 5. 收尾

- 交付后按 `olympus-squad-protocol` 阶段门跑校验器（你按固定位置写对即可，并对照 SKILL.md 完成判据自检）。
