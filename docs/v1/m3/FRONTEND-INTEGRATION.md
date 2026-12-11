# M3-08｜前端接入设计 v0.1-review
2026-12-12 · 待审查，非实施授权。输入：VM-V1-BASELINE-001、UX-CR01–05、M2 84fe7f7/e31f612、M3-02–07、OpenAPI 75ef2d3 及 M3-06 契约增量。冻结 P0/P1/P2 分别 M4/M5/M6，M7发布候选，M8正式发布。仅文档；不改变 A5.14 视觉基准和已确认产品规则，不接真实服务或安装依赖。所有目录、超时、轮询参数及接入方案为待审技术候选。

## 1. 实际源码核查与改造责任
本轮从远端读取 src/main.ts、src/router/index.ts、src/v1/router.ts、account/context.ts、account/store.ts、services/vocabularyService.ts、stores/library.ts、learning.ts、documents.ts、settings.ts、preferences.ts、tasks/store.ts、home/selectors.ts、登录/词库/学习会话/阅读器/上传组件及 package.json。部分长文件仅提取相关方法/持久化及定时器代码，未执行页面或穷举所有调用点。当前 package.json 仍是原型0.9.0、Vue/Pinia/ElementPlus/Vite/TS，未安装Axios、PDF.js；不把设计栈当实际依赖。
| 当前文件/模块 | 当前实际职责 | 正式接入责任 |
|---|---|---|
| main.ts | 初始化mock会话、学习；60s衰减、30s日期、500ms文档/数据任务推进、15s会话检查 | 初始化V1认证状态机，统一生命周期管理；移除所有客户端业务推进/持久化衰减计时，改只读刷新/真实学习活动；V0.9挂载不触发私有V1请求 |
| src/router/index.ts、v1/router.ts | peekSession同步路由守卫；/v1与V0.9并存 | 异步真实/me守卫、认证未知/失效/不可用分开，保持路由和六大导航；redirect仅受控V1内部路由，去掉URL expected账户ID，临时恢复意图仅内存 |
| account/context.ts、service.ts、store.ts、V1LoginView | 浏览器账户目录、凭据、会话、模拟验证码/微信，localStorage账户命名空间 | 真实预认证、三渠道、凭据/会话与重验证均服务器；删除自动填验证码、模拟微信及可绑定账户列表；主动输入既有渠道验证，不暴露目录 |
| stores/library.ts、services/vocabularyService.ts、VocabularyView/DetailDrawer、Notebook views | 本地全量词/本/子内容/来源及score；旧D1 service独立mock；loadPage用本地筛选切片+固定延迟 | API实体/列表/子区/关系/回收站；全量查询、cursor、服务端校验；移除客户端业务写和虚假延迟，核对旧service是否仍有调用再退出 |
| stores/learning.ts、learning/rules.ts/lifecycle.ts/time.ts、LearningSessionView | 浏览器建立队列、分数/衰减/反馈、暂停/接管/计时/统计 | API固定队列、owner_generation、原子反馈/回执、服务端计时及真实统计；纯函数仅测试对照/显示，不能再写分或预测成功结果 |
| stores/documents.ts、documents/fixtures.ts/extraction.ts/identity.ts、DocumentImportDialog、ReaderView/CandidatePanel | 文档原件模拟、hash/解析、提取、候选、任务、阅读/笔记/配额；读取整文件arrayBuffer | 真实上传字节/阶段、授权原件/PDF.js、page/anchor、服务端解析提取与审核、笔记版本/配额；设备阅读偏好剥离；不以浏览器fixture/hash或假文本替代 |
| tasks/store.ts、data/import-file.ts/export-file.ts、TaskDrawer、Import/ExportView | 合并本地文档与数据task、advance、预览、浏览器生成文件 | 统一后端task查询/通知/取消/重试/预览、实际字节文件下载；移除advance与客户端业务导入导出权威 |
| stores/settings.ts | 账户级localStorage和延迟模拟保存、失败重试 | API账户偏好、条件版本、真实save状态；禁止双写learning/documents副本，快照只在服务器生成 |
| stores/preferences.ts、documents中的device/reading profiles、chrome.ts、主题composable | 主题、密度、侧栏、设备阅读排版/缩放/临时导航 | 保留合法设备偏好，白名单和范围校验；与账户业务/原型私有数据隔离；chrome等临时状态随认证边界清理 |
| home/selectors.ts、Home/Stats/HistoryView | 从本地业务数组推导首页/统计 | 服务端真实聚合/分页；不从已加载词汇推断全量；纯展示逻辑保留 |
| testBridge、*.mock、fixture、R8 DEV控制、测试脚本 | 原型回归与故障注入 | 仅隔离开发/测试构建可用；正式real构建不存在mock认证/种子/测试桥及调试入口；真实接口失败不自动回退mock |
实际路由 /v1/welcome、/v1/login、/v1/home、/v1/vocabulary[/trash]、/v1/notebooks[/trash|/:notebookId]、/v1/learning[/session/:sessionId|/stats|/history]、/v1/documents[/trash|/:documentId/reader]、/v1/settings、/v1/data/import|export 均保留。/home等旧V0.9路由历史隔离，release默认入口改动另按已批准计划审查；不在本轮改变入口或导航。

## 2. 前端分层与权威
保留现有src/v1/及页面/组件名；建议增加 api/client.ts、api/types.generated.ts（最终OpenAPI批准后生成）、api/errors.ts、api/context.ts、api/domains/*、api/mappers/*、composables/useRequestScope.ts、useCursorList.ts、useVersionedSave.ts。Pinia store保留对UI稳定的选择器/视图模型，业务action改async，明确loading/ready/empty/error/saving/conflict/unknown_commit，不能把所有旧同步函数直接返回Promise而不修调用者。API DTO使用snake_case，映射为现有camelCase view model；不把ORM/通用JSON快照直接绑定DOM，不发明缺字段默认的真实成功/零计数。枚举未知有兼容错误态而非默默映射已完成；区分null/缺省/空数组、UUID/时间/版本、score与等级及掌握、审核与当前收录。
Axios为既有设计栈但未安装；M4锁定版本后用于JSON，受控fetch用于流/Range/AbortSignal及需要的上传，统一认证/错误封装，不能两个客户端各自实现不一致权限。OpenAPI 3.1草案214操作/136 Schema，62个待域审，M3-06尚有增量；生成类型与真实后端一致性检验、独立OpenAPI validator及生成器兼容性必须在M3-10/实施前完成。前端不自行扩展未批准API、硬编码假JSON字段或将草案直接生成正式SDK。建议对每个域的关键响应做运行时结构检查（尤其版本/身份/枚举），契约不符明确失败、记录脱敏request_id。开发同源proxy /api/v1，正式同源HTTPS；固定API基址不接受任意用户URL，VITE_*只含公开配置不得包含secret。非必要不增库；性能、构建和许可证见M3-09/07。

## 3. 认证生命周期、隔离与请求协议
状态机 unknown→checking→authenticated/anonymous/expired/revoked/unavailable；启动仅V1路由调用/me，公共页不等待私有数据才能渲染；并发guard共享一次检查。未确认时私有壳层/业务组件不挂载，不闪现旧账户。401确认无会话后遮挡并进入既有登录页；网络/503不是匿名或注销，显示服务不可用及重试，不清掉服务端合法业务或创建guest。用户登录成功后/me核实真实账户及context，初始化该账户空或真实数据；注册以服务器结果为准，不seed/迁移。每个已认证请求捕获{user_id,context_id,generation,route/query epoch}，X-VM-Context非凭据，Cookie不由JS读取；写请求CSRF及Idempotency-Key，版本/确认/grant与操作输入绑定，客户端不提交owner。使用不透明会话是ADR-009待批假设，若最终JWT方案改动则更新客户端协议而非产品行为。/me只用于确认当前真实会话、CSRF和context，不自动改旧请求头为新账户。
账户变化：先增加generation并遮挡旧内容，abort可取消请求/上传/Range，停止全部轮询、活动心跳、debounce/autosave、音频、任务和选择/撤销倒计时，撤销objectURL并清空stores内存、缓存、对话框、route restore、文件对象、草稿、临时搜索/选中；随后用新context加载新用户，默认首页。不能只按user_id隔离，同一账户新会话也必须换代；每次响应（含finally/错误、重试回调）确认generation和query epoch，不让旧请求的finally清掉新loading或旧成功toast显示。abort不等于服务器取消或未提交；后续服务端回执才决定结果。任何跨账户切换不能重放旧写入；旧A标签带旧context请求即使浏览器Cookie已B也被服务端拒绝。BroadcastChannel优先、storage事件候选fallback仅传失效信号，无token/用户内容；收到后暂停并/me，其他设备撤销由服务端每请求即时拒绝、焦点/轮询发现；UI发现不是服务端权限边界。
会话过期：同一页面内保留有限的原账户未提交普通草稿/已发命令摘要与原ID，隔离遮挡；停止所有发送，重新登录并用/me比对账户UUID。相同账户重新核对资源、版本、任务状态后由用户明确恢复/重试；新的auth context绝不复用旧敏感grant，不能以新ID盲重放旧反馈；已提交但响应丢失用原submission/operation key查询。不同账户/主动退出/刷新或关闭页面清草稿；不承诺刷新后恢复未保存文本。密码、验证码、短期proof、敏感确认和文件下载授权不跨重认证保留。退出命令网络未知时立即本地遮挡、阻止业务操作，提示服务器撤销尚未确认，重新连通核对/重试；不要仅清UI宣称其他设备已失权。注销202 pending最小状态回执不带私有账户数据，不用旧Cookie恢复；M3-06跨存储最终结果显示规则。无离线写入队列、PWA私有缓存、永久token/localStorage或guest fallback。

## 4. 存储白名单与 mock 退出
允许浏览器持久化：既有 vm-v1-preferences-v1 的主题/密度/侧栏；document store中的独立设备阅读profiles及设备候选面板/高亮/宽度/缩放等冻结设备偏好（需逐字段确认），稳定随机device_id（不含用户资料，不作认证证明），跨标签失效的短小无私有内容通知；按产品规则区分账户阅读位置/笔记/设置，后者服务端。只读公开静态资产可缓存；私有请求no-store，不用Service Worker/IndexedDB保存私有内容。设备偏好损坏安全默认，不影响业务写。保留V0.9自己的键与路由，不执行localStorage.clear()。现有vm-v1-library-v1、settings、账户registry/session、文档/学习/任务等账户scope私有键属于原型数据，不导入、不读取作为真实业务、不复制到新账号；正式客户端不得写这些业务键。默认保留旧原型键未读以避免擅删旧数据；是否用户明确清理旧演示数据及安全提示待M3-10，旧数据不能被公开入口或real模式渲染。对旧凭据残留风险需在切换/发布检查中明确告知并按批准的精确键策略处理，绝不清除V0.9或合法设备偏好。
建议构建/运行分离：保留已验收原型基线/隔离的mock测试入口；真实V1构建仅real adapter，开发可明确选择mock或real，默认真实集成测试real；生产不允通过query、localStorage、VITE选项或异常fallback切mock。利用独立composition root/条件编译及bundle/运行审计，而非CSS隐藏。M2 R8生产隔离只证明已知调试入口/三个标记消失，**仍是模拟登录**；real版额外删除正常登录的fixtureCode显示和自动填值、simulateWechat、availableAccountsForBinding、targetChannelsForBinding目录、mock service/store持久化/自动推进。保存历史测试并改造相应fixture为真实隔离后端数据/测试专用测试环境；禁止生产暴露测试账号、测试桥/固定OTP、clock/autoAdvance/forceFailure、可开关本地账户模式。真实API失败只展示真实错误。切换按领域完整纵向闭环，未实现领域的真实入口可明确处于开发不可用态（仅内部测试，不能作为完整发布候选），不混用mock真实数据；M7须全量已冻结功能真实可用。

## 5. 请求、并发、选择和保存
统一错误映射：401暂停并重验证；403实际拒绝/CSRF/敏感授权到期，不暴露内容；404本账户不可用，解除过期详情/选择；409保留输入，拉新版本/明确重新确认，禁止静默覆盖；422定位字段；429遵循Retry-After，禁止疯狂重发；413/415具体文件提示；503/网络未知不伪造空态/已保存。真正空态仅成功响应为空。取消/被新请求替代不显示错误toast。记录request_id、操作类型、脱敏状态、耗时，不记录私有词、文档、验证码/密码/token。
候选JSON超时10秒（查词/上传/文件另定，M3-09验证），GET幂等在网络/503有限重试并退避抖动；不自动重试403/409/422，429等服务器允许。所有mutation先生成稳定Idempotency-Key，保留原规范请求与上下文直至确定结果；重复点击锁对应操作，不锁无关页面。超时是unknown_commit，查询回执或相同key同输入、有效上下文重试；无可安全确认协议时提示重新读取，不以生成新key解决不确定性。保存成功只以服务端已提交为准，异步202显示已受理不是完成。普通确认弹窗沿用原规则，危险操作明确实际ID/范围、敏感重验证，批次部分成功只重试失败项。
列表：首次加载50，cursor绑定owner/filter/sort，搜索候选250ms debounce并支持立即清空/输入确认；新query epoch取消旧请求，返回时校验；同cursor仅一请求；追加按稳定ID去重，失败保留已加载行及retry，total/has_more来自API，禁止先拉50k再切片。默认最新添加，单词本内手动序；固定46px、四列及横向适配不改。选中用ID+版本而非行index；词库表头仅已加载匹配，过滤清选、排序保留，批量冻结实际ID及版本；文档全量匹配使用selection snapshot及count，过期重新明确选择，不能把filter再执行为删除范围。返回原列表保存内存route state（query/filter/sort/scroll anchor、已加载ID/cursor等仅同context有效），刷新/数据失效安全重新加载并定位，不持久化私有缓存；路由取消/旧实体不可用反馈，不保证还原已删除记录。M3-05每传输批100候选不限制总选择；分批操作前冻结全集，后续版本检查和真实汇总，不能把传输切片默认为用户最终批次语义。
详情按独立分区异步加载，首开首有效释义、保存后目标释义展开P10；编辑系统释义先复制，source_id不可客户端改；原子创建及来源链/恢复使用服务端结果，冲突保留表单。词性逐释义，聚合有效POS/释义和N%来自服务端；空词允许明确确认，不制造空假释义；查询未知/失败独立。保存后更新受影响DTO并按实际query刷新，不假设排序仍不变；若变更影响筛选结果，保留真实反馈及可解释移除。回收站只读列表/恢复/永久删除使用版本及确认，不以本地数组cascade替代事务。
自动保存（设置/笔记/阅读进度）：本地draft与lastConfirmed分开，每资源单飞行保存，保存中新的输入合并到后续最新draft，捕获resource/version/context；响应只更新已确认值，不覆盖更新草稿。候选debounce沿用原型近似（阅读400ms、笔记650ms；设置以当前确认行为及实测为准）；切换文档/标签/账户时停止旧定时器，正常离开可等短保存确认或提示未保存；不依赖beforeunload/sendBeacon完成需要CSRF和版本的写，关闭时无法确认就明确不能保证保存。409读取新版本让用户决定，禁止自动覆盖他人编辑；重试保留输入。设备偏好立即本地写，不发业务API；账户设置生效必须服务端确认，学习/提取快照不因后续设置更改回写历史。

## 6. 学习、统计、任务及文件专项
学习：配置/可用数/active查询真实API；创建固定队列，遇已有会话给继续/接管/结束按冻结交互。显示卡片与已翻面状态取服务器，认识/不认识/跳过按钮按当前item/owner_generation/version锁；一次反馈生成submission_id，提交中禁重复，收到实际原子结果才更新分数、进度、下一卡；失败保留卡和选择，超时查询回执，旧设备被接管立即只读/退出操作；上一张只读，不再扣加分。失效项由reconcile命令处理，不能GET偷偷写；前端播放音频为设备能力，en-US、1.0、切卡/离开取消，不假设有音源或自动播放。心跳按M3-06候选15s，只有真实活跃、页面可见、有操作权时发，后台/暂停/闲置5分钟停止；服务器决定有效区间/跨午夜/时区，前端秒表只为展示估计，历史/目标以真实API刷新，不累计本地分。网络断开停止心跳/反馈，不凭客户端时钟延长租约或写衰减。30s日期/60s衰减改服务器as_of只读刷新及真实维护，不执行reconcileDecay本地写。
首页/统计/历史：独立端点按实际范围并行有限请求（候选4并发），单模块失败只该模块错误，不把未知显示为0；累计、趋势、热力、五级分布、今日目标、最近最多3本/3份、候选pending/link_pending按冻结定义，历史保独立快照，详情跳转仅有效资源。不是由当前页词库长度推导全量。新增/反馈/恢复等操作后按失效依赖刷新，避免全应用每次全量重拉。趋势筛选不影响累计与热力；历史连续加载与日期分组一致。
文档：真实File/粘贴UTF-8进入服务端upload batch/item，前端大小/格式仅预检，服务端实际字节/hash/加密/配额为权威；使用流或浏览器文件上传进度，传输进度与解析进度分离，不在JS整读50MB+重复复制/缓存原件。最多10份、逐项重复处理/恢复/独立导入、取消及实际结果；重传从头，刷新可读持久上传状态但不能恢复丢失本地File或伪称断点续传。上传中取消须发送服务端取消命令，abort只是停止传输；丢响应查item状态。满额重复检测按M3-06受限协议。解析/提取配置及部分页失败/重试服务端任务，不使用documents/extraction.ts本地假结果。
阅读器：保留四入口、现有三栏与A5.14排版，PDF.js候选真实同源fetch/Range带context、传输取消、原件hash/页世代/实际选区一致，不能用本地模拟页替代；原色、缩放、旋转、懒加载、文本阅读器布局保留。受控下载（同源fetch、Blob/objectURL短寿命或经审查原生受控协议）不得将私有token放URL，不用裸<a/img>绕过context，文件名来自安全Content-Disposition；大导出流和内存边界需M3-09验证。回收站严格只读；来源定位/首页从头不在打开时覆盖已有阅读位置，首页实际阅读后的保存、来源转正常阅读遵守P08/M2。DOM Range UTF16偏移转换到服务端code point及对应text/page hash/原始几何，不能猜重复词；锚点无效提示实际失效，保独立来源快照。笔记、书签、位置版本化保存，候选审核五态与collected独立，撤销10秒以server_time/expires_at计算剩余（估计时钟偏差），服务端最终裁决，不用本地整个库快照回滚。
任务中心：替换main.ts 500ms advance以及文档/数据store各自模拟进度为统一 /tasks、/tasks/summary、/tasks/{id} 读查询；候选前台活跃2s、空闲10s、后台暂停/降频，重新可见立即刷新，网络退避有界，避免多tab/组件重复定时器；具体SLA/负载M3-09。没有活跃任务不高速轮询；任务详情、待操作、历史游标按真实响应。打开仅标记实际展示event_version已读；并发新事件不吞，若M3-06增量未合并不能假设当前OpenAPI字段存在。取消后显示实际取消阶段/终态、已完成项保留；重试新task ID，不能本地重开旧任务。import真实CSV/JSON文件及服务端预览版本/补释义/确认、失败项和历史；export只请求服务端生成，24h下载与30d历史独立，过期明确重新生成，删除/失权禁止旧链接，不在客户端组装正式导出。
## 7. 接入切片、测试与关闭标准
不按照页面数量逐个改完再首次联调，按纵向业务依赖：
|阶段|建议接入顺序（M3-10批准后）|实际完成门槛|
|---|---|---|
| M4/P0 | API客户端/认证guard/context→词库及来源/释义→单词本/恢复→学习反馈与恢复/必要首页设置 | 真实PG、已接入真实认证渠道、两账户越权/跨标签、50k列表、原子学习、版本/重试；未完成领域不混入mock |
| M5/P1 | 上传/文件/配额→解析/任务→阅读/位置/候选→审核/关联/撤销 | 真实原件/部分失败/并发配额、精确定位、真实提取、重试、软硬删除与P0回归 |
| M6/P2 | 全渠道/安全通知、统计首页/完整设置、导入导出、其余正式体验 | 所有冻结功能真实完成，许可/资质及全量权限/异常、任务和文件回归 |
| M7 | 完整发布候选、环境与真实验证 | M3-09质量、安全、供应商及灾备门禁；不把UI mock通过当真实验收 |
| M8 | 经明确授权正式发布 | 部署验证与观察，非本轮授权 |
验收需要三层：API schema/DTO mapper/请求生命周期单测；真实后端+真实PG集成（不只拦截HTTP mock）；浏览器真实流程、视觉与几何回归及异常注入。保留 M2 Run17 450/450业务/静态对比度、80几何、55开发截图+19生产隔离及V0.9基线作为历史比较，不宣称真实版已通过同一计数；原mock测试独立运行，真实测试另建矩阵、逐AC对照，脚本可合法改为真实测试路径而不得删弱断言。M3-08独立追溯SET-003、UX-001/002及跨域UX-003；AC/NQ原子级完整闭合在M3-10。关联 FRONTEND-INTEGRATION-VALIDATION.md。
## 8. 待审决策与依赖
FE-R01 real/mock构建隔离、Axios/fetch统一封装、类型生成工具和锁版本；FE-R02认证context生命周期与同账户草稿/回执、预认证/注销；FE-R03原型存储键精确处理及设备白名单（不清旧V0.9、不自动导入）；FE-R04列表游标/全量选择、批次幂等及字段/错误；FE-R05学习真实计时、反馈回执、心跳与旧设备；FE-R06上传/Range/原生下载及锚点/页面版本；FE-R07通知事件/任务轮询/取消、导出及清理；FE-R08真实依赖版本/性能/多浏览器/无mock构建。依赖M3-06候选5补表和API增量、M3-07真实供应商验证、M3-09安全/性能/测试；参数及技术变更在M3-10集中确认。没有运行typecheck/build、启动浏览器、安装Axios/PDF.js、执行真实后端或改动源码，现有mock/测试入口仍存在，仅设计退出方式。下一项M3-09测试、部署与运维。
