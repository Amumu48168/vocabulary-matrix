import type { V1DocumentKind, V1DocumentPage, V1ExtractionConfig } from './types'

export const V1_DOC_FOLDERS = [
  { id: 'v1-doc-folder-academic', name: '学术阅读' },
  { id: 'v1-doc-folder-business', name: '商务写作' },
  { id: 'v1-doc-folder-class', name: '课堂资料' },
]

export const V1_RESERVED_FOLDER_NAMES = ['全部', '未分类', '我的收藏', '回收站']

export const V1_DEFAULT_EXTRACTION_CONFIG: V1ExtractionConfig = {
  ignoreStopwords: true,
  ignoreProperNouns: true,
  includePhrases: true,
  includeInflections: true,
}

export const V1_STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'than', 'that', 'this', 'these', 'those',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'to', 'of', 'in', 'on', 'for', 'with',
  'as', 'by', 'at', 'from', 'into', 'about', 'over', 'after', 'before', 'between', 'through',
  'it', 'its', 'they', 'their', 'we', 'our', 'you', 'your', 'i', 'he', 'she', 'his', 'her',
  'not', 'no', 'can', 'could', 'would', 'should', 'will', 'may', 'might', 'must', 'do', 'does',
  'did', 'has', 'have', 'had', 'more', 'most', 'other', 'some', 'such', 'only', 'also', 'very',
  'when', 'where', 'which', 'who', 'whom', 'what', 'while', 'because', 'however', 'there', 'here',
])

export const V1_LEXICON: Record<string, { partOfSpeech: string; definition: string; lemma?: string }> = {
  advocate: { partOfSpeech: 'v.', definition: '提倡；主张' },
  mitigate: { partOfSpeech: 'v.', definition: '减轻；缓和' },
  resilient: { partOfSpeech: 'adj.', definition: '有韧性的；能迅速恢复的' },
  ambiguous: { partOfSpeech: 'adj.', definition: '模棱两可的；含糊的' },
  scrutinize: { partOfSpeech: 'v.', definition: '仔细审查；细看' },
  allocate: { partOfSpeech: 'v.', definition: '分配；拨给' },
  paradigm: { partOfSpeech: 'n.', definition: '范式；典型' },
  integrate: { partOfSpeech: 'v.', definition: '整合；使成为一体' },
  fluctuate: { partOfSpeech: 'v.', definition: '波动；起伏' },
  arbitrary: { partOfSpeech: 'adj.', definition: '任意的；武断的' },
  obsolete: { partOfSpeech: 'adj.', definition: '过时的；废弃的' },
  redundant: { partOfSpeech: 'adj.', definition: '多余的；冗余的' },
  coherent: { partOfSpeech: 'adj.', definition: '连贯的；一致的' },
  empirical: { partOfSpeech: 'adj.', definition: '以经验为依据的' },
  compelling: { partOfSpeech: 'adj.', definition: '有说服力的；引人注目的' },
  constraint: { partOfSpeech: 'n.', definition: '限制；约束' },
  incentive: { partOfSpeech: 'n.', definition: '激励；诱因' },
  infrastructure: { partOfSpeech: 'n.', definition: '基础设施' },
  sustainable: { partOfSpeech: 'adj.', definition: '可持续的' },
  transparency: { partOfSpeech: 'n.', definition: '透明度；公开性' },
  accountability: { partOfSpeech: 'n.', definition: '问责；责任' },
  collaboration: { partOfSpeech: 'n.', definition: '协作；合作' },
  consensus: { partOfSpeech: 'n.', definition: '共识' },
  discrepancy: { partOfSpeech: 'n.', definition: '差异；不一致' },
  hypothesis: { partOfSpeech: 'n.', definition: '假设；假说' },
  methodology: { partOfSpeech: 'n.', definition: '方法论；研究方法' },
  correlation: { partOfSpeech: 'n.', definition: '相关性' },
  implication: { partOfSpeech: 'n.', definition: '含义；影响' },
  framework: { partOfSpeech: 'n.', definition: '框架；体系' },
  criterion: { partOfSpeech: 'n.', definition: '标准；准则' },
  phenomenon: { partOfSpeech: 'n.', definition: '现象' },
  inevitable: { partOfSpeech: 'adj.', definition: '不可避免的' },
  preliminary: { partOfSpeech: 'adj.', definition: '初步的；预备的' },
  substantial: { partOfSpeech: 'adj.', definition: '大量的；实质的' },
  vulnerable: { partOfSpeech: 'adj.', definition: '脆弱的；易受影响的' },
  innovate: { partOfSpeech: 'v.', definition: '创新；革新' },
  evaluate: { partOfSpeech: 'v.', definition: '评估；评价' },
  interpret: { partOfSpeech: 'v.', definition: '解释；理解' },
  demonstrate: { partOfSpeech: 'v.', definition: '证明；展示' },
  establish: { partOfSpeech: 'v.', definition: '建立；确立' },
  maintain: { partOfSpeech: 'v.', definition: '维持；保持' },
  perceive: { partOfSpeech: 'v.', definition: '察觉；认为' },
  pursue: { partOfSpeech: 'v.', definition: '追求；从事' },
  retain: { partOfSpeech: 'v.', definition: '保留；保持' },
  adapt: { partOfSpeech: 'v.', definition: '适应；改编' },
  emerge: { partOfSpeech: 'v.', definition: '出现；显露' },
  encounter: { partOfSpeech: 'v.', definition: '遇到；遭遇' },
  enhance: { partOfSpeech: 'v.', definition: '提高；增强' },
  facilitate: { partOfSpeech: 'v.', definition: '促进；使便利' },
  generate: { partOfSpeech: 'v.', definition: '产生；生成' },
  indicate: { partOfSpeech: 'v.', definition: '表明；指示' },
  justify: { partOfSpeech: 'v.', definition: '证明……正当；辩护' },
  modify: { partOfSpeech: 'v.', definition: '修改；调整' },
  obtain: { partOfSpeech: 'v.', definition: '获得；得到' },
  promote: { partOfSpeech: 'v.', definition: '促进；推广' },
  reinforce: { partOfSpeech: 'v.', definition: '加强；巩固' },
  resolve: { partOfSpeech: 'v.', definition: '解决；决心' },
  transform: { partOfSpeech: 'v.', definition: '转变；改造' },
  undermine: { partOfSpeech: 'v.', definition: '削弱；破坏' },
  verify: { partOfSpeech: 'v.', definition: '核实；验证' },
  robust: { partOfSpeech: 'adj.', definition: '强健的；稳健的' },
  explicit: { partOfSpeech: 'adj.', definition: '明确的；清楚的' },
  implicit: { partOfSpeech: 'adj.', definition: '含蓄的；隐含的' },
  diverse: { partOfSpeech: 'adj.', definition: '多样的；不同的' },
  negligible: { partOfSpeech: 'adj.', definition: '微不足道的' },
  skeptical: { partOfSpeech: 'adj.', definition: '怀疑的' },
  beneficial: { partOfSpeech: 'adj.', definition: '有益的' },
}

export const V1_INFLECTIONS: Record<string, string> = {
  advocates: 'advocate', advocated: 'advocate', advocating: 'advocate',
  mitigates: 'mitigate', mitigated: 'mitigate', mitigating: 'mitigate',
  scrutinizes: 'scrutinize', scrutinized: 'scrutinize', scrutinizing: 'scrutinize',
  allocated: 'allocate', allocates: 'allocate', allocating: 'allocate',
  integrates: 'integrate', integrated: 'integrate', integrating: 'integrate',
  fluctuates: 'fluctuate', fluctuated: 'fluctuate', fluctuating: 'fluctuate',
  constraints: 'constraint', incentives: 'incentive', frameworks: 'framework',
  hypotheses: 'hypothesis', criteria: 'criterion', phenomena: 'phenomenon',
  implications: 'implication', correlations: 'correlation', methodologies: 'methodology',
  discrepancies: 'discrepancy', infrastructures: 'infrastructure',
  innovates: 'innovate', innovated: 'innovate', evaluating: 'evaluate',
  interpreted: 'interpret', demonstrates: 'demonstrate', demonstrated: 'demonstrate',
  established: 'establish', maintaining: 'maintain', perceived: 'perceive',
  pursuing: 'pursue', retained: 'retain', adapted: 'adapt', emerging: 'emerge',
  encountered: 'encounter', enhances: 'enhance', facilitated: 'facilitate',
  generated: 'generate', indicates: 'indicate', justified: 'justify',
  modified: 'modify', obtained: 'obtain', promotes: 'promote',
  reinforced: 'reinforce', resolved: 'resolve', transformed: 'transform',
  undermined: 'undermine', verified: 'verify',
}

export const V1_PHRASE_LEXICON: Record<string, string> = {
  'in context': '在语境中；结合上下文',
  'at scale': '大规模地',
  'carry out': '执行；开展',
  'in terms of': '就……而言',
  'long term': '长期',
  'decision making': '决策',
}

export const V1_DOCUMENT_SEEDS: Array<{
  id: string
  displayName: string
  originalName: string
  kind: V1DocumentKind
  sizeBytes: number
  folderId: string | null
  favorite: boolean
  importedDaysAgo: number
  lastReadDaysAgo: number | null
  scenario: 'normal' | 'partial' | 'scanned' | 'empty'
  pages: Array<{ text: string | null; label?: string; outline?: string }>
  note?: string
}> = [
  {
    id: 'v1-doc-economist',
    displayName: 'The Economist · 2026-11',
    originalName: 'The Economist · 2026-11.pdf',
    kind: 'pdf',
    sizeBytes: 4200000,
    folderId: 'v1-doc-folder-academic',
    favorite: true,
    importedDaysAgo: 6,
    lastReadDaysAgo: 0.1,
    scenario: 'normal',
    note: '关注论点与证据之间的衔接。',
    pages: [
      {
        label: 'P1',
        text: 'Innovation is rarely a singular event. Firms that advocate experimentation often discover that a resilient system depends on diverse incentives and transparent feedback. In context, the most compelling reforms are incremental and empirical. Policy makers must scrutinize each assumption, mitigate unintended effects, and allocate resources where the evidence is strongest. A coherent framework can integrate local knowledge without imposing an arbitrary constraint on collaboration.',
        outline: 'The case for experimentation',
      },
      {
        label: 'P2',
        text: 'Critics remain skeptical of any paradigm that promises sustainable growth. They argue that transparency and accountability are not optional; without explicit criteria, consensus can become fragile. Preliminary findings indicate that teams which evaluate outcomes and adapt their methodology are more likely to retain public trust. The correlation is small but not negligible, and the implication is clear: institutions should verify claims before they promote a policy at scale.',
        outline: 'Accountability and evidence',
      },
      {
        label: 'P3',
        text: 'The long term challenge is to carry out reforms without undermining the infrastructure that supports them. A robust strategy should facilitate collaboration, reinforce beneficial habits, and resolve discrepancies through open interpretation. Researchers must demonstrate that their hypotheses survive scrutiny. If the evidence is thin, an inevitable adjustment should be pursued with caution rather than hidden behind ambiguous language.',
        outline: 'The long term challenge',
      },
    ],
  },
  {
    id: 'v1-doc-ielts',
    displayName: '雅思阅读真题 · Passage 2',
    originalName: '雅思阅读真题-Passage2.pdf',
    kind: 'pdf',
    sizeBytes: 1800000,
    folderId: 'v1-doc-folder-academic',
    favorite: false,
    importedDaysAgo: 3,
    lastReadDaysAgo: null,
    scenario: 'partial',
    note: '',
    pages: [
      {
        label: 'P1',
        text: 'Urban planners frequently encounter a discrepancy between a stated policy and its implementation. A preliminary survey may indicate broad support, yet local incentives can undermine the most coherent plan. The authors advocate a transparent process in which residents scrutinize proposals and interpret the evidence for themselves.',
        outline: 'Urban planning',
      },
      {
        label: 'P2',
        text: 'When a paradigm shifts, established institutions must adapt. Some observers perceive the change as inevitable; others remain skeptical because the empirical basis is ambiguous. To maintain accountability, a robust evaluation should verify that the new framework enhances collaboration rather than creates another redundant layer of decision making.',
        outline: 'Institutions under change',
      },
      { label: 'P3', text: null, outline: 'Scanned appendix' },
    ],
  },
  {
    id: 'v1-doc-academic-txt',
    displayName: '学术写作高频词',
    originalName: '学术写作高频词.txt',
    kind: 'txt',
    sizeBytes: 38000,
    folderId: 'v1-doc-folder-academic',
    favorite: false,
    importedDaysAgo: 5,
    lastReadDaysAgo: 1,
    scenario: 'normal',
    note: '',
    pages: [
      {
        label: '全文',
        text: 'A rigorous argument requires an explicit hypothesis and a coherent methodology. Researchers should establish criteria before they evaluate outcomes, interpret the correlation carefully, and acknowledge every implication. The preliminary evidence may be ambiguous, but a skeptical reader can still perceive the central claim.\n\nGood academic writing does not conceal a weak framework behind substantial jargon. Instead, it uses concrete evidence to demonstrate that the conclusion is not arbitrary. Writers should verify each citation, mitigate overstatement, and maintain a clear distinction between observation and inference.\n\nA resilient research community depends on transparency and accountability. When reviewers scrutinize a manuscript, they should ask whether the method can be adapted and whether the findings are robust enough to justify a broader conclusion. The final task is to integrate these constraints into a sustainable writing habit.',
        outline: '全文',
      },
    ],
  },
  {
    id: 'v1-doc-business-txt',
    displayName: '商务英语术语表',
    originalName: '商务英语术语表.txt',
    kind: 'txt',
    sizeBytes: 26000,
    folderId: 'v1-doc-folder-business',
    favorite: true,
    importedDaysAgo: 9,
    lastReadDaysAgo: 2,
    scenario: 'normal',
    note: '',
    pages: [
      {
        label: '术语表',
        text: 'In a competitive market, a clear incentive structure can facilitate collaboration between teams. Managers should allocate resources, establish accountability, and maintain transparent criteria for decision making.\n\nA resilient organisation does not avoid every constraint. It adapts its framework, evaluates risk, and pursues sustainable growth. When performance starts to fluctuate, leaders should scrutinize the data rather than rely on an arbitrary target.\n\nThe long term goal is to integrate customer feedback and generate a coherent strategy. Teams that promote innovation and reinforce beneficial habits are more likely to retain trust. Before any policy is implemented at scale, the responsible manager should verify the assumptions and resolve any discrepancy in the data.',
        outline: '术语表',
      },
    ],
  },
  {
    id: 'v1-doc-scanned',
    displayName: '扫描讲义 · 跨文化沟通',
    originalName: '跨文化沟通讲义.pdf',
    kind: 'pdf',
    sizeBytes: 9200000,
    folderId: 'v1-doc-folder-class',
    favorite: false,
    importedDaysAgo: 12,
    lastReadDaysAgo: null,
    scenario: 'scanned',
    note: '',
    pages: [
      { label: 'P1', text: null, outline: '扫描页' },
      { label: 'P2', text: null, outline: '扫描页' },
    ],
  },
  {
    id: 'v1-doc-trash',
    displayName: '旧版课堂讲义',
    originalName: '旧版课堂讲义.pdf',
    kind: 'pdf',
    sizeBytes: 2400000,
    folderId: null,
    favorite: false,
    importedDaysAgo: 20,
    lastReadDaysAgo: 5,
    scenario: 'normal',
    note: '',
    pages: [{ label: 'P1', text: 'This simulated archived page discusses obsolete terminology, redundant examples, and an ambiguous conclusion. A resilient reader should scrutinize the evidence.' }],
  },
]

export function seedPages(doc: (typeof V1_DOCUMENT_SEEDS)[number]): V1DocumentPage[] {
  return doc.pages.map((page, index) => ({
    index,
    label: page.label ?? `P${index + 1}`,
    text: page.text,
    parseStatus: doc.scenario === 'partial' && page.text === null ? 'failed' : 'success',
    failureReason: doc.scenario === 'partial' && page.text === null ? '扫描页无文本层（模拟）' : undefined,
    simulated: doc.kind === 'pdf',
  }))
}
