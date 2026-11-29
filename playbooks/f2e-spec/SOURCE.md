# 来源与方法说明（SOURCE）

本 playbook 是 `github:alibaba/f2e-spec`（阿里巴巴前端规约）的**逐字只读快照**。

- **上游来源**：`github:alibaba/f2e-spec`
- **Pin（commit）**：`beb1ac89`
- **License**：**MPL-2.0**（Mozilla Public License Version 2.0）；同级 `LICENSE` 为上游原文，未 relicense、未改标。

## 改动声明

- `docs/coding/` 与 `docs/engineering/` 下的全部 `*.md`（英文正文 + `.zh.md` 中文版）均为上游**未修改逐字快照**，正文未做任何改动。
- `LICENSE` 为上游 MPL-2.0 原文逐字复制。

## 未 vendor 的部分

- 上游 `packages/` 工具链（`eslint-config-ali`、`stylelint-config-ali`、`prettier-config-ali`、`commitlint-config-ali`、`markdownlint-config-ali`、`tsconfig-ali`、`f2elint`、`f2etest` 等）**均未 vendor**。这些包需通过 npm 安装运行，与本 playbook「零依赖、纯 markdown」原则冲突，故仅作可选工具链参照。
- 不含 `node_modules`，不含任何 `package.json` 或依赖声明。

## 本 playbook 的性质

**本 playbook 零依赖、只读参照**：纯 markdown 文档，运行时无需安装、无需联网、无运行时 fetch。
