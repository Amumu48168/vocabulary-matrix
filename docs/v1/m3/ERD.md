# M3-04｜分域实体关系图（ERD v0.1-review）

日期2026-12-11。字段/PK/FK/索引以 DATABASE-DESIGN.md 目录为准；关系图仅显示主要逻辑关联，不将历史快照伪画成必须存在的FK，不显示每个重复的users所有权边。共 54 张候选表，关系图包含所有表名；引用可空及复合owner键看字段目录。M4未授权。
## 1. 账户与共用基础
```mermaid
erDiagram
 USERS ||--o{ USER_IDENTITIES : owns
 USERS ||--o| PASSWORD_CREDENTIALS : has
 USERS ||--o{ AUTH_SESSIONS : opens
 USERS o|--o{ VERIFICATION_CHALLENGES : may_own
 AUTH_SESSIONS o|--o{ AUTH_GRANTS : binds
 VERIFICATION_CHALLENGES o|--o{ AUTH_GRANTS : proves
 USERS ||--o| USER_SETTINGS : configures
 USERS ||--o| STORAGE_ACCOUNTS : quota
 USERS ||--o{ STORED_FILES : owns
 SECURITY_EVENTS ||--o{ NOTIFICATION_OUTBOX : notifies
 AUTH_RATE_LIMITS {
   bytea key_digest PK
 }
 INVITE_GRANTS {
   uuid id PK
 }
 DELETION_OPERATIONS {
   uuid id PK
   uuid subject_user_id
 }
 COMMAND_RECEIPTS {
   uuid id PK
   uuid user_id FK
 }
```
预认证challenge/grant可无账户；安全事件、邀请消费及删除记录的历史ID非强FK。注销独立日志在PG之外。头像与文件引用可空，禁止公用对象路径越权。

## 2. 词汇及单词本
```mermaid
erDiagram
 USERS ||--o{ VOCABULARIES : owns
 USERS ||--o{ NOTEBOOKS : owns
 VOCABULARIES ||--o{ WORD_MEANINGS : contains
 VOCABULARIES ||--o{ WORD_PHRASES : contains
 VOCABULARIES ||--o{ WORD_EXAMPLES : contains
 VOCABULARIES ||--o{ VOCABULARY_NOTES : contains
 VOCABULARIES ||--o{ VOCABULARY_PRONUNCIATIONS : contains
 WORD_MEANINGS o|--o{ WORD_PHRASES : optional_meaning
 WORD_MEANINGS o|--o{ WORD_EXAMPLES : optional_meaning
 VOCABULARY_SOURCES ||--o{ WORD_MEANINGS : source
 VOCABULARY_SOURCES ||--o{ WORD_PHRASES : source
 VOCABULARY_SOURCES ||--o{ WORD_EXAMPLES : source
 VOCABULARY_SOURCES ||--o{ VOCABULARY_PRONUNCIATIONS : source
 VOCABULARY_SOURCES o|--o{ VOCABULARY_SOURCES : parent
 VOCABULARIES ||--o{ VOCABULARY_SOURCE_LINKS : relates
 VOCABULARY_SOURCES ||--o{ VOCABULARY_SOURCE_LINKS : context
 VOCABULARIES ||--o{ NOTEBOOK_WORDS : membership
 NOTEBOOKS ||--o{ NOTEBOOK_WORDS : membership
```
同用户同词身份唯一（含软删），一词多义、多本；父词软删隐藏，关系恢复两端有效。来源快照不强依赖文档或任务；硬删所属子项不级联学习历史。

## 3. 学习
```mermaid
erDiagram
 VOCABULARIES ||--|| WORD_MASTERIES : current_state
 USERS ||--o{ LEARNING_SESSIONS : studies
 NOTEBOOKS o|--o{ LEARNING_SESSIONS : scope_live
 LEARNING_SESSIONS ||--o{ LEARNING_QUEUE_ITEMS : fixed_queue
 VOCABULARIES o|--o{ LEARNING_QUEUE_ITEMS : live_word
 LEARNING_QUEUE_ITEMS ||--o| LEARNING_FEEDBACK_EVENTS : feedback
 LEARNING_SESSIONS ||--o{ LEARNING_FEEDBACK_EVENTS : events
 VOCABULARIES o|--o{ LEARNING_FEEDBACK_EVENTS : live_word
 LEARNING_SESSIONS ||--o{ LEARNING_TIME_SEGMENTS : activity
 USERS ||--o{ DAILY_GOAL_SNAPSHOTS : daily_target
```
历史快照word_id_snapshot、term、notebook名称保留，live引用可空；学习记录不因永久删词/本丢失。当前掌握分数只从word_masteries读取。

## 4. 文件与文档
```mermaid
erDiagram
 USERS ||--o{ STORAGE_RESERVATIONS : reserves
 STORED_FILES o|--o{ STORAGE_RESERVATIONS : final_file
 STORED_FILES ||--o| DOCUMENTS : immutable_original
 DOCUMENT_FOLDERS o|--o{ DOCUMENTS : groups
 DOCUMENTS ||--o{ DOCUMENT_PAGES : parsed_versions
 DOCUMENTS ||--o{ DOCUMENT_PAGE_HEADS : active_pages
 DOCUMENT_PAGES ||--o| DOCUMENT_PAGE_HEADS : current_version
 DOCUMENTS ||--o| DOCUMENT_READING_POSITIONS : position
 DOCUMENT_PAGES o|--o{ DOCUMENT_READING_POSITIONS : anchor
 DOCUMENTS ||--o{ DOCUMENT_BOOKMARKS : marks
 DOCUMENT_PAGES o|--o{ DOCUMENT_BOOKMARKS : anchor
 DOCUMENTS ||--o| DOCUMENT_NOTES : note
```
原件hash非唯一；原文件不可变，页面解析版本与活动head分开。读取锚点失配不猜定位。

## 5. 候选及任务
```mermaid
erDiagram
 DOCUMENTS ||--o{ DOCUMENT_CANDIDATES : extracts
 DOCUMENT_PAGES ||--o{ CANDIDATE_OCCURRENCES : position
 DOCUMENT_CANDIDATES ||--o{ CANDIDATE_OCCURRENCES : occurrences
 VOCABULARIES o|--o{ DOCUMENT_CANDIDATES : live_word
 DOCUMENT_CANDIDATES ||--o{ CANDIDATE_REVIEW_EVENTS : review_history
 DOCUMENTS ||--o{ COLLECTION_BATCHES : collects
 COLLECTION_BATCHES ||--o{ COLLECTION_EFFECTS : exact_changes
 DOCUMENT_CANDIDATES ||--o{ COLLECTION_EFFECTS : undo_group
 DOCUMENTS o|--o{ TASKS : live_document
 TASKS o|--o{ TASKS : retry_of
 TASKS ||--o{ TASK_ITEMS : parts
 TASKS ||--o| IMPORT_RUNS : import
 IMPORT_RUNS ||--o{ IMPORT_ROWS : rows
 STORED_FILES o|--o{ IMPORT_RUNS : staged_input
 TASKS ||--o| EXPORT_RUNS : export
 STORED_FILES o|--o{ EXPORT_RUNS : result_file
```
candidate selected_occurrence 可空，后置复合FK(id,candidate_id,document_id,user_id)；原文版本/身份/owner一致。任务历史清理不删除独立来源/反馈/词汇。通用收据及逐行结果保证重试不重复。ERD为Mermaid源码，未渲染验证，也未转DDL。

## 6. M3-10 补充持久实体（v0.2-review）
```mermaid
erDiagram
 USERS ||--o{ DOCUMENT_UPLOAD_BATCHES : uploads
 DOCUMENT_UPLOAD_BATCHES ||--o{ DOCUMENT_UPLOAD_ITEMS : items
 STORAGE_RESERVATIONS o|--o{ DOCUMENT_UPLOAD_ITEMS : reserves
 STORED_FILES o|--o{ DOCUMENT_UPLOAD_ITEMS : stages
 DOCUMENT_FOLDERS o|--o{ DOCUMENT_UPLOAD_ITEMS : target
 DOCUMENTS o|--o{ DOCUMENT_UPLOAD_ITEMS : chosen_or_result
 USERS ||--o{ SELECTION_SNAPSHOTS : freezes
 SELECTION_SNAPSHOTS ||--o{ SELECTION_ITEMS : fixed_ids
 MAINTENANCE_JOBS {
  uuid id PK
  uuid owner_id
  string stable_key UK
 }
```
选择项历史ID无live FK；维护任务可无有效owner，专用权限；文档上传目标/结果为两个可空owner FK。已有ERD任务/通知及候选位置的新增字段以字段目录为准。此图仍未独立渲染验证。

## 7. R1 认证上下文与最小收据（v0.3-review）
```mermaid
erDiagram
 PREAUTH_CONTEXTS o|--o{ VERIFICATION_CHALLENGES : preauth
 PREAUTH_CONTEXTS o|--o{ AUTH_GRANTS : preauth
 AUTH_SESSIONS o|--o{ VERIFICATION_CHALLENGES : session
 AUTH_SESSIONS o|--o{ AUTH_GRANTS : session
 AUTH_COMMAND_RECEIPTS {
  uuid id PK
  uuid context_id
  string context_kind
  string command_kind
 }
```
认证收据按context_kind服务校验，不设多态强FK，不可访问业务数据；物理清理按受控TTL。全目录56表，图未独立渲染。

R2：SELECTION_SNAPSHOTS/ITEMS复用普通永久删除执行批次，domain扩展；execution_id为本人批次ID，selection item的operation_id仅历史关联、不使独立不可逆日志依赖活跃业务对象。迁移基础前移M4；表数仍56。独立决定/身份checkpoint在外部权威层，未冻结实现或渲染ERD。
