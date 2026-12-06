# step-01 · 计划与锚基线

**本步产出**：story 文件的 `**diff 基线**` 字段 + 本次范围与任务入口清单。

## 1. 锚 diff 基线（动手前第一件事）

把本次工作的起算版本标识写进该 story 的 `**diff 基线**` 字段——取**完整、逐字、来自版本控制**的标识（checkpoint / commit sha），格式形如 `dsh-olympus checkpoint \`<sha>\`（所有 diff 对照此）`；写不进就找 Lead 代取，仍取不到写 `TODO(待 Lead 补)`。

**resume 时保留原值、不刷新成当前值**——刷新等于丢掉原始改动面，评审与复盘都按这条基线归因。

## 2. 确认范围，不擅自扩大

- 读 story 文件的 AC 与「范围 / 不做什么」两节，把本次要改的文件列出来。
- 要改现有调用方预期、或需多模块协调重设计：**停下报告 Lead**，不要硬做。
- 不碰别人票据范围内的文件（并行队友的未提交改动同样不碰、不回退）。
- 发布决策由人做（merge / 发布不擅自执行）。

## 3. 定任务入口（按任务类型先读对应规范）

- **前端任务入口**：前端实现（HTML/CSS/客户端 JS）前，先查 `f2e-spec`（编码 / 工程规约 checklist：风格 / lint / TS / React / Node / Git / 文档排版 / API 约定）与 `modern-web-guidance`（平台特性 what/why，按分类查 `guides/<category>/<slug>.md`）。
  - 做 **marketing surface**（落地页 / 官网 / 产品主页 / 单页活动页）时，先读 `playbooks/landing-site-guidance/SKILL.md`（站点类型 / 节奏 / 文案 / 性能 / 收尾门在其 `references/`）；产品内 UI 仍走 `olympus-ux`。
- **后端 Java 任务入口**：后端实现前，先按 `java-guidance` 的 checklist 过命名 / OOP / 集合 / 并发 / 异常日志 / 安全 / MySQL / 工程结构，再按 `step-02-read-context.md` 的后端设计规范过原则层与决策表；深读某模式时按 `reference/<类别>/<pattern>.md` 打开全文（索引见 `reference/README.md`）。
- **安全 / 非功能**：动手前逐条通读 `olympus-output/architecture.md` 中与本 story 相关的安全 / 非功能 ADR 并在代码中落实；并按 `cap-security-baseline` 约束补确定性回归测试（具体门类以其为准，不在此重复）。

## 4. 交给下一步

基线已锚、范围已定、入口规范已读 → 进 `step-02-read-context.md` 读上下文并选定设计模式。
