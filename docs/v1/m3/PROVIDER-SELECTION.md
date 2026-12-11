# M3-07｜外部服务选型与能力验证计划 v0.1-review
2026-12-12。继承策略 C（先个人与少量邀请用户）、VM-V1-BASELINE-001、M3-02/03/04/05/06及此前部署选型准备。仅公开文档/许可证初筛和候选预算，不开通、充值、购买、调用计费API、安装依赖、上传真实文档或使用生产密钥；未实际检查用户资质、浏览器语音、服务器线路、模型样本、恢复效果。不把公开规格当可用性/SLA/商业授权证明。M4未授权。冻结M4=P0、M5=P1、M6=P2、M7发布候选、M8发布。

## 1. 候选矩阵
|能力|优先候选 / 备选|公开资料状态|实际准入|
|---|---|---|---|
|服务器|腾讯云香港轻量2c4GB/70GB；同类海外或通用型比价|官方当前价格表90元/月，30Mbps峰值、2048GB月流量；香港入门型不保证内地跨境质量|待购买页实际报价/实名可用区域、访客网络、真实PG/PDF混合压测；初期2c4GB只是容量假设|
|域名/HTTPS|自有域名、Nginx、Let's Encrypt ACME|免费证书；域名与续费另外计价|所有域名/证书/续期/邮箱DNS由用户确认；不假设已有域名，不承诺固定证书寿命；目标地区适用的注册/备案/隐私要求另审|
|邮件验证码及安全通知|Resend；备选符合实际资质和送达需求的邮件服务|免费3000封/月且100封/日；发送自有域名需验证|可注册/支付资格、SPF/DKIM/DMARC、收件服务及送达、限额和重试，未验证|
|手机号验证码|阿里云 PNVS 短信认证API|官方面向个人开发者接入指南；系统托管验证码、签名/模板；首档0.06元/次，按运营商成功回执计费，核验免费|实际个人实名认证、目标地区号码、模板允许用途/有效期/失败次数/重发、服务端验证、防重放、账单核验，未开通|
|安全通知短信|阿里云普通SMS或具合法资质的替代服务|PNVS仅认证验证码，不发任意通知；普通SMS个人自用签名实名报备受限|**阻塞**：实际企业资质或合法授权/合格替代商；密码/渠道变更和注销通知真实送达；不假称PNVS可发通知|
|微信网站扫码授权|微信开放平台官方网站应用|公开第三方接入指南要求资质认证及网站应用审核；本轮官方站及指定开发文档未能打开，不能确认个人账号当前资格、费用、域名审核及scope|**阻塞**：在官方控制台核对合法主体、网站应用审核、授权回调、AppID/Secret权限、费用和实际微信身份；不采用个人号/模拟扫码/非官方接口绕过|
|英汉词典|ECDICT 本地版本化数据；备选合法许可英汉数据/API|上游仓库MIT许可证；有词形相关字段；完整数据来源、逐数据集许可及词条质量仍须审计|可合法分发/使用指定版本；来源/语言/词性/中文有效释义、独立条目引用、查词未知/失败及覆盖率测试；不抓未经许可商业词典|
|美式发音|浏览器Web Speech en-US；优先设备可用本地语音；备选获许可词典音频或正式TTS供应商|浏览器API可枚举当前设备语音并监听变化，不保证每机有美式音源/自动播放|支持浏览器实测可用性、音质、语速1.0、切卡取消和播放失败提示；无en-US不能静默英式代替；正式音频权限/提供方许可/隐私待核|
|PDF阅读|PDF.js 本地同源前端渲染候选|上游Apache-2.0|真实原件、分页/缩放/原色/旋转/Range、授权context和精确选择；不等于后端解析正确|
|PDF文本/位置|pypdf（文本/预检）；pdfplumber+pdfminer.six（字符位置对照）|pypdf文档明示复杂PDF坐标可能错误；pdfplumber MIT项目提供字符/位置工具|选用同一可验证文本/位置契约；真实复杂样本逐位置检验；无法可靠定位明确提示，绝不伪造；扫描件无OCR|
|英文分词/POS/词元|spaCy en_core_web_sm 本地；ECDICT词形字段及版本化规则对照|spaCy项目及该候选模型卡标MIT；模型组件/版本/数据来源与依赖仍审计|屈折/派生、上下文词性、停用词/专名、短语与原文位置、资源压力；不引入生成式AI或外部文档上传|
|备份及独立删除日志|Cloudflare R2 Standard，独立私有bucket及凭据；备选其他独立对象存储|官方支持条件写、强一致性、bucket locks；实际管理员仍可能改配置，不能假设合规WORM；2027价格调整|**安全准入**：实际账户/权限、条件创建、保留、完整清单/高水位、读回和故障恢复；独立密钥与恢复控制，不等于M3-06跨存储风险解决|
所有候选均未最终批准。三认证渠道及安全通知保留在完整V1.0，不因资格困难擅自减功能。建议邮箱先开发P0，其他渠道按冻结阶段实现；微信/SMS通知资格前置核实，避免M6才发现不能接通。若任何冻结能力最终无法合法实现，提交负责人正式变更/发布时间决策；策略C不授权删减。

## 2. 适配器契约
MailPort.send(template, recipient, event_id)；SmsVerificationPort.send/verify(purpose, target, challenge_ref)；SmsNoticePort.send(template, target, event_id) 必须分离；WechatAuthPort.start/exchange/verify_subject(transaction_context)；DictionaryPort.lookup(normalized_word, language, data_version)；PronunciationPort.resolve_us(term)；PdfParserPort.inspect/parse_page(original_file, page_index, parser_version)；NlpPort.analyze(text_with_offset_map, config_snapshot, model_version)；StoragePort及DurableJournalPort按M3-06独立协议。接口名候选、不创建实现。供应商结果只转换为有限业务状态，所有owner、用途、当前版本和权限在应用服务校验；供应商接口不得决定内部user_id或直接写业务表。认证与通知不互换，短信/邮箱凭证不在日志、URL或普通业务收据持久化。供应商超时与失败、未知词分开，只有已验证真实结果才标成功。发送限流及费用熔断、幂等与重试按M3-03/06；不得通过多供应商重复发送绕过总预算。版本/许可证、输入输出范围、数据处理地区/保存期限及权限纳入M3-09记录。M3-08按能力降级显示实际错误，不用mock代替失败。

## 3. 本地词典、发音及PDF/NLP
ECDICT候选需固定具体commit或release、文件SHA256、LICENSE/NOTICE、数据来源和字段范围，核对上游是否具备第三方内容再授权权利；仓库MIT并非完整数据权属结论。原始数据只读，必要时建立独立PG词典查询表/索引或本地数据适配层（不以SQLite代替业务PG；词典数据存储另审），用户词库单独所有权，系统释义不可改、复制后编辑。source_type/provider_version/entry_id及首次快照真实可追溯。不要为了填中文或POS猜测内容；词形查找不能把派生词误当屈折。许可未核清时不纳入可发布数据包。模型/库版本、模型数据许可、依赖许可证、CVE和打包资源列SBOM，不安装最新未验证版本。
发音仅en-US；浏览器语音可能来自远程服务，检测localService及语言，明确隐私/在线依赖；用户单词可能为私人内容，外部TTS使用须审查数据传输与许可，默认不传整篇文档，不录制音频，不抓任意音频URL。词典原音频许可/可访问需独立验证；缺音源明确不可用，仍允许学习，不能伪造已播放。冻结要求的核心播放可达性不足时应选择合法备选或提交变更审批。
PDF.js渲染原件，pypdf适合预检与文本提取，但官方明确复杂文档坐标不一定正确；pdfplumber字符级坐标作为对照，不承诺所有PDF。前后端对同一page_id/原件hash/文本hash、unicode code point半开区间与原始未旋转几何建立映射。选择一个稳定真实文本源，绝不把两个解析器不一致的偏移直接拼接。解析器差异、连字、跨行连字符、双栏、页旋转、重复位置、扫描/加密/损坏、部分页失败、混合编码须验证；无可靠映射保留快照、提示失效，不猜最近同词。保持无OCR、无LLM/RAG生成。spaCy 小型英语管线仅用于传统NLP，非内容生成。过滤、词元、POS及短语匹配须以冻结规则为准，不能因模型默认行为改变产品逻辑；词元/偏移不可靠的项进入人工确认而非默默错误收录。

## 4. 费用与容量（人民币预算；不是订单）
公开价核查日2026-12-12，服务器90元/月非促销承诺；Resend在免费额度内0；PNVS按100次计费成功发送/月=6元（非100次登录成功；核验免费，失败计费按官方回执）。域名80元/年与独立备份/请求等10元/月均为此前预算假设，不是实际报价。Let's Encrypt免费；开源候选没有已确认的付费授权费用，但许可审计未完成。R2标准免费10GB-month/月、A类100万/B类1000万次，超出存储当前$0.015/GB-month；2026-12-08公告新按量订阅自2027-01-01为$0.0185，旧按量订阅自2027-03-15调整；其余费率不变，A类$4.50/百万、B类$0.36/百万，直接出站免费。按未来新费率示例30GB-month平均占用、请求仍在免费范围，(30-10)*0.0185=$0.37/月，不含税、币种换算或额外服务；不是“30天备份必定只用30GB”。独立日志及备份保留链、加密/增量、恢复带宽、供应商费用实际计量。无需为旧费率提前开户。
|项目|月度预算|年化|
|---|---:|---:|
|服务器|90|1080|
|域名（假设）|6.67|80|
|邮件|0（额度内）|0|
|手机验证码（100次）|6|72|
|独立存储/操作预留（假设）|10|120|
|小计|112.67|1352|
未计微信审核、短信安全通知、付费词典/TTS、税费、汇率、超额流量、扩容及实际域名等，因此不是完整V1.0总成本或费用上限。建议首期基础预算113元/月，另预留未定服务费用；正式审批先取得具体报价及实测容量。服务器70GB要扣系统、PG/WAL/索引、词典模型、文档原件（每账户1GB逻辑）、派生/暂存、日志及备份工作空间，10人只是假设、需压测峰值而非简单10GB相减。磁盘/内存告警及停止新增上传的物理安全阈值M3-09；不得私自减少1GB用户配额。候选单机2c4GB不代表50k词/10k本内性能或RTO达标。生产购买至受控环境需要时再授权；外部资质审核/合法可用性应先行，测试账号及可能计费的调用必须单独许可。

## 5. 独立删除日志及备份能力
R2官方文档说明PutObject条件头原子执行、对象读取/列表强一致、bucket lock可防保留期内覆盖/删除；这些是协议候选所需基础能力，不证明控制平面管理员无法修改锁，也不证明日志全量、无截断、可审计高水位或跨故障域账户安全恢复。建议备份bucket和最小不可逆意图journal bucket分离，应用写权限与恢复/管理权限最小化，密钥独立且不提交Git；对象名随机操作ID，条件创建/读回摘要，独立签名清单/序号及可验证高水位，验证未授权覆盖/删除、列表完整性、密钥恢复、超时未知写入、控制平面误操作与账单停用。只放加密备份及最小UUID/版本/事件数据，不放明文身份/私有文档、密码或凭据。必须审查日志B→C未耐久窗口与旧密码/渠道失效高水位：不能靠R2产品名消除协议漏洞。RPO24h/RTO4h/30天冻结目标需实际备份/恢复演练，不可在M7之前以公开资料代替证据。若R2实际不满足独立保留/权限/完整性及地域合规，换合法合格提供方；不能以同机备份或同PG表降级。

## 6. 公开来源（核查2026-12-12）
S01 腾讯云价格总览 https://cloud.tencent.com/document/product/1207/73452/ （香港套餐和跨境说明）；调价公告 https://cloud.tencent.com/announce/detail/2131 。
S02 Resend价格 https://resend.com/pricing?product=transactional ；域名 https://resend.com/docs/dashboard/domains/introduction ；免费额度公开说明 https://resend.com/blog/how-email-works 。
S03 阿里云PNVS个人指南 https://help.aliyun.com/zh/pnvs/use-cases/sms-verify-for-individual-developers ；价格与回执 https://help.aliyun.com/zh/pnvs/product-overview/product-pricing ；两类产品 https://help.aliyun.com/zh/sms/product-overview/selection-guide-for-short-message-service-and-sms-verification-service ；个人SMS资质 https://help.aliyun.com/zh/sms/announcement-on-sms-not-supporting-application-for-personal-use-qualification 。
S04 微信官方入口 https://open.weixin.qq.com/ 及 https://developers.weixin.qq.com/doc/oplatform/Website_App/WeChat_Login/Wechat_Login.html 本轮抓取失败，未作为已核验资质来源；第三方接入说明 https://docs.authing.cn/v2/guides/wechat-ecosystem/wechat-web-app.html 仅作审核流程线索，历史300元信息不纳入报价。
S05 ECDICT https://github.com/skywind3000/ECDICT ；MIT https://github.com/skywind3000/ECDICT/blob/master/LICENSE 。
S06 MDN https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices ；https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/voiceschanged_event 。
S07 PDF.js https://github.com/mozilla/pdf.js ；pypdf https://pypdf.readthedocs.io/en/stable/user/extract-text.html 及 https://github.com/py-pdf/pypdf/blob/main/LICENSE ；pdfplumber https://github.com/jsvine/pdfplumber 。
S08 spaCy https://github.com/explosion/spaCy ；英语模型 https://spacy.io/models/en ；候选模型许可 https://huggingface.co/spacy/en_core_web_sm （具体版本未固定）。
S09 R2 https://developers.cloudflare.com/r2/pricing/ ；2026-12-08变价 https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/ ；条件写 https://developers.cloudflare.com/r2/api/s3/conditional-operations/ ；一致性 https://developers.cloudflare.com/r2/reference/consistency/ ；锁 https://developers.cloudflare.com/r2/buckets/bucket-locks/ 。
S10 TLS https://letsencrypt.org/about/ 。
后续采用真实供应商准入/样本证据，不能把以上文档查阅作为集成测试。下一项M3-08，保留接口适配层和实际不可用状态；M3-09制定受控环境、安全及故障演练；M3-10集中批准服务/预算/技术决策并闭合DB/API，未达门禁不进入对应实现或发布。
