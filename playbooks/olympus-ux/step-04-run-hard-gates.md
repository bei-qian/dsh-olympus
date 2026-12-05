# step-04 · 跑硬 gate 并收尾

**本步产出**：`olympus-output/design.md` 与 `olympus-output/experience.md`（initiative 级；epic 级落 `olympus-output/epics/epic-<slug>/` 按需）（硬 gate 全绿后的终稿）。

## 1. 三组硬 gate 逐条过

| 硬 gate | 落在哪个文件 | 判据出处 |
|---|---|---|
| 状态覆盖（五态） | `olympus-output/design.md` + `olympus-output/experience.md` | `reference/craft/state-coverage.md` |
| 无障碍底线（WCAG 2.2 AA） | `olympus-output/experience.md` | `reference/craft/accessibility-baseline.md` |
| 反 AI 味质量门（P0 / P1 / P2） | `olympus-output/design.md` | `reference/craft/anti-ai-slop.md` |

反 AI 味质量门的修复轮次上限默认 3 轮；超限带未修项 + 豁免理由收尾（判据见 `playbooks/landing-site-guidance/references/finish-gate.md`）。**未勾项必须写理由，不留空。**

## 2. 原型交付硬 gate（只在本次要交付 UI 原型时跑）

清单在 `references/experience-md-skeleton.md` 的「原型交付硬 gate」节。要点：

- 平台约束核对：原型里出现的每个交互都写出「触屏 / 键盘 / 无 JS / `prefers-reduced-motion`」下的行为与降级，并标依据篇目；核对不了写「未核对 + 原因」。
- 静态证据：`node scripts/check_prototype.mjs <原型目录>` 退出 0。
- 运行时证据（按需）：`node scripts/check_prototype.mjs <原型目录> --browser` 退出 0；无 Chrome 时输出 `SKIP`，并在交付说明里**原样写「SKIPPED（Chrome 缺失）」**——「没跑」与「跑了通过」不得混为一谈。
- **本项由 Lead / dev / tea 代跑**（ux 无 shell）。该脚本固定带 headless + 独立临时 `--user-data-dir` + `--use-mock-keychain`，不触碰系统钥匙串；不得用 macOS `open` 命令裸起真实 Chrome。

一次性逻辑原型**不交付**，不走本 gate（见 `step-03-write-experience-md.md` 第 3 节）。

## 3. 收尾

- 产出固定写 initiative 级 `olympus-output/design.md` 与 `olympus-output/experience.md`，epic 级落对应 epic 目录 `olympus-output/epics/epic-<slug>/`（按需）（见 `olympus-squad-protocol`）。
- 按 `olympus-squad-protocol` 阶段门跑校验器（退出码 0 才过）：`node scripts/squad_validate.mjs`。
- 在两份文件末尾写一行读取路径证据：`读取路径: workflow.md → step-01,step-02,step-03,step-04`（按实际读到的 step 写；只跑了部分 step 就照实写）。
- 报告 Lead：产出了什么、硬 gate 结果、哪些项豁免及理由、剩余风险。
