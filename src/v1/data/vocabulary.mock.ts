import type { V1NotebookRef, V1ProficiencyLevel, V1VocabularyRow } from '@/v1/types'

/**
 * V1 / D1 独立演示数据。
 *
 * 与 V0.9 的 Pinia 数据、localStorage 数据和 mock.ts 完全隔离。
 * 本文件只服务 /v1 设计原型，不连接后端、词典或真实用户数据。
 */

export const V1_NOTEBOOKS: V1NotebookRef[] = [
  { id: 'v1-nb-academic', name: '学术阅读' },
  { id: 'v1-nb-business', name: '商务写作' },
  { id: 'v1-nb-exam', name: '雅思核心' },
  { id: 'v1-nb-notes', name: '课堂笔记' },
  { id: 'v1-nb-long', name: '跨文化沟通与学术表达素材' },
]

type Seed = {
  term: string
  partOfSpeech: string
  definition: string
  level: V1ProficiencyLevel
  notebookIds: string[]
}

const WORDS: Seed[] = [
  { term: 'abandon', partOfSpeech: 'v.', definition: '放弃；抛弃', level: 0, notebookIds: ['v1-nb-exam'] },
  { term: 'abstract', partOfSpeech: 'adj.', definition: '抽象的；理论上的', level: 1, notebookIds: ['v1-nb-academic'] },
  { term: 'acknowledge', partOfSpeech: 'v.', definition: '承认；确认收到', level: 2, notebookIds: ['v1-nb-business', 'v1-nb-exam'] },
  { term: 'adequate', partOfSpeech: 'adj.', definition: '足够的；适当的', level: 3, notebookIds: ['v1-nb-academic'] },
  { term: 'advocate', partOfSpeech: 'v.', definition: '提倡；主张', level: 4, notebookIds: ['v1-nb-exam'] },
  { term: 'allocate', partOfSpeech: 'v.', definition: '分配；拨给', level: 0, notebookIds: ['v1-nb-business'] },
  { term: 'ambiguous', partOfSpeech: 'adj.', definition: '模棱两可的；含糊不清的', level: 1, notebookIds: ['v1-nb-academic', 'v1-nb-exam'] },
  { term: 'analyze', partOfSpeech: 'v.', definition: '', level: 2, notebookIds: [] },
  { term: 'anticipate', partOfSpeech: 'v.', definition: '预期；预料', level: 3, notebookIds: ['v1-nb-business'] },
  { term: 'apparent', partOfSpeech: 'adj.', definition: '明显的；表面上的', level: 4, notebookIds: ['v1-nb-academic'] },
  { term: 'arbitrary', partOfSpeech: 'adj.', definition: '任意的；武断的', level: 0, notebookIds: ['v1-nb-notes'] },
  { term: 'assess', partOfSpeech: 'v.', definition: '评估；评定', level: 1, notebookIds: ['v1-nb-academic', 'v1-nb-business'] },
  { term: 'assume', partOfSpeech: 'v.', definition: '假定；承担', level: 2, notebookIds: ['v1-nb-notes'] },
  { term: 'coherent', partOfSpeech: 'adj.', definition: '连贯的；条理清晰的', level: 3, notebookIds: ['v1-nb-academic'] },
  { term: 'collaborate', partOfSpeech: 'v.', definition: '合作；协作', level: 4, notebookIds: ['v1-nb-business', 'v1-nb-notes'] },
  { term: 'comprehensive', partOfSpeech: 'adj.', definition: '全面的；综合的', level: 0, notebookIds: ['v1-nb-exam'] },
  { term: 'compromise', partOfSpeech: 'n.', definition: '妥协；折中方案', level: 1, notebookIds: ['v1-nb-business'] },
  { term: 'concise', partOfSpeech: 'adj.', definition: '简洁的；简明的', level: 2, notebookIds: ['v1-nb-academic'] },
  { term: 'consensus', partOfSpeech: 'n.', definition: '共识；一致意见', level: 3, notebookIds: ['v1-nb-business', 'v1-nb-long'] },
  { term: 'constrain', partOfSpeech: 'v.', definition: '限制；约束', level: 4, notebookIds: ['v1-nb-notes'] },
  { term: 'contemplate', partOfSpeech: 'v.', definition: '沉思；考虑', level: 0, notebookIds: ['v1-nb-notes'] },
  { term: 'contradict', partOfSpeech: 'v.', definition: '反驳；与……矛盾', level: 1, notebookIds: ['v1-nb-academic'] },
  { term: 'conventional', partOfSpeech: 'adj.', definition: '传统的；惯例的', level: 2, notebookIds: ['v1-nb-exam'] },
  { term: 'coordinate', partOfSpeech: 'v.', definition: '协调；配合', level: 3, notebookIds: ['v1-nb-business'] },
  { term: 'credible', partOfSpeech: 'adj.', definition: '可信的；可靠的', level: 4, notebookIds: ['v1-nb-academic'] },
  { term: 'deteriorate', partOfSpeech: 'v.', definition: '恶化；退化', level: 0, notebookIds: ['v1-nb-exam'] },
  { term: 'differentiate', partOfSpeech: 'v.', definition: '区分；使不同', level: 1, notebookIds: ['v1-nb-notes'] },
  { term: 'diminish', partOfSpeech: 'v.', definition: '减少；削弱', level: 2, notebookIds: ['v1-nb-academic'] },
  { term: 'discrete', partOfSpeech: 'adj.', definition: '离散的；分离的', level: 3, notebookIds: ['v1-nb-notes'] },
  { term: 'elaborate', partOfSpeech: 'v.', definition: '详细说明；精心制作', level: 4, notebookIds: ['v1-nb-long'] },
  { term: 'empirical', partOfSpeech: 'adj.', definition: '经验主义的；以观察为依据的', level: 0, notebookIds: ['v1-nb-academic'] },
  { term: 'enhance', partOfSpeech: 'v.', definition: '增强；提高', level: 1, notebookIds: ['v1-nb-business'] },
  { term: 'evaluate', partOfSpeech: 'v.', definition: '评价；评估', level: 2, notebookIds: ['v1-nb-exam'] },
  { term: 'evident', partOfSpeech: 'adj.', definition: '', level: 3, notebookIds: ['v1-nb-academic'] },
  { term: 'exceed', partOfSpeech: 'v.', definition: '超过；超越', level: 4, notebookIds: ['v1-nb-business'] },
  { term: 'facilitate', partOfSpeech: 'v.', definition: '促进；使便利', level: 0, notebookIds: ['v1-nb-exam'] },
  { term: 'feasible', partOfSpeech: 'adj.', definition: '可行的；可能的', level: 1, notebookIds: ['v1-nb-business'] },
  { term: 'fluctuate', partOfSpeech: 'v.', definition: '波动；起伏', level: 2, notebookIds: ['v1-nb-notes'] },
  { term: 'formulate', partOfSpeech: 'v.', definition: '制定；确切表达', level: 3, notebookIds: ['v1-nb-academic'] },
  { term: 'highlight', partOfSpeech: 'v.', definition: '强调；突出', level: 4, notebookIds: ['v1-nb-exam'] },
  { term: 'inevitable', partOfSpeech: 'adj.', definition: '不可避免的', level: 0, notebookIds: ['v1-nb-academic'] },
  { term: 'infer', partOfSpeech: 'v.', definition: '推断；推论', level: 1, notebookIds: ['v1-nb-exam'] },
  { term: 'innovative', partOfSpeech: 'adj.', definition: '创新的；革新的', level: 2, notebookIds: ['v1-nb-business'] },
  { term: 'integrate', partOfSpeech: 'v.', definition: '整合；融入', level: 3, notebookIds: ['v1-nb-long'] },
  { term: 'internationalization', partOfSpeech: 'n.', definition: '国际化；国际化过程', level: 4, notebookIds: ['v1-nb-business'] },
  { term: 'interpret', partOfSpeech: 'v.', definition: '解释；口译', level: 0, notebookIds: ['v1-nb-academic'] },
  { term: 'justify', partOfSpeech: 'v.', definition: '证明……合理；为……辩护', level: 1, notebookIds: ['v1-nb-notes'] },
  { term: 'leverage', partOfSpeech: 'v.', definition: '利用；发挥……的作用', level: 2, notebookIds: ['v1-nb-business'] },
  { term: 'maintain', partOfSpeech: 'v.', definition: '维持；保养', level: 3, notebookIds: ['v1-nb-exam'] },
  { term: 'mitigate', partOfSpeech: 'v.', definition: '缓解；减轻', level: 4, notebookIds: ['v1-nb-academic'] },
  { term: 'modify', partOfSpeech: 'v.', definition: '修改；调整', level: 0, notebookIds: ['v1-nb-notes'] },
  { term: 'nuance', partOfSpeech: 'n.', definition: '细微差别；细微之处', level: 1, notebookIds: ['v1-nb-long'] },
  { term: 'objective', partOfSpeech: 'adj.', definition: '客观的；无偏见的', level: 2, notebookIds: ['v1-nb-academic'] },
  { term: 'paradigm', partOfSpeech: 'n.', definition: '范式；典型', level: 3, notebookIds: ['v1-nb-academic'] },
  { term: 'perceive', partOfSpeech: 'v.', definition: '感知；认为', level: 4, notebookIds: ['v1-nb-notes'] },
  { term: 'persist', partOfSpeech: 'v.', definition: '坚持；持续存在', level: 0, notebookIds: ['v1-nb-exam'] },
  { term: 'pragmatic', partOfSpeech: 'adj.', definition: '务实的；实用主义的', level: 1, notebookIds: ['v1-nb-business'] },
  { term: 'profound', partOfSpeech: 'adj.', definition: '深刻的；意义深远的', level: 2, notebookIds: ['v1-nb-academic'] },
  { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能迅速恢复的', level: 3, notebookIds: ['v1-nb-business'] },
  { term: 'scrutinize', partOfSpeech: 'v.', definition: '仔细检查；审视', level: 4, notebookIds: ['v1-nb-academic'] },
  { term: 'sustain', partOfSpeech: 'v.', definition: '维持；支撑', level: 0, notebookIds: ['v1-nb-exam'] },
]

const BASE_DATE = new Date('2026-12-01T09:00:00+08:00')

function dateAt(index: number): string {
  const date = new Date(BASE_DATE)
  date.setDate(date.getDate() - index)
  return date.toISOString()
}

function notebookRefs(ids: string[]): V1NotebookRef[] {
  return ids
    .map((id) => V1_NOTEBOOKS.find((notebook) => notebook.id === id))
    .filter((notebook): notebook is V1NotebookRef => Boolean(notebook))
}

export const V1_VOCABULARY_SEED: V1VocabularyRow[] = WORDS.map((word, index) => ({
  id: `v1-word-${String(index + 1).padStart(3, '0')}`,
  term: word.term,
  partOfSpeech: word.partOfSpeech,
  definition: word.definition,
  notebooks: notebookRefs(word.notebookIds),
  addedAt: dateAt(index),
  proficiency: word.level,
  score: Math.min(100, word.level * 20 + 2 + (index % 10)),
  sourceNote: word.notebookIds.length ? '模拟数据 · 来自演示词库' : '模拟数据 · 手动添加',
}))

export const V1_PART_OF_SPEECH_OPTIONS = [...new Set(WORDS.map((word) => word.partOfSpeech))].sort()
export const V1_SOURCE_TOTAL = V1_VOCABULARY_SEED.length
