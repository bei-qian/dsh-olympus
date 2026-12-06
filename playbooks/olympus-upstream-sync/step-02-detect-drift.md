# step-02 · 跑漂移脚本，出漂移表（Detect Drift）

**读取路径**: 本文件是 `workflow.md` 步骤表第 2 行选中的 step（阶段 ②）。

## 先读

- `references/command-cheatsheet.md`（漂移脚本的四种调用形态：默认只读 / `--json` / `--fetch` / `--self-test`）。

## 做什么

**做什么**：`node scripts/upstream_drift.mjs --root ..`（默认**只读**，不改任何工作树）；需要先抓远端最新再比时可加 `--fetch`（**仍只读**：只 `git fetch`，不 merge、不改工作树）。机读用 `--json`。

## 产出

**产出**：漂移表——每个参考克隆的 `ahead/behind`（`HEAD...@{u}`）+ 本地 tip（sha/简述）+ `HEAD..@{u}` 的**新提交标题**。

## 门禁

**门禁**：漂移表可读、每条 behind>0 的克隆都列出新提交标题，作为阶段 ③ 的输入；`--self-test` 能自证脚本本身正确（`--root` 扫描前后真实克隆 `status`/HEAD 不变）。

## 边界

- 本步不改工作树、不 merge、不改登记 pin。
- 不做 absorb/skip 判断；漂移表出完进 `step-03-classify-gap.md`。

## 完成判据

- [ ] 漂移表覆盖全部参考克隆，含 `ahead/behind` 与本地 tip。
- [ ] 每条 behind>0 的克隆都列出了新提交标题。
- [ ] `node scripts/upstream_drift.mjs --self-test` 通过。
