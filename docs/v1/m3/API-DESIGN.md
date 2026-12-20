# M3-05｜API 详细设计 v0.1-review

2026-12-12；M3设计授权内。输入：VM-V1-BASELINE-001 / P-01–10 / UX-CR-01–05；历史API V1.3（V1.2修订优先）、49张数据库候选表、M3-02/03、M2合并源码。保持历史REST /api/v1、UUID、UTC、统一响应及已有词汇/来源/单词本/恢复路径，新增领域及冲突项明确登记。未冻结、未实现、未生成客户端SDK或部署。配套 [openapi.json](openapi.json) 为实际JSON结构的OpenAPI 3.1草案（214操作、181路径、136复用Schema；62个操作标记pending-domain-review）；不是完整可直接实施的最终契约。M3-06/07/08/09和M3-10需收敛精确协议、Schema和安全参数。

## 1. 请求与响应约定
私有资源仅从服务端认证上下文取user_id；请求不得提供owner。UUID不可作授权。所有业务JSON统一 success/data/meta，失败 success=false/data=null/error/meta；error包含稳定code、脱敏message、retryable、可选字段错误与安全上下文；meta包含request_id/server_time及适用pagination/cursor。历史批量部分/全部失败HTTP200，保留success_count/failed_count/results与BATCH_PARTIAL_FAILURE/BATCH_ALL_FAILED；新增skipped_count/status，success仅无失败时true，全部跳过outcome=skipped；部分失败及全失败在data保留实际项结果，不使用失败data=null覆盖。候选审核复合结果使用成功的请求级envelope，data.batch单独判断业务结果。201新建、202异步接受不等于完成、200查询及已实际提交的修改/删除；文件二进制/微信回调为明确例外，不包装JSON。私有响应Cache-Control:no-store，错误不泄露SQL、secret、其他账户信息。未授权404不区分不存在/他人所有。每个请求ID及任务ID可关联脱敏日志。

状态码：401会话失效、403明确拒绝/CSRF/重验证、404不属于当前用户或不存在、409业务/版本/执行权/幂等冲突、413大小、415文件格式、422字段校验、429限流（Retry-After）、500未知异常、503依赖不可用。沿用历史RESTORE_、BATCH_、NOTEBOOK_WORD_ALREADY_EXISTS、SOURCE_、RESOURCE_NOT_AVAILABLE、PRONUNCIATION_命名；新错误在OpenAPI ErrorDetail.code枚举登记。错误细节仍须逐操作核对；目前共用错误响应集合可能列出操作不会实际产生的状态，最终按命令收窄。不可将409一律自动重试。版本冲突保留输入，重新读取并明确决定；文件/未授权错误不展示私有对象元数据。供应商未知词是200 status=unknown，查询失败可返回failed或503，具体超时与用户重试语义M3-07确认。

## 2. 会话、CSRF、并发与幂等
ADR-009候选：不透明256-bit会话secret，HttpOnly/Secure同源Cookie，DB摘要，7/30天固定到期，所有私有请求验证状态/owner及执行权；替换历史JWT须审批。预认证Cookie与CSRF token绑定，登录前challenge、密码、微信state/回调独立验证；不要将session secret返回JSON或localStorage。OpenAPI公开auth接口security=[]仅指不要求已登录，不代表允许跳过预认证、限流/证明；对于已登录bind/reauth purpose必须校验当前会话、上下文和当前身份，provider回调核验一次性state及同源固定返回。浏览器通过/auth/me获得account及context_id、CSRF；私有请求X-VM-Context为期望会话身份，非凭据；跨账户或新会话不一致拒绝，响应绑定前端generation。X-CSRF-Token写请求必需。Cookie属性、微信交易返回方式、预认证证明和敏感授权字段仍须M3-03/07/08复审。

所有命令（含失败可重试任务）建议Idempotency-Key，服务端按账户/命令/标识及请求摘要原子去重；公开命令绑定预认证上下文，不能重复发送验证码/重用证明；认证返回的Cookie及一次性秘密不能作为普通明文result_snapshot保存或被重放给失权会话。公开登录/密码重置/撤销/注销的超时确认规则需专门设计，不能盲目重放已失效授权。GET业务只读（预认证初始化与微信协议回调为明确例外），不隐式写最近阅读/会话进度；明确visit、reconcile、heartbeat等命令，UI不创建额外入口。PATCH/PUT用body.version，DELETE用X-Resource-Version，危险操作X-Confirm-Action，文档硬删/清空和注销二次确认。确认标志只表达UI确认，不作为身份验证；敏感动作grant必须绑定目标、账户、会话、期限、操作用途并一次性消费。幂等重放相同摘要返回实际提交结果（先验证当前授权）；异摘要409 IDEMPOTENCY_CONFLICT；同key并行不能执行两次。反馈独立submission_id及永久事件唯一性，普通命令收据保留期、注销清理及跨任务重试范围M3-06/09明确。创建及独立批次用事务边界保护，顺序提交全有效全集及order_version；纯排序不改内容updated_at。

## 3. 连续加载与选择范围
历史page/page_size默认50最大100保留在适用分区及旧回收站列表。UX-CR04词库和本内词汇、冻结DOC/STA无限滚动采用候选keyset cursor。默认50、limit最大100，稳定排序唯一ID收尾；词库默认created_at DESC,id DESC，本内默认display_order,id；可选排序白名单，空值和排序collation待数据库/API联合确定。cursor签名或服务器受控引用，绑定账户、过滤、排序、末尾键、版本/有效期，不接受跨账户或旧过滤游标；返回meta.cursor total/has_more/next_cursor。只取当前合法范围、后端全量筛选，再聚合有效释义、POS和分数，前端去重追加；数据变化不保证全程快照，新查询重置游标，失败保留已有行，不把total当不可变承诺。查询过滤变动清选择，排序保留合法选择。词库表头仅已加载匹配项，实际ID/版本冻结后逐项操作（单批100是候选传输上限，不限制总用户可选范围，可切分并汇总，成功不回滚）。
文档支持已加载与全部匹配：POST /documents/selections 由服务器从当时全量过滤获得ID+版本清单及数量，返回有限期selection_id，不静默重新解释为后来新匹配资源；每个操作再次校验账户/目标/版本/状态，失效项逐项反馈，排序不改变集合；token有效期、持久快照存储和超大批次上限待M3-06/09，禁止浏览器仅传filter直接删除动态全集。回收站清空独立冻结选择并二次确认。DocumentSelection严格二选一：loaded必须items非空且无selection_id；all_matched必须selection_id且无items；JSON Schema已采用oneOf，服务端仍需验证账户、版本、选择快照和重复ID。文件夹范围统一folder_scope=all/folder/uncategorized，folder才传folder_id，收藏独立；列表kinds与冻结选择使用同名过滤字段。文档下载逐文件授权链接（同源、无凭据URL），不ZIP。

## 4. 领域契约及历史接口差异
|领域|兼容与新增设计|事务及失败边界|
|---|---|---|
|账户|保留三渠道/统一UUID/7或30天，新增预认证、绑定、已有账户独立证明、会话与注销命令；无账户目录|挑战/授权及身份唯一同事务；最后渠道不可解绑；改密留当前、重置全撤销；注销先失权，独立删除日志待M3-06/09|
|词库|保留 /vocabularies 与旧详情、DELETE软删、batch-delete；显式supplements替代自动覆盖|普通POST重复409并给本人可操作提示；软删优先恢复；不改拼写，纠错新建；手动明确确认空词可保存|
|释义/短语/例句|保留旧路径、中文及英文历史字段、source必填、完整ID排序；新增系统释义copy|有效修改服务端生成user_modified来源，不接受客户端直接改source_id/original_content；删除释义解除短语/例句关联，恢复不自动连回；复制原系统内容不直接改原文|
|来源|旧 /sources/{id} 与 /chain?content_type&content_id；文档快照与当前可跳转能力分开|验证来源属于该内容，禁止来源遍历越权；文档删除后快照仍保留，不随重新导入复活|
|发音/笔记|旧发音、备注及恢复接口保留，accent新接口只us；不开放UK|IPA/audio_url至少一项，音频可信HTTPS白名单不代理任意地址；历史笔记分类映射待定，不能静默覆盖|
|单词本|旧/notebooks、成员、反向查询和手动顺序；visit显式记录|同名允许，加入有效词不重复，移除后再加为新关系；本/词软删双端恢复，历史独立|
|回收站|旧七类资源及单条/批量恢复；新增文档及永久删除|父级无效拒绝独立恢复；不静默合并冲突，硬删保历史/来源；注销除外；文档只读预览|
|学习|创建固定队列、翻面/跳过/复习、只读上一张、接管、结束、恢复、心跳及反馈回执|一个活跃会话单设备写，代次+版本+当前项+翻面检查；反馈/分数/队列/事件原子；超时保留卡片；重复已提交回原结果，不重复推进；P02剩余全失效提前结束|
|统计/首页|累计、趋势、热力、历史及独立首页模块|当前有效分布 vs 历史事件；跨午夜实际日期、去重、重叠时长并集；趋势范围不影响累计/热力；P09两类候选分开；最近3项排除删除/未读|
|设置|账户同步学习/词典/发音/提取，设备主题排版缩放侧栏本地|自动保存条件版本，恢复普通偏好不改数据/密码/会话；时区变更新行为新时区，历史不重算；固定46px词库不取消其他设备密度；配额不可由普通设置任意扩大|
|文档|上传初始化→实际字节→校验→独立重复处理/提交；PDF/TXT原样，粘贴TXT；文件夹、收藏、筛选、批量|最多10份、50MB PDF/5MB TXT/10万字符，服务端验证、拒绝加密PDF；真实hash非唯一；暂存预留、失败/取消释放；首次及部分成功页自动提取；失败保留原件，重试失败页或TXT编码|
|阅读器|原件、manifest、按需页、笔记、书签、文档内搜索|P08正常恢复、首页从头、来源定位、回收站只读；前三者只有切换正常阅读并实际交互才写位置；不因页面打开覆盖；锚点解析世代、偏移候选unicode code point需M3-06/07验证；只读路由不允许任何写|
|候选|手选、查词、词元修正、出现位置、双状态筛选、统一review命令、重收录与10秒undo|保护人工修正；已有词只加实际来源及关系；关联失败单独状态；单项明确确认允许空释义、批量保持待审核；撤销精确依赖组，不误删已有资源；具体提交时刻/日志待M3-06|
|任务|真实阶段/进度、分组、未读、取消、重试、清理|浏览器关闭继续；租约执行权与取消核验；已成功导入不回滚；任务结束30天，活跃/待操作不清；打开只标记已展示事件，不能吞并发未读；不提供虚假ETA/日志|
|导入导出|CSV/JSON模板、单文件预览、补释义、逐行结果、后台生成文件|10MB/1万行、一活跃导入，预览版本冻结、重试防重复；导出仅有效业务数据+完整历史，CSV公式防注入；24小时文件独立于任务历史，非备份|
历史中文释义必填保留作为暂定Schema；英文释义独立是否具备学习资格与P07非空释义判定的冲突，需正式评审，不将仅英文强行置空或伪造中文。当前MeaningInput允许空字符串，由服务层校验有效内容；正式Schema需根据决议约束。R7逐释义可空/缺省POS映射、精确去重、旧笔记类型、新增发音来源类型等仍待M3-10对齐。来源输入使用可验证词典引用或人工/复制声明；不能客户端任意注入文档来源、历史快照、熟练度和source链。已有候选自动关联及修正合并需按服务端查验原文，而非信前端文本。

## 5. 关键请求示例（设计候选）
创建手动词汇：POST /vocabularies
```json
{"word":"abandon","language_code":"en","meanings":[{"part_of_speech":"v.","chinese_meaning":"放弃","source":{"source_type":"user_manual"}}]}
```
提交学习反馈：POST /learning/sessions/{session_id}/feedback
```json
{"version":8,"owner_generation":2,"item_id":"00000000-0000-4000-8000-000000000001","submission_id":"00000000-0000-4000-8000-000000000002","result":"know"}
```
请求超时使用原submission_id、原有效请求摘要查询receipt/重放，不能生成新ID或推进UI。版本冲突响应示例（不是实测）：
```json
{"success":false,"data":null,"error":{"code":"VERSION_CONFLICT","message":"数据已更新，请重新读取并确认修改。","retryable":false},"meta":{"request_id":"example-request","server_time":"2026-12-12T00:00:00Z"}}
```
服务端统一学习规则按P01：认识+10、不认识-15、0..100、固定1/3/7/14/30天、提前认识不推进、掌握独立、衰减不生成反馈；无设置分数或删除学习历史接口。真实时长、会话可恢复及失效处理精确命令状态机需M3-06/08/10核对。

## 6. 接口清单与设计追溯
下表由OpenAPI同一生成源产生；需求列是主题/行为责任标记（对应FS前缀），不是原子条款覆盖或测试通过证明。前端本地交互、发音播放、主题/密度/缩放/高亮/回退状态等无需新增服务端接口。OpenAPI待审字段如版本化快照、错误details及字节限制、实体版本和关系顺序需逐项复核。
|领域|方法|路径|操作ID|需求责任|
|---|---|---|---|---|
|认证|GET|/auth/preauth|beginPreauth|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/challenges|createAuthChallenge|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/challenges/verify|verifyAuthChallenge|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/wechat/start|beginWechat|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|GET|/auth/wechat/callback|wechatCallback|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|GET|/auth/wechat/transactions/{transaction_id}|wechatResult|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/login|login|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/register|register|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/link-existing/proof|proveExistingAccount|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/link-existing|linkExistingAccount|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/password-reset|resetPassword|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|GET|/auth/me|getCurrentAccount|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|认证|POST|/auth/logout|logout|ACC-001、ACC-002、ACC-003、ACC-006、ACC-007、ACC-008|
|账户|GET|/account/sessions|listSessions|ACC-006、ACC-007|
|账户|DELETE|/account/sessions/{session_id}|revokeSession|ACC-006|
|账户|POST|/account/sessions/revoke-others|revokeOtherSessions|ACC-006|
|账户|POST|/account/reauth|reauthenticate|ACC-003、ACC-008、ACC-009|
|账户|POST|/account/identities|bindIdentity|ACC-002、ACC-003|
|账户|POST|/account/identities/unbind|unbindIdentity|ACC-002、ACC-003|
|账户|PUT|/account/password|changePassword|ACC-003、ACC-005|
|账户|PATCH|/account/profile|updateProfile|ACC-004|
|账户|PUT|/account/avatar|uploadAvatar|ACC-004|
|账户|GET|/account/avatar|downloadAvatar|ACC-004|
|账户|DELETE|/account/avatar|resetAvatar|ACC-004|
|账户|POST|/account/deletion|deleteAccount|ACC-005、ACC-008、ACC-009|
|词库|POST|/dictionary/lookup|lookupDictionary|VOC-001、VOC-004、SET-004、EXT-004|
|词库|GET|/vocabularies|listVocabularies|VOC-001、VOC-003、DAT-005|
|词库|POST|/vocabularies|createVocabulary|VOC-001、VOC-004、VOC-006、VOC-007|
|词库|GET|/vocabularies/{vocabulary_id}|getVocabulary|VOC-002、VOC-005|
|词库|POST|/vocabularies/{vocabulary_id}/supplements|supplementVocabulary|VOC-001、VOC-004、DAT-003、DAT-004|
|词库|DELETE|/vocabularies/{vocabulary_id}|deleteVocabulary|VOC-007、DAT-001|
|词库|POST|/vocabularies/batch-delete|batchDeleteVocabularies|VOC-003、DAT-001、UX-003|
|词库|GET|/vocabularies/{vocabulary_id}/notebooks|getVocabularyNotebooks|VOC-005、NB-003|
|内容与来源|GET|/vocabularies/{vocabulary_id}/meanings|listMeanings|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|POST|/vocabularies/{vocabulary_id}/meanings|createMeaning|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|GET|/meanings/{meaning_id}|getMeaning|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|PATCH|/meanings/{meaning_id}|updateMeaning|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|DELETE|/meanings/{meaning_id}|deleteMeaning|DAT-001、DAT-004|
|内容与来源|POST|/meanings/{meaning_id}/restore|restoreMeaning|DAT-001|
|内容与来源|PUT|/vocabularies/{vocabulary_id}/meanings/order|orderMeanings|VOC-002、DAT-003|
|内容与来源|GET|/vocabularies/{vocabulary_id}/phrases|listPhrases|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|POST|/vocabularies/{vocabulary_id}/phrases|createPhrase|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|GET|/phrases/{phrase_id}|getPhrase|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|PATCH|/phrases/{phrase_id}|updatePhrase|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|DELETE|/phrases/{phrase_id}|deletePhrase|DAT-001、DAT-004|
|内容与来源|POST|/phrases/{phrase_id}/restore|restorePhrase|DAT-001|
|内容与来源|PUT|/vocabularies/{vocabulary_id}/phrases/order|orderPhrases|VOC-002、DAT-003|
|内容与来源|GET|/vocabularies/{vocabulary_id}/examples|listExamples|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|POST|/vocabularies/{vocabulary_id}/examples|createExample|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|GET|/examples/{example_id}|getExample|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|PATCH|/examples/{example_id}|updateExample|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|DELETE|/examples/{example_id}|deleteExample|DAT-001、DAT-004|
|内容与来源|POST|/examples/{example_id}/restore|restoreExample|DAT-001|
|内容与来源|PUT|/vocabularies/{vocabulary_id}/examples/order|orderExamples|VOC-002、DAT-003|
|内容与来源|GET|/vocabularies/{vocabulary_id}/notes|listNotes|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|POST|/vocabularies/{vocabulary_id}/notes|createNote|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|GET|/notes/{note_id}|getNote|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|PATCH|/notes/{note_id}|updateNote|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|DELETE|/notes/{note_id}|deleteNote|DAT-001、DAT-004|
|内容与来源|POST|/notes/{note_id}/restore|restoreNote|DAT-001|
|内容与来源|GET|/vocabularies/{vocabulary_id}/pronunciations|listPronunciations|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|POST|/vocabularies/{vocabulary_id}/pronunciations|createPronunciation|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|GET|/pronunciations/{pronunciation_id}|getPronunciation|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|PATCH|/pronunciations/{pronunciation_id}|updatePronunciation|VOC-002、VOC-005、DAT-003、DAT-004|
|内容与来源|DELETE|/pronunciations/{pronunciation_id}|deletePronunciation|DAT-001、DAT-004|
|内容与来源|PUT|/vocabularies/{vocabulary_id}/pronunciations/order|orderPronunciations|VOC-002、DAT-003|
|内容与来源|POST|/meanings/{meaning_id}/copy|copySystemMeaning|VOC-002、DAT-004|
|内容与来源|GET|/sources/{source_id}|getSource|VOC-005、DAT-002、DAT-004|
|内容与来源|GET|/sources/{source_id}/chain|getSourceChain|VOC-005、DAT-004|
|单词本|GET|/notebooks|listNotebooks|NB-001|
|单词本|POST|/notebooks|createNotebook|NB-001|
|单词本|GET|/notebooks/{notebook_id}|getNotebook|NB-001|
|单词本|PATCH|/notebooks/{notebook_id}|updateNotebook|NB-001、DAT-003|
|单词本|DELETE|/notebooks/{notebook_id}|deleteNotebook|NB-003|
|单词本|POST|/notebooks/{notebook_id}/restore|restoreNotebook|NB-003、DAT-001|
|单词本|POST|/notebooks/{notebook_id}/visit|recordNotebookVisit|HOM-004、NB-001|
|单词本|GET|/notebooks/{notebook_id}/words|listNotebookWords|NB-002、NB-003、VOC-003|
|单词本|POST|/notebooks/{notebook_id}/words|addNotebookWord|NB-001、NB-002|
|单词本|POST|/notebooks/{notebook_id}/words/batch-add|addNotebookWords|NB-001、UX-003|
|单词本|DELETE|/notebooks/{notebook_id}/words/{vocabulary_id}|removeNotebookWord|NB-002、NB-003|
|单词本|POST|/notebooks/{notebook_id}/words/batch-remove|removeNotebookWords|NB-002、NB-003、UX-003|
|单词本|PUT|/notebooks/{notebook_id}/words/order|orderNotebookWords|NB-002|
|回收站|GET|/trash/vocabularies|listTrashVocabularies|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/vocabularies/{resource_id}/restore|restoreTrashVocabularies|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/vocabularies/batch-restore|batchRestoreVocabularies|DAT-001、UX-003|
|回收站|DELETE|/trash/vocabularies/{resource_id}|hardDeleteVocabularies|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/vocabularies/batch-hard-delete|batchHardDeleteVocabularies|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/notebooks|listTrashNotebooks|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/notebooks/{resource_id}/restore|restoreTrashNotebooks|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/notebooks/batch-restore|batchRestoreNotebooks|DAT-001、UX-003|
|回收站|DELETE|/trash/notebooks/{resource_id}|hardDeleteNotebooks|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/notebooks/batch-hard-delete|batchHardDeleteNotebooks|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/meanings|listTrashMeanings|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/meanings/{resource_id}/restore|restoreTrashMeanings|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/meanings/batch-restore|batchRestoreMeanings|DAT-001、UX-003|
|回收站|DELETE|/trash/meanings/{resource_id}|hardDeleteMeanings|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/meanings/batch-hard-delete|batchHardDeleteMeanings|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/phrases|listTrashPhrases|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/phrases/{resource_id}/restore|restoreTrashPhrases|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/phrases/batch-restore|batchRestorePhrases|DAT-001、UX-003|
|回收站|DELETE|/trash/phrases/{resource_id}|hardDeletePhrases|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/phrases/batch-hard-delete|batchHardDeletePhrases|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/examples|listTrashExamples|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/examples/{resource_id}/restore|restoreTrashExamples|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/examples/batch-restore|batchRestoreExamples|DAT-001、UX-003|
|回收站|DELETE|/trash/examples/{resource_id}|hardDeleteExamples|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/examples/batch-hard-delete|batchHardDeleteExamples|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/notes|listTrashNotes|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/notes/{resource_id}/restore|restoreTrashNotes|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/notes/batch-restore|batchRestoreNotes|DAT-001、UX-003|
|回收站|DELETE|/trash/notes/{resource_id}|hardDeleteNotes|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/notes/batch-hard-delete|batchHardDeleteNotes|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/pronunciations|listTrashPronunciations|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/pronunciations/{resource_id}/restore|restoreTrashPronunciations|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/pronunciations/batch-restore|batchRestorePronunciations|DAT-001、UX-003|
|回收站|DELETE|/trash/pronunciations/{resource_id}|hardDeletePronunciations|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/pronunciations/batch-hard-delete|batchHardDeletePronunciations|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|GET|/trash/documents|listTrashDocuments|DAT-001、VOC-007、DOC-012|
|回收站|POST|/trash/documents/{resource_id}/restore|restoreTrashDocuments|DAT-001、VOC-007、NB-003、DOC-012|
|回收站|POST|/trash/documents/batch-restore|batchRestoreDocuments|DAT-001、UX-003|
|回收站|DELETE|/trash/documents/{resource_id}|hardDeleteDocuments|DAT-001、DAT-002、DOC-012|
|回收站|POST|/trash/documents/batch-hard-delete|batchHardDeleteDocuments|DAT-001、DAT-002、UX-003、DOC-012|
|回收站|POST|/trash/documents/clear|clearDocumentTrash|DOC-012|
|回收站|POST|/trash/documents/selection|selectDocumentTrash|DOC-012|
|学习|POST|/learning/availability|learningAvailability|LRN-001、LRN-006、MST-001|
|学习|GET|/learning/sessions/active|getActiveLearningSession|LRN-003、LRN-004|
|学习|POST|/learning/sessions|startLearningSession|LRN-001、LRN-003、LRN-004、LRN-006|
|学习|GET|/learning/sessions/{session_id}|getLearningSession|LRN-003、LRN-004|
|学习|GET|/learning/sessions/{session_id}/card|getCurrentLearningCard|LRN-002、LRN-003|
|学习|GET|/learning/sessions/{session_id}/cards/{item_id}|reviewPreviousCard|LRN-002|
|学习|POST|/learning/sessions/{session_id}/reveal|revealLearningCard|LRN-002、LRN-004|
|学习|POST|/learning/sessions/{session_id}/feedback|submitLearningFeedback|LRN-002、LRN-004、LRN-005、MST-001、MST-002、MST-003、MST-004、MST-005、MST-006、STA-001|
|学习|GET|/learning/sessions/{session_id}/feedback/{submission_id}|getFeedbackReceipt|LRN-005|
|学习|POST|/learning/sessions/{session_id}/skip|skipLearningCard|LRN-002、LRN-003|
|学习|POST|/learning/sessions/{session_id}/pause|pauseLearningSession|LRN-003、LRN-004、STA-002、MST-004|
|学习|POST|/learning/sessions/{session_id}/resume|resumeLearningSession|LRN-003、LRN-004、STA-002、MST-004|
|学习|POST|/learning/sessions/{session_id}/heartbeat|heartbeatLearningSession|LRN-003、LRN-004、STA-002、MST-004|
|学习|POST|/learning/sessions/{session_id}/reconcile|reconcileLearningSession|LRN-003、LRN-004、STA-002、MST-004|
|学习|POST|/learning/sessions/{session_id}/end|endLearningSession|LRN-003、LRN-004、STA-002、MST-004|
|学习|POST|/learning/sessions/{session_id}/takeover|takeoverLearningSession|LRN-004|
|统计与首页|GET|/learning/history|listLearningHistory|STA-005、STA-006、STA-007|
|统计与首页|GET|/learning/history/{session_id}|getLearningHistory|STA-005、STA-006、MST-006|
|统计与首页|GET|/learning/statistics/summary|getStatistics|STA-001、STA-002、MST-006|
|统计与首页|GET|/learning/statistics/trend|getTrend|STA-003|
|统计与首页|GET|/learning/statistics/heatmap|getHeatmap|STA-004|
|统计与首页|GET|/home/goal|getDailyGoal|HOM-001、HOM-002、SET-005|
|统计与首页|GET|/home/counts|getHomeCounts|HOM-003、HOM-005、EXT-007|
|统计与首页|GET|/home/proficiency|getHomeProficiency|HOM-003、MST-006|
|统计与首页|GET|/home/recent-notebooks|getRecentNotebooks|HOM-004、HOM-005|
|统计与首页|GET|/home/recent-documents|getRecentDocuments|HOM-004、HOM-005|
|设置|GET|/settings|getSettings|SET-001、SET-002、SET-004、SET-005、SET-006|
|设置|PATCH|/settings|updateSettings|SET-001、SET-002、SET-004、SET-005、SET-006|
|设置|POST|/settings/reset|resetSettings|SET-002|
|设置|GET|/storage/quota|getStorageQuota|SET-007、DOC-003|
|文档与上传|GET|/document-folders|listFolders|DOC-007|
|文档与上传|POST|/document-folders|createFolder|DOC-007|
|文档与上传|PATCH|/document-folders/{folder_id}|updateFolder|DOC-007|
|文档与上传|DELETE|/document-folders/{folder_id}|deleteFolder|DOC-007|
|文档与上传|GET|/documents|listDocuments|DOC-008、DOC-009、DOC-010、DOC-011|
|文档与上传|POST|/documents/selections|freezeDocumentSelection|DOC-010|
|文档与上传|POST|/document-uploads|createDocumentUpload|DOC-001、DOC-002、DOC-003、DOC-004、SET-007|
|文档与上传|GET|/document-uploads/{upload_id}|getDocumentUpload|DOC-004|
|文档与上传|PUT|/document-uploads/{upload_id}/items/{item_id}/content|uploadDocumentBytes|DOC-001、DOC-002、DOC-003、DOC-004、DOC-005|
|文档与上传|POST|/document-uploads/{upload_id}/items/{item_id}/commit|commitDocumentUpload|DOC-001、DOC-002、DOC-003、DOC-005|
|文档与上传|POST|/document-uploads/{upload_id}/items/{item_id}/cancel|cancelDocumentUpload|DOC-004|
|文档与上传|GET|/documents/{document_id}|getDocument|DOC-008、DOC-013|
|文档与上传|PATCH|/documents/{document_id}|updateDocument|DOC-002、DOC-007、DOC-011、EXT-003、DAT-003|
|文档与上传|DELETE|/documents/{document_id}|deleteDocument|DOC-011、DAT-002、TSK-005|
|文档与上传|POST|/documents/batch-move|batchMoveDocuments|DOC-007、DOC-010|
|文档与上传|POST|/documents/batch-delete|batchDeleteDocuments|DOC-010、TSK-005|
|文档与上传|POST|/documents/batch-extract|batchExtractDocuments|DOC-010、EXT-011|
|文档与上传|POST|/documents/batch-download|batchDownloadDocuments|DOC-010|
|文档与上传|POST|/documents/{document_id}/parse|parseDocument|DOC-005、DOC-006、EXT-003|
|阅读器|GET|/documents/{document_id}/original|downloadDocument|DOC-001、DOC-010、DOC-014|
|阅读器|GET|/trash/documents/{document_id}/original|previewTrashOriginal|DOC-012|
|阅读器|GET|/documents/{document_id}/reader|getReaderManifest|DOC-013、DOC-014、DOC-015、HOM-004、VOC-005|
|阅读器|GET|/trash/documents/{document_id}/reader|getTrashReader|DOC-012|
|阅读器|GET|/documents/{document_id}/pages/{page_id}|getDocumentPage|DOC-005、DOC-014、DOC-015|
|阅读器|GET|/trash/documents/{document_id}/pages/{page_id}|getTrashPage|DOC-012|
|阅读器|PUT|/documents/{document_id}/reading-position|saveReadingPosition|DOC-013、HOM-004、VOC-005|
|阅读器|GET|/documents/{document_id}/bookmarks|listBookmarks|DOC-016|
|阅读器|POST|/documents/{document_id}/bookmarks|createBookmark|DOC-016|
|阅读器|PATCH|/documents/{document_id}/bookmarks/{bookmark_id}|renameBookmark|DOC-016|
|阅读器|DELETE|/documents/{document_id}/bookmarks/{bookmark_id}|deleteBookmark|DOC-016|
|阅读器|GET|/documents/{document_id}/note|getDocumentNote|DOC-017|
|阅读器|PUT|/documents/{document_id}/note|saveDocumentNote|DOC-017、DAT-003|
|阅读器|GET|/documents/{document_id}/search|searchDocument|DOC-018|
|候选审核|POST|/documents/{document_id}/extract|extractDocument|EXT-001、EXT-002、EXT-003、EXT-011|
|候选审核|GET|/documents/{document_id}/candidates|listCandidates|EXT-005、EXT-006、EXT-007、EXT-010、EXT-012|
|候选审核|GET|/documents/{document_id}/review-counts|getReviewCounts|EXT-007、HOM-003|
|候选审核|GET|/candidates/{candidate_id}|getCandidate|EXT-004、EXT-005、EXT-012|
|候选审核|GET|/candidates/{candidate_id}/occurrences|getCandidateOccurrences|EXT-004、EXT-010|
|候选审核|POST|/documents/{document_id}/candidates/manual|createManualCandidate|EXT-001、EXT-002、EXT-004、EXT-005|
|候选审核|PATCH|/candidates/{candidate_id}|correctCandidate|EXT-001、EXT-004、DAT-003|
|候选审核|POST|/documents/{document_id}/candidates/review|reviewCandidates|EXT-004、EXT-005、EXT-008、EXT-009、EXT-012、VOC-006|
|候选审核|POST|/collection-batches/{batch_id}/undo|undoCollection|EXT-009|
|任务|GET|/tasks/summary|getTaskSummary|TSK-001、TSK-002|
|任务|GET|/tasks|listTasks|TSK-001、TSK-002、TSK-004、TSK-005|
|任务|GET|/tasks/{task_id}|getTask|TSK-002、TSK-003、TSK-005|
|任务|POST|/tasks/read|markTasksRead|TSK-002|
|任务|POST|/tasks/{task_id}/cancel|cancelTask|TSK-003、TSK-005、SET-010|
|任务|POST|/tasks/{task_id}/retry|retryTask|TSK-003、TSK-005|
|任务|DELETE|/tasks/{task_id}|deleteTaskHistory|TSK-004|
|任务|POST|/tasks/history/clear|clearTaskHistory|TSK-004|
|导入导出|GET|/imports/template|downloadImportTemplate|SET-009|
|导入导出|POST|/imports|createImport|SET-009、SET-010、TSK-003|
|导入导出|GET|/imports/{task_id}/preview|getImportPreview|SET-009、SET-010|
|导入导出|PATCH|/imports/{task_id}/rows/{row_id}|editImportRow|SET-009、SET-010、DAT-003|
|导入导出|POST|/imports/{task_id}/rows/{row_id}/lookup|lookupImportRow|SET-010|
|导入导出|POST|/imports/{task_id}/confirm|confirmImport|SET-009、SET-010|
|导入导出|GET|/imports/{task_id}/result|getImportResult|SET-009、SET-010|
|导入导出|POST|/exports|createExport|SET-008|
|导入导出|GET|/exports/{task_id}|getExportResult|SET-008|
|导入导出|GET|/exports/{task_id}/download|downloadExport|SET-008|

## 7. 待审及完成条件
- API-R01 Cookie替代JWT、真实登录/密码/挑战/微信/通知/邀请：ADR-009与M3-03/07；未完成真实供应商调用。
- API-R02 keyset签名与全量匹配快照实体：M3-04/06/09补充持久化、过期、批量上限；选择快照版本范围及超大批次。
- API-R03 精确字段（POS与中文/英文有效性、笔记分类、来源/重复键、历史DTO、列表响应）及旧路径参数兼容：M3-04/08/10；目前不称已完成字段级契约。
- API-R04 学习幂等、会话/队列/reveal/heartbeat/接管、失效项、跨日计时与真实PG锁协议：M3-06/08/09；GET不能通过衰减或失效核对暗中写入。
- API-R05 文件上传状态/预留/原件就绪、范围下载/Range、预览只读、锚点及重复确认：M3-06/07/09；当前二进制Schema和202仅设计入口，HTTP206/416及Range还需补齐。
- API-R06 任务取消、租约、预览/导入逐项、撤销日志、导出文件24h/历史30天、通知及注销/硬删跨存储：M3-06/09。
- API-R07 具体操作错误响应集合、批量结果一致性、全部跳过、版本header、确认字段、敏感授权条件、查询滤器组合、Schema边界、安全及客户端生成：M3-08/10及真实集成。当前Schema存在宽松的业务组合校验/通用快照字段，尚未对完整OpenAPI标准或生成器兼容性做独立验证。
- API-R08 NQ性能、限流/日志、真实环境和M2回归：M3-09；没有运行后端、真实网络请求、契约测试或PG测试。

机械核验：JSON对象构建及序列化、214唯一operationId、181路径模板参数匹配、2700本地引用可解析、Schema required字段存在、每操作声明安全与成功响应；未运行独立OpenAPI validator、未验证业务语义完整性。后续M3-10批准后才M4。下一项M3-06持久任务/文件/配额/防复活协议。

### v0.1-recheck 边界复核
远端JSON回读后修正响应中的短期proof/CSRF/ticket误标writeOnly、文件夹未分类筛选和选择范围oneOf、可选单词本空数组、批量候选空释义仅单项、文档批量硬删二次确认。原件/导出/头像的原生下载与PDF Range仍为待审协议，不能因浏览器无法设置自定义Header而放松账户上下文检查。追加路径模板等价性检查，未做独立OpenAPI规范验证或运行测试。
## M3-10 v0.2-review 增量合并
当前openapi.json为215操作/182路径/138Schema，64个待域审操作；旧章节数量为历史v0.1。合并上传阶段/多重复目标、配额可上传余额、任务事件版本、取消202、选择domain、页hash/位置状态、文档生命周期、撤销组期限、导出失效、学习翻面/范围及心跳、PDF Range 206/416、注销/单项硬删202与受限回执查询。上述状态/字段仍候选；批量删除pending、确认协议、授权证明、精确错误/DTO、历史摘要等残余见M3-10-AUDIT.md。未执行标准独立验证，不能直接生成实施SDK。旧接口清单新增 GET /deletions/{operation_id}/receipt (getDeletionReceipt；ACC-009/DAT-001/002)，非公开账户目录。

## M3-10-R1 v0.3-review
{"tables":56,"operations":218,"paths":185,"schemas":143,"refs":2787,"pending":94}。修订：预认证Cookie/context、用途绑定/当前和目标证明分离、密码操作分支；词典短期签名引用与历史中文非空候选、笔记分类候选、空词确认；关系ID及版本，学习device/session/owner_generation、翻面版本、心跳序号及临时auto-play；不可逆单项/批量操作ID、202 pending、注销预生成回执秘密及本人普通硬删查询。新增 PATCH /learning/sessions/{session_id}/auto-play、GET /deletions/{operation_id}、GET /deletion-batches/{batch_id}。具体命令和故障协议见 M3-10-R1-P0-CONTRACT.md，所有新技术选择仍待批准。普通命令错误集合/标准验证、领域语义/供应商实际验证未全部完成。禁止以机器Schema作为已批准实现契约。

R1复核补充：最终218操作/185路径/144Schema/94待域审，新增DeletionBatchEnvelope保留历史部分/全失败语义并明确pending；去除未获批准的逐词时长字段、注销回执Header由securityScheme表达。详M3-10-R1-P0-CONTRACT.md、M3-10-R1-VALIDATION.md。8个选取Schema/27样例通过独立JSON Schema局部检查、20参考断言通过；未做整份OAS标准校验。

R2 v0.4-review：独立commit决定后才能返回202 accepted_pending_apply；processing未受理，aborted仅可信外部abort且旧执行者隔离；批次phase区分。56表/218操作/185路径/144Schema，字节沿用M2二进制候选。技术差异须明确批准，实际权威/身份checkpoint未实现，见M3-10-R2-DECISION-PACK.md。

## R3 · 2026-12-12

openapi.json 0.5.4-review 为当前候选。单项不可逆命令按 200 committed / 202 accepted_pending_apply 分支，批次 202 必有未决明细且 success=false，200 终结，GET 的 200 仅表示查询成功。旧 R1 在 B 与 C 之间返回 202 的描述失效。普通撤销仅在实际终结后返回 200，外部未知 503 保留原操作，按同一批次、键、摘要恢复。取消任务 202 仅请求中，200 为真实终态。

命令执行前按业务 ID 拒绝重复，包括同 ID 不同版本。批量按固定快照顺序一项一结果，逐状态计数与总数均须一致。HTTP / Schema 无法证明数据库真实提交、外部唯一决定或所有权。文本选区需校验同页、世代、原文和码点上界，视觉书签不套用必选文本约束。敏感变更丢响应不得重放秘密，查询已认证状态或重新证明。全部身份恢复见删除协议 R3。

注销命令的 200/202 均须返回原绝对 receipt_expires_at，普通单项永久删除该字段须为 null。41 例中注销状态矩阵用非空截止时间独立检查状态，另设 126 个跨命令组合覆盖错误空值及 HTTP 分支。

认证、账户、永久删除及回执响应要求 Cache-Control 为 no-store，共享错误响应同样禁止存储。网关产生的错误也须实测。幂等键、微信回调参数和必填搜索词不得仅含空白。微信回调的 code 与 error 互斥及 state 一次消费由服务端检查。
学习反馈回执 200 才返回已提交事件，处理中或无法核实返回 503，保持待确认。404、超时和网络失败均不能证明未提交。仅按原 submission_id 和原摘要核验，恢复时重新读取最新会话和卡片。

### 0.5.2 跨接口约束

挑战证明 purpose 必须等于原挑战用途。proveExistingAccount 返回 existing_account 的 proof_token 仅映射到 existing_account_proof。reauthenticate 返回 sensitive_action 的 proof_token 仅映射到 grant。以上短期证明沿用已有消费者 32–512 字符限制，长度不证明真实性。服务端验证渠道、主体、上下文、动作、版本、过期及一次消费。回看卡片恒只读，翻面成功必须已翻面，反馈取返回的 session_version 和 owner_generation。
解析成功允许无文本扫描页。文本与摘要同空同有，失败有非空错误码，其余状态无错误码。服务端验证正文实际摘要及页映射。词典缺有效中文不得产生可收录的空白条目。
导入候选兼容旧 CSV 和单义 JSON。多义 JSON 使用有序 meanings 数组，每项独立词性、中英文。预览数组允许待补中文，确认时必须有效或显式跳过该行。数组模式预览旧标量均为 null，编辑只提交完整数组，禁止旧标量覆盖多义项。行号和结果计数不因义项数扩增。外部文件字段别名待原件核实。

### 0.5.3 批次、上传与任务

批次明细 success 仅代表本项成功。汇总无失败且无未决时 success=true，全跳过单列 skipped。删除批次有未决时优先 pending。Schema 验证状态、错误码和各类计数是否为零与对应明细存在性一致。服务端按锁定范围核对顺序、身份和每项精确计数，不能仅比较总数。候选审核仍按 data.batch 判定，GET 查询成功不代表业务成功。
上传以 client_item_id 关联文件，批内重复 ID 在预留前拒绝。已提交须有结果文档 ID，打开与恢复不自动发起新任务，跳过不产生文档。取消竞争以实际提交结果为准。正常文档和回收站的选择快照不得互用。
重试必须复核所有权、原任务可重试性、关联资源、类型与根操作，按原项键跳过成功项。同一命令重放优先回查原结果，不以原任务现已不可重试为由重建任务。取消 202 后继续查询实际终态。

### 0.5.4 原件对照

V1.3 为品牌同步，V1.2 修订优先于 V1.1。来源链响应从候选数组改回五字段对象。current_source 指向内容当前来源，parent_sources 按近至远排列。候选约定 chain_depth 为实际返回节点数，含当前，建议最多 20 层；有未返回父节点才置 has_more。Service 核验用户归属、路径与当前来源匹配、循环和实际层数。词汇级来源按有效关联验证。original_content 按内容类型投影首次业务字段，严禁原样透传 ORM、密钥或来源 metadata。首次有效编辑同一事务内存修改前快照，此后每次有效修改只追加 user_modified 及父链，不覆盖首次快照。无变化和纯排序不生成来源，不改内容更新时间。
发音遵循产品 SET-004，仅 US 1.0x，保留旧 UK 数据不改写。响应补齐格式和时间。提交 IPA 时音频 URL 仍须通过 HTTPS 格式及服务端可信提供方检查，PATCH 合并旧值后再次验证至少一项有效。排序 ids 对应原 pronunciation_ids，须核对同词同口音完整有效集合和版本。单项及批量恢复共用归属、父项、冲突和重排规则，批量以带版本的 items 表达原 ID 列表。
