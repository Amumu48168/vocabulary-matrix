import { V1_VOCABULARY_SEED } from '@/v1/data/vocabulary.mock'
import type {
  V1BatchItemResult,
  V1BatchResult,
  V1DemoScenario,
  V1VocabularyPageParams,
  V1VocabularyPageResult,
  V1VocabularyRow,
} from '@/v1/types'

/**
 * D1 的模拟词库服务。
 *
 * 这里只有内存数据和固定延迟，没有 HTTP、localStorage 或真实业务写入。
 * 场景切换用于原型验收，所有结果都明确标记为模拟。
 */

let rows: V1VocabularyRow[] = V1_VOCABULARY_SEED.map((row) => ({ ...row }))

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function compareRows(a: V1VocabularyRow, b: V1VocabularyRow, sort: V1VocabularyPageParams['sort']): number {
  const direction = sort === 'newest' ? -1 : 1
  const timeDiff = new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime()
  return timeDiff * direction
}

export async function fetchVocabularyPage(
  params: V1VocabularyPageParams,
): Promise<V1VocabularyPageResult> {
  const scenario: V1DemoScenario = params.scenario
  const wait = scenario === 'loading' ? 1400 : scenario === 'error' ? 300 : 260
  await delay(wait)

  if (scenario === 'error') {
    throw new Error('模拟加载失败：请稍后重试')
  }

  if (scenario === 'empty') {
    return { rows: [], total: 0, sourceTotal: 0 }
  }

  const query = params.query.trim().toLowerCase()
  const filtered = rows.filter((row) => {
    if (query) {
      const haystack = `${row.term} ${row.definition} ${row.notebooks.map((item) => item.name).join(' ')}`.toLowerCase()
      if (!haystack.includes(query)) return false
    }
    if (params.partOfSpeech !== 'all' && row.partOfSpeech !== params.partOfSpeech) return false
    if (params.proficiency !== 'all' && row.proficiency !== params.proficiency) return false
    if (params.notebook !== 'all' && !row.notebooks.some((item) => item.id === params.notebook)) return false
    return true
  })

  filtered.sort((a, b) => compareRows(a, b, params.sort))
  const start = (params.page - 1) * params.pageSize
  return {
    rows: filtered.slice(start, start + params.pageSize),
    total: filtered.length,
    sourceTotal: rows.length,
  }
}

export function addMockVocabulary(input: {
  term: string
  partOfSpeech: string
  definition: string
}): V1VocabularyRow {
  const row: V1VocabularyRow = {
    id: `v1-word-local-${Date.now()}`,
    term: input.term.trim(),
    partOfSpeech: input.partOfSpeech.trim() || '—',
    definition: input.definition.trim(),
    notebooks: [],
    addedAt: new Date().toISOString(),
    proficiency: 0,
    score: 0,
    sourceNote: '模拟数据 · 本次会话添加（未持久化）',
  }
  rows = [row, ...rows]
  return row
}

export function resetMockVocabulary(): void {
  rows = V1_VOCABULARY_SEED.map((row) => ({ ...row }))
}

export function getMockSourceTotal(): number {
  return rows.length
}

export async function simulateBatchAdd(
  selected: V1VocabularyRow[],
  retryOnlyFailure = false,
): Promise<V1BatchResult> {
  await delay(retryOnlyFailure ? 700 : 900)

  // 故意固定 3 成功 / 1 失败 / 1 跳过，用于 D1 的部分成功演示。
  // 失败和跳过不会修改原始数据；这是明确的模拟服务。
  const targets = selected.slice(0, 5)
  const items: V1BatchItemResult[] = targets.map((row, index) => {
    if (retryOnlyFailure) {
      return {
        id: row.id,
        term: row.term,
        status: 'success',
        reason: '模拟重试成功',
      }
    }
    if (index === 3) {
      return { id: row.id, term: row.term, status: 'failure', reason: '模拟网络失败，可重试' }
    }
    if (index === 4) {
      return { id: row.id, term: row.term, status: 'skipped', reason: '已在目标笔记本中' }
    }
    return { id: row.id, term: row.term, status: 'success', reason: '模拟加入成功' }
  })

  return {
    items,
    success: items.filter((item) => item.status === 'success').length,
    failure: items.filter((item) => item.status === 'failure').length,
    skipped: items.filter((item) => item.status === 'skipped').length,
  }
}
