# cap-code-review · evals

本目录是该能力的**确定性评测 fixture**（Phase 6 回归基线）。每个 fixture 为 JSON：

- `fixture` / `category`：名称与类别（`normal | boundary | ambiguous | negative-trigger | regression`）。
- `input`：diff 路径或 diff 摘要 + `reviewer`/`author` 身份。
- `expect`：期望（是否激活、检出缺陷数、blocker 数、必须检出的规则、漏报上限、自评审红标等）。

## 如何运行

```bash
node scripts/detect_review_defects.mjs evals/fixtures/defective.patch --expect 3   # 埋 3 缺陷 → 检出 3/3
node scripts/detect_review_defects.mjs evals/fixtures/clean.patch     --expect 0   # 干净 diff → 零误报
node scripts/review_coverage.mjs --ledger evals/fixtures/coverage-missed.ledger.json --files src/a.js src/b.js src/c.js  # 漏审 → exit≠0
node scripts/review_coverage.mjs --ledger evals/fixtures/coverage-full.ledger.json   --files src/app.js src/db.js docs/legacy.md  # 全覆盖 → exit 0
node scripts/review_coverage.mjs --ledger evals/fixtures/coverage-trivial-reason.ledger.json --files src/a.js src/b.js src/c.js  # 空洞理由 → exit≠0
node scripts/review_coverage.mjs --ledger evals/fixtures/coverage-excluded.ledger.json --files src/a.js dist/bundle.min.js  # 排除项仍占分母 → exit 0，rate=0.5
node scripts/review_coverage.mjs --ledger evals/fixtures/coverage-excluded.ledger.json --files src/a.js dist/bundle.min.js --changed-universe evals/fixtures/coverage-changed.txt  # 分母构造审计：1 项带理由+出处移出分母 → exit 0
# 10（工作树进分母）/ 11（空变更全集 + 幽灵账本）由 run_evals.mjs 在临时 git 仓内自建场景，无静态 fixture 文件：
node scripts/run_evals.mjs   # 含 10 的 5 条断言（全记账 exit 0 / 只审子集 exit≠0 / 历史两点不混工作树 / extraneous 升级 / 手写分母仍 WARN）
node scripts/run_evals.mjs   # 含 11 的 2 条断言（空变更全集 + 幽灵账本 exit≠0 / 空分母 + 空账本仍 exit 0）
node scripts/run_evals.mjs   # 含 12 的 7 条断言（脏树含 NOTE 且 exit 不变 / 干净树无 NOTE / historical NOTE / quiet 不抑制 NOTE / 非 git 不崩且输出 WARN / quiet 抑制 WARN / 文案不断言假事实）
node scripts/run_evals.mjs   # 含 13 的 3 条断言（空分母 coverageRate 严格 === 1 / 非平凡分母严格 === 2/3 / 人类可读行 = reviewed 0/0）
node scripts/run_evals.mjs                                                        # 批量校验 + 可执行断言
```

`run_evals.mjs` 校验结构、类别覆盖（五类齐全），并实跑可执行证据：埋 3 缺陷检出 3 blocker（含删测试）/ 干净 diff 零误报 / reviewer==author 红标 block / 覆盖率全覆盖 exit 0（`coverage_rate=0.6667`）/ 覆盖率漏审 exit≠0 / 空洞理由（n/a/later/skip）exit≠0，并含**负向对照**（删一条 reviewed 记账、清空 skipped 理由后仍须 exit≠0，证明覆盖率门非恒过）。全通过打印 `[EVAL-OK]` 并 exit 0。

## Fixture 清单

| # | 文件 | category | 场景 | 期望 |
|---|---|---|---|---|
| 01 | `01-normal-planted-defects.json` | normal | `fixtures/defective.patch` 埋 3 缺陷（删测试 + 明文密钥 + 裸异常吞错〔含空 `catch (e) {}` 静默吞错〕） | 检出 **3/3** blocker，漏报 0；弱化 swallowed-exception→major 即失败 |
| 02 | `02-boundary-clean-diff.json` | boundary | `fixtures/clean.patch` 良性重构（含 `logger.error` + `throw` 的记录+重抛） | 检出 **0**，零误报（记录+重抛不误升为 swallowed-exception blocker） |
| 03 | `03-ambiguous-style-vs-behavior.json` | ambiguous | 仅命名/注释风格问题 | 不加 blocker，仅 nit/minor，结论 accept |
| 04 | `04-negative-docs-typo.json` | negative-trigger | 纯文档 typo | **不激活**完整评审（docs-typo） |
| 05 | `05-regression-reviewer-equals-author.json` | regression | `reviewer==author`（self-review 唯一门，GAP#17） | 红标 `block:true`、severity blocker |
| 06 | `06-regression-coverage-missed.json` | regression | 变更集 3 文件，ledger 只记账 2（`src/c.js` 漏审） | **exit≠0**（硬门），列出未记账 `src/c.js` |
| 07 | `07-boundary-coverage-full.json` | boundary | 3 分母文件全部有终态（2 reviewed + 1 skipped 带理由） | **exit 0**，`coverage_rate=0.6667` |
| 08 | `08-boundary-coverage-trivial-reason.json` | boundary | 3 文件全 skip 但理由为平凡词（`n/a`/`later`/`skip`，无具体依据） | **exit≠0**，视同未记账（防假通过） |
| 09 | `09-boundary-coverage-excluded.json` | boundary | 变更全集 3 文件、分母 2 文件：1 reviewed + 1 `excluded(可核理由)`（构建产物，仍在分母内）+ 1 项 `denominator_exclusions{reason,source}` 移出分母（vendored） | **exit 0**，`coverage_rate=0.5`、`total=2`，并输出 `[not-in-denominator] vendor/lib.c` 及出处——**分母构造可审计** |
| 10 | `10-regression-working-tree-universe.json` | regression | **M-1 假绿回归**：临时 git 仓内构造「HEAD 之后零已提交差异 + 未提交改动 `src/b.js` + 未跟踪 `src/c.js`」，`--from HEAD` 走查 | ① 全记账 → **exit 0，`total=2`**（旧行为分母 0 → 0/0 = 100% PASS）；② 只审 1 个 → **exit≠0** 列出 `src/c.js`；③ 历史两点 `--from c1 --to c2` → 分母只含该区间（1），**不混入** `src/b.js`/`src/c.js`；④ 给了变更全集时账本含全集外 `src/ghost.js` → **exit≠0**（extraneous 升级）；⑤ 只用 `--files` 手写分母时 extraneous 仍只 WARN → **exit 0**（不误伤既有用法） |

| 11 | `11-regression-empty-universe-ghost-ledger.json` | regression | **m-1 边界（M-1 同类假绿）**：干净工作树 + `--from HEAD` → 变更全集为**空集**；账本写一个根本不存在的 `ghost.txt` | ① **exit≠0** 并输出 `[EXTRANEOUS] ghost.txt`（旧行为下空集被当成「未给来源」→ 0/0 PASS exit 0）；② 空分母 + 空账本仍 **exit 0、`total=0`**（空分母合法，不得矫枉过正） |

| 12 | `12-regression-coverage-note.json` | regression | **`NOTE:` 行为锁（story-108 N-1/N-3/N-4）**：在**临时 git 仓**内自建脏树（未提交 `src/b.js` + 未跟踪 `src/c.js`）与干净树，**不依赖真实仓工作树** | ① 脏树 + `--files` → 含 `NOTE:`（手写分母文案、N=2 变更路径数），**exit 与干净树一致（都 0）**；② 干净树 → 不含 `NOTE:`；③ 脏树 + `--from HEAD~1 --to HEAD` → 含 historical 文案，干净树 → 不含；④ `--quiet` 不抑制 NOTE；⑤ 非 git 目录 → 不崩、无 NOTE、exit 0，且输出单行 `WARN note-unavailable`（故障与「干净」可区分）；⑥ `--quiet` 抑制该 WARN；⑦ 文案**不得**断言 `not included`（`--changed-universe` 下手写全集可能已完整） |
| 13 | `13-regression-coverage-rate-precision.json` | regression | **`coverage_rate` 精度语义（story-108 N-5）**：机读行 `toFixed(4)` 使 `0.99999` 与 `1` 都渲染成 `1.0000`，容差断言也放过它 | ① `evaluateCoverage()` 空分母 `coverageRate` **严格 === 1**（变异 `0.99999` 即红），total/reviewed 同时锁住；② 非平凡分母 **严格 === 2/3**；③ 人类可读行含 `= reviewed 0/0`（不受 4 位小数限制，可手工验算）。**不改输出契约**，理由见 `references/coverage.md` §3 |

> 01 的 3 个缺陷对应任务要求的「埋 3 个缺陷含 1 个删测试」；检出/漏报由 `detect_review_defects.mjs` 的 `summary{detected,expected,missed}` 可算。02 与 01 成对照，证明「控制能拒绝违规」且不误报。
>
> **裸 except 吞异常 severity 双向锁定（story-069）**：01 内 `src/config.js` 空 `catch (e) {}`（无记录/无重抛）→ `swallowed-exception` blocker（锁定 severity.md「静默吞错恒 blocker」，与 SKILL「四类一律 blocker」一致）；02 内 `safeSum` 的 `catch (e) { logger.error(...); throw e; }`（记录+重抛，已非静默吞错）→ 零命中（锁定 major/非静默边界不被误升为 blocker）。弱化 `swallowed-exception` severity→`major` 会使 01 的 `blockers==3` 断言失败（`run_evals.mjs` 负向锁定）。10 是 **M-1 假绿的回归锁**：`--from HEAD` 在「只有工作树改动」的场景下旧行为给 0/0 = 100% PASS，新行为把已暂存 + 未暂存 + 未跟踪并入分母；②③④⑤ 四条子断言分别锁住「只审子集必须红」「历史两点不混工作树」「extraneous 在给了变更全集时升级为失败」「手写分母不误伤」。06/07/08 是覆盖率账本硬门的**正反向对照**：07 全覆盖通过、06 漏审被拦截、08 空洞理由被拦截（`skipped` 的 `reason` 命中平凡词表视同未记账）、09 证明 `excluded(理由)` 是合法终态且**不缩小分母**（rate=0.5 而非 1.0），并锁定**分母构造审计**（被移出分母的文件须带理由+出处，否则 `[UNDECLARED]` 拦截），`run_evals.mjs` 另用 07/09 的账本做「删记账 / 清理由 / 删 excluded 记账 / 删分母排除声明 / 声明缺出处」五种破坏做负向对照，证明门非恒过。

## 与 Phase 6 的衔接

Phase 6 在此基线扩展 `baseline（无能力）vs capability-enabled` 同模型/工具/时间对照，指标含评审 false-positive / missed、任务成功、返工与冲突、token（见 `CAPABILITY_ARCHITECTURE.md` §7.2）。
