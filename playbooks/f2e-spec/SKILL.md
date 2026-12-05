---
name: f2e-spec
description: 阿里巴巴前端规约 f2e-spec 逐字只读快照参照（编码规约 javascript/typescript/react/node/css/html/common + 工程规约 git/writing/changelog/http-json-api）；做前端编码规范、commit message 规范、CHANGELOG/SemVer、HTTP JSON API 约定、中英文排版等任务时按分类查阅对应文档。
---
# f2e-spec（阿里巴巴前端规约 · 只读参照）

本 playbook 是 `github:alibaba/f2e-spec` 的**逐字只读快照**（pin `beb1ac89`，License **MPL-2.0**；来源与改动声明见 `SOURCE.md`，许可原文见 `LICENSE`）。定位：**只读参照、0 依赖、纯 markdown**；**不含工具链**——`eslint` / `stylelint` / `prettier` / `commitlint` / `markdownlint` 等 lint 配置需自行用 npm 安装（上游 `packages/` 未 vendor）。不执行任何代码、不联网、无运行时 fetch。

## 何时用

- 要写 / 审前端代码并需要**编码规约**（JavaScript / TypeScript / React / Node / CSS / HTML / 跨语言共性）时。
- 要写 commit message、分支 / tag 命名、CHANGELOG 与 SemVer、HTTP JSON API 约定、中英文排版时。

## 何时不用

- 要查平台特性 what/why（HTML/CSS/客户端 JS 的最佳实践、兼容与回退）→ 不用本技能，去 `modern-web-guidance`。
- 要落地页 / 官网的视觉与文案决策 → 不用本技能，去 `landing-site-guidance`。
- 要后端 Java 规约 → 不用本技能，去 `java-guidance`。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 本技能无步骤序；先读完 SKILL.md 全部正文，再按正文点名的 `docs/` 按需取用。
2. 正文点名的每一篇 `docs/<coding|engineering>/<slug>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- 本技能不产文件；产出是**被引用的规约条文**，写进对应 story 的「实现 / 验证」段或代码评审意见：引了哪篇、命中哪条 `mandatory` / `recommended`。

## 完成判据

- [ ] 命中的篇目已列出（`docs/coding/<slug>.md` 或 `docs/engineering/<slug>.md`），且读完再用。
- [ ] 每条结论标了 `mandatory` / `recommended` / `referenced` 级别（对齐 lint severity：error / warn / off）。
- [ ] 中英文排版与 commit message 类结论引用的是 `.zh.md` / `docs/engineering/git.md` 原文，未自造规则。
- [ ] `node scripts/check_bundled_refs.mjs` exit 0（本 SKILL.md 点名的路径都真实存在）。

## 编码规约（`docs/coding/`，7 篇）

| 篇目 | 文件 | 主题 |
|---|---|---|
| JavaScript | `docs/coding/javascript.md` | 缩进/分号/括号/空格、变量/类型转换、数组对象、函数/类/模块、运算符/控制语句、安全（禁 eval、禁 debugger）、注释/命名 |
| TypeScript | `docs/coding/typescript.md` | 类型断言、接口、成员顺序、命名空间、import（映射 `@typescript-eslint/*`） |
| React | `docs/coding/react.md` | JSX 缩进/属性/引号、生命周期、Hooks、propTypes、jsx-a11y |
| Node | `docs/coding/node.md` | Node 全局、promise、安全（SQL 注入/URL 白名单）、架构、异步 |
| CSS | `docs/coding/css.md` | 格式/选择器/属性值/简写 + Sass/Less 组织（含 stylelint 规则映射） |
| HTML | `docs/coding/html.md` | 标签/属性/引号/布尔属性、`data-*`、注释、可访问性 |
| Common | `docs/coding/common.md` | 跨语言通用共性约定 |

## 工程规约（`docs/engineering/`，4 篇）

| 篇目 | 文件 | 主题 |
|---|---|---|
| Git | `docs/engineering/git.md` | Commit Message 规范、Workflow、分支命名、Tag 命名 |
| Writing | `docs/engineering/writing.md` | 中英文排版（中英文/数字间空格、全半角标点、专有名词拼写） |
| Changelog | `docs/engineering/changelog.md` | CHANGELOG 文件名/位置/格式、SemVer、date/type/desc |
| HTTP JSON API | `docs/engineering/http-json-api.md` | 端点、响应格式、分页接口约定 |
