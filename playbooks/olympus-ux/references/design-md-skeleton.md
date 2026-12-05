# design.md 骨架与 token 契约

复制下面的骨架为 `olympus-output/design.md`。锚点为中文，可加英文对照；数值 / 品牌决策来自本项目，勿照搬样例品牌值。

```markdown
# Design · <功能>

## 1. 视觉主题与氛围 Visual Theme & Atmosphere
一句话定基调（3–5 个形容词）+ 参照感。例：温暖、从容、杂志感；克制 chrome、留白优先。

## 2. 配色与角色 Color Palette & Roles
按**用途**命名 token（非色相），列出每色角色与用量：
- Background / Foreground / Accent(primary) / Accent(secondary) / Muted / Surface / Success / Warn / Danger
- 规则：accent 每屏 ≤2 次可见；不用纯黑纯白作背景。

## 3. 排版规则 Typography Rules
- Display / Body / Mono 字体栈（含 system fallback）
- 字号阶（px）：≤6–8 档，给全尺度
- 行高：body 与 display 分别给值；**CJK 标题行高 ≥1.3–1.4、CJK 正文 1.7–1.8，CJK 不加负字距**（详见 reference/craft/typography.md）
- 字距：ALL CAPS ≥0.06em；display（Latin）−0.01~−0.03em
- 行宽：正文 50–75 字符（≈65ch）

## 4. 组件样式 Component Stylings
按钮 / 卡片 / 输入 / 链接 等：半径、内距、填充/描边、focus 态。每类给可复用的具体值。

## 5. 布局原则 Layout Principles
栅格（列数/最大宽/间距）、section 垂直节奏（桌面/平板/手机三档）、内容对齐（顶对齐，不垂直居中）。

## 6. 层次与阴影 Depth & Elevation
只列必要层（如 Flat 0 / Raised 1），给 offset/blur/透明度；明说禁 neumorphism / glassmorphism。

## 7. 该做 / 不该做 Do's and Don'ts
✅ 3–4 条可执行正向；❌ 3–4 条明确禁止（与反 AI 味清单呼应）。

## 8. 响应式 Responsive Behavior
断点（如 Desktop ≥1024 / Tablet 640–1023 / Phone <640）+ 每档栅格、间距、hero 高度变化。

## 9. 给实现 agent 的提示 Agent Prompt Guide
3–6 条生成纪律（先排版与留白、accent 配额、颜色 token 不可臆造、section 数量上限等），供 Hephaestus 实现时遵循。

## 状态覆盖自查（五态硬 gate）
五态/WCAG 底线见 `reference/craft/state-coverage.md`。

## 反 AI 味质量门（硬 gate —— P0 必过）
依据 `reference/craft/anti-ai-slop.md` 逐项核对：
- [ ] 普适·不编造评价 / 引语 / 客户 / 案例——无真实来源即不写（任何 surface；落地页专属规则见 `playbooks/landing-site-guidance`）
- [ ] 普适·无模板残留（`[Company Name]` / `[NEED]` / `{{…}}`）
- [ ] 普适·修复轮次上限默认 3 轮，超限带未修项 + 豁免理由收尾（判据见其 `references/finish-gate.md`）
P0 七宗罪（必须修）：
- [ ] 不用 Tailwind 默认 indigo 作 accent（`#6366f1/#4f46e5/#4338ca/#3730a3/#8b5cf6/#7c3aed/#a855f7`），用 `--accent`
- [ ] hero 不用两段式「信任」渐变（紫→蓝 / 蓝→青 / indigo→粉）
- [ ] 不用 emoji 当功能图标（✨🚀🎯⚡🔥💡…），用 1.6–1.8px 描边单线 SVG + `currentColor`
- [ ] display 标题若种了 serif 就用 `--font-display`，不硬编码 Inter/Roboto/system-ui
- [ ] 不做「圆角卡片 + 左侧彩色描边」的 AI dashboard 瓷砖
- [ ] 不编造指标（10× faster / 99.9% uptime / 3×），用真实来源或标注占位
- [ ] 不用填充文案（lorem ipsum / feature one-two-three / sample content）
P1（应修）：
- [ ] 不套「Hero→Features→Pricing→FAQ→CTA」无变化模板，至少一个非常规 section
- [ ] 不用外部占位图 CDN（unsplash / placehold / picsum…）
- [ ] `:root` 外原始 hex ≤ ~12 个；`var(--accent)` 每屏 ≤2 次可见
P2（可修）：
- [ ] section 带 `data-od-id`；无装饰性 blob/wave；避免无视觉张力的对称布局
```

## token 契约字段（A1/A2/B-slot 四层模型）

结构契约见 `reference/design-systems/_schema/AGENTS.md`；样例见 `reference/design-systems/samples/DESIGN.sample.md`、`reference/design-systems/samples/default-DESIGN.md`。design.md 第 2/3/5 段的颜色 / 排版 / 布局要落成工程可消费的 token，并标归属：

| 层 | 谁决定 | 省略时 | 例 |
|---|---|---|---|
| **A1-identity** | 品牌 | 失败（缺即错） | `--bg --fg --accent --font-display` |
| **A1-structure** | 品牌 | 失败 | 字号阶、`--container-max`、`--section-y-*` |
| **A2** | 品牌（带 fallback） | 当前契约仍要求显式声明 | `--motion-fast --success --space-4 --font-mono` |
| **B-slot** | 品牌或 schema 建议 alias | 失败（须声明，可 alias） | `--fg-2 → var(--fg)`、`--surface-warm → var(--surface)` |

- **C-extension**：品牌私有、不属共享 schema 的 token（记入 `BRAND_EXTENSIONS`）。
- **何时不该新增 token**：① 组件内部值（直接 inline）② 一次性值（如某 hero 裁剪比）③ 投机性（「也许要 --motion-slow」，真用到再加）④ 已可表达（`color-mix(...)` 能算的 tint 先 inline，≥2 组件同值同 alpha 再提升）。
- 命名按用途不按色相（`--accent` 而非 `--blue-500`）。
