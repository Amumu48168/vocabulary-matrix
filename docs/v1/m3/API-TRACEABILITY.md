# M3-05｜结构核查与需求映射
2026-12-12 · v0.1-review。机械核查（生成源同一JSON对象，非OpenAPI标准独立校验）：{"paths":181,"operations":214,"schemas":136,"refs":2700,"tagCounts":[["认证",13],["账户",12],["词库",8],["内容与来源",36],["单词本",13],["回收站",42],["学习",16],["统计与首页",10],["设置",4],["文档与上传",19],["阅读器",14],["候选审核",9],["任务",8],["导入导出",10]],"pending":62}；引用、模板、operationId、参数重名、required属性与成功响应检查零错误。x-requirements为主题映射，不是全量需求测试。各操作引用的功能编号共93个。

|需求|操作ID|
|---|---|
|FS-ACC-001|beginPreauth、createAuthChallenge、verifyAuthChallenge、beginWechat、wechatCallback、wechatResult、login、register、proveExistingAccount、linkExistingAccount、resetPassword、getCurrentAccount、logout|
|FS-ACC-002|beginPreauth、createAuthChallenge、verifyAuthChallenge、beginWechat、wechatCallback、wechatResult、login、register、proveExistingAccount、linkExistingAccount、resetPassword、getCurrentAccount、logout、bindIdentity、unbindIdentity|
|FS-ACC-003|beginPreauth、createAuthChallenge、verifyAuthChallenge、beginWechat、wechatCallback、wechatResult、login、register、proveExistingAccount、linkExistingAccount、resetPassword、getCurrentAccount、logout、reauthenticate、bindIdentity、unbindIdentity、changePassword|
|FS-ACC-004|updateProfile、uploadAvatar、downloadAvatar、resetAvatar|
|FS-ACC-005|changePassword、deleteAccount|
|FS-ACC-006|beginPreauth、createAuthChallenge、verifyAuthChallenge、beginWechat、wechatCallback、wechatResult、login、register、proveExistingAccount、linkExistingAccount、resetPassword、getCurrentAccount、logout、listSessions、revokeSession、revokeOtherSessions|
|FS-ACC-007|beginPreauth、createAuthChallenge、verifyAuthChallenge、beginWechat、wechatCallback、wechatResult、login、register、proveExistingAccount、linkExistingAccount、resetPassword、getCurrentAccount、logout、listSessions|
|FS-ACC-008|beginPreauth、createAuthChallenge、verifyAuthChallenge、beginWechat、wechatCallback、wechatResult、login、register、proveExistingAccount、linkExistingAccount、resetPassword、getCurrentAccount、logout、reauthenticate、deleteAccount|
|FS-ACC-009|reauthenticate、deleteAccount|
|FS-DAT-001|deleteVocabulary、batchDeleteVocabularies、deleteMeaning、restoreMeaning、deletePhrase、restorePhrase、deleteExample、restoreExample、deleteNote、restoreNote、deletePronunciation、restoreNotebook、listTrashVocabularies、restoreTrashVocabularies、batchRestoreVocabularies、hardDeleteVocabularies、batchHardDeleteVocabularies、listTrashNotebooks、restoreTrashNotebooks、batchRestoreNotebooks、hardDeleteNotebooks、batchHardDeleteNotebooks、listTrashMeanings、restoreTrashMeanings、batchRestoreMeanings、hardDeleteMeanings、batchHardDeleteMeanings、listTrashPhrases、restoreTrashPhrases、batchRestorePhrases、hardDeletePhrases、batchHardDeletePhrases、listTrashExamples、restoreTrashExamples、batchRestoreExamples、hardDeleteExamples、batchHardDeleteExamples、listTrashNotes、restoreTrashNotes、batchRestoreNotes、hardDeleteNotes、batchHardDeleteNotes、listTrashPronunciations、restoreTrashPronunciations、batchRestorePronunciations、hardDeletePronunciations、batchHardDeletePronunciations、listTrashDocuments、restoreTrashDocuments、batchRestoreDocuments、hardDeleteDocuments、batchHardDeleteDocuments|
|FS-DAT-002|getSource、hardDeleteVocabularies、batchHardDeleteVocabularies、hardDeleteNotebooks、batchHardDeleteNotebooks、hardDeleteMeanings、batchHardDeleteMeanings、hardDeletePhrases、batchHardDeletePhrases、hardDeleteExamples、batchHardDeleteExamples、hardDeleteNotes、batchHardDeleteNotes、hardDeletePronunciations、batchHardDeletePronunciations、hardDeleteDocuments、batchHardDeleteDocuments、deleteDocument|
|FS-DAT-003|supplementVocabulary、listMeanings、createMeaning、getMeaning、updateMeaning、orderMeanings、listPhrases、createPhrase、getPhrase、updatePhrase、orderPhrases、listExamples、createExample、getExample、updateExample、orderExamples、listNotes、createNote、getNote、updateNote、listPronunciations、createPronunciation、getPronunciation、updatePronunciation、orderPronunciations、updateNotebook、updateDocument、saveDocumentNote、correctCandidate、editImportRow|
|FS-DAT-004|supplementVocabulary、listMeanings、createMeaning、getMeaning、updateMeaning、deleteMeaning、listPhrases、createPhrase、getPhrase、updatePhrase、deletePhrase、listExamples、createExample、getExample、updateExample、deleteExample、listNotes、createNote、getNote、updateNote、deleteNote、listPronunciations、createPronunciation、getPronunciation、updatePronunciation、deletePronunciation、copySystemMeaning、getSource、getSourceChain|
|FS-DAT-005|listVocabularies|
|FS-DOC-001|createDocumentUpload、uploadDocumentBytes、commitDocumentUpload、downloadDocument|
|FS-DOC-002|createDocumentUpload、uploadDocumentBytes、commitDocumentUpload、updateDocument|
|FS-DOC-003|getStorageQuota、createDocumentUpload、uploadDocumentBytes、commitDocumentUpload|
|FS-DOC-004|createDocumentUpload、getDocumentUpload、uploadDocumentBytes、cancelDocumentUpload|
|FS-DOC-005|uploadDocumentBytes、commitDocumentUpload、parseDocument、getDocumentPage|
|FS-DOC-006|parseDocument|
|FS-DOC-007|listFolders、createFolder、updateFolder、deleteFolder、updateDocument、batchMoveDocuments|
|FS-DOC-008|listDocuments、getDocument|
|FS-DOC-009|listDocuments|
|FS-DOC-010|listDocuments、freezeDocumentSelection、batchMoveDocuments、batchDeleteDocuments、batchExtractDocuments、batchDownloadDocuments、downloadDocument|
|FS-DOC-011|listDocuments、updateDocument、deleteDocument|
|FS-DOC-012|listTrashVocabularies、restoreTrashVocabularies、hardDeleteVocabularies、batchHardDeleteVocabularies、listTrashNotebooks、restoreTrashNotebooks、hardDeleteNotebooks、batchHardDeleteNotebooks、listTrashMeanings、restoreTrashMeanings、hardDeleteMeanings、batchHardDeleteMeanings、listTrashPhrases、restoreTrashPhrases、hardDeletePhrases、batchHardDeletePhrases、listTrashExamples、restoreTrashExamples、hardDeleteExamples、batchHardDeleteExamples、listTrashNotes、restoreTrashNotes、hardDeleteNotes、batchHardDeleteNotes、listTrashPronunciations、restoreTrashPronunciations、hardDeletePronunciations、batchHardDeletePronunciations、listTrashDocuments、restoreTrashDocuments、hardDeleteDocuments、batchHardDeleteDocuments、clearDocumentTrash、selectDocumentTrash、previewTrashOriginal、getTrashReader、getTrashPage|
|FS-DOC-013|getDocument、getReaderManifest、saveReadingPosition|
|FS-DOC-014|downloadDocument、getReaderManifest、getDocumentPage|
|FS-DOC-015|getReaderManifest、getDocumentPage|
|FS-DOC-016|listBookmarks、createBookmark、renameBookmark、deleteBookmark|
|FS-DOC-017|getDocumentNote、saveDocumentNote|
|FS-DOC-018|searchDocument|
|FS-EXT-001|extractDocument、createManualCandidate、correctCandidate|
|FS-EXT-002|extractDocument、createManualCandidate|
|FS-EXT-003|updateDocument、parseDocument、extractDocument|
|FS-EXT-004|lookupDictionary、getCandidate、getCandidateOccurrences、createManualCandidate、correctCandidate、reviewCandidates|
|FS-EXT-005|listCandidates、getCandidate、createManualCandidate、reviewCandidates|
|FS-EXT-006|listCandidates|
|FS-EXT-007|getHomeCounts、listCandidates、getReviewCounts|
|FS-EXT-008|reviewCandidates|
|FS-EXT-009|reviewCandidates、undoCollection|
|FS-EXT-010|listCandidates、getCandidateOccurrences|
|FS-EXT-011|batchExtractDocuments、extractDocument|
|FS-EXT-012|listCandidates、getCandidate、reviewCandidates|
|FS-HOM-001|getDailyGoal|
|FS-HOM-002|getDailyGoal|
|FS-HOM-003|getHomeCounts、getHomeProficiency、getReviewCounts|
|FS-HOM-004|recordNotebookVisit、getRecentNotebooks、getRecentDocuments、getReaderManifest、saveReadingPosition|
|FS-HOM-005|getHomeCounts、getRecentNotebooks、getRecentDocuments|
|FS-LRN-001|learningAvailability、startLearningSession|
|FS-LRN-002|getCurrentLearningCard、reviewPreviousCard、revealLearningCard、submitLearningFeedback、skipLearningCard|
|FS-LRN-003|getActiveLearningSession、startLearningSession、getLearningSession、getCurrentLearningCard、skipLearningCard、pauseLearningSession、resumeLearningSession、heartbeatLearningSession、reconcileLearningSession、endLearningSession|
|FS-LRN-004|getActiveLearningSession、startLearningSession、getLearningSession、revealLearningCard、submitLearningFeedback、pauseLearningSession、resumeLearningSession、heartbeatLearningSession、reconcileLearningSession、endLearningSession、takeoverLearningSession|
|FS-LRN-005|submitLearningFeedback、getFeedbackReceipt|
|FS-LRN-006|learningAvailability、startLearningSession|
|FS-MST-001|learningAvailability、submitLearningFeedback|
|FS-MST-002|submitLearningFeedback|
|FS-MST-003|submitLearningFeedback|
|FS-MST-004|submitLearningFeedback、pauseLearningSession、resumeLearningSession、heartbeatLearningSession、reconcileLearningSession、endLearningSession|
|FS-MST-005|submitLearningFeedback|
|FS-MST-006|submitLearningFeedback、getLearningHistory、getStatistics、getHomeProficiency|
|FS-NB-001|listNotebooks、createNotebook、getNotebook、updateNotebook、recordNotebookVisit、addNotebookWord、addNotebookWords|
|FS-NB-002|listNotebookWords、addNotebookWord、removeNotebookWord、removeNotebookWords、orderNotebookWords|
|FS-NB-003|getVocabularyNotebooks、deleteNotebook、restoreNotebook、listNotebookWords、removeNotebookWord、removeNotebookWords、restoreTrashVocabularies、restoreTrashNotebooks、restoreTrashMeanings、restoreTrashPhrases、restoreTrashExamples、restoreTrashNotes、restoreTrashPronunciations、restoreTrashDocuments|
|FS-SET-001|getSettings、updateSettings|
|FS-SET-002|getSettings、updateSettings、resetSettings|
|FS-SET-004|lookupDictionary、getSettings、updateSettings|
|FS-SET-005|getDailyGoal、getSettings、updateSettings|
|FS-SET-006|getSettings、updateSettings|
|FS-SET-007|getStorageQuota、createDocumentUpload|
|FS-SET-008|createExport、getExportResult、downloadExport|
|FS-SET-009|downloadImportTemplate、createImport、getImportPreview、editImportRow、confirmImport、getImportResult|
|FS-SET-010|cancelTask、createImport、getImportPreview、editImportRow、lookupImportRow、confirmImport、getImportResult|
|FS-STA-001|submitLearningFeedback、getStatistics|
|FS-STA-002|pauseLearningSession、resumeLearningSession、heartbeatLearningSession、reconcileLearningSession、endLearningSession、getStatistics|
|FS-STA-003|getTrend|
|FS-STA-004|getHeatmap|
|FS-STA-005|listLearningHistory、getLearningHistory|
|FS-STA-006|listLearningHistory、getLearningHistory|
|FS-STA-007|listLearningHistory|
|FS-TSK-001|getTaskSummary、listTasks|
|FS-TSK-002|getTaskSummary、listTasks、getTask、markTasksRead|
|FS-TSK-003|getTask、cancelTask、retryTask、createImport|
|FS-TSK-004|listTasks、deleteTaskHistory、clearTaskHistory|
|FS-TSK-005|deleteDocument、batchDeleteDocuments、listTasks、getTask、cancelTask、retryTask|
|FS-UX-003|batchDeleteVocabularies、addNotebookWords、removeNotebookWords、batchRestoreVocabularies、batchHardDeleteVocabularies、batchRestoreNotebooks、batchHardDeleteNotebooks、batchRestoreMeanings、batchHardDeleteMeanings、batchRestorePhrases、batchHardDeletePhrases、batchRestoreExamples、batchHardDeleteExamples、batchRestoreNotes、batchHardDeleteNotes、batchRestorePronunciations、batchHardDeletePronunciations、batchRestoreDocuments、batchHardDeleteDocuments|
|FS-VOC-001|lookupDictionary、listVocabularies、createVocabulary、supplementVocabulary|
|FS-VOC-002|getVocabulary、listMeanings、createMeaning、getMeaning、updateMeaning、orderMeanings、listPhrases、createPhrase、getPhrase、updatePhrase、orderPhrases、listExamples、createExample、getExample、updateExample、orderExamples、listNotes、createNote、getNote、updateNote、listPronunciations、createPronunciation、getPronunciation、updatePronunciation、orderPronunciations、copySystemMeaning|
|FS-VOC-003|listVocabularies、batchDeleteVocabularies、listNotebookWords|
|FS-VOC-004|lookupDictionary、createVocabulary、supplementVocabulary|
|FS-VOC-005|getVocabulary、getVocabularyNotebooks、listMeanings、createMeaning、getMeaning、updateMeaning、listPhrases、createPhrase、getPhrase、updatePhrase、listExamples、createExample、getExample、updateExample、listNotes、createNote、getNote、updateNote、listPronunciations、createPronunciation、getPronunciation、updatePronunciation、getSource、getSourceChain、getReaderManifest、saveReadingPosition|
|FS-VOC-006|createVocabulary、reviewCandidates|
|FS-VOC-007|createVocabulary、deleteVocabulary、listTrashVocabularies、restoreTrashVocabularies、listTrashNotebooks、restoreTrashNotebooks、listTrashMeanings、restoreTrashMeanings、listTrashPhrases、restoreTrashPhrases、listTrashExamples、restoreTrashExamples、listTrashNotes、restoreTrashNotes、listTrashPronunciations、restoreTrashPronunciations、listTrashDocuments、restoreTrashDocuments|

未映射为专门接口的设备与共享交互（例如SET-003主题/密度、DOC-014/015本地缩放排版、UX-001/002/003跨模块反馈与异常）应由M3-08保留，不能仅凭编号匹配宣称已覆盖。质量项、BR/P、字段级约束、异常分支和AC逐条映射由M3-10闭合。此轮没有外部验证器、客户端SDK生成或真实接口测试；API-R01–08见API-DESIGN.md。

2026-12-12 v0.1-recheck：93个功能/技术主题编号与96主链对应；未单列专门接口的FS-SET-003、FS-UX-001、FS-UX-002为设备与跨域交互，需M3-08验收。增加路径模板等价性检查，明确选择oneOf、未分类范围、响应短期证明字段及二次确认；仍不代表原子需求全部覆盖。

## M3-10 v0.2-review 核查
{"tables":54,"operations":215,"paths":182,"schemas":138,"refs":2726,"pending":64}；本地引用、operationId、路径等价模板/参数、required属性、JSON序列化机械检查零错误；非独立OpenAPI validator、非业务测试。新增回执操作getDeletionReceipt（ACC-009/DAT-001/002）。现有主题接口责任编号93个，设备及共享交互仍由FE台账承担。未解决字段语义、批量pending、供应商和恢复协议，见M3-10-AUDIT.md。

## M3-10-R1 v0.3-review
{"tables":56,"operations":218,"paths":185,"schemas":143,"refs":2787,"pending":94}；JSON回读前机械检查本地ref、operationId、路径/参数/security引用、required、56表与ERD名称通过；新增3操作：setLearningSessionAutoPlay、getOwnedDeletionStatus、getOwnedDeletionBatch。此为结构核查，不是独立OpenAPI validator、DDL或真实接口测试。原215操作为历史R0。

R1最终结构统计 {"tables":56,"operations":218,"paths":185,"schemas":144,"refs":2771,"pending":94}。两轮机械检查通过；局部Draft202012Validator手工转录8个Schema和27样例通过，非整份OAS验证。见M3-10-R1-VALIDATION.md。

R2机械核查：218操作/185路径/144Schema/2771引用/94待域审。R1完整远端文件以官方OAI 2022-10-07外层Schema自编评估器检查0错误，5个破坏样例拒绝；非独立完整标准validator，内部Schema/format未验证。R2待Harness锁SHA独立校验，详M3-10-R2-DECISION-PACK.md。
