# AGENTS.md

## 项目

Vocabulary Matrix V1.0，当前处于 **M3 正式技术设计阶段**。M2 已于 2026-12-11 获产品负责人批准通过，PR #8 已合并至 v1.0-dev。M3 仅授权设计、核对及契约审查；未授权 M4 后端实现、采购、正式部署或合并 main。

- 仓库：`Amumu48168/vocabulary-matrix`
- 稳定基线：`v0.9.0` / `main`
- 当前开发分支：`v1.0-dev`
- 当前任务入口：GitHub Issue `#9`（M3 技术设计）；#6、#7 已完成并关闭；#10 为上线后非关键视觉优化。
- M2 已验收候选：`84fe7f7eac7d752221ac2c56127e62d072237d6c`；合并基线：`e31f6125f6322ff484d120657802a48e8c2a2516`，文件树一致。参见 [M2 验收记录](docs/v1/M2-ACCEPTANCE.md) 和 [M3 设计入口](docs/v1/m3/README.md)。
- 公开介绍：`/v1/welcome`
- 登录注册：`/v1/login`
- 首页工作台：`/v1/home`
- 词汇导入：`/v1/data/import`
- 数据导出：`/v1/data/export`
- 个人词库：`/v1/vocabulary`
- 单词本：`/v1/notebooks`
- 学习中心：`/v1/learning`
- 文档库：`/v1/documents`
- 文档回收站：`/v1/documents/trash`
- 阅读器：`/v1/documents/:documentId/reader`
- V0.9 入口：`/home`

D1–D6、A5.14 UI/UX、Run #17 与 Harness 独立复审已完成，用户正式批准 M2。下列 D1–D6 及 M2-UX 规则是已验收前端行为和历史阶段约束；不得用模拟实现取代冻结产品需求、正式安全规则或 M3 尚未批准的技术契约。

## 产品边界

- 冻结需求、验收标准与设计基线不得擅自修改；当前以本地获批 VM-V1-BASELINE-001 为准。
- D4 只做文档库、导入、阅读、提取、候选审核、任务中心切片、回收站及共享词库/学习联动。
- D5 只做首页工作台、共享统计/最近记录与业务路由筛选。
- D6 实现公开介绍、统一认证、个人账户安全、六类设置、词汇导入导出、统一任务中心与账户级模拟隔离；不进入 M3，不新增一级导航或独立任务页。
- M2 前端基线不接真实后端/认证/词典/音频/真实 PDF；M3 设计这些已冻结的真实能力，但不提前接入服务或写后端实现。LLM/RAG/OCR 不因 M3 启动而自动纳入范围。
- A5.14 视觉方向已获认可：白昼透明玻璃、品牌 #38BDF8、主 CTA 135° #7DD3FC → #38BDF8；不得擅自改回暗灰/紫粉或大范围蓝底。
- 词库/单词本四业务列为词汇｜熟练度｜词性｜释义，固定 46px，无用户可见分页，50 条增量加载；详情/管理保留完整内容与操作。
- V1 用户文案统一“单词本”；notebook 实体、ID、关系、存储、路由和导入导出兼容格式不破坏性迁移。
- 认证、验证码、通知、任务、文件存储与账户权限均为合成前端原型，不是生产安全边界。
- V0.9 原有路由、数据、页面和主题必须保持可用。

## 隔离模拟存储

- 业务存储统一按账户命名空间：`<base>::<accountId>`，仅开发测试桥可建立合成 fixture 会话。
- 词库：`vm-v1-library-v1::<accountId>`，版本 1。
- 学习：`vm-v1-learning-v1::<accountId>`，版本 2。
- 文档库：`vm-v1-documents-v1::<accountId>`，版本 2（撤销快照/内容身份 schema）。
- 账户设置：`vm-v1-settings-v1::<accountId>`；导入导出任务：`vm-v1-data-tasks-v1::<accountId>`。
- 账户注册表：`vm-v1-account-registry-v1`；会话记录：`vm-v1-account-sessions-v1`；当前会话 ID：`vm-v1-current-session-v1`；活动账户：`vm-v1-active-account-v1`；种子标记：`vm-v1-account-seeded-v1:<accountId>`。
- 密码只保存浏览器 SHA-256 模拟派生哈希；不保存明文密码或真实验证码。
- 最近单词本访问：词库单词本对象可选 `lastVisitedAt`；首页不另存最近列表或统计。
- 设备显示偏好：`localStorage['vm-v1-preferences-v1']`（主题/密度/侧栏，跨账户保留）。
- 阅读器设备偏好：`localStorage['vm-v1-reader-device-v1']`、排版 `vm-v1-reader-typography-v1`（跨账户保留）。
- 文档列表返回上下文：`sessionStorage['vm-v1-documents-view-v1']`（含候选筛选）。
- 首页数据只由 library/learning/documents store 与现有设备偏好派生，缓存/统计不得写入静态假数据。
- 账户切换/退出/注销必须先停止旧任务/计时与异步写入并重载目标命名空间；不得只隐藏 UI 继续写共享 store。
- 学习设备：`sessionStorage['vm-v1-learning-device-v1']`。
- 与 V0.9 的 `vm-prototype-state-v1`、主题 key 完全隔离，仅合成/脱敏数据。
- 重置：开发测试桥 `window.__VM_V1_TEST__.useFixtureAccount()` 显式恢复合成 fixture；随后可用 `library.resetSeed()`、`learning.resetAll()`、`documents.resetSeed()`、`taskCenter.resetDataTasks()`。删除账户命名空间 key 后刷新可得到该账户空态。
- 生产构建无测试桥/自动 fixture，未登录业务路由被守卫拦截。
- 文档原件不是真实服务器存储：PDF 仅元数据+模拟页；TXT 实际小文本；配额为模拟账户额度。

## 技术规范

- 保持 Vue 3 + TypeScript + Vite + Element Plus + Pinia、`src/v1/` 与 `/v1/*` 隔离。
- 共享状态：`stores/library.ts`、`stores/learning.ts`、`stores/documents.ts`。
- 文档纯提取/日期/编码逻辑在 `src/v1/documents/`，页面不得重复状态机。
- 任务由页面 tick 与确定性测试时钟推进；不伪造后台执行/ETA/日志。
- 首页 `src/v1/home/selectors.ts` 只做纯派生；熟练度、掌握、P-09 计数、最近排序复用共享算法，不复制业务状态。
- A5.14 设计令牌与全局覆盖集中在 `src/v1/styles/ux-a5.css`；页面标题/搜索/主操作由 `stores/chrome.ts` 与顶栏协作。
- 词库列表释义必须聚合全部有效释义并单行省略；不得为视觉在行内重复创建词汇或伪造逐释义词性。
- 词库加载用 50 条 token 化增量/触底加载，搜索筛选在全量有效词汇上执行；不得恢复假分页或只搜已加载。
- 阅读器中文档高亮颜色只表达候选审核状态，不使用熟练度颜色；手选以 DOM Range 实际偏移为准，来源/候选/搜索定位到具体位置。
- 文档来源不可变；D2 来源真实跳转模拟阅读器；删除/恢复只影响可用性快照。
- 不伪造真实 PDF 解析、OCR、通用 NLP、词典、音频、服务端锁或容量预留。

## D3 遗留要求

- P-02：按实际最终处理阶段判断；复习或主队列的最终末项仍失效才 `remaining-invalid/ended`；主队列末项失效但复习项正常完成、或末项正常为 `completed-with-invalid`。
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

## D6 关键规则

- 三渠道统一账户；同一渠道稳定 ID；验证码/微信/通知均为合成夹具；不采集真实凭据、不存明文密码/令牌。
- 敏感操作需重新验证；占用渠道/最后有效方式限制；注销需二次确认并清理该账户命名空间，其他账户/设备偏好/V0.9 不受影响。
- 六类设置按账户/设备作用域；默认提取只影响新文档；阅读设备偏好与阅读器双向同步；恢复默认不改业务/资料/凭据/会话。
- 导入必须真实解析并生成可编辑预览；缺释义人工补充或跳过；确认逐项真实写入；取消保留成功项；重试重新校验不重复成功项。
- 导出按有效业务数据实际生成 CSV/JSON；CSV 防公式注入；文件 24 小时且账户/会话所有权校验；不是完整备份。
- 统一任务中心聚合解析/提取/导入/导出；历史 30 天，活跃/待操作不清理；取消/重试/未读/筛选真实；不伪造后台执行。

## D5 关键规则

- 首页固定顺序：今日目标与继续学习 → 四快捷入口 → 四统计 → 五级熟练度 → 最近单词本 → 最近文档。
- 四项统计：有效词库去重总数、已掌握数（独立状态）、有效单词本数、有效文档待审核候选数；P-09 关联待处理单独标明并定位，排除删除文档。
- 首页最近文档入口一律从头打开，未交互不覆盖已保存进度；文档库普通入口恢复位置，来源跳转精确 occurrence/offset，回收站只读不写。
- 最近单词本按真实 `lastVisitedAt` 排序，改名/任务不更新访问；未访问项不伪造访问。
- 首页目标读共享当日有效反馈去重词数；停用只隐藏进度，不停止记录、不限制学习。
- D4 遗留：撤销按操作序号与共享词依赖分组；未关联候选按实际词库显示收录；PDF 夹具必须显式内容身份；P-02 按最终处理阶段判断。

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
npm run d5:rules
npm run d5:smoke
npm run d6:rules
npm run d6:smoke
npm run ux:rules
npm run d1:contrast
node scripts/smoke-test.mjs
```

必须区分实际通过、模拟实现、未测项和阻塞；不得用标题存在或静态图表代替真实断言。

## Git 边界

- 只在 `v1.0-dev` 提交和推送。
- 不修改/合并/强推 `main`，不移动 `v0.9.0`，不执行 destructive reset/clean。
- 不自动合并，不上传私有基线、真实用户文档或密钥。M2 PR #8 已经明确授权合并，不能推定后续 PR 或 M4 实施也已授权。M3 仅文档及设计审查，保留 M2 源码基线。
- 提交前审查公开内容、构建缓存、临时 Chrome 和 `.tmp`。

## 当前验证基线

- D1：`scripts/d1-smoke.mjs`（38）
- D2：`scripts/d2-smoke.mjs`（43）
- D2 复核：`scripts/d2-review-smoke.mjs`（28）
- D3 规则：`scripts/d3-rules-test.mjs`（24）
- D3 定向复核：`scripts/d3-review-smoke.mjs`（25）
- D3 E2E：`scripts/d3-smoke.mjs`（27）
- D4 规则：`scripts/d4-rules-test.mjs`（45）
- D4 E2E：`scripts/d4-smoke.mjs`（24）
- 对比度：`scripts/d1-contrast.mjs`（19 静态色值）
- V0.9：`scripts/smoke-test.mjs`（32）
- D5 规则：`scripts/d5-rules-test.mjs`（12）
- D5 E2E：`scripts/d5-smoke.mjs`（34）
- D6 规则：`scripts/d6-rules-test.mjs`（42）
- D6 E2E：`scripts/d6-smoke.mjs`（29）
- M2-UX 规则：`scripts/ux-rules-test.mjs`（28）
- M2-UX 截图：`scripts/capture-m2-ux-screenshots.mjs`（Run #17：55 张开发截图、80 项几何断言）
- 生产隔离：`scripts/production-isolation-test.mjs`（19；13 张 CI 生产截图）
- D4 报告：`docs/v1/D4-IMPLEMENTATION-REPORT.md`
- D5 报告：`docs/v1/D5-IMPLEMENTATION-REPORT.md`
- D6 报告：`docs/v1/D6-IMPLEMENTATION-REPORT.md`
- UX 变更记录：`docs/v1/UX-CHANGE-RECORD.md`
- M2-UX 报告：`docs/v1/M2-UX-IMPLEMENTATION-REPORT.md`
- D4 截图：`docs/v1/screenshots/d4/`
- D5 截图：`docs/v1/screenshots/d5/`
- D6 截图：`docs/v1/screenshots/d6/`
- M2-UX 截图：`docs/v1/screenshots/m2-ux/`（39 + 响应式/深色兼容补充）

## M2-UX 关键规则

- 设计基准只使用本地已核验 A5.14 HTML + 39 张截图；不把独立 HTML 替换正式 Vue 应用、不提交私有设计包。
- 词库/单词本恰四业务列，固定 46px、单行省略、熟练度居中 N%；详情承载完整词性/释义/来源/子内容/单词本/添加时间。
- 搜索/筛选/排序在全部有效词汇上计算；首批 50、触底/按钮追加 50，不显示分页；过滤清选、排序保留、选择数显式、失败保留已加载。
- 逐释义词性/多词性模型超出当前冻结结构时记录待决策，不做破坏性迁移、不捏造词性。
- 1440×900 至少 14 完整行、1280×800 至少 12；390px 无页面横向溢出；实际可见行数由 ux:rules 测量。
- 深色仅保留兼容可用性，正式方向未定；玻璃对比度/焦点/减少动画必须可验证，不用视觉隐藏模拟失败或安全限制。
- 旧测试若与原分页/六列/密度冲突，必须按 UX-CHANGE-RECORD 映射为等价或更强断言，不能删除业务规则。
