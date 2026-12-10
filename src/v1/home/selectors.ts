import { scoreToProficiency } from '@/v1/learning/rules'
import type { V1Notebook, V1ProficiencyLevel, V1Word } from '@/v1/types'
import type { V1Document } from '@/v1/documents/types'

export interface HomeVocabularyMetrics {
  effectiveWords: number
  masteredWords: number
  activeNotebooks: number
}

export function homeVocabularyMetrics(words: V1Word[], notebooks: V1Notebook[]): HomeVocabularyMetrics {
  const activeWords = words.filter((word) => !word.deletedAt)
  return {
    effectiveWords: activeWords.length,
    masteredWords: activeWords.filter((word) => word.mastered).length,
    activeNotebooks: notebooks.filter((notebook) => !notebook.deletedAt).length,
  }
}

export interface ProficiencyBucket {
  level: V1ProficiencyLevel
  count: number
  percent: number
}

export function proficiencyBuckets(words: V1Word[]): ProficiencyBucket[] {
  const active = words.filter((word) => !word.deletedAt)
  const counts = [0, 0, 0, 0, 0]
  for (const word of active) {
    const level = scoreToProficiency(Math.max(0, Math.min(100, word.score)))
    counts[level] += 1
  }
  return counts.map((count, level) => ({
    level: level as V1ProficiencyLevel,
    count,
    percent: active.length ? Math.round((count / active.length) * 1000) / 10 : 0,
  }))
}

export function recentNotebooks(notebooks: V1Notebook[], limit = 3): V1Notebook[] {
  return notebooks
    .filter((notebook) => !notebook.deletedAt && Boolean(notebook.lastVisitedAt))
    .sort((a, b) => new Date(b.lastVisitedAt ?? 0).getTime() - new Date(a.lastVisitedAt ?? 0).getTime())
    .slice(0, limit)
}

export function recentDocuments(documents: V1Document[], limit = 3): V1Document[] {
  return documents
    .filter((document) => !document.deletedAt && Boolean(document.lastReadAt))
    .sort((a, b) => new Date(b.lastReadAt ?? 0).getTime() - new Date(a.lastReadAt ?? 0).getTime())
    .slice(0, limit)
}
