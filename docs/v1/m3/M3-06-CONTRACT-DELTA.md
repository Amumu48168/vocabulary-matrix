# M3-06｜DB/API 契约增量与待审清单
2026-12-12 · v0.1-review。对照 M3-04 49表、M3-05 214操作/181路径/136 Schema（75ef2d3）；本文件记录显式候选差异，尚未合并为最终数据库目录、ERD、Alembic或OpenAPI，不把数值或新字段当已冻结产品需求。M3-08/09核对与M3-10集中合并/独立校验。字段简写继承DATABASE-DESIGN（O含id/user_id，U UUID，T UTC，H SHA256，J JSONB，B BIGINT，?可空）。

## 1. 需要新增的持久化候选（5表）
| 表 | 核心字段、约束 | 用途/依赖 |
|---|---|---|
| document_upload_batches | O; created_at T; expires_at T; version B; request_digest H; UNIQUE(user_id,id) | 每批最多10项；M5，关联owner及命令收据 |
| document_upload_items | O; batch_id U; client_item_id U; original_name V255; kind E(pdf,txt,paste); declared_bytes B; actual_bytes B?; content_sha256 H?; folder_id U?; state E(awaiting_bytes,receiving,uploaded,duplicate_active,duplicate_trash,invalid,quota,committed,skipped,failed,cancelled,expired); reservation_id U?; file_id U?; chosen_existing_id U?; result_document_id U?; result_document_id_snapshot U?; upload_generation B; activity_at T; expires_at T; version B; error_code V64?; UNIQUE(batch_id,client_item_id); 相关复合owner FK，活动/过期索引 | 持久上传、重复确认/预留和失败重试；原结果ID快照不使历史文件复活；M5 |
| selection_snapshots | O; domain E(documents,document_trash); filter_digest H; count B; created_at T; expires_at T; consumed_at T?; command_kind V64?; command_key V128?; version B; I(user_id,expires_at) | 服务端全量冻结、命令绑定及有界期限；M5 |
| selection_items | O; selection_id U; resource_id_snapshot U; selected_version B; item_no I; result_state V24?; result_code V64?; processed_at T?; UNIQUE(selection_id,resource_id_snapshot); UNIQUE(selection_id,item_no); owner复合FK | 固定ID/版本，历史不强依赖活动文档；逐项结果及重放，M5 |
| maintenance_jobs | id U PK; job_kind V48; owner_id U?; resource_id_snapshot U?; stable_key V255 unique; payload J; state E(waiting,running,completed,failed); available_at T; lease_owner V128?; lease_until T?; lease_generation B; attempts I; created_at T; updated_at T; error_code V64?; I(state,available_at); I(state,lease_until) | 自动提取补偿、衰减、计时回收、清理、对账；注销后专用清理任务不能要求active owner；禁止通过任意payload获得授权；任务执行按kind受限处理器；阶段按依赖M4–6 |
49+5=54张候选（待M3-10统一，现有目录仍为49张）。身份安全独立日志与备份清单在PG之外，不计本地表数。maintenance_jobs是否复用其他持久outbox需进一步评审；避免重复状态权威。新增迁移拟跟随004_storage/005_documents/006_tasks_extraction，内部维护基础按P0实际依赖前移。不能直接运行字段简写。

## 2. 已有表需修订
- tasks: cancel_requested_at已有；增加 unread_event_version/last_read_event_version（非一般资源version，每次完成/失败/action递增；已读只推进到已看到event）；建议input_document_generation、root+retry链活跃唯一（待精确partial index）；lease与heartbeat不改变业务updated_at/通知。task_items记录输入页世代/暂存产物引用、状态和最终错误，不与import_rows重复写权威。
- documents: 增加content_generation或lifecycle_version（删除/恢复使旧任务失效，普通改名不应令提取错误失效）；原件已发布hash不可变；parse_generation及head一致，新增自动提取待处理维护记录。pages text_map具版本/几何/编码/offset单位，页head按page_index一致复合FK待DDL。candidate_occurrences增加位置身份/现行anchor映射版本或可空verified_current_page_id及明确定位状态，原始anchor不改；candidate保原提取key与经验证修正别名（初期版本化别名列，唯一性与查找在M3-07/10判定，不用无约束JSON隐式覆盖）。导入重试及撤销effect须覆盖所有创建的来源、子内容及关系ID。
- stored_files: 增加publish_generation、operation_id、verified_at、logical_revoked_at、cleanup状态/检查点（现state字段是否可复用）；storage_reservations绑定upload_item与真实额度/活动TTL，物理预算独立；storage_accounts的used/reserved与业务bucket一致，降配额校验。允许满配额的duplicate-check-only暂存但不产生新doc。
- export_runs及users: 候选account data_deletion_epoch或等价屏障，导出记录snapshot_epoch；永久删除使含旧数据的已生成文件失效，Worker完成前重新校验。避免通过旧导出下载已删除数据。备份pin/清单由维护任务和独立备份系统保留引用。
- learning: 衰减纯函数、时长心跳和owner_generation复用当前表；是否增加有效活动时间及独立heartbeat序号待M3-08/09；PG查询统一as_of，GET不暗写。
- command_receipts: 普通已认证命令建议24h起（真实重试窗口待审）；导入/任务root幂等至少保留所有活跃/可重试链，历史删除不得使旧key立即可执行；学习feedback事件长期唯一。认证敏感证明/密码、下载token不得存普通收据；注销最小随机回执摘要单独处理。selection/undo回执TTL和清理须按实际操作重试定义。
- deletion_operations: 状态E(prepared,journal_confirmed,committed,cleaning,completed,cleanup_failed)或等效，外部未知状态保留prepared；新增request_digest、journal_digest、journal_confirmed_at、receipt_digest?及expires_at?，禁止失败状态隐式解除fence。account deleting状态为注销fence，普通资源fence由active deletion_operation唯一范围判定；所有restore/write/download/worker查询或锁检查。独立最小security-change日志/恢复屏障与删除日志协议见专文，未闭合B→C灾备风险。

## 3. OpenAPI修订清单（下一版合并）
| 当前契约 | 需要修订/验证 |
|---|---|
| UploadStart / UploadItem / UploadBatch / UploadCommit | 增加receiving/failed/expired/skipped、actual_bytes、reservation状态/duplicate-check-only、upload_generation；重复匹配本人列表及明确existing_document_id；commit/cancel幂等、丢响应查询结果。重传从头重新验证，可通过新upload item或新generation协议（不续传）。不展示未授权存在性。 |
| Quota | 明确quota/used/reserved/remaining和available_for_upload字段，四bucket仅原件且互斥；候选精确十进制字节和字符长度需批准；不把物理磁盘当用户配额。 |
| Task / markTasksRead / cancel / retry | cancel_requested_at或真实取消阶段、通知event_version及条件已读；错误码和202异步取消回执区分已完成；任务参数快照和retry root、终态可重试资格；待操作导入可以取消。 |
| 原件/头像/导出二进制 | PDF单Range及206/416/Content-Range/Length/Accept-Ranges，Cache-Control、nosniff、附件名安全；受控fetch预期context，原生PDF/链接与批量下载客户端实现M3-08审查；过期/删除/失权中途流终止测试。 |
| Anchor / ReaderManifest / Occurrence / DocumentPage | page_id/version/hash、unicode code point半开范围、PDF原始几何及现行定位状态；保留source原始快照，旧位置失效明确错误，不猜。前端选区映射需实际语料。 |
| DocumentSelection / SelectionSnapshot / batch endpoints | 快照10分钟候选、domain/冻结count/version，单次命令绑定同key重放，选择过期/版本冲突，逐项结果/恢复；超大批次分段且固定集合，不默默截断。 |
| CandidateReview / CollectionResult / Undo | 精确成功项服务端期限、依赖组、每组撤销结果及已消费状态；单项明确空释义；recollect/retry_link原身份/源/关系去重；确认实际文档页和位置。 |
| ImportPreview / ImportConfirm / ExportResult | 真实版本、row结果/可重试性、preview/persisted部分成功；文件到期与历史独立，导出删除代次失效；重试旧输入或重新生成区分。 |
| 删除/注销相关 | 增加202 pending受理与200最终不可逆成功区分、受限随机回执查询（不依赖已撤销session，只有最小状态）；外部日志不可用前置拒绝与已准备失败关闭、批量单项pending结果；明确scope、状态码、Idempotency-Key及回执密钥策略。未知时不显示“已删除”。 |
| 学习heartbeat/reconcile/统计 | 真实活动/可见性、5分钟闲置、owner_generation、跨午夜区间、查询as_of；GET纯读及一致衰减投影；M3-08前端断网/旧设备验收。 |
API-R02/04/05/06 形成细化候选，不算最终闭合。现OpenAPI仍有62项待域审；不能将此文自动视为减少待审数量。M3-10更新机器可读契约、DB/ERD/迁移、字段与状态/错误组合、结构与独立OpenAPI校验，再批准M4。
## 4. 需求与验收追溯（设计层）
DOC-001–018/SET-007：真实原件、重复/容量/取消、部分解析/四入口/位置/书签/搜索、回收站不限期；EXT-001–012/P04/05/09：增量合并/位置/审核与收录/精确撤销；TSK-001–005/P06：持久队列/真实状态/重试/未读/生命周期；SET-008–010：导入预览/部分取消/导出24h；ACC-009/DAT-001/002/NQ-SEC/BAK：注销及硬删失权、恢复防复活；MST-004/P01、STA-002/P03：衰减和计时维护。覆盖责任不是测试通过。M3-07 核对真实解析/词典/存储/认证供应商能力、成本、许可；M3-08落实context/Range/状态/选区与取消UI；M3-09故障注入、PG并发、性能/容量、RPO/RTO与完整恢复策略；M3-10集中批准及M4前实施门禁。

M3-10 v0.2-review：五表/上述确定增量已纳入数据库目录、ERD、迁移和OpenAPI候选；本文件为历史差异记录。未决部分不因此消失，详M3-10-AUDIT.md。实施前以获批统一契约为准。
