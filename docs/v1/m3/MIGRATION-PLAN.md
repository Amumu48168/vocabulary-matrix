# M3-04｜迁移与数据生命周期计划 v0.1-review
日期2026-12-11；设计阶段，未执行。M2合并基线e31f612，远端当前只有前端；历史DB V1.3是设计，不是存在的生产库。首期以空PostgreSQL新建正式账户，严禁自动导入V0.9/M2 localStorage、fixture、模拟密码、合成PDF、旧学习反馈；保留V0.9代码/数据边界。用户主动CSV/JSON按冻结业务规则另行导入，不等于完整迁移或备份。
## 1. 分阶段Alembic候选
| revision候选 | 范围 | 依赖与校验 |
|---|---|---|
| 001_core_identity | users、身份/凭据/会话、challenge/grant、限流、安全事件/outbox、invite、command_receipts、deletion_operations、maintenance_jobs、preauth_contexts、auth_command_receipts | 先定认证ADR；所有权/渠道唯一、并发撤销/最后渠道、非认证无owner的短期数据；暂不建立avatar循环FK |
| 002_vocabulary | 历史十表 + vocabulary_source_links | 先users/source，后word/content/关联；source_id非空，复合FK、软删唯一、排序/快照/来源链；users设置注册事务 |
| 003_learning | word_masteries、sessions、queue、feedback、segments、daily_goal_snapshots | 引用词库/本/session；单活跃会话、幂等/历史live与snapshot分离；新词初始化0；已批准规则测试 |
| 004_storage | storage_accounts、stored_files、storage_reservations | users已存在；后置users.avatar_file_id复合FK；quota初值精确字节待审；M4头像如需此revision提前到P0，不硬等M5 |
| 005_documents | folders、documents、pages、page_heads、positions、bookmarks、notes、document_upload_batches/items、selection_snapshots/items | 文件依赖、非唯一hash、版本锚点；先document再pages/head |
| 006_tasks_extraction | tasks/task_items、candidates/occurrences、review_events、collection_batches/effects | 先文档；candidate selected_occurrence后置FK；active唯一；通知/注销不依赖浏览器；M5完整任务闭环 |
| 007_data_exchange | import_runs/rows、export_runs | M6；已有任务/文件/词库；24h/30天与重试 |
revision编号仅工作草案，正式Alembic revision ID生成后记录；保持单线head，M3-05/06/09修订字段和依赖后再实施。M4=P0真实词汇学习及适用账户/安全；M5=P1文档知识闭环；M6=P2完整体验及补齐渠道；M7发布候选；M8正式发布。禁止为了分批阶段暂时关闭owner/安全约束。
## 2. DDL策略及兼容
- 所有表的PK/UNIQUE/FK/CHECK/索引应命名；先主键、唯一目标、父表，再FK；循环引用使用后置ALTER，普通迁移事务化，操作前核验PG版本与扩展。所有owner复合外键必须引用匹配唯一目标，nullable复合FK只允许目标col空且owner非空；特殊preauth显式组合约束。外键索引必要项显式创建，不假定PG自动生成。DDL评审必须覆盖每个字段的默认、null、类型、check、FK删除动作和索引，目录简写不是可运行SQL。
- 历史source_id为空回填规则仍保留：只有在未来实际导入已知旧SQL数据且另行批准时，查找真实来源或记录真实人工/未知 provenance；无法证明来源时阻断迁移待人工核对，不能伪造dictionary或将未知硬标人工。先检测冲突、补齐/校验，再NOT NULL。当前无旧SQL库，不需要虚构回填。V1.3只是更名，不改旧数据。UK历史字段保留，新系统仅US，AI字段不生成新内容。
- 在线变更建议扩展→回填→双兼容读（不双写模拟与真实业务）→校验→约束→移除旧接口；上线前可使用受控维护窗口，避免初期复杂双写。不可逆清理/硬删除不设计“downgrade复活”。DDL自动降级仅允许可证明无数据丢失的测试；正式回滚优先兼容应用版本与前向修复，恢复备份必须重放独立删除日志及会话/身份失效策略。迁移前备份、检查磁盘/锁/耗时、应用和worker停写/ drain，确保数据库、文件、任务世代一致；禁止每个进程启动时自动升级。
## 3. 约束验证与迁移测试（待M4/M5/M6执行）
| 用例 | 预期 |
|---|---|
| 空库升级到head，重复upgrade | 单线revision、实际PG schema一致；重复不改变数据 |
| 真实PG schema introspection | 每个表/列/default/null/unique/FK/check/index与获批目录匹配；生成差异报告 |
| owner跨用户词义/来源/关系/页/候选/会话/文件 | 数据库拒绝不合法复合FK，Service拒绝合法ID越权 |
| 同规范化词并发新增、软删匹配、重复关系、最后渠道 | 唯一约束与Service锁序共同保护，冲突不覆盖 |
| 原始快照、source_id必填、首次复制、无变化、排序 | 原文和历史不丢，时间语义正确 |
| 两端软删/双顺序恢复、硬删、重建 | 关系按规则恢复；历史身份不丢，重建新ID；主动移除不复活 |
| 并行反馈/旧设备/重放/取消/衰减 | 同事务最多一次；会话与分数一致；不丢已合法提交 |
| 重复文档及配额竞争、暂存崩溃/文件失败 | 独立导入可成功；预留可恢复且不超配额；无伪原件 |
| 页版本/部分重试、候选合并/撤销 | 原始位置可信、人工状态/来源保护；精确批次依赖冲突不误删 |
| 任务领取/租约/重试、历史和文件清理 | 迟到执行无副作用，30天/24h独立；已成功项保留 |
| 真实灾备及版本恢复 | RPO24h/RTO4h、30天独立加密备份；恢复前重放注销/永久删除保护，旧身份会话不复活；实际结果待演练 |
| 性能及回归 | 50k词/10k本内词、查询计划、真实延迟、前端M2与V0.9回归；不以M2合成数据承诺生产SLA |
必须使用真实PostgreSQL集成/并发测试，不能SQLite代替。每个revision保留schema快照/upgrade记录、约束验证、非破坏性回滚说明；生产数据库管理员操作需明确授权。实际清理、任务外部日志协议、密钥和备份/恢复、容量与依赖版本在M3-06/09闭合。没有执行任何迁移命令、数据库DDL、真实安全或性能测试。

M3-10 v0.2-review：54表候选及页head复合FK、事件版本、文件发布、删除代次/回执字段已并入目录，005在文档/文件/预留父表之后建上传项及选择快照，maintenance_jobs前移001以支持P0安全清理/衰减；不提前实现未授权任务。M3-10-AUDIT.md残余阻塞仍需处理，未执行DDL或生成真实Alembic版本。

R1候选56表：001先建preauth_contexts，再建立verification_challenges/auth_grants可空FK；auth_command_receipts短期独立状态，不能复制密码或登录秘密。实际DDL CHECK/索引/清理及跨域回滚尚未验证。

## R2 v0.4-review 迁移调整（候选）
selection_snapshots/items基础结构前移至001跨域控制（在users之后，无文档强FK），005只扩展文档选择处理，不重复建表；保留其他既有迁移依赖。deletion_operations和auth检查、notebook_words恢复唯一键、word_masteries状态检查、时间段检查须以真实PG正反例验证。尚未执行DDL；实际revision与身份安全checkpoint方案待批准。
