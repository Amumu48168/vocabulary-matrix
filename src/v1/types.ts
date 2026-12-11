export type V1ProficiencyLevel = 0 | 1 | 2 | 3 | 4

export type V1ThemePreference = 'system' | 'light' | 'dark'
export type V1ResolvedTheme = 'light' | 'dark'
export type V1Density = 'compact' | 'standard' | 'comfortable'

export type V1DemoScenario = 'normal' | 'loading' | 'empty' | 'error'

export interface V1NotebookRef {
  id: string
  name: string
}

export interface V1VocabularyRow {
  id: string
  term: string
  partOfSpeech: string
  /** Effective individual POS values; optional for legacy mock rows. */
  partsOfSpeech?: string[]
  definition: string
  notebooks: V1NotebookRef[]
  addedAt: string
  proficiency: V1ProficiencyLevel
  score: number
  sourceNote: string
}

export interface V1VocabularyFilters {
  query: string
  partOfSpeech: string
  proficiency: 'all' | V1ProficiencyLevel
  notebook: string
}

export type V1VocabularySortDirection = 'newest' | 'oldest'

export interface V1VocabularyPageParams extends V1VocabularyFilters {
  sort: V1VocabularySortDirection
  page: number
  pageSize: number
  scenario: V1DemoScenario
}

export interface V1VocabularyPageResult {
  rows: V1VocabularyRow[]
  total: number
  sourceTotal: number
}

export type V1BatchItemStatus = 'success' | 'failure' | 'skipped'

export interface V1BatchItemResult {
  id: string
  term: string
  status: V1BatchItemStatus
  reason: string
}

export interface V1BatchResult {
  items: V1BatchItemResult[]
  success: number
  failure: number
  skipped: number
}

export interface V1TaskItem {
  id: string
  title: string
  type: '解析' | '提取' | '导入' | '导出'
  stage: string
  state: 'running' | 'waiting' | 'action' | 'history'
  progress: number | null
  updatedAt: string
  unread: boolean
}


export interface V1Definition {
  id: string
  text: string
  /** undefined: historical attribution unknown; null: explicitly no POS. */
  partOfSpeech?: string | null
  source: string
  order: number
  deletedAt: string | null
  /** 系统原文只能复制后编辑，禁止直接改写。 */
  isSystem: boolean
  /** 创建时的来源链快照；系统原文复制时保留原始快照。 */
  sourceSnapshot: string
  copiedFromId: string | null
}

export interface V1Phrase {
  id: string
  phrase: string
  meaning: string
  definitionId: string | null
  deletedAt: string | null
}

export interface V1Example {
  id: string
  sentence: string
  translation: string
  definitionId: string | null
  deletedAt: string | null
}

export type V1NoteCategory = '用法' | '辨析' | '记忆' | '来源'

export interface V1Note {
  id: string
  category: V1NoteCategory
  content: string
  deletedAt: string | null
}

export interface V1Pronunciation {
  id: string
  label: string
  source: string
  deletedAt: string | null
}

export interface V1WordSource {
  id: string
  title: string
  location: string
  excerpt: string
  documentId?: string
  candidateId?: string
  pageIndex?: number
  startOffset?: number
  documentDeleted?: boolean
  occurrences?: Array<{
    occurrenceId: string
    pageIndex: number
    pageLabel: string
    startOffset: number
    endOffset: number
    sentence: string
    excerpt: string
  }>
}

export interface V1NotebookLink {
  notebookId: string
  addedAt: string
  removedAt: string | null
}

export interface V1Word {
  id: string
  term: string
  partOfSpeech: string
  definitions: V1Definition[]
  phrases: V1Phrase[]
  examples: V1Example[]
  notes: V1Note[]
  pronunciations: V1Pronunciation[]
  sources: V1WordSource[]
  proficiency: V1ProficiencyLevel
  score: number
  mastered: boolean
  notebookLinks: V1NotebookLink[]
  addedAt: string
  deletedAt: string | null
}

export interface V1Notebook {
  id: string
  name: string
  description: string
  color: string
  icon: string
  wordOrder: string[]
  createdAt: string
  updatedAt: string
  /** 最近一次实际进入有效详情页的时间；改名/任务不更新。 */
  lastVisitedAt?: string | null
  deletedAt: string | null
}

export interface V1NotebookWord {
  word: V1Word
  addedAt: string
}

export type V1RestoreChildResult =
  | 'restored'
  | 'parent-missing'
  | 'parent-deleted'
  | 'child-missing'
  | 'child-active'

export interface V1ChildItem {
  id: string
  kind: 'definition' | 'phrase' | 'example' | 'note' | 'pronunciation'
  label: string
  detail: string
  deletedAt: string | null
  parentId: string
}
