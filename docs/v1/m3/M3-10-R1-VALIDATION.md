# M3-10-R1｜局部验证记录（非软件验收）
2026-12-12。冻结ZIP实际SHA256 e493627e33a6e1d65d52d41b0d7bb9fb634c8bb4669eec497630eb2a68ccfa10；实际读取FS/BR/AC/IX/RP/DECISION-LOG相关条款及历史DB/API原件段落；对照实际M2 src/v1/learning/rules.ts、stores/learning.ts、stores/library.ts、V1WordDetailDrawer.vue和远端R1候选e9b43eb97cfa184bee498287a2e0332ba7b344a3。没有运行应用源码。所有以下测试仅验证参考模型/样例Schema结构，不是后端、真实PG、浏览器或生产安全测试。

## A. 参考模型（Python标准库dataclass及zoneinfo，本轮实际执行）
19个独立参考断言首次运行全部通过，补1个真正跨时区改变自然日期断言单独通过，合计20/20。参考实现采用整数秒、1d=86400、先衰减再有效反馈，非正式业务实现；不验证并发/持久性/全部时间区间边界。
| # | 参考断言 | 实际 |
|---|---|---|
| 01 | P01-01 95/3认识→100/4，不认识→85/0，跳过不变 | pass |
| 02 | 首次认识10分，阶段0，due=T+24h | pass |
| 03 | T+23h59m认识保持原due | pass |
| 04 | T+24h认识推进3天阶段 | pass |
| 05 | D+14d前1s、14d、21d、重复21d分50/49/48/48，连续和反馈不变 | pass |
| 06 | 删除48h后恢复仍剩8h，真实last_feedback_at不改，删除期间不扣 | pass |
| 07 | 掌握不衰减 | pass |
| 08 | 0分下限 | pass |
| 09 | 30天到期反馈后79分/5不掌握 | pass |
| 10 | 30天到期反馈后80分/4不掌握 | pass |
| 11 | 30天到期反馈后80分/5掌握 | pass |
| 12 | 未完成30天阶段80分/5不掌握 | pass |
| 13 | 已掌握主动认识仍掌握且无due | pass |
| 14 | 已掌握不认识重置1天、连续0 | pass |
| 15 | 首次不认识0分但反馈数1，不再是新词 | pass |
| 16 | 到期21d先扣2分再+10，58分，新阶段3天，衰减计数重置 | pass |
| 17 | 时钟回跳不会退还已扣分 | pass |
| 18 | Tokyo 23:58–00:03自然日切段120/180秒 | pass |
| 19 | 记录的原自然日及跨日样例（此首个LA转换恰好未变日，不单独证明跨区日变更） | pass |
| 20 | Tokyo 12月10日00:03换LA实际当地日期不同，原存储12月10日保持 | pass |
实际日志摘要：PASS 19/19 reference assertions (not actual backend)；Additional cross-zone date-change reference assertion PASS。无P02队列/真实PG并发/真实活动心跳测试，不称P01–03全验收。

## B. 独立JSON Schema局部验证
当前容器安装jsonschema，未安装openapi_spec_validator/openapi_schema_validator/prance；从GitHub实际e9b43eb回读的8个Schema对象手工转录到本地独立Draft202012Validator，逐个check_schema，并以FormatChecker验证27个正反例（以下全部pass）。转录是验证限制，未直接加载远端完整JSON；VocabularyCreate未使用的InitialPhrase/InitialExample/PronunciationInput引用没有在该局部样例解析。不是完整OpenAPI meta-schema或独立规范检查。
| Schema | 实际样例断言 |
|---|---|
| ReauthInput (7) | 正确bind；缺当前证明拒绝；伪target_digest拒绝；change_password渠道证明拒绝/旧密码形状接受；set_password密码形状拒绝/渠道证明形状接受 |
| DeletionRequest (3) | 双确认+UUID；第二确认false拒绝；非法UUID拒绝 |
| DeletionReceipt (2) | pending形状有效；响应带receipt_token拒绝 |
| NotebookRemoveMembers (3) | 有relationship_id/version有效；缺relationship_id拒绝；空批拒绝 |
| LearningHeartbeat (3) | 正常序号形状；负序号拒绝；混入业务version拒绝 |
| SourceInput (3) | 词典引用有proof形状有效；无proof拒绝；客户端document来源拒绝 |
| MeaningInput (2) | 中文非空人工来源有效；纯空白拒绝 |
| VocabularyCreate (4) | 明确确认空词；无确认拒绝；实际释义有效；空白词拒绝 |
实际日志：8/8 selected schema meta-checks; 27/27 example assertions pass; manually transcribed subset; not complete OAS validator; unused child refs not exercised。形状有效不证明密码/签名真实、资源归属、权限或事务正确；同一token样例仅假值形状，不是服务验证。最终R1二次修订仅影响其他Schema（删除批量envelope、历史未批准逐词时长字段移除、回执security header表达），上述8个未变。仍需独立完整OpenAPI验证及生成器/ERD/DDL审查。

## C. 最终结构机械核查
{"tables":56,"operations":218,"paths":185,"schemas":144,"refs":2771,"pending":94}。已解析JSON并检查本地引用、唯一operationId、路径等价模板/路径参数、参数重名、security scheme及required属性；无错误。机械校验不能发现所有标准/领域逻辑错误。56表与ERD名称核查在首轮提交执行，新增两表为候选。未执行迁移、完整字段级约束、真实PG、真实供应商、性能或灾备。R1不标记任何正式NQ/AC通过，M3未通过，M4未授权。
