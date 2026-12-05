# 五、MySQL 数据库

> 本文件是 `java-guidance` 的**MySQL**维度细则（自写要点，非原书原文、非原编号表）。来源、版次与版权见同目录 `../SOURCE.md`。

## 建表规约
- 表名、字段名用小写字母数字，不以数字开头、不用复数；避开保留字。
- 是否语义列用 `is_xxx` + `unsigned tinyint`；非负列用 unsigned；小数用 `decimal` 不用 float/double。
- 表必备 `id`（bigint unsigned 主键，单表自增）、`create_time`、`update_time`；用逻辑删除而非物理删除。
- 变长用 varchar（长度按需），超长文本独立成表用主键关联；等长短串用 char。

## 索引规约
- 业务唯一字段（含组合）建唯一索引；join 字段类型一致且被关联列有索引；超三表禁 join。
- varchar 建索引指定前缀长度（按区分度定）；页面搜索不做左模糊/全模糊（改走搜索引擎）。
- 组合索引区分度高的列靠左、等值条件列前置；留意 order by 利用索引有序性、覆盖索引避免回表。

## SQL 语句
- 统计行数用 `count(*)`；`count(distinct)` 注意全 NULL 返回 0；`sum` 用 `IFNULL` 防 NPE。
- 判 NULL 用 `ISNULL()`；分页 count 为 0 直接返回；多表操作列名前加表别名限定。
- 不使用外键与级联、不用存储过程，关联概念在应用层解决；数据订正先 select 确认再改。

## ORM 映射
- 查询不写 `select *`，字段显式列明；POJO 布尔属性无 `is` 前缀、库列有 `is_` 前缀，靠 resultMap 映射。
- 参数占位用 `#{}` 不用 `${}`（防注入）；每表配对应 resultMap，不拿 HashMap/Hashtable 直接接结果集。
- 更新记录同时更新 `update_time`；不做大而全的整对象更新，只更新有变动字段；慎用 `@Transactional`（评估 QPS 与回滚面）。

## 强制项 checklist（本维度 · 交付前逐条勾选）
- [ ] 布尔列 `is_xxx` unsigned tinyint；小数用 decimal
- [ ] 表必备 id/create_time/update_time；逻辑删除
- [ ] 唯一字段建唯一索引；超三表禁 join；不做左/全模糊
- [ ] `count(*)`、`ISNULL()`，不用外键/存储过程
- [ ] `#{}` 不用 `${}`；禁 `select *`；更新带 update_time
