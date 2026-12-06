---
name: modern-web-guidance
description: Modern Web 前端最佳实践参照（HTML/CSS/客户端 JS）：做前端实现前先按分类到 guides/<category>/<slug>.md 查相关篇目。
---
# Modern Web Guidance（前端最佳实践参照）

本技能是一套**零依赖、纯 markdown** 的现代 Web 前端最佳实践库（源自 GoogleChrome/modern-web-guidance 的已展开干净稿）。做 **HTML / CSS / 客户端 JS** 前端任务（组件、布局、动画、交互、表单、性能、可访问性、安全前端侧等）时，**先按分类到本技能 `guides/<category>/<slug>.md` 查阅相关篇目，再动手实现**，避免用过时或被训练权重固化的旧写法。

## 何时用

- 要写 HTML / CSS / 客户端 JS 的实现，需要「当下推荐写法 + 兼容与回退」时（布局、动画、交互、表单、组件）：如父选择器式条件样式查 `guides/css/style-parent-with-has.md`、模态框查 `guides/ui-components/dialog.md`、登录表单自动填充查 `guides/forms/autofill-sign-in-form.md`。
- 要处理 Core Web Vitals（LCP/INP/CLS）、资源加载与调度、无障碍手法、前端安全（passkeys / Trusted Types / 净化）时。
- 要判断某个写法是否已过时、某个 API 现在该不该用、浏览器兼容回退怎么给时。

## 何时不用

- 要前端**代码风格 / lint / TS / React / Node / Git / 文档排版 / API 约定** → 不用本技能，去 `f2e-spec`。
- 要做落地页 / 官网的视觉与文案决策（屏级节奏、动效预算、文案语域）→ 不用本技能，去 `landing-site-guidance`。
- 要产品内 UI 的流程、状态、无障碍与 token 契约 → 不用本技能，去 `olympus-ux`。
- **不适用于后端**（SQL、ORM、API routes、服务端业务逻辑）与 **infra / 工具链**（CI/CD、Docker、Actions、部署脚本）；也不是前端工具配置（Vite、tsconfig、ESLint）的资料。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 本技能无步骤序；先读完 SKILL.md 全部正文，再按下方分类索引进 `guides/<category>/` 取用。
2. 正文点名的每一篇 `guides/<category>/<slug>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过；分类目录里有同名总览篇（如 `css/css.md`、`forms/forms.md`）时先读总览再读具体篇。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。

## 本技能产出写到哪

- 本技能不产文件；产出是**被引用的实现判据**——引了哪篇 `guides/<category>/<slug>.md`、落地时采纳了它的哪条推荐 / 回退，写进对应 story 的「实现」段。

## 完成判据

- [ ] 命中的 `guides/<category>/<slug>.md` 已列出并读完再用，且按「The Problem / The Solution / Implementation Guide / Fallbacks」对照过实现。
- [ ] 每条结论能指回具体篇目，未自造规则、未把训练权重里的旧写法当推荐。
- [ ] 涉及的兼容 / 回退要求已在实现里落地或显式记为不做。
- [ ] `node scripts/check_bundled_refs.mjs` exit 0（本 SKILL.md 点名的路径都真实存在）。

## 分类索引（`guides/<category>/`，共 213 篇）

`accessibility`(4) · `built-in-ai`(4) · `css`(18) · `forms`(19) · `html`(8) · `js`(6) · `performance`(29) · `privacy`(1) · `pwa`(2) · `security`(17) · `ui-atoms`(13) · `ui-behaviors`(40) · `ui-components`(23) · `user-experience`(3) · `visual-design`(22) · `wasm`(1) · `webmcp`(3)

主题速查：`css`=布局/动画/响应式/条件样式/`:has()`/容器查询；`forms`=自动填充/校验/选择器/滑块/OTP；`performance`=Core Web Vitals、图片与脚本加载调度、ML 推理/并行计算；`security`=passkeys/HTML 净化/Trusted Types/来源校验；`ui-behaviors`=过渡/拖拽/滚动效果/客户端路由；`ui-components`=dialog/tabs/accordion/data grid/菜单；`visual-design`=颜色/排版/暗色模式/形状/纹理；`accessibility`=错误播报/生成内容/系统文字缩放；`html`=Web Components/Shadow DOM/自定义元素；`js`=事件/时间戳/全局日历；`ui-atoms`=图标/tooltip/滚动提示/粘性头部；其余（`built-in-ai`/`privacy`/`pwa`/`user-experience`/`wasm`/`webmcp`）按目录名直读。

均为已展开的干净 markdown（无宏、无构建步骤）。
