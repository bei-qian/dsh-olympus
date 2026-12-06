# 参考命令速查

```bash
# 更新参考克隆（只 ff，不 reset）——逐仓、阶段 ①
git -C <clone> fetch origin && git -C <clone> merge --ff-only @{u}

# 漂移表（默认只读）——阶段 ②
node scripts/upstream_drift.mjs --root ..
node scripts/upstream_drift.mjs --root .. --json     # 机读
node scripts/upstream_drift.mjs --root .. --fetch    # 显式先 fetch（仍只读）
node scripts/upstream_drift.mjs --self-test          # 临时仓库自证：对齐=0/0、上游领先 1=behind 1
node scripts/upstream_drift.mjs --help
```

## 门禁命令（阶段 ④）

```bash
node scripts/verify.mjs                            # 必须 exit 0
node scripts/squad_validate.mjs ../olympus-output     # 必须 OK
```

相关能力模块的 `scripts/run_evals.mjs` 必须 exit 0（含负向对照仍能拒绝）。

## 无法 ff 时的记录口径

停下记录：克隆名、当前 commit、目标 commit、`git -C <clone> status` 摘要。**不 reset、不强推、不产生合并提交、不改历史。**
