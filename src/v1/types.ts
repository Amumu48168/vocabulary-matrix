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
