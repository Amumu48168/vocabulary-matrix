import type { V1Notebook, V1Word } from '@/v1/types'
import type { V1LearningFeedbackEvent, V1LearningSession } from '@/v1/learning/types'

export type V1ExportRange = 'words' | 'notebooks' | 'learning'
export type V1ExportFormat = 'csv' | 'json'

const FORMULA_PREFIX = /^[=+\-@\t\r]/

/** CSV 公式注入防护：以公式起始符开头的用户文本前置单引号。 */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (FORMULA_PREFIX.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function csvRows(header: string[], rows: unknown[][]): string {
  return [header.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')
}

function activeDefinitions(word: V1Word): string[] {
  return word.definitions.filter((item) => !item.deletedAt).sort((a, b) => a.order - b.order).map((item) => item.text)
}

// Additive export field: keep historical columns/keys, never infer unknown legacy associations.
function activeDefinitionDetails(word: V1Word) {
  return word.definitions.filter((item) => !item.deletedAt).sort((a, b) => a.order - b.order)
    .map((item) => ({ text: item.text, partOfSpeech: item.partOfSpeech }))
}

function activeNotebookNames(word: V1Word, notebooks: V1Notebook[]): string[] {
  return word.notebookLinks
    .filter((link) => !link.removedAt)
    .map((link) => notebooks.find((notebook) => notebook.id === link.notebookId && !notebook.deletedAt)?.name)
    .filter((name): name is string => Boolean(name))
}

export function generateExportContent(input: {
  range: V1ExportRange
  format: V1ExportFormat
  words: V1Word[]
  notebooks: V1Notebook[]
  sessions: V1LearningSession[]
  events: V1LearningFeedbackEvent[]
  exportedAt: string
}): { content: string; fileName: string; mime: string } {
  const activeWords = input.words.filter((word) => !word.deletedAt)
  const activeNotebooks = input.notebooks.filter((notebook) => !notebook.deletedAt)
  if (input.range === 'words') {
    if (input.format === 'json') {
      const rows = activeWords.map((word) => ({
        term: word.term,
        partOfSpeech: word.partOfSpeech,
        definitions: activeDefinitions(word),
        definitionDetails: activeDefinitionDetails(word),
        notebooks: activeNotebookNames(word, input.notebooks),
        score: word.score,
        proficiency: word.proficiency,
        mastered: word.mastered,
        addedAt: word.addedAt,
        sources: word.sources.map((source) => ({ title: source.title, location: source.location, excerpt: source.excerpt })),
      }))
      return {
        content: JSON.stringify({ range: 'words', exportedAt: input.exportedAt, count: rows.length, rows }, null, 2),
        fileName: `vocabulary-words-${input.exportedAt.slice(0, 10)}.json`,
        mime: 'application/json;charset=utf-8',
      }
    }
    return {
      content: csvRows(
        ['term', 'partOfSpeech', 'definitions', 'notebooks', 'score', 'proficiency', 'mastered', 'addedAt', 'sources', 'definitionDetails'],
        activeWords.map((word) => [
          word.term,
          word.partOfSpeech,
          activeDefinitions(word).join(' | '),
          activeNotebookNames(word, input.notebooks).join(' | '),
          word.score,
          word.proficiency,
          word.mastered ? 'true' : 'false',
          word.addedAt,
          word.sources.map((source) => `${source.title} · ${source.location}`).join(' | '),
          JSON.stringify(activeDefinitionDetails(word)),
        ]),
      ),
      fileName: `vocabulary-words-${input.exportedAt.slice(0, 10)}.csv`,
      mime: 'text/csv;charset=utf-8',
    }
  }
  if (input.range === 'notebooks') {
    if (input.format === 'json') {
      const rows = activeNotebooks.map((notebook) => ({
        name: notebook.name,
        description: notebook.description,
        words: activeWords
          .filter((word) => notebook.wordOrder.includes(word.id) && word.notebookLinks.some((link) => link.notebookId === notebook.id && !link.removedAt))
          .map((word) => word.term),
        createdAt: notebook.createdAt,
        lastVisitedAt: notebook.lastVisitedAt ?? null,
      }))
      return {
        content: JSON.stringify({ range: 'notebooks', exportedAt: input.exportedAt, count: rows.length, rows }, null, 2),
        fileName: `vocabulary-notebooks-${input.exportedAt.slice(0, 10)}.json`,
        mime: 'application/json;charset=utf-8',
      }
    }
    return {
      content: csvRows(
        ['name', 'description', 'words', 'createdAt', 'lastVisitedAt'],
        activeNotebooks.map((notebook) => [
          notebook.name,
          notebook.description,
          activeWords
            .filter((word) => notebook.wordOrder.includes(word.id) && word.notebookLinks.some((link) => link.notebookId === notebook.id && !link.removedAt))
            .map((word) => word.term)
            .join(' | '),
          notebook.createdAt,
          notebook.lastVisitedAt ?? '',
        ]),
      ),
      fileName: `vocabulary-notebooks-${input.exportedAt.slice(0, 10)}.csv`,
      mime: 'text/csv;charset=utf-8',
    }
  }
  if (input.format === 'json') {
    const rows = input.sessions.map((session) => ({
      id: session.id,
      mode: session.mode,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      endReason: session.endReason,
      results: Object.values(session.results).map((result) => ({
        term: result.termSnapshot,
        result: result.result,
        scoreBefore: result.scoreBefore,
        scoreAfter: result.scoreAfter,
      })),
    }))
    const events = input.events.map((event) => ({
      sessionId: event.sessionId,
      termSnapshot: event.termSnapshot,
      result: event.result,
      occurredAt: event.occurredAt,
      effectiveDay: event.effectiveDay,
      scoreBefore: event.scoreBefore,
      scoreAfter: event.scoreAfter,
    }))
    return {
      content: JSON.stringify({ range: 'learning', exportedAt: input.exportedAt, sessions: rows, events }, null, 2),
      fileName: `vocabulary-learning-${input.exportedAt.slice(0, 10)}.json`,
      mime: 'application/json;charset=utf-8',
    }
  }
  return {
    content: csvRows(
      ['termSnapshot', 'result', 'occurredAt', 'effectiveDay', 'sessionMode', 'scoreBefore', 'scoreAfter'],
      input.events.map((event) => [
        event.termSnapshot,
        event.result,
        event.occurredAt,
        event.effectiveDay,
        event.sessionMode,
        event.scoreBefore,
        event.scoreAfter,
      ]),
    ),
    fileName: `vocabulary-learning-${input.exportedAt.slice(0, 10)}.csv`,
    mime: 'text/csv;charset=utf-8',
  }
}
