# dsh-olympus — Olympus Squad 插件设计

> 版本：design draft · 2026-11-21
> 目标读者：本项目维护者（以及后续接手实现的 agent）。

---

## 0. 一句话

把 DSH 内置的 **Agent Teams**（共享任务板 + 子代理树）当成底座，在其上做一层
**「小队（Squad）」** 产品概念：**一个 Leader + 一份命名专家 Roster + 小队指令 + 一套 BMad 工作法**，
让用户像 Multica 里「把 issue 指派给 squad」一样，把一段工作交给一支 Olympus Squad，由 Leader 路由到对的角色。

---

## 1. 关键发现：不要重造轮子

### 1.1 DSH 已内置 Agent Teams（机制层）

- `@deepseek-ai/dsh-agent-team`：给现有子代理树加一块**持久共享任务板**。任务有 DAG 依赖、CAS 版本号、
  Lead 可把任务重派给根或任意可达后代，成员自行认领。成员 = 子代理。
- `@deepseek-ai/dsh-tool-agent-team`：给每个成员四个任务工具
  `team_task_create / team_task_list / team_task_get / team_task_update`，外加一段固定的 `team:policy` 系统提示。
- `@deepseek-ai/dsh-client-ui-agent-team`：Web 会话头部的「子代理树 + 共享任务」面板（只读看板）。
- 成员之间的通信走标准子代理运行时：`subagent` / `subagent_fork` 创建、`send_message` / `list_agents` /
  `wait_agent` / `interrupt_agent` 通信，按 `name` 寻址。
- **Team 模式是按根 Session 开关的**（模型/推理菜单里的「Use Agent Teams / 启用 agent 协作」），
  默认 **off**；新会话需手动开启（或由宿主组成设置 `defaultEnabled: true`）。

**结论**：任务板、认领、消息、Web 看板这些机制都已具备，插件不需要实现它们。

### 1.2 DSH 缺的、Multica Squads 有而 DSH 没有的三层（产品层）

Multica 的 squad = **Leader + Members + Role descriptions + Squad instructions**，指派后：
只唤醒 Leader → 注入 *Roster + Instructions + Operating Protocol* → Leader 委派（@mention 成员）→ 停止 →
成员回报再唤醒 Leader 复评。这是**编制与路由**，DSH 的通用 Team 机制刻意不提供。

所以本插件补三层：

1. **角色预设（agent presets）**：把专家成员做成可复用、可选择的 `dsh-agent-preset`。
2. **小队编制/路由**：Leader 预设 + 成员清单（含角色描述）+ 小队指令；委派用 DSH 子代理实现。
3. **BMad 工作法**：四阶段（分析→规划→实现→验证）+ 票据即规格（initiative/epic/story）。

---

## 2. 概念映射：Multica Squad ⇄ DSH 原语

| Multica Squads | 本插件的 DSH 实现 |
|---|---|
| Squad | 一组预设 + 一份「小队清单」（leader preset、members、instructions） |
| Leader agent | `squad-lead` 预设：persona = 运行协议；工具 = 委派 + 任务板；**不亲自实现** |
| Members（agents） | 成员预设 `analyst/-pm/-po/-ux/-architect/-dev/-tea`；作为具名子代理被创建 |
| Role descriptions | 写进 Leader persona 的「Roster」段落 |
| Squad instructions | 写进 Leader persona 的「小队指令」段落（v2 可按小队自定义） |
| Assign issue to squad | 新开一个 **Leader 会话**（可带上 issue/票据正文）；v2 用 `squad_run` 命令/UI |
| Leader briefed with Roster + Instructions + Protocol | Leader 预设的 `persona` + `systemPrompt.section`（v1 静态；v2 由 Host 按小队注入） |
| Leader delegates by @mention | Leader 调 `delegate_<member>(task)` 子代理工具（用成员预设 spawn） |
| Leader records evaluation, then stops | Leader persona 规则：委派后停止；任务板记录进度 |
| Member reports back → Leader re-triggered | 子代理完成会作为消息自动回到 Leader；Leader 复评下一步 |
| Status → in_review | 由 Leader / 人判定完成；v2 可映射票据状态 |
| Web task board | 复用内置 `dsh-client-ui-agent-team`（子代理树 + 共享任务） |
| Human member | DSH 里人不作为子代理；人通过给 Leader 会话发消息参与 |

---

## 3. 推荐架构（两层，先 v1 后 v2）

### 3.1 v1：配置型 Bundle（零 Host 代码，最快跑通）

纯 `cordis.patch.yml`，插入若干 `@deepseek-ai/dsh-agent-preset` 行 + 提示文件 + 可选 skills。
**不需要写 TypeScript、不需要写 UI**，用 `plugin_manager install_bundle` 装进 profile 即可。

**点名委派的关键技巧（零代码）**：`dsh-tool-subagent` 的 `agentPreset` 是**每个工具行固定**的。
所以给 Leader 挂「每个成员一个委托工具行」，各自固定不同成员预设 —— Leader 就获得一组成员具名工具：

```yaml
# dsh-olympus/cordis.patch.yml（节选，示意）
- insert:
    # ---------- Leader：只路由、不实现 ----------
    - id: preset-squad-lead
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: squad-lead
        name: Olympus Squad · 调度
        description: Olympus Squad 负责人。只做路由与委派，不亲自实现；供小队会话使用。
        order: 20
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: !!js process.getBuiltinModule('node:fs').readFileSync(process.getBuiltinModule('node:path').join(process.getBuiltinModule('node:path').dirname(process.getBuiltinModule('node:module').createRequire(baseUrl).resolve('dsh-olympus/package.json')), 'persona', 'squad-lead.md'), 'utf8')
          - id: agent-instructions
            name: '@deepseek-ai/dsh-agent-instructions'
            config: { maxBytes: 65536 }
          - id: time-context
            name: '@deepseek-ai/dsh-time-context'
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
            config: { write: false, edit: false }   # 只读，避免 Leader 亲自改代码
          - id: tool-fs-search
            name: '@deepseek-ai/dsh-tool-fs-search'
          - id: tool-todo
            name: '@deepseek-ai/dsh-tool-todo'
          - id: tool-ask-user
            name: '@deepseek-ai/dsh-tool-ask-user'
          # Agent Teams 任务板（共享）
          - id: tool-agent-team
            name: '@deepseek-ai/dsh-tool-agent-team'
          # 委派：每成员一个 subagent 行（各自固定 agentPreset）
          - id: delegate-analyst
            name: '@deepseek-ai/dsh-tool-subagent'
            config: { provider: spawn, toolName: delegate_analyst, agentPreset: analyst }
          - id: delegate-architect
            name: '@deepseek-ai/dsh-tool-subagent'
            config: { provider: spawn, toolName: delegate_architect, agentPreset: architect }
          - id: delegate-dev
            name: '@deepseek-ai/dsh-tool-subagent'
            config: { provider: spawn, toolName: delegate_dev, agentPreset: dev }
          - id: tool-subagent-control
            name: '@deepseek-ai/dsh-tool-subagent-control'

    # ---------- 成员：Apollo 业务分析师 ----------
    - id: preset-analyst
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: analyst
        name: Olympus · Apollo 业务分析师
        description: Olympus Squad 成员 Apollo，负责调研、简报与 PRFAQ。供小队成员使用。
        order: 21
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: !!js process.getBuiltinModule('node:fs').readFileSync(process.getBuiltinModule('node:path').join(process.getBuiltinModule('node:path').dirname(process.getBuiltinModule('node:module').createRequire(baseUrl).resolve('dsh-olympus/package.json')), 'persona', 'analyst.md'), 'utf8')
          - id: agent-instructions
            name: '@deepseek-ai/dsh-agent-instructions'
            config: { maxBytes: 65536 }
          - id: time-context
            name: '@deepseek-ai/dsh-time-context'
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
          - id: tool-fs-search
            name: '@deepseek-ai/dsh-tool-fs-search'
          - id: tool-web
            name: '@deepseek-ai/dsh-tool-web'
            config: { fetch: true, searchTimeoutMs: 60000 }
          - id: tool-todo
            name: '@deepseek-ai/dsh-tool-todo'
          # 复用随包分发的零依赖 playbooks（customSkillDirs 指向插件内 playbooks/；能力库 capabilities/ 同随包；无需项目里跑过 bmad setup）
          - id: skill-filesystem
            name: '@deepseek-ai/dsh-skill-filesystem'
            config:
              customSkillDirs:
                - !!js process.getBuiltinModule('node:path').join(process.getBuiltinModule('node:path').dirname(process.getBuiltinModule('node:module').createRequire(baseUrl).resolve('dsh-olympus/package.json')), 'playbooks')
          - id: tool-skill
            name: '@deepseek-ai/dsh-tool-skill'
    # …pm / po / ux / architect / dev / (tea) 同构
```

> 具体 config 键以已安装版本为准：安装前用 `cordis.patch.yml` 与 `@deepseek-ai/dsh-tool-subagent`
> 的 README/Config schema 核对；不要臆造字段。`description` 是**合法的显示元数据字段**（各预设 config 实际使用），其余字段仍以已安装版本 schema 为准。

**v1 目录树**

```
dsh-olympus/
├─ package.json                 # dsh.bundle.patch 指向 cordis.patch.yml
├─ cordis.patch.yml             # 插入 leader + 成员预设 + 委派工具行
├─ persona/
│  ├─ squad-lead.md             # Leader 运行协议 + Roster + 小队指令
│  ├─ analyst.md  pm.md  po.md  ux.md  architect.md  dev.md  tea.md
├─ playbooks/  capabilities/      # 运行时技能根（customSkillDirs）
├─ locale/                      # 可选：面板文案（v1 若纯预设可无）
└─ README.md / DESIGN.md
```

**v1 优点**：零代码、安装即用；沿用 DSH 全部稳定性/持久化保证。
**v1 限制**：小队是**固定编制**（一套 Olympus Squad 产品小队）；小队指令/角色描述写死在提示文件里；
要「多支不同小队 / 用户自定义小队 / 把小队作为一级对象指派」就必须上 v2。

### 3.2 v2：Host 插件 + Web 面板（Multica 完整形态）

新增两个包：

- `dsh-squad`（Host 插件）
  - `ctx.squad` 服务：小队注册表（leader 预设、成员 `{name, preset, roleDescription}`、instructions），
    用 `ctx.storage.domain` 或 settings 持久化。
  - `squad_delegate` 工具：**按调用参数动态选预设**创建子代理（v1 做不到的点）。
  - `squad_brief`：在每次 Leader step 注入当前小队的 Roster + 指令（`ctx.systemPrompt.section()` / `agent.inject()`）。
  - `squad_run` / `/squad` 命令：接收一段工作（或票据文件），用 Leader 预设开根会话并**程序化打开 Team 模式**。
- `dsh-client-ui-squad`（Web 面板，slot）
  - 小队 CRUD（Leader / 成员 / 角色描述 / 指令），
  - 「把工作指派给小队」入口，
  - 运行视图（复用内置任务板 + 子代理树）。

**v2 目录树**

```
dsh-olympus/
├─ package.json            # dsh.bundle.patch + dsh.client.inject
├─ cordis.patch.yml        # Host 插件行 + 预设行 + 客户端行
├─ src/
│  ├─ index.ts             # Host：ctx.squad 服务 + 工具 + 命令
│  ├─ squad-store.ts       # 小队持久化
│  ├─ brief.ts             # Roster/指令注入
│  └─ client/              # Web 面板（React slot）
├─ persona/  locale/
```

**v2 何时做**：确需多支小队、非开发者自定义编制、或要把「小队」当成可指派的一级对象时。

---

## 4. 默认 Olympus Squad 编制（Roster）

来自上游 `method` 模块的六个命名专家（+ 可选 TEA 模块的 Argus），本小队以希腊神话花名自称：

| 预设 id | 角色 | BMad 技能 | 适合委派的工作 | 关键工具 |
|---|---|---|---|---|
| `squad-lead` | 调度/交付负责人（Hermes） | （无实现） | 路由、拆解、协调、验收判定 | 委派工具 + team board + 只读 fs + todo + ask |
| `analyst` | Apollo 业务分析师 | `bmad-agent-analyst`, `bmad-deep-recon`, `bmad-brainstorming`, `bmad-forge-idea` | 调研、市场/竞品、brief、PRFAQ、BRD | fs, fs-search, web, bash, todo, skill |
| `pm` | Prometheus 产品经理 | `bmad-agent-pm` | PRD 及各类规划文档、就绪度检查 | fs, fs-search, web, todo, skill |
| `po` | Themis 产品负责人 | `bmad-agent-po` | 写票据需求、切 epic/story、跑票板、变更重规划 | fs, fs-search, todo, skill |
| `ux` | Ariadne UX 设计师 | `bmad-agent-ux-designer`, `bmad-ux` | 外观与行为（DESIGN.md / EXPERIENCE.md） | fs, fs-search, todo, skill |
| `architect` | Athena 架构师 | `bmad-agent-architect`, `bmad-architecture` | 技术决策、架构脊（architecture spine） | fs, fs-search, todo, skill |
| `dev` | Hephaestus 开发者 | `bmad-agent-dev`, `bmad-build`, `bmad-code-review`, `bmad-retrospective` | 实现 story、写测试、评审、回顾 | fs(+write/edit), fs-search, bash, jobs, todo, skill |
| `tea`（可选） | Argus 测试架构师 | `bmad-tea*` | 测试策略、框架、自动化、发布门禁 | fs, fs-search, bash, jobs, todo, skill |

> 编制可按项目裁剪：小而快的项目用 `lead + analyst + architect + dev` 即可；重合规项目加 `tea`。
> 预设行无法从预设选择器里隐藏 —— 名称/描述必须写明「供小队使用」，避免用户手动误选成员预设单干。

---

## 5. 小队运行协议（写进 `persona/squad-lead.md`）

Leader 的 persona 承载 Multica 的 *Operating Protocol + Roster + Instructions* 的 Olympus 版：

1. **票据即规格**：先读 initiative / epic / story 文件（若存在）再决策；不臆造需求。
2. **按 BMad 四阶段路由**：分析（Apollo）→ 规划（Prometheus / Themis / Ariadne / Athena）→ 实现（Hephaestus）→ 验证（Hephaestus / Argus）。
3. **路由规则（关键词→角色）**：
   - 「值不值得做 / 调研 / 简报」→ `delegate_analyst`
   - 「PRD / 规划文档」→ `delegate_pm`
   - 「票据需求 / 切 epic、story / 看板」→ `delegate_po`
   - 「界面长什么样 / 交互」→ `delegate_ux`
   - 「技术选型 / 架构」→ `delegate_architect`
   - 「实现 / 改代码 / 测试 / 评审 / 回顾」→ `delegate_dev`
   - 「测试策略 / 发布门禁」→ `delegate_tea`（若装）
4. **委派后停止**：Leader 派活后本 turn 结束，不亲自实现、不写代码。
5. **成员回报再评估**：子代理完成消息自动回来后再决定下一棒（继续、扩围、升级给人、或收尾）。
6. **写入协调**：成员共享同一工作区（无 worktree 隔离）；**默认串行推进单条关键路径，仅当子任务相互独立且 writeScopes 不相交时才并行**；并行前须在任务上登记 `writeScopes`，避免撞车。
7. **完成判定**：交付物自检通过 + 验证证据齐全，才向人汇报「可评审」；中途进度只在内部。

> 这段 persona 是 v1 的「小队指令」；v2 把「Roster/指令」改为 Host 按小队记录动态注入，persona 只留协议骨架。

---

## 6. 关键技术约束与决策

| 约束 | 影响 | 决策 |
|---|---|---|
| `dsh-tool-subagent.agentPreset` 每个工具行固定 | 无法在单工具里动态选成员 | v1：每成员一个委托工具行；v2：`squad_delegate` 动态选预设 |
| 每个成员独立选模型 | agent preset 只声明插件组合，不声明模型 | 走 `dsh-tool-subagent`：7 个 `delegate_*` 开 `modelSelection`（委派时传 `provider/model/reasoning_effort`）、`delegate-analyst` 开 `modelDiscovery`（`list_subagent_models`，每 scope 一个）；固定默认用 `agentOptions` |
| Team 模式默认 off，按根会话开关 | 小队会话需先开「Use Agent Teams」 | v1：提示用户开启，或在**专用 squad profile** 里 override `defaultEnabled: true`（影响全 profile，慎用）；v2：`squad_run` 程序化开启 |
| 预设行不能从选择器隐藏 | 用户可能误选成员预设单干 | 名称/描述显式标注「供小队使用」 |
| Agent Teams 成员共享工作区、无 worktree | 并行写会互相覆盖 | Leader 分配 `writeScopes`；构建任务串行/分目录；最终 diff 由 Leader 复核 |
| BMad 技能来源 | 需能在任意机器随插件分发 | 已采用：**零依赖 playbooks + capabilities 均随包**（流程 playbook 在 `playbooks/`、能力库在 `capabilities/`，作为两个 `customSkillDirs` 根随包分发），**无需目标项目 `_bmad/`、Python/uv**；上游 BMad 技能**不随包、不留仓**；MIT 全文在根 `LICENSE-BMAD-METHOD.txt` 随包分发（issue-06 方案 B + issue #16 方案 C） |
| Playbook 技能清单 | 使用者需知道有哪些流程 playbook | `playbooks/` 下共 **10 份 `bmad-*` 流程 playbook**（含新增 `bmad-upstream-sync` 上游更新吸收例程）+ `modern-web-guidance` 前端参照（非 `bmad-*`）+ `authoring-for-agents` 写作规范参照（非 `bmad-*`）+ `landing-site-guidance` 落地页 / 官网参照（非 `bmad-*`）；新增 playbook 靠 `customSkillDirs` 自动可见，无需改 preset |
| 提示文件注入 | persona prefix 是字符串 | 用 `!!js` + `baseUrl` 从 `persona/*.md` 读取，安装后可迁移 |
| KV cache | 预设组成变化会使缓存失效 | 预设保持稳定；成员/角色不频繁改 |
| 安装 = 在 Host 进程执行插件代码 | 需 Full access / 审批 | 装前先 `plugin_manager list_*` 核对，再 `install_bundle` |

---

## 6.1 技能文件布局（A 轴）契约

> 本节是 A 轴契约的**单一真源**。`bmad-output/architecture.md` 的「结构对齐 v7 · 技能文件布局（A 轴）」章承载论证、分档表与迁移计划；两处如有出入，以本节为准。

### 6.1.1 范围与红线

- **A 轴定位**：本节只定**技能文件布局**（SKILL.md / workflow / step / references 的分层与命名）。模块分组与 `bmod.toml`、四层票据树、配置分层 TOML、运行时平台 uv + Python 这四轴（B/C/D/E）**已判定不做**，此处不展开理由。
- **红线（零依赖）**：只用 **Markdown + 零依赖 `.mjs` 校验器**。**不引入 uv / Python / npm 包 / 渲染器 / 运行时 fetch。**
- 取代关系：本节**部分取代** `bmad-output/architecture.md` 中「authoring-for-agents v1 不拆 `references/`」一条（其余决策仍有效）。本节不新增 ADR 编号，ADR 正文仍以 `architecture.md` 为准。

### 6.1.2 核心结论：不照抄「薄」，照抄「分层」

v7 的薄 `SKILL.md` 之所以能薄，是因为正文由 Python 渲染器（`uv run … render_skill.py --require-version`）在运行时渲染：条件分支（`{% if %}`）、路由参数、版本校验都由渲染器承担，agent 不必自己决定读什么、也不必自己判断分支。

**我们守住零依赖 = 没有渲染器 = 没有任何东西替 agent 做这三件事。** 因此：

| | v7 模式 | 我们的模式 |
|---|---|---|
| 薄靠什么 | 委托给渲染器（短，但依赖 Python） | **SKILL.md 自带显式读取协议**（略长，但零依赖） |
| 读什么 / 按什么序 / 何时可跳 | 渲染器吐给 agent | 写成人可读、机可检的**显式清单** |
| 兜底 | 渲染器 | **契约 + 确定性门禁** |

> 一句话：**我们不复制「薄」，我们复制「分层」；薄靠渲染器，分层靠契约 + 门禁。**

必须接受的三点代价：① SKILL.md 做不到 5–19 行，本契约定 **≤60 行**；② 分支不能是模板条件，只能是 `workflow.md` 里的一张**路由表**（条件 → step 文件），由 agent 读表选择；③「agent 是否真的逐层读了」**不能靠渲染器强制**，只能靠门禁查结构合法性 + 交付物里的证据行。第 ③ 点是本方案的**残余风险**，须在 story 里如实标注。

### 6.1.3 SKILL.md 里**必须**有的五段（顺序固定）

1. **frontmatter**：`name`（**必须 == 目录名且 kebab-case**，`verify.mjs` 与 capabilities 4d 块为既有硬约束）+ `description`（含触发语，`check_skill_descriptions.mjs` 在管）。
2. **`## 何时用` / `## 何时不用`**：正向触发 + 明确边界（「不用本技能，去 X」），防止能力误触发。
3. **`## 读取协议`**：§6.1.5 的标准措辞。**哨兵行与第 3–5 条在全部技能里逐字一致**；只有第 1–2 条按 T0/T1/T2 变体替换。
4. **`## 本技能产出写到哪`**：确切路径（`bmad-output/...` 或该 skill 自身目录），与 `bmad-squad-protocol` 的固定目录一致。
5. **`## 完成判据`**：3–6 条可勾选的完成条件——不是「做好了」，而是「哪个文件存在 / 哪条命令 exit 0 / 哪个章节齐全」。

### 6.1.4 SKILL.md 里**必须没有**的（以及行数上限）

- 具体流程正文（该进 `workflow.md` / `step-NN-*`）。
- 长判据表、规则清单全文（该进 `references/`）。
- 模板全文（该进 `references/*-template.md`）。
- **任何 >15 行的代码块**（含 shell 片段）；门禁命令只留一行。

**行数上限 = 60 行**（`SKILL.md` ≤60 物理行，含 frontmatter 与空行）。理由：60 是「一屏可读完 + 五段必需内容放得下」的经验上界，不随 v7 区间浮动；且 60 而非 40，是因为 `bmad-squad-protocol` 作为常驻协议必须自带硬纪律摘要（阶段门命令、Token 纪律三规则、写盘边界），40 行会逼出「协议摘要 → 再跳 references」的双跳，反而增加退化风险。

### 6.1.5 标准「读取协议」措辞（单一真源，原文照贴）

> 下面这段是整套机制的**单一真源**（T2 版本，最完整）。T1 / T0 / T3 技能按本节末的三条变体替换第 1–2 条，**哨兵行与第 3–5 条一字不改**；`check_skill_layout.mjs` 只断言哨兵行存在，因此变体不影响门禁。**修改本段 = 修改契约，须过 Lead 阶段门。**

```markdown
## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 先读同目录 `workflow.md`：它是步骤表与路由表。按表中「条件」列选中属于本次任务的那一行，得到唯一一个 step 文件。
2. 按 `step-01`、`step-02` … 的编号顺序逐个读并执行；每个 step 里若指向 `references/<topic>.md`，**在该 step 内读它**，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。
```

**非 T2 技能的变体（只改第 1–2 条，其余逐字不变）**：

- **T1**（无 `workflow.md`）：第 1–2 条替换为「按 SKILL.md 末尾的 `references/` 索引，选本次任务需要的那几篇，逐篇读完再动手」。
- **T0/T3**（无 `workflow.md`、无 step）：第 1–2 条替换为「本技能无步骤序；先读完 SKILL.md 全部正文，再按正文点名的 `references/` 按需取用」。
- **哨兵行、第 3–5 条（含 `读取路径:` 证据行）在三种变体中一字不改** —— 门禁只认哨兵行，因此变体不影响断言。

**为什么这样写**：①「读完之前不许动手」是唯一的硬闸门；②跳过权**只由路由表授予**，把自由裁量权从 agent 手里收回到文件里；③第 5 条给门禁一个可断言的**证据行**，把「是否真的读了」从自觉变成可查。

### 6.1.6 文件命名与目录约定

| 形态 | 文件名规则 | 何时需要 |
|---|---|---|
| 入口 | `SKILL.md` | 恒有，≤60 行 |
| 流程 | `workflow.md` | **仅 T2**（≥2 个强制步骤或 ≥2 条路由）；单文件、≤80 行，只放「步骤表 + 路由表 + 硬纪律一句 + 产出清单」 |
| 步骤 | `step-NN-<verb>-<object>.md` | **仅 T2**；`NN` 为**两位十进制**、从 `01` 起**连续无缺号无重号**；`<verb>-<object>` 用 kebab-case（如 `step-02-plan.md`）；单步 ≤120 行 |
| 深读参考 | `references/<topic>.md` | T1/T2/T3 按需；`<topic>` kebab-case、**一主题一篇**、不得 `references/misc.md` 这类垃圾桶 |
| 模板 | `references/<name>-template.md` | 需被逐字复制的骨架。**裁决：用 `references/` 下的 `*-template.md`，不建 `templates/` 子目录**——①`check_bundled_refs.mjs` 已认 `references/*.md`，新目录要改解析器口径；②`bmad-project-context/references/template.md` 已存在且被 `verify.mjs:217-220` 硬断言，另立 `templates/` 会立刻产生两套模板位置 |
| 来源 | `SOURCE.md` | 已有惯例，保留（`authoring-for-agents` / `bmad-prd` / `bmad-research` / `bmad-retro` / `java-guidance` / `bmad-build` 在用） |

### 6.1.7 裁决：`reference/`（单数，vendored）vs `references/`（复数，自写）—— 保留语义区分，不改名

**决策**：**reference/（单数，vendored）** = vendored 快照（上游/第三方内容的原样副本，provenance 由同目录 `ATTRIBUTION.md` 或 `SOURCE.md` 记）；**references/（复数，自写）** = 自写参考（本小队原创）。这条区分**从隐性事实升级为成文契约**。

**理由**：

1. **它已经承载真实语义**：`bmad-build/reference/ATTRIBUTION.md` 把归属放在 vendored 库内；混进一个目录后归属信息只能靠每篇自述，而 vendored 快照重新生成时会覆盖自述。
2. **改名成本高、收益为零**：改名会同时打断 `ATTRIBUTION.md` 的归属路径、`SOURCE.md` 的指针、`check_bundled_refs.mjs` 的解析口径与 `verify.mjs` 对 `bmad-project-context/references/*` 的断言——纯风险无收益。
3. **`guides/` 与 `docs/` 也是 vendored 命名空间**：「vendored 用非 `references/` 的名字」本就已成惯例，`reference/` 是其中一员；**统一命名反而是破坏既有惯例**。

**迁移影响（实现时必须遵守）**：

- `bmad-build/reference/`（47）、`bmad-ux/reference/`（56）、`bmad-architecture/reference/`（4）—— **一字节不动**。
- `bmad-project-context/references/`（5）、`landing-site-guidance/references/`（9）—— 保持 `references/`，**`best-practices.md` / `template.md` 路径不变**（`verify.mjs:217-220` 继续 pass）。
- 新增的自写文件**一律进 `references/`**；`modern-web-guidance/guides/`（216）与 `f2e-spec/docs/`（25）**保持原名**，本节不触碰。
- `check_bundled_refs.mjs` 已同时接受 `reference/` 与 `references/` 前缀，**无需改解析器**；新增门禁只额外要求「自写新文件不得落进 `reference/`」（`reference/` 里只许出现 vendored 内容）。

### 6.1.8 非编号分支怎么表达

| 类型 | 我们的实例 | 结构 | 理由 |
|---|---|---|---|
| **循环型**（步骤内反复） | `bmad-build` 的 TDD 循环 | **不建分支文件**：循环写在 `step-03-implement.md` 内部（「红→绿→重构，每轮一次；循环内不重读其它 step」），`workflow.md` 步骤表该行加注 `loop: 本步内循环` | 循环不改变**步骤序**，建 `step-loop.md` 会让「第 3 步跳到哪」失去唯一答案 |
| **阶段型**（严格顺序的 N 阶段） | `bmad-upstream-sync` 四阶段 | **就用编号 step**：`step-01-fetch-upstream.md` … `step-04-classify-gap.md`，**不使用 `step-oneshot.md`** | 四阶段是顺序链，编号即顺序；`step-oneshot.md` 是「另一条**完整替代路径**」，不是「另一种阶段」 |
| **常驻协议型**（无步骤） | `bmad-squad-protocol` | **T3：不建 `workflow.md`、不建 `step-*`**；SKILL.md 只留硬纪律（阶段门命令、Token 纪律三规则、写盘边界），长表（`index.md` 格式、Roster、花名映射、交接包指针）进 `references/` | 协议每次开工/收尾都加载，拆成 step 会要求每次都读完 → 加载成本反而上升 |
| **参照型**（并列维度，无步骤） | `java-guidance` 7 维度 | **T3：不建 `workflow.md`**；7 维度各一篇 `references/<dimension>.md`，SKILL.md 只留「7 维度速览表 + 何时用 + 强制项 checklist 指针」 | 维度并列，没有「先读哪个」的唯一答案；强行编号会制造伪顺序 |

**补充（路由型）**：`bmad-research`（brief / PRFAQ 两条产出）与 `bmad-project-context`（5 模式）属**路由型**：路由表放在 `workflow.md` 里（`条件 | 读哪个 step`），**不引入 `step-oneshot.md` 这类命名**——路由条件写在表里、由 agent 读表选择，而不是由渲染器按参数分派；表就是唯一真源，多一个分支文件等于第二真源。

### 6.1.9 落地状态（B0–B6 已全部完成）

本节 6.1.1–6.1.8 定义的契约已**全量落地**，不再有「待迁移」技能：

- **23 个技能全部迁移完成**（8 playbooks + 15 capabilities），每个 `SKILL.md` 均 ≤60 物理行。档位分布：**T0 7 / T1 6 / T2 8 / T3 2**（与 `scripts/check_skill_layout.mjs` 的 `TIER` 登记一致，该表是档位的单一真源）。
- **门禁已进 CI**：`scripts/check_skill_layout.mjs`（R1–R6 + `--self-test` 红/绿 fixture）由 `scripts/verify.mjs` 的 `// 18.` 段接线，`verify.mjs` 断言其**普通运行与 `--self-test` 各自 exit 0**——所以单个 CI 入口就能拦住布局回退。
- **白名单已清空（B6）**：B1–B5 期间 R1/R4/R5 只对 `MIGRATED` 名单内技能生效，B6 直接**删除 `MIGRATED` 概念**（而非置空数组——置空会让这三条规则对全部技能静默失效）。此后**新增技能自动受 R1–R6 约束**，不需要再登记名单；未在 `TIER` 登记的技能由 R5 打一条 SKIP note 而非判红。
- 分批记录（B0 契约 → B1 门禁+样板 → B2 T0×7 → B3 T1×6 → B4 T2×7 → B5 T3×2 → B6 收口）、每批边界与回滚点见 `bmad-output/epics/epic-039.md`。

---

## 7. 里程碑

- **M0 设计**（本文）。
- **M1 v1 最小可用**：✅ 已完成。`package.json` + `cordis.patch.tmpl.yml` / `cordis.patch.yml` + 8 个预设（负责人 + 7 成员），已装进 `desktop` profile 并激活；待用户在新建会话里选预设跑通一次真实分派。
- **M2 v1 完整**：补齐 6+1 角色、skills、locale、写 `SETUP.md`（像 superagent 那样让 agent 带着用户装）。
- **M3 v2**：`dsh-squad` Host 服务 + `dsh-client-ui-squad` 面板，支持多小队与「指派给小队」。

---

## 8. 已定决策（2026-11-21）

1. **v1 形态**：配置型闭环（零 Host 代码）——已实现。
2. **Roster 范围**：6 个 method 角色 + TEA 的 Murat，共 7 名成员 + 1 名负责人。
3. **命名**：目录 `dsh-olympus`、包名 `dsh-olympus`。
4. **落地**：已在 `desktop` profile 安装，8 个预设行均 `enabled=true / active`（见 SETUP.md 的验证方式）。
5. **提示语言**：中文。
6. **待办（下一轮）**：v2 的 Host 服务 + Web 面板；以及本插件的图标/详情页展示资源（本地 bundle 可后补）。

---

## 9. 参考

- DSH Agent Teams：`@deepseek-ai/dsh-agent-team`、`dsh-tool-agent-team`、`dsh-client-ui-agent-team` 的 README。
- Agent 预设：`@deepseek-ai/dsh-agent-preset` README；出厂预设 `@deepseek-ai/dsh-web-app/presets/standard.patch.yml`。
- 子代理工具：`@deepseek-ai/dsh-tool-subagent`、`dsh-tool-subagent-control`。
- Olympus 角色/路由：本机已安装 `bmad` 技能的 `method` 模块帮助（Apollo/Prometheus/Themis/Ariadne/Athena/Hephaestus）。
- 同仓库参考实现：`dsh-superagent-prototype/`（多 agent 编排、prompts、team 分工的实际工程范式）。
- Multica Squads 概念：<https://multica.ai/docs/squads>。
