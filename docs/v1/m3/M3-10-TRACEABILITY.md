# M3-10｜96项主链及专项验收交接台账
2026-12-12 · v0.2-review。依据冻结包 VM-V1-BASELINE-001 的 TRACEABILITY-MATRIX、FS/US/AC 标题及 RP-006–008；本轮实际重新读取冻结ZIP，SHA256 e493627e33a6e1d65d52d41b0d7bb9fb634c8bb4669eec497630eb2a68ccfa10；重新核对96个主链编号、10组AC-P（19个专项用例）及45个NQ。后续以最新获批UX-CR01–05及M2验收交接为准。以下每一行是设计/实施责任和已有API标签索引，不是逐句语义通过；所有真实验收均not_run，所有行仍需逐AC核对。私有完整原件不提交Git。操作标签存在不能作为接口足够的证据，见 M3-10-AUDIT.md。
| 主链 | 原验收ID | 阶段 | 负责实施包 | 接口责任（数量及首个ID，仅索引） | 重点复核 | 真实验收 |
|---|---|---|---|---|---|---|
| HOM-001 | AC-HOM-001 | P2 | M6-01 | 1 · getDailyGoal | 首页真实聚合、导航/快捷及局部刷新；FE-V15/16；C08/09 | not_run |
| HOM-002 | AC-HOM-002 | P2 | M6-01 | 1 · getDailyGoal | 首页真实聚合、导航/快捷及局部刷新；FE-V15/16；C08/09 | not_run |
| HOM-003 | AC-HOM-003 | P2 | M6-01 | 3 · getHomeCounts | 首页真实聚合、导航/快捷及局部刷新；FE-V15/16；C08/09 | not_run |
| HOM-004 | AC-HOM-004 | P2 | M6-01 | 5 · recordNotebookVisit | 首页真实聚合、导航/快捷及局部刷新；FE-V15/16；C08/09 | not_run |
| HOM-005 | AC-HOM-005 | P2 | M6-01 | 3 · getHomeCounts | 首页真实聚合、导航/快捷及局部刷新；FE-V15/16；C08/09 | not_run |
| VOC-001 | AC-VOC-001 | P0 | M4-02 | 4 · lookupDictionary | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| VOC-002 | AC-VOC-002 | P0 | M4-02 | 26 · getVocabulary | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| VOC-003 | AC-VOC-003 | P0 | M4-02 | 3 · listVocabularies | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| VOC-004 | AC-VOC-004 | P0 | M4-02 | 3 · lookupDictionary | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| VOC-005 | AC-VOC-005 | P0 | M4-02 | 26 · getVocabulary | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| VOC-006 | AC-VOC-006 | P0 | M4-02 | 2 · createVocabulary | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| VOC-007 | AC-VOC-007 | P0 | M4-02 | 18 · createVocabulary | 词汇、释义、来源、列表、有效性及删除；FE-V06/07；C02/03/04 | not_run |
| NB-001 | AC-NB-001 | P0 | M4-03 | 7 · listNotebooks | 单词本、关系、排序与双端恢复；FE-V06/07；C02/04 | not_run |
| NB-002 | AC-NB-002 | P0 | M4-03 | 5 · listNotebookWords | 单词本、关系、排序与双端恢复；FE-V06/07；C02/04 | not_run |
| NB-003 | AC-NB-003 | P0 | M4-03 | 14 · getVocabularyNotebooks | 单词本、关系、排序与双端恢复；FE-V06/07；C02/04 | not_run |
| LRN-001 | AC-LRN-001 | P0 | M4-04 | 2 · learningAvailability | 固定学习队列、设备、反馈与异常；FE-V08；C03/05 | not_run |
| LRN-002 | AC-LRN-002 | P0 | M4-04 | 6 · getCurrentLearningCard | 固定学习队列、设备、反馈与异常；FE-V08；C03/05 | not_run |
| LRN-003 | AC-LRN-003 | P0 | M4-04 | 10 · getActiveLearningSession | 固定学习队列、设备、反馈与异常；FE-V08；C03/05 | not_run |
| LRN-004 | AC-LRN-004 | P0 | M4-04 | 11 · getActiveLearningSession | 固定学习队列、设备、反馈与异常；FE-V08；C03/05 | not_run |
| LRN-005 | AC-LRN-005 | P0 | M4-04 | 2 · submitLearningFeedback | 固定学习队列、设备、反馈与异常；FE-V08；C03/05 | not_run |
| LRN-006 | AC-LRN-006 | P0 | M4-04 | 3 · learningAvailability | 固定学习队列、设备、反馈与异常；FE-V08；C03/05 | not_run |
| MST-001 | AC-MST-001 | P0 | M4-04 | 2 · learningAvailability | 分数、计划、掌握、衰减与历史；FE-V08；C05 | not_run |
| MST-002 | AC-MST-002 | P0 | M4-04 | 1 · submitLearningFeedback | 分数、计划、掌握、衰减与历史；FE-V08；C05 | not_run |
| MST-003 | AC-MST-003 | P0 | M4-04 | 1 · submitLearningFeedback | 分数、计划、掌握、衰减与历史；FE-V08；C05 | not_run |
| MST-004 | AC-MST-004 | P0 | M4-04 | 6 · submitLearningFeedback | 分数、计划、掌握、衰减与历史；FE-V08；C05 | not_run |
| MST-005 | AC-MST-005 | P0 | M4-04 | 1 · submitLearningFeedback | 分数、计划、掌握、衰减与历史；FE-V08；C05 | not_run |
| MST-006 | AC-MST-006 | P0 | M4-04 | 4 · submitLearningFeedback | 分数、计划、掌握、衰减与历史；FE-V08；C05 | not_run |
| STA-001 | AC-STA-001 | P0事件/P2界面 | M4-04/M6-01 | 2 · submitLearningFeedback | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| STA-002 | AC-STA-002 | P0事件/P2界面 | M4-04/M6-01 | 6 · pauseLearningSession | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| STA-003 | AC-STA-003 | P0事件/P2界面 | M4-04/M6-01 | 1 · getTrend | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| STA-004 | AC-STA-004 | P0事件/P2界面 | M4-04/M6-01 | 1 · getHeatmap | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| STA-005 | AC-STA-005 | P0事件/P2界面 | M4-04/M6-01 | 2 · listLearningHistory | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| STA-006 | AC-STA-006 | P0事件/P2界面 | M4-04/M6-01 | 2 · listLearningHistory | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| STA-007 | AC-STA-007 | P0事件/P2界面 | M4-04/M6-01 | 1 · listLearningHistory | 时区、历史事件及真实统计界面；FE-V08/15；C05/08 | not_run |
| DOC-001 | AC-DOC-001 | P1 | M5-01/02/04 | 4 · createDocumentUpload | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-002 | AC-DOC-002 | P1 | M5-01/02/04 | 4 · createDocumentUpload | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-003 | AC-DOC-003 | P1 | M5-01/02/04 | 4 · getStorageQuota | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-004 | AC-DOC-004 | P1 | M5-01/02/04 | 4 · createDocumentUpload | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-005 | AC-DOC-005 | P1 | M5-01/02/04 | 4 · uploadDocumentBytes | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-006 | AC-DOC-006 | P1 | M5-01/02/04 | 1 · parseDocument | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-007 | AC-DOC-007 | P1 | M5-01/02/04 | 6 · listFolders | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-008 | AC-DOC-008 | P1 | M5-01/02/04 | 2 · listDocuments | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-009 | AC-DOC-009 | P1 | M5-01/02/04 | 1 · listDocuments | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-010 | AC-DOC-010 | P1 | M5-01/02/04 | 7 · listDocuments | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-011 | AC-DOC-011 | P1 | M5-01/02/04 | 3 · listDocuments | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-012 | AC-DOC-012 | P1 | M5-01/02/04 | 38 · listTrashVocabularies | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-013 | AC-DOC-013 | P1 | M5-01/02/04 | 3 · getDocument | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-014 | AC-DOC-014 | P1 | M5-01/02/04 | 3 · downloadDocument | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-015 | AC-DOC-015 | P1 | M5-01/02/04 | 2 · getReaderManifest | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-016 | AC-DOC-016 | P1 | M5-01/02/04 | 4 · listBookmarks | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-017 | AC-DOC-017 | P1 | M5-01/02/04 | 2 · getDocumentNote | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| DOC-018 | AC-DOC-018 | P1 | M5-01/02/04 | 1 · searchDocument | 原件、上传、解析、阅读、管理及回收站；FE-V09/10/11；C04/06/07 | not_run |
| EXT-001 | AC-EXT-001 | P1 | M5-03 | 3 · extractDocument | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-002 | AC-EXT-002 | P1 | M5-03 | 2 · extractDocument | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-003 | AC-EXT-003 | P1 | M5-03 | 3 · updateDocument | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-004 | AC-EXT-004 | P1 | M5-03 | 6 · lookupDictionary | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-005 | AC-EXT-005 | P1 | M5-03 | 4 · listCandidates | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-006 | AC-EXT-006 | P1 | M5-03 | 1 · listCandidates | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-007 | AC-EXT-007 | P1 | M5-03 | 3 · getHomeCounts | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-008 | AC-EXT-008 | P1 | M5-03 | 1 · reviewCandidates | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-009 | AC-EXT-009 | P1 | M5-03 | 2 · reviewCandidates | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-010 | AC-EXT-010 | P1 | M5-03 | 2 · listCandidates | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-011 | AC-EXT-011 | P1 | M5-03 | 2 · batchExtractDocuments | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| EXT-012 | AC-EXT-012 | P1 | M5-03 | 3 · listCandidates | 词元、出现位置、审核、收录与撤销；FE-V10/11；C06/07 | not_run |
| SET-001 | AC-SET-001 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 2 · getSettings | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-002 | AC-SET-002 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 3 · getSettings | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-003 | AC-SET-003 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | FE设备/共享交互 | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-004 | AC-SET-004 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 3 · lookupDictionary | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-005 | AC-SET-005 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 3 · getDailyGoal | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-006 | AC-SET-006 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 3 · getSettings | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-007 | AC-SET-007 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 2 · getStorageQuota | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-008 | AC-SET-008 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 3 · createExport | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-009 | AC-SET-009 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 6 · downloadImportTemplate | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| SET-010 | AC-SET-010 | P1存储/P2设置 | M4-04/M5-01/M6-02/03 | 7 · cancelTask | 依赖设置前移，完整偏好、配额和数据交换；FE-V05/13/14；C03/04/06/08/09 | not_run |
| ACC-001 | AC-ACC-001 | P0基础/P2完善 | M4-01/M6-03 | 13 · beginPreauth | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-002 | AC-ACC-002 | P0基础/P2完善 | M4-01/M6-03 | 15 · beginPreauth | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-003 | AC-ACC-003 | P0基础/P2完善 | M4-01/M6-03 | 17 · beginPreauth | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-004 | AC-ACC-004 | P0基础/P2完善 | M4-01/M6-03 | 4 · updateProfile | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-005 | AC-ACC-005 | P0基础/P2完善 | M4-01/M6-03 | 2 · changePassword | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-006 | AC-ACC-006 | P0基础/P2完善 | M4-01/M6-03 | 16 · beginPreauth | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-007 | AC-ACC-007 | P0基础/P2完善 | M4-01/M6-03 | 14 · beginPreauth | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-008 | AC-ACC-008 | P0基础/P2完善 | M4-01/M6-03 | 15 · beginPreauth | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| ACC-009 | AC-ACC-009 | P0基础/P2完善 | M4-01/M6-03 | 3 · reauthenticate | 真实认证、授权、通知、会话、注销；FE-V01–05；C01/02/07/09 | not_run |
| TSK-001 | AC-TSK-001 | P1 | M5-02/M6-02 | 2 · getTaskSummary | 持久任务、未读、取消/重试、过期；FE-V12/13；C04/06/07 | not_run |
| TSK-002 | AC-TSK-002 | P1 | M5-02/M6-02 | 4 · getTaskSummary | 持久任务、未读、取消/重试、过期；FE-V12/13；C04/06/07 | not_run |
| TSK-003 | AC-TSK-003 | P1 | M5-02/M6-02 | 4 · getTask | 持久任务、未读、取消/重试、过期；FE-V12/13；C04/06/07 | not_run |
| TSK-004 | AC-TSK-004 | P1 | M5-02/M6-02 | 3 · listTasks | 持久任务、未读、取消/重试、过期；FE-V12/13；C04/06/07 | not_run |
| TSK-005 | AC-TSK-005 | P1 | M5-02/M6-02 | 6 · deleteDocument | 持久任务、未读、取消/重试、过期；FE-V12/13；C04/06/07 | not_run |
| DAT-001 | AC-DAT-001 | P0；005技术输入 | M4-01/02/03/M5-04/M3-10 | 55 · deleteVocabulary | 版本、归属、快照、恢复及架构契约；FE-V02/07/11/18；C02/03/04/07 | not_run |
| DAT-002 | AC-DAT-002 | P0；005技术输入 | M4-01/02/03/M5-04/M3-10 | 21 · getSource | 版本、归属、快照、恢复及架构契约；FE-V02/07/11/18；C02/03/04/07 | not_run |
| DAT-003 | AC-DAT-003 | P0；005技术输入 | M4-01/02/03/M5-04/M3-10 | 30 · supplementVocabulary | 版本、归属、快照、恢复及架构契约；FE-V02/07/11/18；C02/03/04/07 | not_run |
| DAT-004 | AC-DAT-004 | P0；005技术输入 | M4-01/02/03/M5-04/M3-10 | 29 · supplementVocabulary | 版本、归属、快照、恢复及架构契约；FE-V02/07/11/18；C02/03/04/07 | not_run |
| DAT-005 | AC-DAT-005 | M3技术输入 | M4-01/02/03/M5-04/M3-10 | 1 · listVocabularies | 版本、归属、快照、恢复及架构契约；FE-V02/07/11/18；C02/03/04/07 | not_run |
| UX-001 | AC-UX-001 | P0–P2 | 全阶段 | FE设备/共享交互 | 共享交互、错误保留与批量；FE-V16/17；C03/04/08 | not_run |
| UX-002 | AC-UX-002 | P0–P2 | 全阶段 | FE设备/共享交互 | 共享交互、错误保留与批量；FE-V16/17；C03/04/08 | not_run |
| UX-003 | AC-UX-003 | P0–P2 | 全阶段 | 20 · batchDeleteVocabularies | 共享交互、错误保留与批量；FE-V16/17；C03/04/08 | not_run |

## P-01–10 专项验收（冻结原件19用例）
| AC | 实施责任 | 关键测试边界（摘要） | 实际 |
|---|---|---|---|
| AC-P-01-01 | M4-04 | 95→100→85→85、连续成功4→0→0 | not_run |
| AC-P-01-02 | M4-04 | 23h59m与24h到期，提前不推进 | not_run |
| AC-P-01-03 | M4-04 | 到期14天/21天，重复不扣 | not_run |
| AC-P-01-04 | M4-04 | 软删暂停48h，剩8h复习；掌握/0分 | not_run |
| AC-P-01-05 | M4-04 | 30天阶段79/5、80/4、80/5及未完成周期 | not_run |
| AC-P-02-01 | M4-04 | 余项全部失效，提前结束保已反馈 | not_run |
| AC-P-03-01 | M4-04/M6-01 | 改时区历史不重算，跨日2/3分钟 | not_run |
| AC-P-04-01 | M5-02/03 | 2页成功1页失败，增量重试保审核 | not_run |
| AC-P-04-02 | M5-03 | 未开始/0/0完成/审核中/完成，新增回审核中 | not_run |
| AC-P-05-01 | M5-03 | 删除后重收录及关联重试防重复 | not_run |
| AC-P-05-02 | M5-03 | 5秒撤销与后续依赖冲突 | not_run |
| AC-P-06-01 | M6-02 | 待操作导入取消保成功项，24h导出过期 | not_run |
| AC-P-07-01 | M4-02/04 | 空或已删释义无资格，新增非空恢复 | not_run |
| AC-P-07-02 | M4-02/03 | 恢复冲突不静默合并 | not_run |
| AC-P-08-01 | M5-04 | 四入口36页/开头/12页/只读；不覆盖位置 | not_run |
| AC-P-08-02 | M5-04 | 来源转正常阅读15页，返回恢复 | not_run |
| AC-P-09-01 | M6-01 | 待审核4、link_pending1，排除已删 | not_run |
| AC-P-10-01 | M4-02 | 最新UX：跨加载/排序保选，筛选清选 | not_run |
| AC-P-10-02 | M4-02 | 最新UX：列表聚合所有有效释义；首次第一、保存目标、再次进入第一 | not_run |
P10旧分页/首条摘要断言由获批UX等价/增强替换，不改详情展开；保留完整冻结原验收及变更记录。45项NQ见QUALITY-VALIDATION，14组供应商/18组前端见相应台账。27组BR及IX逐条语义、AC内所有断言尚未全部拆分为可执行测试，不以96行或19行数量称完整覆盖。下一步R1专门按实际原件复核P0原子条款与边界，P1/P2相同责任逐域闭合后才授权对应实施。

## R3 · 2026-12-12

94 项域审保留，不凭格式验证自动关闭。执行 python scripts/m3-contract.py，另运行独立 OAS 验证、TS 生成编译和 ERD 渲染。

|门禁|本轮证据|后续验证|
|---|---|---|
|C01/02/03|认证非空、邀请、来源、中文释义、命令与响应形状|真实主体、凭据、重放、权限、PG 约束|
|C04/07|状态分支、批次计数与阶段、世代竞争模型见 scripts/m3-fence.py|独立决定与 checkpoint、PV-11/12、全损恢复|
|C05|反馈/翻面与范围反例，算法保持|P01–03、设备接管与保存超时|
|C06|精确锚点形状与区间参考断言、文档二次确认|原件、实际页映射、Worker、并发撤销、导入多释义|
|C08/09|独立工具与公开可行性核对|真实 PG、CI、受控供应商验证、许可和预算|

### 2026-12-19 输入复核
两份 V1.3 DOCX 与 M3-01 SHA256 一致，V1.2 四项最终规则一致。Harness 规范已读，未获旧摘要独立比对。技术约束承接 PostgreSQL、同步 SQLAlchemy、Alembic 与 Service 分层；历史任务指令不改变当前授权。VD-API-03–05 来源链及 VD-API-07–10 发音差异见 API 0.5.4。DB-01–26、真实隔离、首次快照事务与恢复共用服务仍待真实库验收。
