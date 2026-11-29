---
name: java-guidance
description: Java 后端编码规范参照（《Java 开发手册》黄山版零逐字蒸馏）：命名/OOP/集合/并发/异常日志/安全/MySQL/工程结构/设计规约七维 checklist 化自写要点。做后端 Java 任务、写代码或评审时按维度查要点与强制项清单。
---
# Java 编码规范参照（黄山版·零逐字蒸馏）

> 定位：后端 Java 任务的**规范 checklist 参照**。下列全部是**自写要点**（非原书原文、非原编号表）；来源、版次与版权见同目录 `SOURCE.md`。

## 何时用
- 写 / 改 / 评审 **Java 后端代码**（服务端、Web、DAO、二方库、中间件等）时，按下方 7 维度查对应要点。
- 交付前再过一遍末尾「**强制项 checklist**」，逐条勾选。

## 与其它参照的边界
- 本 playbook 回答「**代码怎么写才合规**」——即**编码规范**。
- 「**该不该用某个设计模式、为何用**」归 `dsh-olympus/playbooks/bmad-build/reference/`（java-design-patterns 精选）。那是**设计模式**库，与编码规范**不同层**，二者互补、互不替代。
- 条文本身语言无关；示例以 Java 为准，换 Kotlin/Go 时只换写法。

## 7 维度速览
| # | 维度 | 二级子目录 |
|---|---|---|
| ① | 编程规约 | 命名风格 · 常量定义 · 代码格式 · OOP · 日期时间 · 集合 · 并发 · 控制语句 · 注释 · 前后端 · 其他 |
| ② | 异常日志 | 错误码 · 异常处理 · 日志规约 |
| ③ | 单元测试 | 单节 |
| ④ | 安全规约 | 单节 |
| ⑤ | MySQL | 建表 · 索引 · SQL 语句 · ORM 映射 |
| ⑥ | 工程结构 | 应用分层 · 二方库依赖 · 服务器 |
| ⑦ | 设计规约 | 单节 |

---

## 一、编程规约

### 命名风格
- 类名用 UpperCamelCase；方法、参数、成员变量、局部变量用 lowerCamelCase；常量全大写、单词间下划线分隔且语义完整。
- 命名只由字母数字组成，不以 `_` 或 `$` 起止；父子类成员、同方法不同代码块的局部变量不重名。
- 抽象类以 `Abstract`/`Base` 起头；异常类以 `Exception` 结尾；测试类以被测类名开头、`Test` 结尾；Service/DAO 实现类以 `Impl` 结尾。
- 包名全小写、单数、点分单词；数组的中括号紧跟类型（`int[] a`）。
- POJO 布尔属性不加 `is` 前缀（避免序列化框架反解析歧义）；数据库布尔列用 `is_xxx`，靠映射对齐。
- 缩写求完整可读，不自造怪缩写；接口方法修饰符冗余可省，接口常量尽量少。

### 常量定义
- 代码中不直接出现未定义的魔法值，统一抽为常量。
- `long/Long` 字面量后缀用大写 `L`；浮点后缀用大写 `D/F`。
- 常量按功能分门别类维护（缓存、系统配置各归一类），不堆进巨型常量类；取值固定的有限集合用枚举。

### 代码格式
- 4 空格缩进，禁用 Tab；单行控制在 120 字符内；文件用 UTF-8 + Unix 换行。
- 非空代码块左大括号不换行、内部换行、右大括号前换行；空块直接写 `{}`。
- `if/for/while/switch/do` 与括号间留空格；二目/三目运算符两侧留空格；左括号后、右括号前不留空格。

### OOP 规约
- 覆写方法一律加 `@Override`；静态成员用类名访问，不借对象引用。
- 整型包装类值比较用 `equals`；`equals` 由确定非空的一方调用（常量在前），或用 `Objects.equals`。
- 金额以最小货币单位、整型存储；浮点等值比较不用 `==`/`equals`，改用误差范围或 `BigDecimal`。
- `BigDecimal` 等值比较用 `compareTo`；不用 `new BigDecimal(double)`，改 `String` 构造或 `valueOf`。
- POJO 属性、RPC 出入参用包装类型（容忍 null 表达缺省/失败）；局部变量用基本类型。
- DO 属性类型与库表字段匹配（如 bigint ↔ Long）；对外/二方接口不改方法签名，过时接口加 `@Deprecated` 并说明替代。

### 日期时间
- 格式串年份用小写 `y`；分清月 `M`/分 `m`、24 时制 `H`/12 时制 `h`。
- 取当前毫秒用 `System.currentTimeMillis()`；优先 JDK8 时间 API（`Instant`/`LocalDateTime`/`DateTimeFormatter`）。
- 避免使用 `java.sql.Date/Time/Timestamp`；不写死「一年 365 天」，用 API 取当年天数；月份用枚举而非裸数字。

### 集合处理
- 覆写 `equals` 必须同时覆写 `hashCode`；自定义对象作 `Set` 元素或 `Map` 键必须两者都覆写。
- 判空用 `isEmpty()` 而非 `size()==0`；`Collections` 返回的不可变集合、`keySet/values/entrySet` 视图不做增删。
- `Collectors.toMap` 必须传合并函数（处理重复 key），并留意 value 为 null 触发 NPE。
- `subList` 结果是视图，不强转为 ArrayList，且不在原集合增删后继续用子列表。
- 集合转数组用 `toArray(new T[0])`；`addAll` 前判空入参。

### 并发处理
- 单例及其方法保证线程安全；线程/线程池显式起有意义的线程名，便于排障回溯。
- 线程资源统一走线程池，不用 `Executors` 直接建，改用 `ThreadPoolExecutor` 明确队列与拒绝策略，规避无界队列 OOM。
- `SimpleDateFormat` 非线程安全，不设为裸 static（必须时加锁或用 ThreadLocal/DateTimeFormatter）。
- 自定义 `ThreadLocal` 用后必须 `remove()`（尤其线程池复用场景），放 `try-finally`。
- 加锁尽量缩小范围、多资源加锁保持顺序一致防死锁；`lock()` 置于 `try` 之外、`finally` 内解锁。

### 控制语句
- `switch` 每 case 以 break/return/continue 终止或用注释说明贯穿；含 `default`；外部 String 入参先判 null。
- `if/else/for/while/do` 一律带大括号，单行也带。
- 三目运算注意类型对齐的自动拆箱 NPE；高并发退出条件用区间判断而非「等于」。

### 注释规约
- 类、类属性、类方法用 Javadoc（`/** */`）；抽象方法与接口方法必须 Javadoc 说明职责、参数、返回、异常。
- 类注释含创建者与创建日期；枚举字段逐个注释用途；方法内单行注释用 `//` 另起一行。
- 代码改动同步更新注释；清理无用代码，而非注释掉不断堆积。

### 前后端规约
- API 明确协议、域名、路径、方法、请求内容、状态码、响应体；列表接口为空时返回空数组/空集合，不返回 null。
- JSON key 用 lowerCamelCase；超大整数（如超 16 位的订单号）以 String 返回，避免精度丢失。
- 时间格式统一 `yyyy-MM-dd HH:mm:ss`（GMT）；服务端优先返回 JSON；URL 传参 ≤2048 字节、body 控制长度。

### 其他
- 正则预编译复用提速；留意恶意构造串引发的 ReDoS 风险。
- 数据结构初始化指定容量；及时清理不再使用的代码段与配置。

---

## 二、异常日志

### 错误码
- 错误码可快速溯源、便于比对与统一认知；字符串定长 5 位＝来源标识＋4 位编号。
- 错误码不含版本号/错误等级；正常但必须回填时用全零占位；不直接把它当用户提示，业务细节交 error_message 承载。

### 异常处理
- 可用前置检查规避的运行时异常（NPE、越界）不靠 catch 兜；异常不用于流程/条件控制。
- catch 区分异常类型分别处理；捕获后要么处理、要么上抛，不吞异常；事务场景 catch 后需手动回滚。
- `finally` 关闭资源（JDK7+ 用 try-with-resources），`finally` 内不 return；捕获类型与抛出匹配或是其父类。
- 调用 RPC/二方包/反射类方法时用 `Throwable` 拦截；区分 checked/unchecked，抛有业务语义的自定义异常（如 DAOException/ServiceException）。
- 对外 HTTP/OpenAPI 用错误码，内部推荐抛异常，跨应用 RPC 优先 Result 封装（含 isSuccess/错误码/简短信息）。

### 日志规约
- 通过门面 API（SLF4J）打日志，不直接依赖 Log4j/Logback 实现 API。
- 生产禁用 `System.out/System.err` 与 `e.printStackTrace()`；拼接用占位符 `{}` 而非字符串相加。
- trace/debug 输出前用 `isXxxEnabled()` 开关判断，避免无谓参数求值；配置 additivity=false 防重复打印。
- 异常日志同时给「案发现场（入参/上下文）」与「异常堆栈」；不直接把对象 JSON 化打印（getter 抛异常会拖垮流程）。
- 生产不打 debug、info 有选择；用户输入错误用 warn 而非 error；敏感信息脱敏；关键运行/安全日志按要求留存与备份。

---

## 三、单元测试
- 遵守 AIR：自动化、独立、可重复；全自动非交互、用断言而非 `System.out` 人肉核对。
- 用例互不调用、无执行顺序依赖；不依赖网络/中间件等外部环境（用注入/Mock 隔离被测依赖）。
- 粒度至多类级、一般方法级；写在 `src/test/java`，不混入业务目录；核心业务/核心模块增量必须通过。
- 目标：语句覆盖率约 70%，核心模块的语句与分支覆盖争取 100%。
- 数据相关测试自备数据（程序插入/导入）、可自动回滚或带明确前后缀标识，避免脏数据。

---

## 四、安全规约
- 用户个人页面/功能必须做权限校验（防水平越权查看或修改他人数据）。
- 敏感数据展示脱敏（如手机号隐去中段）。
- SQL 参数用绑定/字段限定，杜绝字符串拼接（防注入）；所有请求入参做有效性校验（长度、范围、格式）。
- 输出到 HTML 的用户数据须过滤/转义（防 XSS）；表单与 AJAX 提交做 CSRF 校验。
- 外部重定向目标走白名单；短信/邮件/支付等平台能力做防重放（频控、验证码）；上传校验文件大小与类型；配置密码加密存储。

---

## 五、MySQL 数据库

### 建表规约
- 表名、字段名用小写字母数字，不以数字开头、不用复数；避开保留字。
- 是否语义列用 `is_xxx` + `unsigned tinyint`；非负列用 unsigned；小数用 `decimal` 不用 float/double。
- 表必备 `id`（bigint unsigned 主键，单表自增）、`create_time`、`update_time`；用逻辑删除而非物理删除。
- 变长用 varchar（长度按需），超长文本独立成表用主键关联；等长短串用 char。

### 索引规约
- 业务唯一字段（含组合）建唯一索引；join 字段类型一致且被关联列有索引；超三表禁 join。
- varchar 建索引指定前缀长度（按区分度定）；页面搜索不做左模糊/全模糊（改走搜索引擎）。
- 组合索引区分度高的列靠左、等值条件列前置；留意 order by 利用索引有序性、覆盖索引避免回表。

### SQL 语句
- 统计行数用 `count(*)`；`count(distinct)` 注意全 NULL 返回 0；`sum` 用 `IFNULL` 防 NPE。
- 判 NULL 用 `ISNULL()`；分页 count 为 0 直接返回；多表操作列名前加表别名限定。
- 不使用外键与级联、不用存储过程，关联概念在应用层解决；数据订正先 select 确认再改。

### ORM 映射
- 查询不写 `select *`，字段显式列明；POJO 布尔属性无 `is` 前缀、库列有 `is_` 前缀，靠 resultMap 映射。
- 参数占位用 `#{}` 不用 `${}`（防注入）；每表配对应 resultMap，不拿 HashMap/Hashtable 直接接结果集。
- 更新记录同时更新 `update_time`；不做大而全的整对象更新，只更新有变动字段；慎用 `@Transactional`（评估 QPS 与回滚面）。

---

## 六、工程结构

### 应用分层
- 推荐分层：开放 API / 终端显示 / Web / Service / Manager / DAO / 第三方服务 / 外部数据接口，默认上层依赖下层。
- 分层异常处理：DAO 抛 DAOException 不打印；Service 记录含上下文日志；Web 层不再上抛、转向友好错误页；开放接口转错误码。
- 领域模型分层：DO ↔ 库表、DTO 传输、BO 业务、Query 查询入参（超 2 参数不塞 Map）、VO 展示。

### 二方库依赖
- GAV 规范：GroupId `com.{公司/BU}.业务线[.子业务线]` ≤4 级；ArtifactId「产品线-模块」；版本「主.次.修订」，从 1.0.0 起。
- 线上不依赖 SNAPSHOT（安全包除外）；依赖同一库群用统一版本变量；子项目不出现同 GA 不同 Version。
- 二方库接口返回值不用枚举（或含枚举的 POJO）；尽量移除不必要的 API/依赖，只依赖日志门面。

### 服务器
- 远程调用必须设超时；客户端可设方法级/接口级超时。
- 高并发下调小 TCP time_wait、调大最大文件句柄数；JVM 设 `-XX:+HeapDumpOnOutOfMemoryError`、Xms 与 Xmx 一致。
- 慢服务用独立线程池隔离；内部重定向用 forward，外部重定向经统一 URL 代理生成（保证 HTTPS 一致性）。

---

## 七、设计规约
- 存储方案与底层数据结构设计经评审并沉淀文档；需求阶段多角色/多用例用用例图表达。
- 状态超 3 个用状态图并标明转换条件；调用链超 3 个对象用时序图；模型类超 5 且依赖复杂用类图；多对象复杂流程用活动图。
- 识别弱依赖并设计降级/熔断预案，保核心链路可用。
- 设计遵循单一职责、开闭、里氏替换、依赖倒置；优先组合/聚合而非继承；共性抽取（DRY）。
- 可扩展性本质是找到并隔离变化点；设计需显式界定系统边界、模块关系、演化原则与非功能需求。
- 评估异常流程与业务边界；代码不等于完整文档，关键设计需文档沉淀归档。

---

## 强制项 checklist（【强制】类高频要点 · 交付前逐条勾选）

### 命名 / 常量 / 格式
- [ ] 类 UpperCamelCase、方法/变量 lowerCamelCase、常量全大写
- [ ] 命名不含中文/拼音混拼，不以 `_`/`$` 起止
- [ ] POJO 布尔属性不加 `is` 前缀
- [ ] 无魔法值，long 用大写 `L`、浮点用 `D/F`
- [ ] 4 空格缩进、无 Tab、单行 ≤120

### OOP / 日期 / 集合 / 并发 / 控制 / 注释 / 前后端
- [ ] 覆写方法加 `@Override`
- [ ] 包装类比较用 `equals`；金额用最小单位整型
- [ ] `BigDecimal` 用 `compareTo`，不用 `new BigDecimal(double)`
- [ ] POJO / RPC 用包装类型
- [ ] 日期年份用小写 `y`，不用 `java.sql.Date/Time/Timestamp`
- [ ] 覆写 equals 必覆写 hashCode
- [ ] 集合判空用 `isEmpty()`
- [ ] `toMap` 传合并函数
- [ ] 线程池用 `ThreadPoolExecutor`，不起裸线程
- [ ] `ThreadLocal` 用后 `remove()`
- [ ] `switch` 每 case 终止 + default；`if/else/for/while` 带大括号
- [ ] 类/方法用 Javadoc，抽象方法必须 Javadoc
- [ ] API 明确协议/方法/状态码；JSON key lowerCamelCase；大整数用 String

### 异常日志
- [ ] 不靠 catch 处理 NPE/越界；异常不用于流程控制
- [ ] 不吞异常；`finally` 不 return
- [ ] 对外错误码 5 位、不含版本/等级、不当用户提示
- [ ] 日志走 SLF4J 门面；生产禁用 `System.out`/`printStackTrace`
- [ ] 日志用 `{}` 占位、敏感信息脱敏

### 单元测试 / 安全
- [ ] 单测符合 AIR、用 assert、放 `src/test/java`
- [ ] 用户功能做权限校验
- [ ] 敏感数据脱敏展示
- [ ] SQL 参数绑定防注入；入参有效性校验
- [ ] HTML 输出转义；表单/AJAX 做 CSRF
- [ ] 外链重定向白名单；上传校验大小/类型；配置密码加密

### MySQL / 工程结构 / 设计
- [ ] 布尔列 `is_xxx` unsigned tinyint；小数用 decimal
- [ ] 表必备 id/create_time/update_time；逻辑删除
- [ ] 唯一字段建唯一索引；超三表禁 join；不做左/全模糊
- [ ] `count(*)`、`ISNULL()`，不用外键/存储过程
- [ ] `#{}` 不用 `${}`；禁 `select *`；更新带 update_time
- [ ] 远程调用设超时；线上不依赖 SNAPSHOT
- [ ] 存储/数据结构设计评审并沉淀；状态>3 用状态图、链路>3 用时序图
