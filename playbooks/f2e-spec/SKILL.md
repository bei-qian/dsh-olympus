---
name: f2e-spec
description: 阿里巴巴前端规约 f2e-spec 逐字只读快照参照（编码规约 javascript/typescript/react/node/css/html/common + 工程规约 git/writing/changelog/http-json-api）；做前端编码规范、commit message 规范、CHANGELOG/SemVer、HTTP JSON API 约定、中英文排版等任务时按分类查阅对应文档。
---
# f2e-spec（阿里巴巴前端规约 · 只读参照）

本 playbook 是 `github:alibaba/f2e-spec` 的**逐字只读快照**（pin `beb1ac89`，License **MPL-2.0**；来源与改动声明见 `SOURCE.md`，许可原文见 `LICENSE`）。

定位：**只读参照、0 依赖、纯 markdown**。**不含工具链**——`eslint` / `stylelint` / `prettier` / `commitlint` / `markdownlint` 等 lint 配置需自行用 npm 安装（上游 `packages/` 未 vendor）。本 playbook 不执行任何代码、不联网、无运行时 fetch。

## 怎么用

1. 判断任务落在「编码规约」还是「工程规约」。
2. 从下方索引找到对应篇目，读取 `docs/coding/<slug>.md` 或 `docs/engineering/<slug>.md`；中文版为同名 `.zh.md`。
3. 按文档里 `mandatory` / `recommended` / `referenced` 三级标记落实（与 lint 工具 severity 对齐：error / warn / off）。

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
