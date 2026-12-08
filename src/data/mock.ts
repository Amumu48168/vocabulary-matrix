/**
 * 演示数据（DEMO DATA）
 * ------------------------------------------------------------------
 * 本文件中的全部内容均为原型演示数据，不来自任何真实用户 / 后端 / 数据库。
 * 页面统一展示「演示数据」标记；学习反馈、词汇编辑、单词本增删等操作
 * 只修改浏览器内存 / localStorage，刷新或重置演示数据即可恢复。
 */
import type {
  AppSettings,
  DocFile,
  ExtractionCandidate,
  LearningRecord,
  MasteryLevel,
  Notebook,
  Phrase,
  TrashEntry,
  VocabWord,
  WordProgress,
  WordSource,
} from '@/types'
import { isoDaysAgo } from '@/utils'

/** 演示数据标识 */
export const DEMO_DATA_NOTICE = '演示数据 · 仅存于浏览器本地，不连接真实后端'

const pad3 = (n: number) => String(n).padStart(3, '0')
export const seedWordId = (index: number) => `w-${pad3(index + 1)}`
const idsOf = (...indices: number[]) => indices.map(seedWordId)

interface WordSeed {
  word: string
  phonetic: string
  pos: string
  zh: string
  en: string
  tags: string[]
  phrases: [string, string][]
  examples: [string, string][]
  mastery: MasteryLevel
  note?: string
  starred?: boolean
  source?: WordSource
  sourceDoc?: string
}

const WORD_SEEDS: WordSeed[] = [
  {
    word: 'ambiguous',
    phonetic: '/æmˈbɪɡjuəs/',
    pos: 'adj.',
    zh: '模棱两可的；含糊不清的',
    en: 'open to more than one interpretation; not having one obvious meaning',
    tags: ['雅思', '学术写作'],
    phrases: [
      ['ambiguous statement', '含糊其辞的表述'],
      ['remain ambiguous', '仍然不明确'],
    ],
    examples: [
      ['The results of the survey were ambiguous and hard to interpret.', '调查结果模棱两可，很难解读。'],
      ['His answer was deliberately ambiguous.', '他的回答有意含糊其辞。'],
    ],
    mastery: 'learning',
    starred: true,
    note: '写作时注意：ambiguous 强调「有多种解释」，vague 更偏「不具体」。',
    source: 'document',
    sourceDoc: 'd-001',
  },
  {
    word: 'meticulous',
    phonetic: '/məˈtɪkjələs/',
    pos: 'adj.',
    zh: '一丝不苟的；极其仔细的',
    en: 'showing great attention to detail; very careful and precise',
    tags: ['雅思', '性格描述'],
    phrases: [
      ['meticulous attention to detail', '对细节一丝不苟'],
      ['meticulous records', '详尽的记录'],
    ],
    examples: [
      ['She kept meticulous records of every experiment.', '她为每一次实验都做了详尽的记录。'],
      ['The plan was prepared with meticulous care.', '这个计划是经过精心准备的。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'resilient',
    phonetic: '/rɪˈzɪliənt/',
    pos: 'adj.',
    zh: '有韧性的；能迅速恢复的',
    en: 'able to recover quickly from difficulties; tough',
    tags: ['商务', '心理'],
    phrases: [
      ['resilient economy', '有韧性的经济'],
      ['highly resilient', '复原力极强'],
    ],
    examples: [
      ['Children are often more resilient than adults expect.', '孩子的适应力往往比大人想象的更强。'],
      ['The team stayed resilient after the setback.', '遭遇挫折后，团队依然保持韧性。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'mitigate',
    phonetic: '/ˈmɪtɪɡeɪt/',
    pos: 'v.',
    zh: '减轻；缓和',
    en: 'to make something less severe, harmful, or painful',
    tags: ['学术写作', '环境'],
    phrases: [
      ['mitigate the risk', '降低风险'],
      ['mitigate the impact', '减轻影响'],
    ],
    examples: [
      ['Planting trees can help mitigate the effects of climate change.', '植树有助于缓解气候变化的影响。'],
      ['New rules were introduced to mitigate financial risk.', '新规出台以降低金融风险。'],
    ],
    mastery: 'learning',
    note: '常见搭配：mitigate + 风险/影响/损害；不用于「减轻疼痛」以外的具体物品。',
    source: 'manual',
  },
  {
    word: 'coherent',
    phonetic: '/koʊˈhɪrənt/',
    pos: 'adj.',
    zh: '连贯的；条理清晰的',
    en: 'logical and consistent; easy to understand',
    tags: ['学术写作'],
    phrases: [
      ['coherent argument', '连贯的论证'],
      ['coherent strategy', '清晰的战略'],
    ],
    examples: [
      ['The essay lacks a coherent structure.', '这篇文章缺乏连贯的结构。'],
      ['We need a coherent plan before we start.', '开始之前我们需要一个条理清晰的计划。'],
    ],
    mastery: 'learning',
    source: 'document',
    sourceDoc: 'd-002',
  },
  {
    word: 'pragmatic',
    phonetic: '/præɡˈmætɪk/',
    pos: 'adj.',
    zh: '务实的；讲求实际的',
    en: 'dealing with things in a practical way rather than following fixed theories',
    tags: ['商务', '性格描述'],
    phrases: [
      ['pragmatic approach', '务实的方法'],
      ['pragmatic decision', '务实的决定'],
    ],
    examples: [
      ['We need a pragmatic approach to this problem.', '我们解决这个问题需要务实的方法。'],
      ['Her pragmatic style won support from the board.', '她务实的作风赢得了董事会的支持。'],
    ],
    mastery: 'mastered',
    starred: true,
    source: 'manual',
  },
  {
    word: 'ubiquitous',
    phonetic: '/juːˈbɪkwɪtəs/',
    pos: 'adj.',
    zh: '无处不在的',
    en: 'present, appearing, or found everywhere',
    tags: ['学术写作', '科技'],
    phrases: [
      ['ubiquitous technology', '无处不在的技术'],
      ['become ubiquitous', '变得无处不在'],
    ],
    examples: [
      ['Smartphones have become ubiquitous in daily life.', '智能手机在日常生活中已无处不在。'],
      ['The brand is almost ubiquitous in Asia.', '这个品牌在亚洲几乎随处可见。'],
    ],
    mastery: 'new',
    source: 'document',
    sourceDoc: 'd-003',
  },
  {
    word: 'alleviate',
    phonetic: '/əˈliːvieɪt/',
    pos: 'v.',
    zh: '缓解（痛苦、问题）',
    en: 'to make suffering or a problem less severe',
    tags: ['学术写作', '健康'],
    phrases: [
      ['alleviate pressure', '缓解压力'],
      ['alleviate poverty', '缓解贫困'],
    ],
    examples: [
      ['The medicine can alleviate the pain quickly.', '这种药能迅速缓解疼痛。'],
      ['More funding may alleviate the housing shortage.', '更多资金或许能缓解住房短缺。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'facilitate',
    phonetic: '/fəˈsɪlɪteɪt/',
    pos: 'v.',
    zh: '促进；使便利',
    en: 'to make an action or process easier',
    tags: ['商务', '学术写作'],
    phrases: [
      ['facilitate communication', '促进沟通'],
      ['facilitate learning', '促进学习'],
    ],
    examples: [
      ['The new platform facilitates collaboration across teams.', '新平台促进了跨团队协作。'],
      ['Small class sizes facilitate discussion.', '小班教学有利于讨论。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'advocate',
    phonetic: '/ˈædvəkeɪt/',
    pos: 'v. / n.',
    zh: '提倡；主张（v.）；拥护者（n.）',
    en: 'to publicly support or recommend a cause; a person who supports it',
    tags: ['雅思', '社会'],
    phrases: [
      ['advocate for reform', '倡导改革'],
      ['a strong advocate of', '……的坚定拥护者'],
    ],
    examples: [
      ['Many experts advocate for stricter safety standards.', '许多专家主张更严格的安全标准。'],
      ['She is a lifelong advocate of public education.', '她一直是公共教育的终身拥护者。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'robust',
    phonetic: '/roʊˈbʌst/',
    pos: 'adj.',
    zh: '强健的；稳健的',
    en: 'strong and healthy; able to withstand difficult conditions',
    tags: ['商务', '科技'],
    phrases: [
      ['robust system', '稳健的系统'],
      ['robust growth', '强劲增长'],
    ],
    examples: [
      ['The company reported robust growth in the third quarter.', '公司第三季度增长强劲。'],
      ['We need a robust method to handle large datasets.', '我们需要一种稳健的方法来处理大规模数据。'],
    ],
    mastery: 'learning',
    starred: true,
    source: 'document',
    sourceDoc: 'd-003',
  },
  {
    word: 'empirical',
    phonetic: '/ɪmˈpɪrɪkl/',
    pos: 'adj.',
    zh: '以实证为依据的；经验主义的',
    en: 'based on observation or experience rather than theory',
    tags: ['学术写作'],
    phrases: [
      ['empirical evidence', '实证证据'],
      ['empirical research', '实证研究'],
    ],
    examples: [
      ['The theory is supported by empirical evidence.', '该理论有实证证据支持。'],
      ['We lack empirical data on this group.', '我们缺少这一群体的实证数据。'],
    ],
    mastery: 'new',
    source: 'document',
    sourceDoc: 'd-002',
  },
  {
    word: 'paradigm',
    phonetic: '/ˈpærədaɪm/',
    pos: 'n.',
    zh: '范式；典范',
    en: 'a typical example or pattern of something; a model',
    tags: ['学术写作', '商务'],
    phrases: [
      ['paradigm shift', '范式转变'],
      ['new paradigm', '新范式'],
    ],
    examples: [
      ['Remote work has created a paradigm shift in office culture.', '远程办公带来了办公文化的范式转变。'],
      ['This model became the paradigm for future studies.', '该模型成为后续研究的典范。'],
    ],
    mastery: 'new',
    source: 'manual',
  },
  {
    word: 'nuance',
    phonetic: '/ˈnuːɑːns/',
    pos: 'n.',
    zh: '细微差别；微妙的差异',
    en: 'a very slight difference in meaning, sound, or appearance',
    tags: ['雅思', '写作'],
    phrases: [
      ['subtle nuance', '细微的差别'],
      ['catch the nuance', '领会言外之意'],
    ],
    examples: [
      ['He is sensitive to the nuances of language.', '他对语言中的细微差别很敏感。'],
      ['The translation loses some of the nuances.', '译文丢失了部分细微含义。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'concise',
    phonetic: '/kənˈsaɪs/',
    pos: 'adj.',
    zh: '简洁的；简明的',
    en: 'giving a lot of information clearly in a few words',
    tags: ['写作', '商务'],
    phrases: [
      ['clear and concise', '清晰简洁'],
      ['concise summary', '简洁的摘要'],
    ],
    examples: [
      ['Please keep your summary concise.', '请保持摘要简洁。'],
      ['His email was concise and to the point.', '他的邮件简明扼要。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'innovative',
    phonetic: '/ˈɪnəveɪtɪv/',
    pos: 'adj.',
    zh: '创新的；有创意的',
    en: 'introducing new ideas or methods',
    tags: ['商务'],
    phrases: [
      ['innovative solution', '创新的解决方案'],
      ['innovative design', '创新的设计'],
    ],
    examples: [
      ['The startup is known for its innovative solutions.', '这家初创公司以创新方案闻名。'],
      ['We encourage innovative thinking in the team.', '我们鼓励团队进行创新思考。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'leverage',
    phonetic: '/ˈlevərɪdʒ/',
    pos: 'v. / n.',
    zh: '利用（v.）；杠杆作用（n.）',
    en: 'to use something to its maximum advantage; power to influence',
    tags: ['商务', '科技'],
    phrases: [
      ['leverage resources', '利用资源'],
      ['leverage existing data', '利用现有数据'],
    ],
    examples: [
      ['We can leverage existing data to improve the model.', '我们可以利用现有数据改进模型。'],
      ['The brand leveraged social media to reach young users.', '该品牌借助社交媒体触达年轻用户。'],
    ],
    mastery: 'new',
    source: 'manual',
  },
  {
    word: 'enhance',
    phonetic: '/ɪnˈhæns/',
    pos: 'v.',
    zh: '增强；提高',
    en: 'to improve the quality, amount, or value of something',
    tags: ['科技', '商务'],
    phrases: [
      ['enhance efficiency', '提高效率'],
      ['enhance the experience', '提升体验'],
    ],
    examples: [
      ['The update will enhance the user experience.', '这次更新将提升用户体验。'],
      ['Training can enhance employee performance.', '培训能提高员工绩效。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'feasible',
    phonetic: '/ˈfiːzəbl/',
    pos: 'adj.',
    zh: '可行的；行得通的',
    en: 'possible to do easily or conveniently; likely to work',
    tags: ['商务', '学术写作'],
    phrases: [
      ['technically feasible', '技术上可行'],
      ['feasible plan', '可行的计划'],
    ],
    examples: [
      ['It is not feasible to finish the project in one week.', '一周内完成这个项目不可行。'],
      ['We are checking whether the plan is financially feasible.', '我们正在确认该计划在财务上是否可行。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'consensus',
    phonetic: '/kənˈsensəs/',
    pos: 'n.',
    zh: '共识；一致意见',
    en: 'general agreement among a group of people',
    tags: ['商务'],
    phrases: [
      ['reach a consensus', '达成共识'],
      ['broad consensus', '广泛共识'],
    ],
    examples: [
      ['The team finally reached a consensus on the design.', '团队最终在设计上达成了共识。'],
      ['There is a broad consensus that exercise is beneficial.', '人们普遍认为锻炼有益。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'articulate',
    phonetic: '/ɑːrˈtɪkjuleɪt/',
    pos: 'v. / adj.',
    zh: '清晰表达（v.）；口齿清楚的（adj.）',
    en: 'to express an idea clearly; able to speak clearly',
    tags: ['雅思', '口语'],
    phrases: [
      ['articulate ideas', '清晰表达想法'],
      ['highly articulate', '表达非常清晰'],
    ],
    examples: [
      ['She can articulate complex ideas in simple words.', '她能用简单的语言清晰表达复杂的想法。'],
      ['He is an articulate speaker.', '他是一位表达清晰的演讲者。'],
    ],
    mastery: 'learning',
    starred: true,
    note: '面试高频词：描述「表达能力强」时用 articulate，比 good at speaking 更高级。',
    source: 'document',
    sourceDoc: 'd-002',
  },
  {
    word: 'comprehensive',
    phonetic: '/ˌkɑːmprɪˈhensɪv/',
    pos: 'adj.',
    zh: '全面的；综合的',
    en: 'including everything that is necessary; complete',
    tags: ['学术写作', '商务'],
    phrases: [
      ['comprehensive review', '全面回顾'],
      ['comprehensive approach', '综合方法'],
    ],
    examples: [
      ['The report offers a comprehensive review of the market.', '该报告对市场进行了全面回顾。'],
      ['We need a more comprehensive strategy.', '我们需要更全面的战略。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'deteriorate',
    phonetic: '/dɪˈtɪriəreɪt/',
    pos: 'v.',
    zh: '恶化；变坏',
    en: 'to become worse',
    tags: ['雅思', '环境'],
    phrases: [
      ['deteriorate rapidly', '迅速恶化'],
      ['deteriorating conditions', '不断恶化的状况'],
    ],
    examples: [
      ['Air quality deteriorated sharply last winter.', '去年冬天空气质量急剧恶化。'],
      ['His health began to deteriorate after the accident.', '事故后他的健康状况开始恶化。'],
    ],
    mastery: 'new',
    source: 'manual',
  },
  {
    word: 'scrutinize',
    phonetic: '/ˈskruːtənaɪz/',
    pos: 'v.',
    zh: '仔细检查；审视',
    en: 'to examine something very carefully and thoroughly',
    tags: ['学术写作', '商务'],
    phrases: [
      ['scrutinize the data', '仔细审查数据'],
      ['be closely scrutinized', '受到严格审视'],
    ],
    examples: [
      ['Analysts scrutinized every figure in the report.', '分析师仔细审查了报告中的每个数字。'],
      ['The proposal was scrutinized by the committee.', '该提案受到了委员会的严格审查。'],
    ],
    mastery: 'new',
    source: 'document',
    sourceDoc: 'd-002',
  },
  {
    word: 'sustain',
    phonetic: '/səˈsteɪn/',
    pos: 'v.',
    zh: '维持；承受',
    en: 'to keep something going over time; to bear a weight or injury',
    tags: ['商务', '环境'],
    phrases: [
      ['sustain growth', '维持增长'],
      ['sustain attention', '保持注意力'],
    ],
    examples: [
      ['It is difficult to sustain such rapid growth.', '如此高速的增长很难持续。'],
      ['The team sustained several injuries this season.', '球队本赛季多人受伤。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
  {
    word: 'inevitable',
    phonetic: '/ɪnˈevɪtəbl/',
    pos: 'adj.',
    zh: '不可避免的；必然的',
    en: 'certain to happen; unavoidable',
    tags: ['雅思', '学术写作'],
    phrases: [
      ['inevitable consequence', '不可避免的后果'],
      ['it is inevitable that', '……是必然的'],
    ],
    examples: [
      ['Some level of risk is inevitable.', '一定程度的风险是不可避免的。'],
      ['Mistakes are an inevitable part of learning.', '错误是学习中不可避免的一部分。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'highlight',
    phonetic: '/ˈhaɪlaɪt/',
    pos: 'v. / n.',
    zh: '强调；突出（v.）；亮点（n.）',
    en: 'to emphasize something; the best or most interesting part',
    tags: ['商务', '学术写作'],
    phrases: [
      ['highlight the importance', '强调重要性'],
      ['the highlight of the trip', '旅程的亮点'],
    ],
    examples: [
      ['The study highlights the importance of early education.', '该研究强调了早期教育的重要性。'],
      ['The presentation highlighted key risks.', '演示重点强调了关键风险。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'exceed',
    phonetic: '/ɪkˈsiːd/',
    pos: 'v.',
    zh: '超过；超出',
    en: 'to be greater than a number or amount',
    tags: ['商务'],
    phrases: [
      ['exceed expectations', '超出预期'],
      ['exceed the limit', '超过限额'],
    ],
    examples: [
      ['Sales exceeded expectations last quarter.', '上一季度销售额超出预期。'],
      ['Do not exceed the recommended dose.', '不要超过推荐剂量。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'acknowledge',
    phonetic: '/əkˈnɑːlɪdʒ/',
    pos: 'v.',
    zh: '承认；致谢；确认收到',
    en: 'to accept or admit something; to show that you have received something',
    tags: ['商务', '写作'],
    phrases: [
      ['acknowledge the risk', '承认风险'],
      ['acknowledge receipt', '确认收到'],
    ],
    examples: [
      ['The company acknowledged the mistake publicly.', '公司公开承认了错误。'],
      ['Please acknowledge receipt of this email.', '请确认收到此邮件。'],
    ],
    mastery: 'learning',
    source: 'document',
    sourceDoc: 'd-005',
  },
  {
    word: 'versatile',
    phonetic: '/ˈvɜːrsətl/',
    pos: 'adj.',
    zh: '多才多艺的；多用途的',
    en: 'able to adapt to many different functions or activities',
    tags: ['科技', '雅思'],
    phrases: [
      ['versatile tool', '多用途工具'],
      ['a versatile player', '全能型选手'],
    ],
    examples: [
      ['Python is a versatile programming language.', 'Python 是一种多用途编程语言。'],
      ['She is a versatile actress.', '她是一位戏路很宽的演员。'],
    ],
    mastery: 'new',
    source: 'manual',
  },
  {
    word: 'allocate',
    phonetic: '/ˈæləkeɪt/',
    pos: 'v.',
    zh: '分配；拨给',
    en: 'to distribute resources or duties for a particular purpose',
    tags: ['商务'],
    phrases: [
      ['allocate resources', '分配资源'],
      ['allocate budget', '分配预算'],
    ],
    examples: [
      ['The manager allocated more budget to marketing.', '经理将更多预算分配给市场部门。'],
      ['Time was allocated for questions at the end.', '最后留出了提问时间。'],
    ],
    mastery: 'learning',
    source: 'document',
    sourceDoc: 'd-003',
  },
  {
    word: 'compromise',
    phonetic: '/ˈkɑːmprəmaɪz/',
    pos: 'n. / v.',
    zh: '妥协；折中',
    en: 'an agreement reached by each side making concessions',
    tags: ['商务', '雅思'],
    phrases: [
      ['reach a compromise', '达成妥协'],
      ['compromise on quality', '在质量上妥协'],
    ],
    examples: [
      ['Both sides made compromises to reach a deal.', '双方都做出妥协以达成协议。'],
      ['We cannot compromise on safety.', '我们在安全问题上不能妥协。'],
    ],
    mastery: 'mastered',
    source: 'manual',
  },
  {
    word: 'profound',
    phonetic: '/prəˈfaʊnd/',
    pos: 'adj.',
    zh: '深刻的；深远的；强烈的',
    en: 'very great or intense; showing deep understanding',
    tags: ['学术写作', '雅思'],
    phrases: [
      ['profound impact', '深远的影响'],
      ['profound change', '深刻的变革'],
    ],
    examples: [
      ['The invention had a profound impact on society.', '这项发明对社会产生了深远影响。'],
      ['She has a profound knowledge of history.', '她对历史有深厚的了解。'],
    ],
    mastery: 'new',
    source: 'manual',
  },
  {
    word: 'integrate',
    phonetic: '/ˈɪntɪɡreɪt/',
    pos: 'v.',
    zh: '整合；融入',
    en: 'to combine parts into a whole; to become part of a group',
    tags: ['科技', '商务'],
    phrases: [
      ['integrate into', '融入'],
      ['fully integrated', '完全整合的'],
    ],
    examples: [
      ['The software can integrate with existing systems.', '该软件可与现有系统集成。'],
      ['New employees need time to integrate into the team.', '新员工需要时间融入团队。'],
    ],
    mastery: 'learning',
    source: 'manual',
  },
]

const phraseId = (wordIndex: number, phraseIndex: number) => `ph-${pad3(wordIndex + 1)}-${phraseIndex + 1}`
const exampleId = (wordIndex: number, exampleIndex: number) => `ex-${pad3(wordIndex + 1)}-${exampleIndex + 1}`

const UK_PHONETICS: Record<string, string> = {  ambiguous: '/æmˈbɪɡjuəs/',
  meticulous: '/məˈtɪkjələs/',
  resilient: '/rɪˈzɪliənt/',
  mitigate: '/ˈmɪtɪɡeɪt/',
  coherent: '/kəʊˈhɪərənt/',
  pragmatic: '/præɡˈmætɪk/',
  ubiquitous: '/juːˈbɪkwɪtəs/',
  alleviate: '/əˈliːvieɪt/',
  facilitate: '/fəˈsɪlɪteɪt/',
  advocate: '/ˈædvəkeɪt/',
  robust: '/rəʊˈbʌst/',
  empirical: '/ɪmˈpɪrɪkl/',
  paradigm: '/ˈpærədaɪm/',
  nuance: '/ˈnjuːɑːns/',
  concise: '/kənˈsaɪs/',
  innovative: '/ˈɪnəvətɪv/',
  leverage: '/ˈliːvərɪdʒ/',
  enhance: '/ɪnˈhɑːns/',
  feasible: '/ˈfiːzəbl/',
  consensus: '/kənˈsensəs/',
  articulate: '/ɑːˈtɪkjuleɪt/',
  comprehensive: '/ˌkɒmprɪˈhensɪv/',
  deteriorate: '/dɪˈtɪəriəreɪt/',
  scrutinize: '/ˈskruːtənaɪz/',
  sustain: '/səˈsteɪn/',
  inevitable: '/ɪnˈevɪtəbl/',
  highlight: '/ˈhaɪlaɪt/',
  exceed: '/ɪkˈsiːd/',
  acknowledge: '/əkˈnɒlɪdʒ/',
  versatile: '/ˈvɜːsətaɪl/',
  allocate: '/ˈæləkeɪt/',
  compromise: '/ˈkɒmprəmaɪz/',
  profound: '/prəˈfaʊnd/',
  integrate: '/ˈɪntɪɡreɪt/',
}

/** 给演示数据铺一些分布在不同档位的词，方便直接看到矩阵颜色。 */
function demoProgress(mastery: MasteryLevel, index: number): WordProgress {
  let score: number
  if (mastery === 'mastered') {
    score = index % 4 === 0 ? 96 + ((index * 3) % 5) : 82 + ((index * 3) % 12)
  } else if (mastery === 'learning') {
    score = 24 + ((index * 11) % 54)
  } else {
    score = 4 + ((index * 7) % 16)
  }
  return {
    score,
    lastReviewAt: mastery === 'new' ? null : isoDaysAgo((index % 10) + 1, 20, 0),
    nextReviewAt: null,
    streak: mastery === 'new' ? 0 : (index % 6) + 1,
    failCount: index % 3,
  }
}

export const mockWords: VocabWord[] = WORD_SEEDS.map((seed, index) => {
  const createdAt = isoDaysAgo(((index * 7) % 55) + 1, 9 + (index % 8), 12 + (index % 40))
  const updatedAt = isoDaysAgo((index * 3) % 9, 14, 20)
  return {
    id: seedWordId(index),
    word: seed.word,
    phonetic: seed.phonetic,
    phoneticUk: UK_PHONETICS[seed.word] ?? seed.phonetic,
    partOfSpeech: seed.pos,
    definition: seed.zh,
    definitionEn: seed.en,
    phrases: seed.phrases.map<Phrase>(([phrase, meaning], pIndex) => ({
      id: phraseId(index, pIndex),
      phrase,
      meaning,
    })),
    examples: seed.examples.map(([sentence, translation], eIndex) => ({
      id: exampleId(index, eIndex),
      sentence,
      translation,
      source: seed.sourceDoc ? '文档提取' : '手动添加',
    })),
    note: seed.note ?? '',
    tags: seed.tags,
    mastery: seed.mastery,
    progress: demoProgress(seed.mastery, index),
    starred: seed.starred ?? false,
    source: seed.source ?? 'manual',
    sourceDocumentId: seed.sourceDoc,
    createdAt,
    updatedAt,
  }
})

const notebookSeed: Array<Omit<Notebook, 'wordIds'> & { wordIds: string[] }> = [
  {
    id: 'nb-001',
    name: '雅思核心词 · Unit 3',
    description: '《剑桥雅思 18》Unit 3 精读词汇，阅读与写作通用',
    color: 'indigo',
    icon: '📘',
    wordIds: idsOf(0, 1, 2, 4, 6, 9, 13, 22, 25, 29),
    createdAt: isoDaysAgo(46, 10, 0),
    updatedAt: isoDaysAgo(2, 21, 10),
    lastStudiedAt: isoDaysAgo(1, 20, 30),
  },
  {
    id: 'nb-002',
    name: '学术写作高频词',
    description: '论文与留学文书中的高频动词、形容词',
    color: 'violet',
    icon: '📝',
    wordIds: idsOf(4, 5, 7, 11, 12, 18, 21, 23, 28, 32, 33),
    createdAt: isoDaysAgo(38, 15, 20),
    updatedAt: isoDaysAgo(4, 11, 40),
    lastStudiedAt: isoDaysAgo(4, 19, 0),
  },
  {
    id: 'nb-003',
    name: '商务沟通 & 会议',
    description: '邮件、会议、汇报中的地道表达',
    color: 'emerald',
    icon: '💼',
    wordIds: idsOf(3, 8, 10, 15, 16, 17, 19, 21, 24, 26, 27, 30, 31),
    createdAt: isoDaysAgo(30, 9, 30),
    updatedAt: isoDaysAgo(1, 9, 5),
    lastStudiedAt: isoDaysAgo(0, 8, 45),
  },
  {
    id: 'nb-004',
    name: '每日口语精练',
    description: '每天 10 分钟，把词用进真实对话',
    color: 'amber',
    icon: '💬',
    wordIds: idsOf(5, 8, 13, 14, 20, 24, 26, 29),
    createdAt: isoDaysAgo(22, 8, 10),
    updatedAt: isoDaysAgo(3, 21, 15),
    lastStudiedAt: isoDaysAgo(3, 7, 50),
  },
  {
    id: 'nb-005',
    name: '待攻克难词',
    description: '熟悉度较低的词，优先复习',
    color: 'rose',
    icon: '🔥',
    wordIds: idsOf(1, 6, 11, 16, 22, 23, 32, 33),
    createdAt: isoDaysAgo(16, 14, 0),
    updatedAt: isoDaysAgo(0, 7, 30),
    lastStudiedAt: isoDaysAgo(2, 22, 10),
  },
]

export const mockNotebooks: Notebook[] = notebookSeed

export const mockDocuments: DocFile[] = [
  {
    id: 'd-001',
    name: '雅思核心词汇-Unit3.pdf',
    type: 'pdf',
    sizeKB: 1843,
    uploadedAt: isoDaysAgo(9, 14, 20),
    status: 'reviewed',
    candidateCount: 32,
    acceptedCount: 24,
    duplicateSkipped: 3,
    pages: 24,
  },
  {
    id: 'd-002',
    name: '学术写作高频词.docx',
    type: 'docx',
    sizeKB: 96,
    uploadedAt: isoDaysAgo(1, 9, 12),
    status: 'pending',
    candidateCount: 18,
    acceptedCount: 0,
    duplicateSkipped: 4,
    pages: 12,
  },
  {
    id: 'd-003',
    name: '商务英语术语表.xlsx',
    type: 'xlsx',
    sizeKB: 42,
    uploadedAt: isoDaysAgo(5, 16, 5),
    status: 'reviewed',
    candidateCount: 18,
    acceptedCount: 12,
    duplicateSkipped: 6,
    pages: 3,
  },
  {
    id: 'd-004',
    name: 'TOEFL Reading Batch2.pdf',
    type: 'pdf',
    sizeKB: 2380,
    uploadedAt: isoDaysAgo(0, 8, 40),
    status: 'processing',
    candidateCount: 0,
    acceptedCount: 0,
    duplicateSkipped: 0,
    pages: 31,
  },
  {
    id: 'd-005',
    name: '产品经理英语-会议表达.txt',
    type: 'txt',
    sizeKB: 12,
    uploadedAt: isoDaysAgo(15, 11, 30),
    status: 'reviewed',
    candidateCount: 9,
    acceptedCount: 9,
    duplicateSkipped: 0,
    pages: 2,
  },
  {
    id: 'd-006',
    name: '经济学人精读-2026-10.pdf',
    type: 'pdf',
    sizeKB: 5610,
    uploadedAt: isoDaysAgo(3, 19, 10),
    status: 'pending',
    candidateCount: 0,
    acceptedCount: 0,
    duplicateSkipped: 0,
    pages: 46,
  },
  {
    id: 'd-007',
    name: '术语表-重复导入.csv',
    type: 'csv',
    sizeKB: 18,
    uploadedAt: isoDaysAgo(6, 10, 0),
    status: 'failed',
    candidateCount: 0,
    acceptedCount: 0,
    duplicateSkipped: 12,
    errorMessage: '全部 12 条记录均与词汇库重复，已按规则跳过，没有新增候选词。',
  },
]

interface CandidateSeed {
  word: string
  phonetic: string
  pos: string
  zh: string
  en: string
  context: string
  page: number
  confidence: number
  duplicateOf?: string
}

const CANDIDATE_SEEDS: CandidateSeed[] = [
  {
    word: 'corroborate',
    phonetic: '/kəˈrɑːbəreɪt/',
    pos: 'v.',
    zh: '证实；确证',
    en: 'to confirm or give support to a statement or theory',
    context: 'Recent studies corroborate this finding across different populations.',
    page: 3,
    confidence: 0.94,
  },
  {
    word: 'delineate',
    phonetic: '/dɪˈlɪnieɪt/',
    pos: 'v.',
    zh: '界定；描述；勾画',
    en: 'to describe or mark the edge of something precisely',
    context: 'The author delineates three stages of the writing process.',
    page: 4,
    confidence: 0.89,
  },
  {
    word: 'substantive',
    phonetic: '/səbˈstæntɪv/',
    pos: 'adj.',
    zh: '实质性的；重大的',
    en: 'important, real, or meaningful rather than merely formal',
    context: 'There is no substantive difference between the two approaches.',
    page: 5,
    confidence: 0.91,
  },
  {
    word: 'ascertain',
    phonetic: '/ˌæsərˈteɪn/',
    pos: 'v.',
    zh: '查明；确定',
    en: 'to find out something with certainty',
    context: 'It is difficult to ascertain the exact cause of the error.',
    page: 6,
    confidence: 0.86,
  },
  {
    word: 'juxtapose',
    phonetic: '/ˈdʒʌkstəpoʊz/',
    pos: 'v.',
    zh: '并置；把……对照',
    en: 'to place two things together to show contrast',
    context: 'The essay juxtaposes traditional and modern teaching methods.',
    page: 7,
    confidence: 0.78,
  },
  {
    word: 'prevalent',
    phonetic: '/ˈprevələnt/',
    pos: 'adj.',
    zh: '普遍的；盛行的',
    en: 'widespread in a particular area or at a particular time',
    context: 'This misconception is prevalent among beginner writers.',
    page: 8,
    confidence: 0.93,
  },
  {
    word: 'infer',
    phonetic: '/ɪnˈfɜːr/',
    pos: 'v.',
    zh: '推断；推论',
    en: 'to reach a conclusion based on evidence and reasoning',
    context: 'From these results we can infer a strong correlation.',
    page: 9,
    confidence: 0.95,
  },
  {
    word: 'rationale',
    phonetic: '/ˌræʃəˈnæl/',
    pos: 'n.',
    zh: '理由；根本原因',
    en: 'the reasons or principles underlying a decision',
    context: 'The rationale behind the policy is largely economic.',
    page: 10,
    confidence: 0.84,
  },
  {
    word: 'premise',
    phonetic: '/ˈpremɪs/',
    pos: 'n.',
    zh: '前提；假定',
    en: 'a statement assumed to be true as a basis for reasoning',
    context: 'The argument rests on a questionable premise.',
    page: 11,
    confidence: 0.9,
  },
  {
    word: 'synthesize',
    phonetic: '/ˈsɪnθəsaɪz/',
    pos: 'v.',
    zh: '综合；合成',
    en: 'to combine information or ideas into a coherent whole',
    context: 'The review synthesizes findings from forty studies.',
    page: 12,
    confidence: 0.82,
  },
  {
    word: 'rigorous',
    phonetic: '/ˈrɪɡərəs/',
    pos: 'adj.',
    zh: '严谨的；严格的',
    en: 'extremely thorough and careful',
    context: 'The experiment followed a rigorous protocol.',
    page: 13,
    confidence: 0.96,
  },
  {
    word: 'pedagogical',
    phonetic: '/ˌpedəˈɡɑːdʒɪkl/',
    pos: 'adj.',
    zh: '教学法的；教育学的',
    en: 'relating to teaching methods and principles',
    context: 'The pedagogical implications of the study are discussed in section 5.',
    page: 14,
    confidence: 0.62,
  },
  {
    word: 'ephemeral',
    phonetic: '/ɪˈfemərəl/',
    pos: 'adj.',
    zh: '短暂的；瞬息的',
    en: 'lasting for a very short time',
    context: 'Online trends are often ephemeral and quickly forgotten.',
    page: 15,
    confidence: 0.74,
  },
  {
    word: 'reconcile',
    phonetic: '/ˈrekənsaɪl/',
    pos: 'v.',
    zh: '调和；使一致',
    en: 'to make two different ideas or situations exist together',
    context: 'It is hard to reconcile economic growth with environmental protection.',
    page: 16,
    confidence: 0.88,
  },
  {
    word: 'coherent',
    phonetic: '/koʊˈhɪrənt/',
    pos: 'adj.',
    zh: '连贯的；条理清晰的',
    en: 'logical and consistent',
    context: 'The final section offers a coherent summary of the argument.',
    page: 17,
    confidence: 0.9,
    duplicateOf: seedWordId(4),
  },
  {
    word: 'ambiguous',
    phonetic: '/æmˈbɪɡjuəs/',
    pos: 'adj.',
    zh: '模棱两可的；含糊不清的',
    en: 'open to more than one interpretation',
    context: 'The instructions were ambiguous and caused confusion.',
    page: 18,
    confidence: 0.81,
    duplicateOf: seedWordId(0),
  },
  {
    word: 'consensus',
    phonetic: '/kənˈsensəs/',
    pos: 'n.',
    zh: '共识；一致意见',
    en: 'general agreement',
    context: 'There is a growing consensus among researchers.',
    page: 19,
    confidence: 0.87,
    duplicateOf: seedWordId(19),
  },
  {
    word: 'paradigm',
    phonetic: '/ˈpærədaɪm/',
    pos: 'n.',
    zh: '范式；典范',
    en: 'a typical pattern or model',
    context: 'This paper challenges the dominant paradigm in the field.',
    page: 20,
    confidence: 0.85,
    duplicateOf: seedWordId(12),
  },
]

export const mockCandidates: ExtractionCandidate[] = CANDIDATE_SEEDS.map((seed, index) => {
  const isDuplicate = Boolean(seed.duplicateOf)
  return {
    id: `cand-${pad3(index + 1)}`,
    documentId: 'd-002',
    word: seed.word,
    phonetic: seed.phonetic,
    partOfSpeech: seed.pos,
    definition: seed.zh,
    definitionEn: seed.en,
    context: seed.context,
    page: seed.page,
    confidence: seed.confidence,
    isDuplicate,
    duplicateOf: seed.duplicateOf,
    selected: !isDuplicate && seed.confidence >= 0.75,
    status: 'pending',
  }
})

const DAILY_COUNTS = [8, 12, 6, 0, 10, 16, 9, 14, 7, 11, 0, 13, 15, 18]

export const mockLearningRecords: LearningRecord[] = (() => {
  const records: LearningRecord[] = []
  DAILY_COUNTS.forEach((count, dayIndex) => {
    // dayIndex 0 = 13 天前；最后一个 = 今天
    const daysAgo = DAILY_COUNTS.length - 1 - dayIndex
    for (let k = 0; k < count; k += 1) {
      const wordIndex = (dayIndex * 5 + k * 3 + k) % WORD_SEEDS.length
      const known = (dayIndex + k) % 4 !== 0
      records.push({
        id: `lr-${pad3(dayIndex + 1)}-${pad3(k + 1)}`,
        wordId: seedWordId(wordIndex),
        notebookId: k % 4 === 0 ? 'nb-001' : k % 4 === 1 ? 'nb-003' : undefined,
        result: known ? 'known' : 'unknown',
        studiedAt: isoDaysAgo(daysAgo, 9 + ((k * 2) % 12), (k * 7) % 60),
        durationSec: 4 + ((dayIndex + k) % 9),
      })
    }
  })
  return records.sort((a, b) => (a.studiedAt < b.studiedAt ? 1 : -1))
})()

const trashWordTentative: VocabWord = {
  id: 'w-trash-001',
  word: 'tentative',
  phonetic: '/ˈtentətɪv/',
  partOfSpeech: 'adj.',
  definition: '试探性的；暂定的',
  definitionEn: 'not certain or fixed; done without confidence',
  phrases: [{ id: 'ph-trash-1', phrase: 'tentative plan', meaning: '暂定的计划' }],
  examples: [
    {
      id: 'ex-trash-1',
      sentence: 'We have made a tentative arrangement for next Friday.',
      translation: '我们为下周五做了初步安排。',
      source: '手动添加',
    },
  ],
  note: '',
  tags: ['商务'],
  mastery: 'new',
  starred: false,
  source: 'manual',
  createdAt: isoDaysAgo(21, 10, 0),
  updatedAt: isoDaysAgo(8, 10, 0),
}

const trashWordObsolete: VocabWord = {
  id: 'w-trash-002',
  word: 'obsolete',
  phonetic: '/ˌɑːbsəˈliːt/',
  partOfSpeech: 'adj.',
  definition: '过时的；淘汰的',
  definitionEn: 'no longer used because something newer exists',
  phrases: [{ id: 'ph-trash-2', phrase: 'become obsolete', meaning: '被淘汰' }],
  examples: [
    {
      id: 'ex-trash-2',
      sentence: 'The technology became obsolete within five years.',
      translation: '这项技术五年内就被淘汰了。',
      source: '手动添加',
    },
  ],
  note: '',
  tags: ['科技'],
  mastery: 'new',
  starred: false,
  source: 'import',
  createdAt: isoDaysAgo(14, 9, 10),
  updatedAt: isoDaysAgo(6, 9, 10),
}

export const mockTrash: TrashEntry[] = [
  {
    id: 'trash-001',
    type: 'word',
    deletedAt: isoDaysAgo(2, 18, 20),
    word: trashWordTentative,
    notebookIds: ['nb-005'],
  },
  {
    id: 'trash-002',
    type: 'notebook',
    deletedAt: isoDaysAgo(3, 12, 10),
    notebook: {
      id: 'nb-trash-001',
      name: '旧版托福词表',
      description: '上一轮备考整理，已归档',
      color: 'sky',
      icon: '📦',
      wordIds: idsOf(2, 4, 9, 25),
      createdAt: isoDaysAgo(80, 9, 0),
      updatedAt: isoDaysAgo(3, 12, 10),
      lastStudiedAt: isoDaysAgo(25, 21, 0),
    },
  },
  {
    id: 'trash-003',
    type: 'word',
    deletedAt: isoDaysAgo(5, 20, 45),
    word: trashWordObsolete,
    notebookIds: [],
  },
  {
    id: 'trash-004',
    type: 'document',
    deletedAt: isoDaysAgo(8, 11, 30),
    document: {
      id: 'd-trash-001',
      name: '杂项词表-旧.xlsx',
      type: 'xlsx',
      sizeKB: 26,
      uploadedAt: isoDaysAgo(40, 15, 0),
      status: 'failed',
      candidateCount: 0,
      acceptedCount: 0,
      duplicateSkipped: 8,
      pages: 1,
      errorMessage: '8 条记录全部重复，已跳过。',
    },
  },
]

export const mockSettings: AppSettings = {
  displayName: '林晓',
  email: 'xiaolin@example.com',
  role: '市场运营 · 英语进阶中',
  dailyGoal: 30,
  autoPlayPronunciation: false,
  defaultStudyMode: 'en-to-zh',
  showPhonetic: true,
  reduceMotion: false,
  showDemoHints: true,
}

/** 生成一份全新的演示数据（用于首次加载 / 重置） */
export function buildDemoState() {
  return {
    words: structuredClone(mockWords),
    notebooks: structuredClone(mockNotebooks),
    documents: structuredClone(mockDocuments),
    candidates: structuredClone(mockCandidates),
    records: structuredClone(mockLearningRecords),
    trash: structuredClone(mockTrash),
    settings: structuredClone(mockSettings),
  }
}

export type DemoState = ReturnType<typeof buildDemoState>
