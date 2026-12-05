# 一、编程规约

> 本文件是 `java-guidance` 的**编程规约**维度细则（自写要点，非原书原文、非原编号表）。来源、版次与版权见同目录 `../SOURCE.md`。

## 命名风格
- 类名用 UpperCamelCase；方法、参数、成员变量、局部变量用 lowerCamelCase；常量全大写、单词间下划线分隔且语义完整。
- 命名只由字母数字组成，不以 `_` 或 `$` 起止；父子类成员、同方法不同代码块的局部变量不重名。
- 抽象类以 `Abstract`/`Base` 起头；异常类以 `Exception` 结尾；测试类以被测类名开头、`Test` 结尾；Service/DAO 实现类以 `Impl` 结尾。
- 包名全小写、单数、点分单词；数组的中括号紧跟类型（`int[] a`）。
- POJO 布尔属性不加 `is` 前缀（避免序列化框架反解析歧义）；数据库布尔列用 `is_xxx`，靠映射对齐。
- 缩写求完整可读，不自造怪缩写；接口方法修饰符冗余可省，接口常量尽量少。

## 常量定义
- 代码中不直接出现未定义的魔法值，统一抽为常量。
- `long/Long` 字面量后缀用大写 `L`；浮点后缀用大写 `D/F`。
- 常量按功能分门别类维护（缓存、系统配置各归一类），不堆进巨型常量类；取值固定的有限集合用枚举。

## 代码格式
- 4 空格缩进，禁用 Tab；单行控制在 120 字符内；文件用 UTF-8 + Unix 换行。
- 非空代码块左大括号不换行、内部换行、右大括号前换行；空块直接写 `{}`。
- `if/for/while/switch/do` 与括号间留空格；二目/三目运算符两侧留空格；左括号后、右括号前不留空格。

## OOP 规约
- 覆写方法一律加 `@Override`；静态成员用类名访问，不借对象引用。
- 整型包装类值比较用 `equals`；`equals` 由确定非空的一方调用（常量在前），或用 `Objects.equals`。
- 金额以最小货币单位、整型存储；浮点等值比较不用 `==`/`equals`，改用误差范围或 `BigDecimal`。
- `BigDecimal` 等值比较用 `compareTo`；不用 `new BigDecimal(double)`，改 `String` 构造或 `valueOf`。
- POJO 属性、RPC 出入参用包装类型（容忍 null 表达缺省/失败）；局部变量用基本类型。
- DO 属性类型与库表字段匹配（如 bigint ↔ Long）；对外/二方接口不改方法签名，过时接口加 `@Deprecated` 并说明替代。

## 日期时间
- 格式串年份用小写 `y`；分清月 `M`/分 `m`、24 时制 `H`/12 时制 `h`。
- 取当前毫秒用 `System.currentTimeMillis()`；优先 JDK8 时间 API（`Instant`/`LocalDateTime`/`DateTimeFormatter`）。
- 避免使用 `java.sql.Date/Time/Timestamp`；不写死「一年 365 天」，用 API 取当年天数；月份用枚举而非裸数字。

## 集合处理
- 覆写 `equals` 必须同时覆写 `hashCode`；自定义对象作 `Set` 元素或 `Map` 键必须两者都覆写。
- 判空用 `isEmpty()` 而非 `size()==0`；`Collections` 返回的不可变集合、`keySet/values/entrySet` 视图不做增删。
- `Collectors.toMap` 必须传合并函数（处理重复 key），并留意 value 为 null 触发 NPE。
- `subList` 结果是视图，不强转为 ArrayList，且不在原集合增删后继续用子列表。
- 集合转数组用 `toArray(new T[0])`；`addAll` 前判空入参。

## 并发处理
- 单例及其方法保证线程安全；线程/线程池显式起有意义的线程名，便于排障回溯。
- 线程资源统一走线程池，不用 `Executors` 直接建，改用 `ThreadPoolExecutor` 明确队列与拒绝策略，规避无界队列 OOM。
- `SimpleDateFormat` 非线程安全，不设为裸 static（必须时加锁或用 ThreadLocal/DateTimeFormatter）。
- 自定义 `ThreadLocal` 用后必须 `remove()`（尤其线程池复用场景），放 `try-finally`。
- 加锁尽量缩小范围、多资源加锁保持顺序一致防死锁；`lock()` 置于 `try` 之外、`finally` 内解锁。

## 控制语句
- `switch` 每 case 以 break/return/continue 终止或用注释说明贯穿；含 `default`；外部 String 入参先判 null。
- `if/else/for/while/do` 一律带大括号，单行也带。
- 三目运算注意类型对齐的自动拆箱 NPE；高并发退出条件用区间判断而非「等于」。

## 注释规约
- 类、类属性、类方法用 Javadoc（`/** */`）；抽象方法与接口方法必须 Javadoc 说明职责、参数、返回、异常。
- 类注释含创建者与创建日期；枚举字段逐个注释用途；方法内单行注释用 `//` 另起一行。
- 代码改动同步更新注释；清理无用代码，而非注释掉不断堆积。

## 前后端规约
- API 明确协议、域名、路径、方法、请求内容、状态码、响应体；列表接口为空时返回空数组/空集合，不返回 null。
- JSON key 用 lowerCamelCase；超大整数（如超 16 位的订单号）以 String 返回，避免精度丢失。
- 时间格式统一 `yyyy-MM-dd HH:mm:ss`（GMT）；服务端优先返回 JSON；URL 传参 ≤2048 字节、body 控制长度。

## 其他
- 正则预编译复用提速；留意恶意构造串引发的 ReDoS 风险。
- 数据结构初始化指定容量；及时清理不再使用的代码段与配置。

## 强制项 checklist（本维度 · 交付前逐条勾选）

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
