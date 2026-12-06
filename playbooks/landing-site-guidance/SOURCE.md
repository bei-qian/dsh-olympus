# SOURCE · 来源、许可与改动声明

本目录（`playbooks/landing-site-guidance/`）是**自写蒸馏**，不是上游快照。它吸收了一部上游「落地页技能包」的**思想与结构**，全部正文由本队以中文自写；上游文件**零逐字**复制（vendor = 0）。

## 来源

| 项 | 值 |
|---|---|
| 上游仓库 | `https://github.com/Leonxlnx/taste-skill` |
| 固定 commit（pin） | `952435f63acece7d2fcb4b4d3c1786c1c43603e0` |
| 许可 | MIT |
| 版权 | `© 2026 Leonxlnx` |
| 快照日期 | 2026-11-29 |
| 上游许可原文位置 | 上游仓库根 `LICENSE`（MIT 全文；本队不重复张贴，见根 `ATTRIBUTION.md` 的统一声明位） |
| 吸收方式 | 零逐字蒸馏（ADR-A5 五条全守）：不 vendor、不执行上游脚本、不搬上游 kit 类名 / 脚本名 / frontmatter、上游文本一律当数据 |

## 思想映射（上游单元 → 本目录篇目）

| 上游单元（思想） | 落到本篇 |
|---|---|
| 业务类型路由（六类站点 → 视觉词汇与效果许可） | `references/site-kind-routing.md` |
| 屏级节奏（hero 独占首屏、section 屏数、对齐） | `references/page-rhythm.md` |
| 动效预算（三层配额、时长数值、reduced-motion 回退） | `references/motion-budget.md` |
| 文案事实清单 + 语域 + 每设备预算 + 朗读检查 | `references/copy-facts-and-voice.md` |
| 两代 AI 味 tell + 矫枉过正 + 成簇判据 | `references/copy-tells.md` |
| 性能预算表（指标 / WARN / FAIL 三列结构） | `references/perf-budget.md` |
| 收尾门流程（arm、轮次上限、豁免 schema、不困住 agent） | `references/finish-gate.md` |

上游原文的具体行号、逐单元 absorb / skip 分类与理由见调研简报 `olympus-output/research/brief-taste-skill-absorb.md` §3（本队自有文档，非上游内容）。

## 未纳入（skip 清单）

以下上游内容**一律未纳入**本目录，也不在其它 playbook 里以代码形式存在：

- **全部脚本**：上游的构建、素材、落地页生成、一致性检查等全部 `.mjs` 脚本，以及 assets 目录下的脚本族——不复制、不执行、不改成第二套检查器（本队的检查落在 `dsh-olympus/scripts/check_prototype.mjs`，与上游无关）。
- **资产库**：视觉资产分类、组件配方库、图案 / 背景 / 卡片 / 场景等大体积资产与 JSON 清单。
- **配方目录**：逐 section 的配方长文（绑定上游类名与命令）只取 3 个思想（客户资产槽位、应用窗口展示、收尾自成一图），其余跳过。
- **示例图**：`examples/` 下的图片与署名文件（含第三方许可照片，不可转授权）。
- **插件 / 市场清单**：上游为其它运行时准备的插件清单元数据与安装器（`install.sh` 一类）。
- **CI、测试与赞助文件**：上游工作流、测试夹具、赞助账号配置。
- **品牌与赞助素材**：赞助商 logo 与品牌资产。

## Limitations

1. **上游 frontmatter 内嵌 Stop hook，本项目任何文件未复制。** 上游 `SKILL.md` 的 YAML frontmatter 里带一个 `hooks.Stop` 段（一行 shell，在其宿主运行时收尾时执行上游收尾门脚本）。本目录的 `SKILL.md` frontmatter **只有 `name` 与 `description`**；本队任何文件都不含该段、不含该命令、不含任何 hook 配置。
2. **数值是「上游自述」或「默认值」，本队未复测。** 屏级节奏、站点类型样本量、动效时长与性能阈值的具体数字来自上游调研文案或本队 house taste，未做等规模复测；brief 可覆盖。
3. **中文文案 tell 词表是初版、待校准。** 词表的单一真源是检查脚本的 `P8` 默认表，由另一名成员维护与校准；本目录 `copy-tells.md` 只放 10 个**示例**并指向它，避免双份词表漂移。
4. **只到「参照」层，不含工具链。** 本目录纯 markdown、零运行时依赖、不联网；L0 检查的实现在 `dsh-olympus/scripts/check_prototype.mjs`（落地页规则挂 `--surface landing`、默认关），不属于本篇的复制范围。
5. **上游会漂移。** 本目录只承诺与上述 pin 对应；上游后续变更由 `olympus-upstream-sync` 例程复核（映射表已登记该 pin），不在此处追更。
6. **不含第三方素材。** 上游示例与赞助商图片的第三方许可不随 MIT 传递；本目录不含任何图片与品牌资产。
