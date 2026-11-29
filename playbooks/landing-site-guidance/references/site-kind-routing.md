# 站点类型路由 · site-kind-routing

落地页/官网的第一道设计决策：**这门生意是什么类型，决定页面用什么视觉词汇**。类型定错，section、动效、文案会整页跟着错位——先定类型，再谈设计。

**标注约定（本目录三篇通用）**

- `L0:P13` / `L0:R6` / `L0:R5` = 可转确定性检查，落 `dsh-olympus/scripts/check_prototype.mjs`（落地页规则挂 `--surface landing`，默认关）。
- `judgment-only` = 只能靠设计判断，机器检不了。
- 「上游自述」= 数据来自上游调研文案，本队未复测。
- 「默认值」= house taste 的口味默认数，项目 brief 可覆盖。
- 思想来源、上游映射与许可见本目录 `SOURCE.md`。

## 1. 先定类型，再谈设计

- 计划的第一行写明类型；页面自身也要声明类型（建议 `<html data-page-type>`，取值见 §2；meta 镜像与检查器读取方式由实现层与 L0 约定）。`judgment-only`
- 类型按「人怎么跟这门生意打交道」判：用它的软件 / 进它的世界 / 拿它的货 / 雇它的人 / 走进它的门。

## 2. 六类路由表

| 类型 | 典型 brief | 领衔视觉 | 效果许可 | 图标 | 密度与节奏 |
|---|---|---|---|---|---|
| software | App、SaaS、AI、开发者工具、金融类 App、卖自家软件的工作室 | 它自己的 UI（整宽应用窗口，见 `page-rhythm.md` 的「应用窗口展示」；上游叫法 `app-frame`） | tech 面（见 §3） | 真图标；卡片可放界面片段与示意图 | 一屏一个主张；窗口里展示真实功能 |
| gaming | 游戏、工作室发自己的游戏 | 全出血 key art；没有就用游戏名大字压同类替代照 | tech 面 | — | 名字进 h1 + 一句上线语 |
| tech | 硬件与设备（无人机、机械臂、键盘） | 硬件真照片，没有就用同类替代照 | tech 面 | 真图标 | 渲染图仅当 brief 明确要 3D |
| product | 其它实体产品/品牌（椅子、自行车、线上卖咖啡豆） | 产品照片，产品页一屏 ≥2 张 | other 面 | 真图标（工具/能力） | 产品大而完整，每屏换图 |
| service | 雇人的（诊所、律所、代理、创意工作室、手艺行） | 人、房间、作品的照片 | other 面 | 真图标标工作室用的工具 | 最多一张静态示意图；平色底 |
| place | 人来它的（咖啡馆、烘焙房、餐馆、民宿、小店、花店、健身房） | 照片主导：满页 12–20 张、紧凑 8–12 张，**默认值（house taste，brief 可覆盖）** | other 面 | 真图标 | 拜访信息块在第二屏；一屏一个主操作 |

**place 补充（本节数值均为「默认值（house taste，brief 可覆盖）」）**

- 少于 8 帧照片时改做三屏短页；hero 尽量用照片，偏远地点用所在地区的风景。
- 多样性靠换构图，不靠加效果：绝不两个 section 围同一张照片转。
- 一个「时刻」：地址或店名放到很大；列表正文 16px。

**逐类一句关键禁则**

- software：不做通用 dashboard，不用零碎面板凑数——窗口里展示「它工作时的样子」。`judgment-only`
- gaming：效果永不放在压住游戏名的位置——hero 第一眼是名，不是特效。`judgment-only`
- tech：不做只有下单表单的分屏 hero，不拿手绘 SVG 顶替产品照。`judgment-only`
- product：产品大而完整（画面主体或落地在锚定比例上），不做灰底圆角卡里的中图；每个 section 换一张不同的图，不重复同一视角；标题的承诺要拍到（家庭自行车要有儿童座椅）；色卡切换时图跟着换，每种颜色只出现一次。`judgment-only`
- service：不有效果/印刷纹理/颗粒/渐变/场景/循环；时刻只有照片主导或字型主导两种。`judgment-only`
- place：见上；一屏只留一个主操作。`judgment-only`

**边界判定**：maker 兼开门（陶艺工作室、带网店的面包房）按 place 做，网店降为页面里的货品 section；只有门里什么都不发生才算 product。`judgment-only`

## 3. tech 面 vs other 面（效果总闸）

- 效果、场景、循环、计数动效、CSS 特殊底、暗页、暗 hero——全部只归 software / gaming / tech；product / service / place 走照片、平色、字型、真图标 + hero 入场 + 时刻 + hover 层。`L0:P13`
- 非 tech 页零 WebGL 写入：声明为 product / service / place 的页面不得出现 canvas / WebGL。`L0:P13`
- tech 页动效预算见 `motion-budget.md`：一条效果语句 + 1–2 个时刻，活动 WebGL 上下文 ≤ 4。`judgment-only`

## 4. 交付自查

- [ ] 计划第一行已写类型，页面已声明 page-type
- [ ] 视觉词汇与类型表一致：other 面无效果/循环/暗页/暗 hero
- [ ] 非 tech 页无 canvas/WebGL（`L0:P13`）
- [ ] place 类数值均已标「默认值」
- [ ] 每屏用真照片/真图标/真 UI：无通用 dashboard、无 SVG 顶替产品照、无编造的客户与场景
