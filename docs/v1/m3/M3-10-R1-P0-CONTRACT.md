# M3-10-R1｜P0核心命令与事务契约（v0.3-review）
2026-12-12。基于本轮实际读取冻结包（SHA256 e493627e33a6e1d65d52d41b0d7bb9fb634c8bb4669eec497630eb2a68ccfa10）的FS/BR/IX/AC/RP/P01–03/07/10、历史DB/API V1.3（实际V1.2修订优先）、M2源码及UX-CR01–05、R0与M3-06/09。此稿明确候选实现规则，不替代产品批准；未批准M3、未授权M4。R1已合并到openapi.json、字段目录/ERD/迁移；最终为218操作/185路径/144Schema、56候选表，94个待域审操作（扩大标记是诚实暴露复审范围，不代表新增功能）。完整DDL、逐操作错误状态、跨存储安全和真实外部前置验证尚未完成。

## 1. C01 认证命令状态与幂等
继承ACC-001–009、BR-ACC-001/002。推荐ADR-009不透明Cookie，尚未批准取代历史JWT；15–128码点口令、Argon2id、邀请码、验证码/限流参数亦待批准。基础渠道推荐邮箱不取消P2微信/手机及安全通知。
| 命令 | 前置、状态与事务 | 结果与失败 |
|---|---|---|
| GET /auth/preauth | 仅建立短期随机Cookie上下文、公开context_id、CSRF，存秘密摘要；真实登录不被无声注销；隔离有效期限和限流 | preauth不具业务授权，旧已关闭上下文不再发送验证；不缓存私有响应 |
| challenge send/verify | login/registration/link_existing/reset必须预认证；bind/reauth必须当前真实会话+context；CSRF、用途、目标、有效期、计数、provider可信结果；发送预登记收据后外部I/O，核对同挑战结果 | 发送不枚举账户；错误/过期/消费/限流真实状态；同key不得重复发送；未知供应商结果进入待确认/冷却，不盲重发 |
| /auth/login | proof仅允许相应login/registration目的；password仅已绑定email/phone；验证后锁目标账户及身份，当前版本/状态重检；绑定身份建立会话，未绑定只能取得新身份ticket | 不让新渠道证明已有账户；无效密码/账号泛化401；不储存Cookie/secret作幂等响应；丢响应先/me，未登录则重新验证，不重放旧秘密 |
| register | preauth及ticket有效、目标未占用，策略C批准后邀请码有效；账号、初始设置、空业务、渠道、session和ticket/invite消费同事务；身份唯一竞争失败全回滚 | 201真实新UUID；无seed或旧数据；重复已提交但Cookie丢失需重新认证已创建身份，不重复建账户 |
| link-existing/proof、link-existing | 新身份ticket与已有身份独立认证；已有证明purpose=existing_account，绑定同preauth、ticket ID、真实user/身份/auth版本；两身份锁/约束按固定顺序；同事务消费两证明并绑定 | 已占用拒绝，不暴露他人账户；不能借用新渠道proof，不允许账户合并。若已有账户同kind已有不同身份，走明确定义的换绑流程，不能暗中替换；最终UI分支需核对 |
| /account/reauth | 当前有效session与account.version；bind/replace同时提交新渠道证明及当前独立证明；unbind明确kind；change_password仅旧密码；set_password仅无密码且已绑定渠道；delete_account当前身份 | 返回action-specific grant（purpose=sensitive_action），服务端绑定真实目标证明ID、kind、资源版本、auth_version、session/context；不接受客户端target_digest，不发通用grant。候选5分钟一次性；最终命令校验目标/版本并消费 |
| bind/replace/unbind | 必须grant匹配具体action、目标和当前版本；绑定/换绑目标证明仍合法，最后渠道校验、身份全局唯一、旧渠道通知快照；安全日志耐久屏障按§5 | 验证失败/取消在受理前无业务变更；不静默覆盖已绑定渠道；授权失效不重试旧grant；通知失败不撤销合法变更 |
| password set/change/reset | set仅无旧密码；change必须旧密码；reset必须已绑定渠道reset证明且未消费；哈希在锁外计算、锁内重检账户及credential版本，原子写凭据与会话撤销/通知 | change保留当前会话并轮换context/秘密，其他撤销；reset全撤销、重新登录；不能自动登录。安全日志协议C07未批准前不能实施正式凭据变更 |
| logout/revoke | 会话归属与当前context、确认规则；短事务作废会话/相应敏感授权；下一写入重新校验 | Cookie清除不是服务器撤销；响应未知保留遮挡并核查，不宣称所有设备已退出 |
| /account/deletion | 重验证grant、version、二次确认、预生成operation_id和独立receipt秘密，外部prepare健康/耐久后在线失权屏障；见§5 | 202仅待最终耐久，200逻辑删除已确认；无冷静期、不能恢复访问；底层清理异步 |
每个私有命令先按当前真实Cookie验会话/owner/context，再锁账户gate→认证/授权→父级领域→子级/任务。撤销/注销提交后旧请求不可新写。读取及长下载在交付前复核。所有敏感输入不记录。preauth_contexts、auth_command_receipts新增2表：收据按(context_kind, context_id, command_kind, key)唯一，服务端独立密钥HMAC规范请求（不得持久化原密码/验证码/secret或可离线猜测的裸摘要），记录reserved/committed/failed/unknown及最小内部ID；供应商I/O前保留状态，外部重复控制按PV实证。验证码验证的响应proof丢失：只允许原上下文、同请求摘要、challenge仍可核对且未被实际消费时原子作废旧未消费proof并重签；已消费时不得再发，用户重新核实。登录成功关闭preauth，/me核实实际session；缺Cookie重新完成认证，不存/重放已发secret。登录/注册后遗留无用session按受控短期清理/撤销策略待审。普通收据不得承担认证敏感返回。当前OpenAPI对全部认证异常、provider未知结果及身份变更202未完全建模；不将C01/07标关闭。

## 2. C02 词汇、释义、来源
历史DB-06与API §Vocabulary明确唯一(user_id,language_code,normalized_word)，英语忽略大小写，NFC/去首尾/合并空白，保留标点重音；原拼写保留，非英语大小写不擅改。语言用BCP47规范标签（精确最大长度与legacy V10需审），拒绝空词；不自动把屈折/派生改写为同一词汇，文档lemma入口独立。精确实现候选固定Unicode版本、NFC后空白归一、en标签primary subtag大小写fold后再NFC；测试Abandon/abandon、重复空白、分解重音、标点/重音不同、语言/用户隔离，避免PG locale随环境改变。历史中文必填非空、英文可选；冻结P07仅要求有效非空释义，未明说是否可仅英文。本轮**改为推荐保留历史中文非空（与R0倾向中文或英文其一不同）**，因为实际原件明确；仅英文资格是需负责人确认的技术/产品边界，不虚构中文。空词用零释义且confirm_empty_meaning=true，空字符串不造假释义；批量候选/导入仍按冻结不同规则。
词典：固定许可数据版本及manifest hash，查词结果返回短期签名lookup_proof+lookup_result_id+provider_version+entry ID；签名绑定owner/context或账号版本、语言、规范词、结果摘要、有效期、purpose，后端重读同一不可变词典版本验证选中entry确在返回结果及内容一致；不能凭可猜UUID/entry ID声明dictionary来源。签名不是加密，token不含私有正文/真实凭据，禁止日志；过期重新查，仍可人工录入但不能伪装dictionary。动态供应商不具稳定结果读取时另行设计持久不可变快照，不静默信任客户端。source输入仅user_manual或dictionary证明，系统释义复制经专门copy命令，文档/导入/修改由服务端创建来源；服务端验证内容，修改原词典条目应生成实际人工修改来源链而非冒充原文。未知词/查词故障分开。P0许可与实际词典验证尚未完成。
| 命令 | 精确事务规则候选 | 关键异常/测试 |
|---|---|---|
| 普通POST词汇 | 锁账户gate，规范化，查含软删唯一键；新词+选定释义/来源/短语/例句/发音/单词本关系+0分mastery同事务；核验所有选择的归属/状态与初始meaning_index | 活跃重复409 VOCABULARY_EXISTS，引导补充；软删409 VOCABULARY_IN_TRASH引导恢复；唯一竞争同样返回；不创建空假释义 |
| supplement | 已有有效词+version；独立入口去重并新增真实内容；不覆盖同文本不同POS/已有人工 | 精确去重候选有效释义(规范化中文,英文,POS)，显式null和缺省新系统统一未知；R7历史兼容不导入；不同来源可保独立来源关系，去重不能丢来源；最终键仍需审 |
| meaning/phrase/example create/update | 同owner、有效parent、实际child版本；source非空；首次快照不变，真实内容变化建立user_modified链；无变化不增版本/更新时间/来源；校验meaning与word同一owner/父级 | 系统释义不可直接修改，先copy；复制携原版本、edited字段，无重复版本；子级不可跨父或已删写 |
| pronunciation | 仅US，IPA/audio可信HTTPS至少一项；禁止任意抓取客户端URL；字段有变化才追加来源 | 422/404/409；真实音源/许可未验证 |
| note | 每词多条同类型，内容非空，无独立来源、默认最近更新；独立删/恢复 | M2明确用法/辨析/记忆/来源，候选机器码usage/distinction/memory/source；历史四码不同，未经批准不映射旧数据 |
| list/detail/order | 词库cursor50/50，全量查询，四列/46px；所有有效释义/词性聚合；独立详情按display_order/id；首次首项，保存目标展开；order_version校验完整有效ID全集、纯重排不改content updated_at | 失败保已加载/输入；过滤清选排序保选；同排序键id稳定；变更列表不冒充快照；来源链先核关联 |
| soft/hard/restore | 词汇软删锁mastery并在同事务结算衰减再暂停，子级保持各自删除状态，关系隐藏；恢复原ID及计划；hard按§5清实时子级/关系/当前mastery、保独立历史和必要来源快照；释义软删同事务解除短语/例句meaning_id，恢复不自动连回 | 父级无效不单独恢复；冲突不覆盖；同词重建新ID；已反馈历史不被改写，原文已删除禁跳 |
版本域：资源自身version只因有效变更递增；词汇aggregate version随有效子级内容增删变更，作为supplement/父级删除等并发保护；依赖version记录真实后续引用/反馈等撤销依赖；order_version在成员有效集合或顺序变化时递增，纯排序不更新业务updated_at。子项patch仅核自身version及父级有效性，在同事务更新父聚合版本，不因无关子项改动拒绝合法独立编辑；父级删除需核聚合version。具体R1字段、response ACK/版本回传及所有错误码组合仍需逐接口审查。

## 3. C03/C04 单词本、选择及批量
| 情形 | 候选命令语义 |
|---|---|
| 单项加入 | notebook_version及vocabulary_version，锁当前本及词；复用有效词，活跃关系唯一；重复不新建；主动移除旧关系不复活，重新加生成新relationship_id及added_at |
| 单项移除 | 从本内列表返回relationship_id/version，路径仍用词汇ID，必须匹配实际关系ID/版本与本version，防旧页面移除后来重加的关系 |
| 批量加入/移除 | 冻结目标本版本、逐项真实词/关系ID与版本，重复ID整个输入422；短事务先验证目标本版本，再逐独立项savepoint检查/执行，合法项提交，失败项不覆盖；不可分割依赖组整体回滚；同一批内部自己引起的本版本变化不使后续项误判，最终返回实际结果并刷新。超大分批协议/版本推进仍待审，不截断全选 |
| 删除/恢复本和词 | 关系三条件：本有效、词有效、关系未主动移除。词软删不改关系记录，本软删标记notebook_deleted；恢复本时恢复原notebook_deleted关系（即使词仍软删，保持隐藏），恢复词时按本有效性可见；两顺序一致，不恢复user_removed。恢复原关系保留added_at/display_order，顺序并列以ID稳定；硬删清关系、不删另一端 |
| 排序/列表 | 仅有效全集，order_version确认，提交完整关系所对应唯一词ID顺序；已移除/并发新增拒绝旧全集；纯排序不改内容更新时间，新增/移除更新本及版本；来源与历史独立 |
普通批量响应历史HTTP200保success_count/failed_count/results，全部失败仍保明细，禁止用成功toast掩盖部分失败。单次100是候选传输上限非总范围，词库仅已加载选择；文档all-matched选择快照仍独立。普通命令Idempotency-Key由客户端生成，同owner/命令/键+规范摘要原子唯一；先校当前授权再重放已提交结果，异摘要409，同key进行中受控等待/重试。普通命令建议24h收据，过期并不能再次执行仍不确定的非幂等请求，必须重新查询资源/确认；长期反馈事件及可重试任务根记录独立。精确普通命令过期识别和最终HTTP错误收窄仍待C03。

## 4. C05 学习规则与数据一致性
R1参考模型由本轮独立Python运行验证，详 M3-10-R1-VALIDATION.md。冻结P01–03/07，不改M2视觉及操作。
- 创建：锁account+有效设置/选定本；按当前有效非空释义过滤；新词依据feedback_count=0而非score=0；到期未掌握且due_at<=T按最早due_at、并列稳定ID候选；自由全部有效，随机模式一次生成固定队列并持久化；quantity正整数≤可用或all，默认20/自动发音开启；已有active拒绝新建并返回本人会话。临时auto_play独立字段，新增PATCH只改当前会话，不改创建快照/全局默认。
- 单账户一个active（含暂停），owner_session_id+owner_device_id+owner_generation三者共同校验；X-VM-Device不是权限凭证。其他设备只读；接管在有效真实会话和确认后递增generation，关旧计时段并绑定新会话/设备；旧请求拒绝。同账户重新登录也要显式恢复操作权，不能用旧session_id写。
- 每个队列项固定身份/顺序/历史名称，当前内容取最新有效释义；已处理项只读，历史真实事件不改。主队列跳过和暂时失效项进入一次复核范围，恢复后未处理且有效可继续，不自动加入新词；复核再次跳过进入结束清单。若全部剩余项无效立即提前结束并记录系统原因（P02），不制造反馈、不允许再继续终态；具体失效/review子状态和上一张展示与M2核对。
- reveal返回实际session_version及owner_generation，未翻面不返释义/短语/例句；卡片有效内容并发变化需重新核验。反馈事务：认证owner gate→session/current queue item→词与mastery（统一锁顺序需DDL/并发验证），锁内校验当前可操作、version、generation、item、翻面、词仍有效；先结算应扣衰减，再按规则写feedback event、mastery、队列/进度/历史快照同事务。禁止未翻面/重复queue_item_id反馈；submission_id唯一及请求摘要校验。保存失败不推进，已提交丢响应按submission回执查原结果；回执中的session是当时快照，重新GET当前状态，不覆盖更新会话或旧设备接管后状态。
- 分数公式：认识min(100,S+10)、连续+1；不认识max(0,S-15)、连续0；跳过不改分/连续/计划/反馈计数。首次有效反馈初始化1天；提前认识仅更新分/连续；到期认识推进固定间隔；30天阶段到期认识且更新后分≥80、连续≥5才掌握，否则30天；任意不认识取消掌握并重置1天；掌握认识保持。等级0–19/20–39/40–59/60–79/80–100；掌握独立。所有间隔24h*天数，从有效反馈时刻计。衰减K=0若不足14天，否则1+floor((T-due_at-14d)/7d)；只扣max(0,K-applied)，score下限0，applied=max(old,K)，不写反馈/连续；新到期周期才重置applied。软删先结算至删除时刻，再记录暂停；恢复仅将due_at加实际暂停时长，不移动真实last_feedback_at或反馈发生时刻（M2 shiftDatesForPause还移动lastFeedbackAt；正式历史语义不能照搬该派生字段）。查询as_of同一纯投影，无GET隐式写；排序/分布与详情一致。
- heartbeat候选15秒，独立序号及服务端接收时刻，不使用普通业务收据/不递增业务version；同owner_generation只接受严格递增seq，重复无新增有效区间；后台/暂停/退出/失权/闲置5分钟停，断网保守到已证实活动界限，不凭客户端时间补记。区间用UTC实际长度，按行为时账户IANA时区自然日切段，跨午夜2/3分钟；同日重叠求并集。时区变更关闭旧段，新行为按新时区，历史日期不重算。历史目标按原行为日期快照；跳回已有日期时不覆写旧目标的具体展示/当前调整冲突需审批。
- 历史：原词ID去重计累计学习词，重建新ID不同；仅有效know/unknown计反馈及学习天数；目标可超额，关闭仍记真实事件，当前/最长连续按自然日；删除词/本不改历史，live跳转实际有效才可用；不增加逐词时长或手动清历史等未批准功能。P2统计UI后置但事件P0完整。当前DTO尚待逐字段验证真实历史及时间精度。
## 5. C07 不可逆协议与回执（待明确批准）
继承ACC-009/DAT-001/002及NQ-SEC/BAK：受理前验证失败/取消无业务变更；注销在线即时失权、不可取消、允许底层清理异步。推荐M3-09前置独立prepare方案（尚未实证，不等价原子跨存储）：
1. 用户确认前生成稳定operation_id；注销额外CSPRNG≥256bit回执秘密，客户端短期内存持有并在header提交，服务器仅存摘要，避免响应丢失后才知道回执秘密。普通硬删不发注销秘密，使用本人认证查询；批次预生成batch_id和冻结ID/版本，逐项派生稳定operation_id（服务器命名空间摘要或持久映射，须防碰撞），不同摘要同ID冲突。
2. 先检查真实权限、grant/版本、确认范围及外部日志健康；独立耐久prepare记录最小ID/版本/摘要和完整序列，不含私有内容/秘密；此记录不等于删除授权。B事务锁owner及资源重新验证，原子记录prepared与失权/冻结、消费授权。若B明确未提交且可证明则外部写abort；若未知绝不猜。注销B后全部会话失权、停任务/新写、渠道在最终安全提交前保留占用，清理任务专用权限；C/D最终解绑，之后同渠道可注册新UUID。等待不是冷静期或可撤销，未确认不得显示最终完成。
3. C使用同一operation_id外部写commit-intent并读回校验；D最终逻辑删除、历史live FK解除/合法快照保留、逻辑配额/旧导出失效、必要通知outbox同事务，返回200 committed；B已提交但C/D未确认返回202 pending_durable_confirmation或断网未知。外部不可用且B未提交拒绝受理，不消费授权；B后持续失败保持屏障、告警并重试；不能从普通500推断无副作用。E物理清理幂等，失败仍不可恢复访问。
4. GET /deletions/{operation_id}/receipt仅注销随机秘密+期限+限流，返回最小状态/no-store，不恢复旧session/泄露身份；普通硬删GET /deletions/{operation_id}本人认证；GET /deletion-batches/{batch_id}本人认证返回冻结实际项结果。批量success/failure/skipped/pending互斥，pending不算成功，202含待确认项，200最终无pending。失败批次保历史部分/全失败结构；重复提交同输入查真实结果。回执TTL候选24h，刷新丢内存秘密不承诺恢复查询；未知时不显示成功。跨库全损后的回执可用性须恢复验证。
5. 恢复按独立完整高水位重放commit-intent；未决prepare只能用可信B提交/abort证据处理，不能仅靠prepare自动删除或恢复权限；证据不足锁定可识别对象，范围不明全站维护；安全停服仍RTO失败。旧密码/身份/邀请等安全状态须独立高水位，同样先登记/证据/确认或恢复隔离，具体凭据变更、通知、回执及全部失败关闭路径尚未形成获批最终协议。当前R1只闭合回执Schema形状，不宣称解决C07；外部日志完整性及真实恢复仍阻塞。
10秒候选撤销、身份安全事件是否需要独立不可逆日志、超时及原子依赖组、批量未决记录长期保存仍需R2/后续审查。不能用安全停止服务冒充恢复达标。
## 6. 退出门槛
本轮解决具体契约缺口并产生局部验证证据；不将C01–05/07标为关闭。C01仍需ADR-009、认证未知结果/安全日志分支、资质；C02中文/英文、分类与精确去重/词典授权；C03逐命令字段/错误/外键CHECK/独立完整OAS/生成器；C04删除协议/批次超大范围；C05队列失效/时长/时区目标及真实PG；C06文件/任务与定位真实样本；C07独立日志与可恢复性实证；C08测试口径与版本；C09实际服务资格。下一轮R2重点把C07协议与剩余数据约束、完整OpenAPI验证及外部前置验证落实为可批准的决策包，避免重复写泛泛设计。所有新建议仍未批准，M4未授权。
