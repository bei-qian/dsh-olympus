# 六、工程结构

> 本文件是 `java-guidance` 的**工程结构**维度细则（自写要点，非原书原文、非原编号表）。来源、版次与版权见同目录 `../SOURCE.md`。

## 应用分层
- 推荐分层：开放 API / 终端显示 / Web / Service / Manager / DAO / 第三方服务 / 外部数据接口，默认上层依赖下层。
- 分层异常处理：DAO 抛 DAOException 不打印；Service 记录含上下文日志；Web 层不再上抛、转向友好错误页；开放接口转错误码。
- 领域模型分层：DO ↔ 库表、DTO 传输、BO 业务、Query 查询入参（超 2 参数不塞 Map）、VO 展示。

## 二方库依赖
- GAV 规范：GroupId `com.{公司/BU}.业务线[.子业务线]` ≤4 级；ArtifactId「产品线-模块」；版本「主.次.修订」，从 1.0.0 起。
- 线上不依赖 SNAPSHOT（安全包除外）；依赖同一库群用统一版本变量；子项目不出现同 GA 不同 Version。
- 二方库接口返回值不用枚举（或含枚举的 POJO）；尽量移除不必要的 API/依赖，只依赖日志门面。

## 服务器
- 远程调用必须设超时；客户端可设方法级/接口级超时。
- 高并发下调小 TCP time_wait、调大最大文件句柄数；JVM 设 `-XX:+HeapDumpOnOutOfMemoryError`、Xms 与 Xmx 一致。
- 慢服务用独立线程池隔离；内部重定向用 forward，外部重定向经统一 URL 代理生成（保证 HTTPS 一致性）。

## 强制项 checklist（本维度 · 交付前逐条勾选）
- [ ] 远程调用设超时；线上不依赖 SNAPSHOT
