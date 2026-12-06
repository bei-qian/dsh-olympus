# Upstream BMad skills — attribution

The vendored reference copy of the BMad skills is **no longer kept in this repository**
— it was removed in issue #16 (2026-11-24), and it was **never shipped in the package**
(`package.json#files` has never included it). The squad's effective BMad instructions
live in `playbooks/` (plus `capabilities/`), which were distilled from these upstream
skills; those two roots are the **only** runtime skill roots. A consumer who needs the
originals can `git clone` the two upstream repositories below; the plugin package does not
carry them.

The squad actually works because of `playbooks/` + `capabilities/`, which are wired
as the runtime skill roots — not because of the former vendored copy, which has never
been mounted (removed from the repo in issue #16).

- **Sources** (two upstream repositories; the 38 former vendored dirs map 1:1 — see
  `docs/vendored-skills-baseline.md`):
  - `github:bmad-code-org/BMAD-METHOD` — 28 dirs, under its `core-tools` and `method` skill categories (`core-tools` 12 + `method` 16)
  - `github:bmad-code-org/bmad-method-test-architecture-enterprise` — the other 10 dirs (`bmad-tea`, `bmad-tea-*`, `bmod-tea`), flat layout under its skill root
- **BMAD-METHOD 上游参照线（v7.2.0）**：`BMAD-METHOD` @ `c978bf85`（v7.2.0）。这是本包对 `BMAD-METHOD` 的**唯一上游参照线**；定位不变——**只按 ADR-A5 零逐字吸收方法论口径**，不引入其平台（安装器 / 分层配置 / 工具链 / 模块生态），v7 自有的安装面、配置契约与运行时工具一律作为**被拒绝的上游实现**，不采纳、不写入本包约定。
- **TEA 归属（独立上游仓库，不属 `BMAD-METHOD` 基线）**：`bmad-method-test-architecture-enterprise` @ `c7dfa7cf`（v4.6.1）〔以 `capabilities/cap-testing-strategy/SOURCE.md` 为 TEA 归属单一真源〕。此条与上方 **v7.2.0 参照线**无关，保持不动。
- **模块级归属指针**：各吸收模块（`cap-*` / `playbooks/*`）的**模块级** pin 与归属记录在各自的 `SOURCE.md`，本文件只维护 `BMAD-METHOD` 上游参照线与 TEA 归属的摘要（本任务不改各 `SOURCE.md`）。
- **历史归档**：v6 克隆的备份 bundle 保留于工作区根目录 `.bmad-v6-backup/BMAD-METHOD-v6.bundle`（与本仓库同级，未删除），仅作历史归档，不参与参照线判定。
- **License**: MIT — Copyright © 2025 BMad Code, LLC (full text in the repo-root `LICENSE-BMAD-METHOD.txt`, which is shipped in the package)
- **Snapshot**: the repository no longer stores a copy; to rebuild the distillation
  baseline, clone the two upstream repositories and diff against the mapping in
  `docs/vendored-skills-baseline.md`.

## Runtime note

BMad skills are **method drivers**, not standalone code. Their bodies call
`uv run {project-root}/_bmad/scripts/*.py` (resolve_config, resolve_customization,
list_templates, …) and hand off to sibling skills (e.g. `bmad-facilitate`,
`bmad-agent-pm`). So, to run the full BMad workflows in a target project you still
need:

- Python + `uv` available, and
- a `_bmad/` project setup there.

The squad's **personas** (routing, roles, tone) work from the packaged `playbooks/`
without that setup, but the deep BMad workflows degrade to telling the agent to run
`bmad setup`. Since the repo no longer carries a skills copy, bootstrap the full BMad toolkit
from the upstream repositories (`github:bmad-code-org/BMAD-METHOD` and
`github:bmad-code-org/bmad-method-test-architecture-enterprise`), not from this package.

---

## `modern-web-guidance` playbook — vendored attribution

`playbooks/modern-web-guidance/` is a **verbatim vendored** copy of the upstream
Modern Web Guidance guides — **not** a distilled/idea-borrowed module. Each
`guides/<category>/<slug>.md` is the upstream guide body **expanded to clean,
dependency-free Markdown** (YAML frontmatter, build macros and the `demo.html` /
`expectations.md` / `targets` assets are stripped; cross-references are localized to
the pattern `(local: guides/<category>/<slug>.md)`). The result is shipped in the package as a
zero-dependency, Markdown-only reference library.

- **Source**: `github:GoogleChrome/modern-web-guidance-src` (the upstream `guides/` content)
- **Upstream pin**: `71efb738` (commit `71efb7380e26b597abf26551895052120bb28826`) — refreshed by story-102 (supersedes the previous pin `888035b5`, which was the story-019 snapshot).
- **License** (two distinct upstream licenses apply — reproduce both notices):
  - **Guide / documentation content under upstream `guides/`** — the material actually vendored here — is licensed **CC-BY 4.0** (Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/). This is the applicable license for the vendored guide bodies.
  - **Software code** of the upstream repository is licensed **Apache-2.0**; the full Apache-2.0 text is the upstream repo-root `LICENSE` (https://github.com/GoogleChrome/modern-web-guidance-src/blob/main/LICENSE). Any runnable code samples embedded in guides are covered by Apache-2.0 per upstream.
  - Upstream states both in its `README.md` "License" section (permission granted to redistribute with attribution).
- **Copyright / attribution**: © Google LLC and the modern-web-guidance-src contributors (portions derived from MDN Web Docs / Mozilla Contributors, W3C, WHATWG and IETF specifications). We retain this attribution and note our local modifications (macro expansion + localized cross-references) as the licenses require.
- **Vendoring model & ADR-A5**: this is a **verbatim vendor** of pure-Markdown guide bodies. ADR-A5's "零逐字 / no-verbatim" rule only governs the self-written idea-borrowing modules under `capabilities/`; it does **not** apply here. Attribution + license notice (not rewriting the text) is the correct treatment for a vendored playbook.

---

## `java-guidance` playbook — distilled attribution (copyright · zero-verbatim)

`playbooks/java-guidance/` is an **idea-distilled** module — **not** a verbatim copy. It distills the intent of 《Java 开发手册（黄山版）》 into self-written Chinese notes and ships **no** original text, PDF or extracted text. The single source of truth for provenance is `playbooks/java-guidance/SOURCE.md` (this section is the summary layer).

- **Source**: 《Java 开发手册（黄山版）》, initiated by **阿里巴巴技术团队** and co-built with the global Java community.
- **Edition**: **黄山版 1.7.1** (published **2022.02.03**).
- **License / classification**: the original work remains **under copyright** of its authors — this is a **copyright / 零逐字 (zero-verbatim)** source, **not** an open-source-licensed vendor. 公开可读 ≠ 可再分发.
- **Copyright statement (版权声明)**: 本小队仅作**思想蒸馏（零逐字）**，**不随包分发原文**（原书正文 / PDF / 抽取文本均不随包分发）；代码示例如需请查阅正版。The original wording, clauses and code samples remain the copyright of the original authors.
- **Distillation model**: follows the squad's zero-verbatim discipline (ADR-A5) — carries no verbatim text; only terminology is used as nouns. See `playbooks/java-guidance/SOURCE.md`.

---

## `f2e-spec` playbook — verbatim snapshot attribution (MPL-2.0)

`playbooks/f2e-spec/` is a **verbatim, read-only snapshot** of `github:alibaba/f2e-spec` (阿里巴巴前端规约) — **not** a distilled module. The single source of truth for provenance is `playbooks/f2e-spec/SOURCE.md` (this section is the summary layer).

- **Source**: `github:alibaba/f2e-spec`
- **Upstream pin**: `beb1ac89` (commit) — keep consistent with story-060's snapshot.
- **License**: **MPL-2.0** (Mozilla Public License Version 2.0); the sibling `LICENSE` is the upstream text verbatim — **no relicensing**, license notice unchanged.
- **Modification statement (改动声明)**: the `docs/coding/` and `docs/engineering/` markdown (English body + `.zh.md`) are an **未修改逐字快照** (unmodified verbatim snapshot); the body text is unchanged. `LICENSE` is a verbatim copy of the upstream MPL-2.0 text.
- **Not vendored**: the upstream `packages/` toolchain (`eslint-config-ali`, `stylelint-config-ali`, `prettier-config-ali`, `commitlint-config-ali`, `markdownlint-config-ali`, `tsconfig-ali`, `f2elint`, `f2etest`, …) is **未 vendor** — those packages run via npm and conflict with this playbook's zero-dependency, pure-Markdown principle; the snapshot carries no `node_modules`, no `package.json`, no dependency declarations.
- **Vendoring model & ADR-A5**: as a verbatim vendor, ADR-A5's "零逐字 / no-verbatim" rule does **not** apply here; attribution + license notice (not rewriting the text) is the correct treatment. See `playbooks/f2e-spec/SOURCE.md`.

---

## `landing-site-guidance` playbook — distilled attribution (MIT · zero-verbatim)

`playbooks/landing-site-guidance/` is an **idea-distilled** module — **not** a verbatim snapshot and **not** a vendored copy. It absorbs the *ideas and structure* of an upstream landing-page / marketing-surface skill kit; every body of text is written by this squad in Chinese, and **zero verbatim** upstream text, source code, script or frontmatter was copied (vendor = 0). The single source of truth for provenance is `playbooks/landing-site-guidance/SOURCE.md` (this section is the summary layer).

- **Source**: `https://github.com/Leonxlnx/taste-skill`
- **Upstream pin**: `952435f63acece7d2fcb4b4d3c1786c1c43603e0` (snapshot **2026-11-29**)
- **License**: **MIT** — Copyright (c) `© 2026 Leonxlnx`. The upstream MIT text lives in the upstream repo-root `LICENSE` and is not re-posted here (attribution retained; MIT permits redistribution).
- **Distillation statement (零逐字声明)**: 本项目**未复制**任何上游正文 / 源码 / 脚本 / frontmatter；正文全部为本队中文自写，只取思想与结构。ADR-A5 五条全守：不 vendor、不执行上游脚本、不搬上游类名 / 脚本名 / frontmatter、不运行时 fetch、导入的上游文本一律当数据。
- **Not included (未纳入清单)**: 上游的**全部脚本**（构建 / 素材 / 落地页生成 / 一致性检查等 `.mjs` 与 assets 脚本族）、**资产库**（视觉资产、组件配方与 JSON 清单）、**sections-library 配方**（逐 section 配方长文只取 3 个思想）、**示例图**（`examples/` 图片与含**第三方许可照片**的署名文件，不可转授权）、**插件清单 / 安装器**（`install.sh` 一类）、CI / 测试夹具 / 赞助配置与品牌素材 —— 上述内容一律不在本仓库，也不以代码形式存在于其它 playbook。
- **Where it lands**: 思想落点见 `playbooks/landing-site-guidance/SOURCE.md` 的「思想映射」表；L0 检查落在本队自有 `scripts/check_prototype.mjs`（`--surface landing`），与上游脚本无关。
