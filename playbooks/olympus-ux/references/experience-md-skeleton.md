# experience.md 骨架与硬 gate 清单

复制下面的骨架为 `olympus-output/experience.md`。

```markdown
# Experience · <功能>

## 主流程（分步）
按用户任务分解为有编号的步骤/屏幕，标注每步的入口、动作、系统反馈、出口。低保证度可参照
`reference/templates/wireframes/*/SKILL.md`。

## 屏幕与状态
列出每个关键界面的状态矩阵（见下方五态硬 gate），并说明转场/跳转。

## 边界与失败态
异常输入、断网、超时、权限缺失、并发/重复提交等如何呈现与恢复；错误分级（字段/表单/区块/页面/应用）。

## 无障碍与一致性
键盘可达、焦点顺序、语义结构、文案一致性；底线见下方无障碍硬 gate。

## 平台约束与降级
逐条列出本功能里**会改变设计可行性**的平台事实，每条一行：
`交互 → 触屏行为 / 键盘行为 / 无 JS 时 / prefers-reduced-motion 时 → 依据篇目（playbooks/modern-web-guidance/guides/<category>/<slug>.md）`
例：`看板换列 → 触屏不给拖拽、走「移动到…」菜单；键盘 Alt+←/→；无 JS 时表单提交；减少动效时不做落位动画 → guides/ui-behaviors/drag-and-drop.md`。
这一段的结论归 UX；**具体写法归 Hephaestus，以 modern-web-guidance 原篇为准**，不在此重复。

## 状态覆盖自查（五态硬 gate）
五态/WCAG 底线见 `reference/craft/state-coverage.md`。

## 无障碍底线自查（WCAG 2.2 AA 硬 gate）
依据 `reference/craft/accessibility-baseline.md`（实现细节以 modern-web-guidance 为准）：
- [ ] 目标 **WCAG 2.2 AA** 作为工作上限 / 合规底线
- [ ] 对比度：正文 4.5:1；大字（≥18pt 常规≈24px 或 14pt 粗≈18.5px）3:1；非文本 UI/图形 3:1；焦点指示 3:1
- [ ] 触控目标 ≥ **24×24 CSS px**（AA，SC 2.5.8；44×44 是 AAA，不是 AA）
- [ ] 焦点可见：`:focus-visible`，禁止 `outline:none` 无替代
- [ ] 表单标签：每个输入有可见 `<label>`（placeholder 不能当标签）；错误用 `aria-describedby` + `aria-invalid` + `role="alert"`
- [ ] 键盘可达、无键盘陷阱、焦点顺序合阅读顺序；语义 landmark / heading 层级；`<html lang>`

## 原型交付硬 gate（P0，不过不算交付）
- [ ] **平台约束核对**：凡是原型里出现的交互，逐条写出「触屏 / 键盘 / 无 JS / `prefers-reduced-motion`」下的行为与降级，并标注依据篇目（`playbooks/modern-web-guidance/guides/<category>/<slug>.md`）；核对不了的写「未核对 + 原因」，**不得留空**。
- [ ] **静态可跑证据**：`node scripts/check_prototype.mjs <原型目录>` 退出 0（无外链、token 收敛、图标非 emoji、区域带 `data-od-id`、基线文本非空非 lorem）。
- [ ] **运行时证据（按需）**：有 Chrome 时 `node scripts/check_prototype.mjs <原型目录> --browser` 退出 0，且截图落在 `--out` 目录、console 无 error；无 Chrome 时输出 `SKIP` 并在交付说明里**原样写「SKIPPED（Chrome 缺失）」**——「没跑」与「跑了通过」不得混为一谈。**本项由 Lead/dev/tea 代跑（ux 无 shell）**：该脚本固定带 headless + 独立临时 `--user-data-dir` + `--use-mock-keychain`，不触碰系统钥匙串；不要用 macOS `open` 命令裸起真实 Chrome（见 `SETUP.md` 的「macOS 钥匙串弹窗」节）。
```

## 三组硬 gate 的判据出处

| 硬 gate | 判据出处（只索引，不复制正文） |
|---|---|
| 五态覆盖（default / loading / empty / error / edge） | `reference/craft/state-coverage.md` |
| 无障碍底线（WCAG 2.2 AA） | `reference/craft/accessibility-baseline.md` |
| 原型交付（静态 + 运行时证据） | `scripts/check_prototype.mjs`（`--self-test` 可自证） |
