# AGENTS.md

## 项目

Vocabulary Matrix V1.0，当前处于 M2-D4 前端原型阶段。

- 仓库：`Amumu48168/vocabulary-matrix`
- 稳定基线：`v0.9.0` / `main`
- 当前开发分支：`v1.0-dev`
- 当前任务入口：GitHub Issue `#4`
- 个人词库：`/v1/vocabulary`
- 笔记本：`/v1/notebooks`
- 学习中心：`/v1/learning`
- 文档库：`/v1/documents`
- 文档回收站：`/v1/documents/trash`
- 阅读器：`/v1/documents/:documentId/reader`
- V0.9 入口：`/home`

D1、D2 已获有条件通过；D3 已获有条件通过并完成首批遗留修复；D4 实现文档列表/导入/阅读器/候选审核/任务/回收站与 D2/D3 联动，等待产品评审。

## 产品边界

- 冻结需求、验收标准与设计基线不得擅自修改；当前以本地获批 VM-V1-BASELINE-001 为准。
- D4 只做文档库、导入、阅读、提取、候选审核、任务中心切片、回收站及共享词库/学习联动。
- 不实现 D5/D6 完整首页/设置/导出；不新增一级导航、独立任务页或通知中心。
- 不接真实后端、认证、词典、音频、LLM/RAG/OCR 或真实 PDF 解析服务。
- V0.9 原有路由、数据、页面和主题必须保持可用。

## 隔离模拟存储

- 词库：`localStorage['vm-v1-library-v1']`，版本 1。
- 学习：`localStorage['vm-v1-learning-v1']`，版本 2。
- 文档库：`localStorage['vm-v1-documents-v1']`，版本 2（撤销快照/内容身份 schema）。
- 阅读器设备偏好：`localStorage['vm-v1-reader-device-v1']`。
- 文档列表返回上下文：`sessionStorage['vm-v1-documents-view-v1']`。
- 学习设备：`sessionStorage['vm-v1-learning-device-v1']`。
- 与 V0.9 的 `vm-prototype-state-v1`、主题 key 完全隔离，仅合成/脱敏数据。
- 重置：开发测试桥 `window.__VM_V1_TEST__.library.resetSeed()`、`learning.resetAll()`、`documents.resetSeed()`；或删除上述 V1 key 后刷新。
- 文档原件不是真实服务器存储：PDF 仅元数据+模拟页；TXT 实际小文本；配额为模拟账户额度。

## 技术规范

- 保持 Vue 3 + TypeScript + Vite + Element Plus + Pinia、`src/v1/` 与 `/v1/*` 隔离。
- 共享状态：`stores/library.ts`、`stores/learning.ts`、`stores/documents.ts`。
- 文档纯提取/日期/编码逻辑在 `src/v1/documents/`，页面不得重复状态机。
- 任务由页面 tick 与确定性测试时钟推进；不伪造后台执行/ETA/日志。
- 阅读器中文档高亮颜色只表达候选审核状态，不使用熟练度颜色；手选以 DOM Range 实际偏移为准，来源/候选/搜索定位到具体位置。
- 文档来源不可变；D2 来源真实跳转模拟阅读器；删除/恢复只影响可用性快照。
- 不伪造真实 PDF 解析、OCR、通用 NLP、词典、音频、服务端锁或容量预留。

## D3 遗留要求

- P-02：末词仍失效（含已答首词后尾部全失效）才 `remaining-invalid/ended`；失效在中间、末词正常完成为 `completed-with-invalid`。
- 改时区仅恢复原实际计时会话；暂停会话保持暂停。
- sessionProgress 按阶段/唯一项计算；复习结束剩余 0。
- 响应丢失待确认期间禁止推进；稳定提交 ID；旧设备 refresh 只读。
- D3 统计/历史快照与共享统计接口保持，不削弱原测试。

## D4 关键规则

- 文件夹单层、每账户名称唯一、保留名称校验；删除文件夹只移文档到未分类。
- 最近阅读默认排序；改名/移动/任务更新不改最近阅读；返回列表恢复筛选/排序/范围/滚动。
- 导入最多 10 份；格式/大小/密码/内容/批内重复/回收站重复/配额逐项验证；成功项不回滚。
- 解析/提取/审核独立状态；任务每文档最多一个活跃提取；删除文档阻止迟到写入。
- 手动候选不受自动过滤；增量提取保护人工修正/状态；候选去重并保留全部位置。
- 已有有效词只加来源/关系，不覆盖释义/POS/熟练度/历史；永久删除后主动新身份，不自动复活。
- 10 秒撤销按精确 batchId 只处理本次新建且无候选/词汇/来源/关系/学习等后续依赖；冲突保留并逐项提示；撤销新建词不触发用户永久删除语义。
- 内容身份按实际文本/字节哈希；同内容改名识别重复，同名不同内容可区分；PDF 不生成伪下载文件。
- 回收站恢复不自动重启任务；只读预览 store 拒绝写入。

## 验证

提交前至少执行：

```bash
npm run typecheck
npm run build
npm run d1:smoke
npm run d2:smoke
npm run d2:review
npm run d3:rules
npm run d3:review
npm run d3:smoke
npm run d4:rules
npm run d4:smoke
npm run d1:contrast
node scripts/smoke-test.mjs
```

必须区分实际通过、模拟实现、未测项和阻塞；不得用标题存在或静态图表代替真实断言。

## Git 边界

- 只在 `v1.0-dev` 提交和推送。
- 不修改/合并/强推 `main`，不移动 `v0.9.0`，不执行 destructive reset/clean。
- 不自动合并，不上传私有基线、真实用户文档或密钥。
- 提交前审查公开内容、构建缓存、临时 Chrome 和 `.tmp`。

## 当前验证基线

- D1：`scripts/d1-smoke.mjs`（38）
- D2：`scripts/d2-smoke.mjs`（42）
- D2 复核：`scripts/d2-review-smoke.mjs`（28）
- D3 规则：`scripts/d3-rules-test.mjs`（24）
- D3 定向复核：`scripts/d3-review-smoke.mjs`（22）
- D3 E2E：`scripts/d3-smoke.mjs`（25）
- D4 规则：`scripts/d4-rules-test.mjs`（40）
- D4 E2E：`scripts/d4-smoke.mjs`（24）
- 对比度：`scripts/d1-contrast.mjs`（19 静态色值）
- V0.9：`scripts/smoke-test.mjs`（32）
- D4 报告：`docs/v1/D4-IMPLEMENTATION-REPORT.md`
- D4 截图：`docs/v1/screenshots/d4/`
