---
name: java-guidance
description: Java 后端编码规范参照（《Java 开发手册》黄山版零逐字蒸馏）：命名/OOP/集合/并发/异常日志/安全/MySQL/工程结构/设计规约七维 checklist 化自写要点。做后端 Java 任务、写代码或评审时按维度查要点与强制项清单。
---
# Java 编码规范参照（黄山版·零逐字蒸馏）

> 定位：后端 Java 任务的**规范 checklist 参照**。下列全部是**自写要点**（非原书原文、非原编号表）；来源、版次与版权见同目录 `SOURCE.md`。

## 何时用
- 写 / 改 / 评审 **Java 后端代码**（服务端、Web、DAO、二方库、中间件等）时，按下方 7 维度查对应要点。
- 交付前再过一遍 `## 强制项 checklist` 指向的各篇清单，逐条勾选。

## 何时不用
- 本 playbook 回答「**代码怎么写才合规**」——即**编码规范**；「**该不该用某个设计模式、为何用**」归 `dsh-olympus/playbooks/olympus-build/reference/`（java-design-patterns 精选），那是**设计模式**库，与编码规范**不同层**，二者互补、互不替代。
- 条文本身语言无关；示例以 Java 为准，换 Kotlin/Go 时只换写法。

## 读取协议

本文件只是入口与索引。**读完下面的文件之前，不许动手做任何实质工作。**

1. 本技能无步骤序；先读完 SKILL.md 全部正文，再按正文点名的 `references/` 按需取用。
2. 正文点名的每一篇 `references/<topic>.md`，在需要它的那一刻完整读完再用，不要提前读、也不要跳过。
3. 只有当 `workflow.md` 的路由表明确允许时才能跳过 step；不允许「凭经验判断这步可省」。路由表没有覆盖的情形 → 停下来问 Lead，不要自选路径。
4. 读满本次路径上的**全部** step 与它们点名的 references 后，再开始产出。
5. 收尾时在交付物里写一行证据：`读取路径: workflow.md → step-01,step-02,… (+ references/…)`。缺这一行视为未按协议执行。本技能正文点名这 7 篇：`references/coding-conventions.md`、`references/exception-and-logging.md`、`references/unit-testing.md`、`references/security.md`、`references/mysql.md`、`references/project-structure.md`、`references/design-conventions.md`。

## 7 维度速览
| # | 维度 | 二级子目录 | 细则 |
|---|---|---|---|
| ① | 编程规约 | 命名风格 · 常量定义 · 代码格式 · OOP · 日期时间 · 集合 · 并发 · 控制语句 · 注释 · 前后端 · 其他 | `references/coding-conventions.md` |
| ② | 异常日志 | 错误码 · 异常处理 · 日志规约 | `references/exception-and-logging.md` |
| ③ | 单元测试 | 单节 | `references/unit-testing.md` |
| ④ | 安全规约 | 单节 | `references/security.md` |
| ⑤ | MySQL | 建表 · 索引 · SQL 语句 · ORM 映射 | `references/mysql.md` |
| ⑥ | 工程结构 | 应用分层 · 二方库依赖 · 服务器 | `references/project-structure.md` |
| ⑦ | 设计规约 | 单节 | `references/design-conventions.md` |


## 强制项 checklist
- 逐条勾选清单按维度分散在各篇末尾的「强制项 checklist（本维度）」节，本文件不复述全文；**打开哪一篇，就勾哪一篇的清单**。
- 交付前至少过一遍本次改动涉及的维度；跨维度高频项（命名/格式、异常日志、安全、MySQL、工程结构）一次过完再报完成。

## 本技能产出写到哪
- 本技能不产出文档，它是参照：结论写进被改票的「验证」段（本 epic 目录 `olympus-output/epics/epic-<slug>/stories/story-<slug>.md`，或 legacy `olympus-output/stories/`），并注明引用了哪几篇 `references/`。
## 完成判据
- [ ] 本次改动涉及的每个维度都读过对应 `references/<topic>.md` 正文，不是只看速览表。
- [ ] 各篇末尾的「强制项 checklist（本维度）」已逐条勾选，未过项写明理由。
- [ ] 交付物（票的「验证」段或回报）写了 `读取路径: …` 一行证据，点名实际读过的 `references/`。
## references/ 索引
| 篇目 | 一句话说明 |
|---|---|
| `references/coding-conventions.md` | 一、编程规约：命名风格 / 常量定义 / 代码格式 / OOP / 日期时间 / 集合 / 并发 / 控制语句 / 注释 / 前后端 / 其他 + 本维度强制项清单。 |
| `references/exception-and-logging.md` | 二、异常日志：错误码（5 位定长）/ 异常处理（不吞、不用于流程控制）/ 日志规约（SLF4J 门面、`{}` 占位、脱敏）+ 本维度强制项清单。 |
| `references/unit-testing.md` | 三、单元测试：AIR 原则、独立可重复、粒度与落位 `src/test/java`、覆盖率目标、测试数据自备 + 本维度强制项清单。 |
| `references/security.md` | 四、安全规约：越权校验、脱敏、SQL 绑定、入参校验、XSS/CSRF、重定向白名单、防重放、上传校验、密码加密 + 本维度强制项清单。 |
| `references/mysql.md` | 五、MySQL：建表（`is_xxx`/必备三列/逻辑删除）、索引（唯一索引/前缀/组合）、SQL 语句、ORM 映射（`#{}`/禁 `select *`）+ 本维度强制项清单。 |
| `references/project-structure.md` | 六、工程结构：应用分层（含异常分层与领域模型）、二方库依赖（GAV/禁 SNAPSHOT）、服务器（超时/线程池隔离/JVM）+ 本维度强制项清单。 |
| `references/design-conventions.md` | 七、设计规约：设计文档沉淀、图表选型（状态/时序/类/活动图）、降级熔断、SOLID 与组合优先、变化点隔离 + 本维度强制项清单。 |
