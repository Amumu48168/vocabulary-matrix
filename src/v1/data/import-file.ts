import type { V1ImportRowInput } from '@/v1/tasks/types'

export const IMPORT_MAX_BYTES = 10 * 1024 * 1024
export const IMPORT_MAX_ROWS = 10_000
export const IMPORT_CSV_TEMPLATE = [
  'term,partOfSpeech,definition',
  '"resilient","adj.","有韧性的；能迅速恢复的"',
  '"mitigate","v.","减轻；缓和"',
  '"in context","phrase","在语境中；结合上下文"',
].join('\n')
export const IMPORT_JSON_TEMPLATE = JSON.stringify(
  [
    { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能迅速恢复的' },
    { term: 'mitigate', partOfSpeech: 'v.', definition: '减轻；缓和' },
    { term: 'in context', partOfSpeech: 'phrase', definition: '在语境中；结合上下文' },
  ],
  null,
  2,
)

export type V1ParsedImport = { ok: true; rows: V1ImportRowInput[] } | { ok: false; reason: string }

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      row.push(cell.replace(/\r$/, ''))
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  if (quoted) throw new Error('CSV 引号未闭合')
  if (cell.length || row.length) {
    row.push(cell.replace(/\r$/, ''))
    rows.push(row)
  }
  return rows.filter((item) => item.some((value) => value.trim()))
}

export function parseImportFile(format: 'csv' | 'json', text: string): V1ParsedImport {
  if (!text.trim()) return { ok: false, reason: '文件为空' }
  if (new Blob([text]).size > IMPORT_MAX_BYTES) return { ok: false, reason: '文件超过 10MB 上限' }
  try {
    if (format === 'csv') {
      const matrix = parseCsvRows(text)
      if (matrix.length < 2) return { ok: false, reason: 'CSV 至少需要表头和一行数据' }
      const header = matrix[0].map((cell) => cell.trim().toLowerCase())
      const termIndex = header.indexOf('term')
      const posIndex = header.indexOf('partofspeech')
      const definitionIndex = header.indexOf('definition')
      if (termIndex < 0 || posIndex < 0 || definitionIndex < 0) {
        return { ok: false, reason: 'CSV 表头必须包含 term、partOfSpeech、definition' }
      }
      const rows = matrix.slice(1).map((cells) => ({
        term: cells[termIndex] ?? '',
        partOfSpeech: cells[posIndex] ?? '',
        definition: cells[definitionIndex] ?? '',
      }))
      if (rows.length > IMPORT_MAX_ROWS) return { ok: false, reason: '最多 10000 行' }
      return { ok: true, rows }
    }
    const parsed = JSON.parse(text) as unknown
    if (!Array.isArray(parsed)) return { ok: false, reason: 'JSON 必须是对象数组' }
    if (parsed.length > IMPORT_MAX_ROWS) return { ok: false, reason: '最多 10000 行' }
    const rows: V1ImportRowInput[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object') return { ok: false, reason: 'JSON 行必须是对象' }
      const record = item as Record<string, unknown>
      rows.push({
        term: typeof record.term === 'string' ? record.term : '',
        partOfSpeech: typeof record.partOfSpeech === 'string' ? record.partOfSpeech : '',
        definition: typeof record.definition === 'string' ? record.definition : '',
      })
    }
    return { ok: true, rows }
  } catch (error) {
    return { ok: false, reason: `解析失败：${error instanceof Error ? error.message : '未知格式'}` }
  }
}


