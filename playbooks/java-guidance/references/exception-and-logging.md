# 二、异常日志

> 本文件是 `java-guidance` 的**异常日志**维度细则（自写要点，非原书原文、非原编号表）。来源、版次与版权见同目录 `../SOURCE.md`。

## 错误码
- 错误码可快速溯源、便于比对与统一认知；字符串定长 5 位＝来源标识＋4 位编号。
- 错误码不含版本号/错误等级；正常但必须回填时用全零占位；不直接把它当用户提示，业务细节交 error_message 承载。

## 异常处理
- 可用前置检查规避的运行时异常（NPE、越界）不靠 catch 兜；异常不用于流程/条件控制。
- catch 区分异常类型分别处理；捕获后要么处理、要么上抛，不吞异常；事务场景 catch 后需手动回滚。
- `finally` 关闭资源（JDK7+ 用 try-with-resources），`finally` 内不 return；捕获类型与抛出匹配或是其父类。
- 调用 RPC/二方包/反射类方法时用 `Throwable` 拦截；区分 checked/unchecked，抛有业务语义的自定义异常（如 DAOException/ServiceException）。
- 对外 HTTP/OpenAPI 用错误码，内部推荐抛异常，跨应用 RPC 优先 Result 封装（含 isSuccess/错误码/简短信息）。

## 日志规约
- 通过门面 API（SLF4J）打日志，不直接依赖 Log4j/Logback 实现 API。
- 生产禁用 `System.out/System.err` 与 `e.printStackTrace()`；拼接用占位符 `{}` 而非字符串相加。
- trace/debug 输出前用 `isXxxEnabled()` 开关判断，避免无谓参数求值；配置 additivity=false 防重复打印。
- 异常日志同时给「案发现场（入参/上下文）」与「异常堆栈」；不直接把对象 JSON 化打印（getter 抛异常会拖垮流程）。
- 生产不打 debug、info 有选择；用户输入错误用 warn 而非 error；敏感信息脱敏；关键运行/安全日志按要求留存与备份。

## 强制项 checklist（本维度 · 交付前逐条勾选）
- [ ] 不靠 catch 处理 NPE/越界；异常不用于流程控制
- [ ] 不吞异常；`finally` 不 return
- [ ] 对外错误码 5 位、不含版本/等级、不当用户提示
- [ ] 日志走 SLF4J 门面；生产禁用 `System.out`/`printStackTrace`
- [ ] 日志用 `{}` 占位、敏感信息脱敏
