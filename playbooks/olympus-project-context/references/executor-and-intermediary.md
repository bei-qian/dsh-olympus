# 执行者、中介与解析

## 执行者与中介

**执行者与中介**：本 playbook 由 architect（Athena）执行；Athena 无 `ask_user`、无 shell。**访谈用户 / 写入前用户批准 → 经 Lead 中介**；**SHA / `git log` / 需实跑的命令 → 请 Lead 代跑**，拿不到写 `TODO(待 Lead 补)`。

## 解析（替代原激活步骤，零依赖）

- 直接读**本技能目录**下的 `customize.toml`；工作流键默认全空（`activation_steps_prepend=[]`、`activation_steps_append=[]`、`persistent_facts=[]`、`on_complete=""`、`external_sources=[]`）。**不走 resolver；缺失即用内置默认。**
- 原 `{workflow.*}` 占位一律按空处理。
- `{output_folder}` → `olympus-output/`；恒为 Standalone（不依赖上游 METHOD 目录，不读任何外部脚本）。
- `{skill-root}` 指本技能安装目录；`{project-root}` 指项目工作目录；**Target** 默认 `{project-root}`。若解析到多个工作树，或用户无法在其中提交，先经 Lead 问再写。

## 需实跑 / 取 SHA 的代理口径

- **需实跑的命令 / `git log` / 取 SHA**：architect 无 shell，**请 Lead 代跑**；拿不到就标注 `TODO(待 Lead 补)`，绝不臆造。
- provenance 行填今天的日期与核实过的 SHA——**architect 取不到 SHA 时写 `TODO(待 Lead 补)`**，由 Lead 补。
- refresh 的删除 / 改名核对（原技能的 `git log --diff-filter=DR --name-only`）：**请 Lead 代跑 / 读 `.git`，拿不到就标 `TODO(待 Lead 补)`**。
