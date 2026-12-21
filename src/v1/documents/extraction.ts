import {
  V1_INFLECTIONS,
  V1_LEXICON,
  V1_PHRASE_LEXICON,
  V1_STOPWORDS,
} from './fixtures'
import type {
  V1CandidateOccurrence,
  V1DocumentPage,
  V1ExtractionConfig,
} from './types'

export interface V1ExtractionHit {
  term: string
  lemma: string
  partOfSpeech: string
  definition: string
  definitionSource: string
  lookupState: 'success' | 'unknown' | 'failed'
  occurrences: V1CandidateOccurrence[]
}

function sentenceAround(text: string, start: number, end: number): string {
  const before = Math.max(
    text.lastIndexOf('.', start - 1),
    text.lastIndexOf('!', start - 1),
    text.lastIndexOf('?', start - 1),
    text.lastIndexOf('\n', start - 1),
  )
  const candidates = ['.', '!', '?', '\n']
    .map((mark) => text.indexOf(mark, end))
    .filter((index) => index >= 0)
  const after = candidates.length ? Math.min(...candidates) : text.length
  return text
    .slice(Math.max(0, before + 1), Math.min(text.length, after + 1))
    .replace(/\s+/g, ' ')
    .trim()
}

function excerptAround(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 42)
  const right = Math.min(text.length, end + 42)
  return `${left > 0 ? '…' : ''}${text.slice(left, right).replace(/\s+/g, ' ').trim()}${right < text.length ? '…' : ''}`
}

function occurrenceAt(
  page: V1DocumentPage,
  text: string,
  start: number,
  end: number,
  idSeed: string,
  positionsOnly = false,
): V1CandidateOccurrence {
  return {
    id: `${idSeed}-${page.index}-${start}`,
    pageIndex: page.index,
    pageLabel: page.label,
    startOffset: start,
    endOffset: end,
    sentence: positionsOnly ? "" : sentenceAround(text, start, end),
    excerpt: positionsOnly ? "" : excerptAround(text, start, end),
  }
}

function isProperNoun(text: string, start: number, token: string): boolean {
  if (!/^[A-Z]/.test(token)) return false
  let cursor = start - 1
  while (cursor >= 0 && /\s/.test(text[cursor])) cursor -= 1
  const previous = cursor >= 0 ? text[cursor] : ''
  return !['.', '!', '?', '\n', ''].includes(previous)
}

/**
 * 确定性的样例英语提取：词典/短语/屈折夹具，不是真实 NLP。
 * 保留原文位置；同一位置抑制短语组成词，但其他独立出现继续进入候选。
 */
export function extractCandidateHits(
  pages: V1DocumentPage[],
  config: V1ExtractionConfig,
  includeUnknown = false,
): V1ExtractionHit[] {
  const grouped = new Map<string, V1ExtractionHit>()
  const phraseRanges = new Map<number, Array<[number, number]>>()

  const addHit = (
    page: V1DocumentPage,
    text: string,
    term: string,
    lemma: string,
    partOfSpeech: string,
    definition: string,
    source: string,
    start: number,
    end: number,
  ): void => {
    const key = `${lemma.toLowerCase()}::${term.toLowerCase()}`
    const existing = grouped.get(key)
    const occurrence = occurrenceAt(page, text, start, end, `occ-${lemma.toLowerCase()}`, includeUnknown)
    if (existing) {
      if (includeUnknown || !existing.occurrences.some((item) => item.pageIndex === occurrence.pageIndex && item.startOffset === occurrence.startOffset)) {
        existing.occurrences.push(occurrence)
      }
      return
    }
    grouped.set(key, {
      term,
      lemma,
      partOfSpeech,
      definition,
      definitionSource: source,
      lookupState: 'success',
      occurrences: [occurrence],
    })
  }

  for (const page of pages) {
    const text = page.text
    if (!text) continue
    const coveredRanges: Array<[number, number]> = []

    if (config.includePhrases) {
      for (const phrase of Object.keys(V1_PHRASE_LEXICON)) {
        const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
        const regex = new RegExp(`\\b${escaped}\\b`, 'gi')
        for (const match of text.matchAll(regex)) {
          const start = match.index ?? 0
          const end = start + match[0].length
          coveredRanges.push([start, end])
          addHit(
            page,
            text,
            phrase,
            phrase,
            '短语',
            V1_PHRASE_LEXICON[phrase],
            '模拟短语词典',
            start,
            end,
          )
        }
      }
    }
    phraseRanges.set(page.index, coveredRanges)

    for (const match of text.matchAll(/[A-Za-z][A-Za-z'-]{2,}/g)) {
      const original = match[0]
      const start = match.index ?? 0
      const end = start + original.length
      if (coveredRanges.some(([rangeStart, rangeEnd]) => start >= rangeStart && end <= rangeEnd)) continue
      const normalized = original.toLowerCase().replace(/^'+|'+$/g, '')
      if (config.ignoreStopwords && V1_STOPWORDS.has(normalized)) continue
      if (config.ignoreProperNouns && isProperNoun(text, start, original)) continue
      const lemma = config.includeInflections
        ? V1_INFLECTIONS[normalized] ?? normalized
        : normalized
      const entry = V1_LEXICON[lemma]
      if (!entry && includeUnknown && original.length<=255) {
        addHit(page,text,original,lemma,'','','',start,end)
        continue
      }
      if (!entry) continue
      addHit(
        page,
        text,
        original,
        lemma,
        entry.partOfSpeech,
        entry.definition,
        '模拟词典 · 语境 POS',
        start,
        end,
      )
    }
  }

  return [...grouped.values()]
    .map((hit) => ({
      ...hit,
      occurrences: [...hit.occurrences].sort(
        (a, b) => a.pageIndex - b.pageIndex || a.startOffset - b.startOffset,
      ),
    }))
    .sort((a, b) => {
      const firstA = a.occurrences[0]
      const firstB = b.occurrences[0]
      return firstA.pageIndex - firstB.pageIndex || firstA.startOffset - firstB.startOffset
    })
}

export function manualCandidateHit(
  pages: V1DocumentPage[],
  term: string,
  pageIndex: number,
  startOffset: number,
  endOffset: number,
): V1ExtractionHit {
  const page = pages.find((item) => item.index === pageIndex) ?? pages[0]
  const text = page?.text ?? ''
  const normalized = term.trim().replace(/\s+/g, ' ')
  const lemma = V1_INFLECTIONS[normalized.toLowerCase()] ?? normalized.toLowerCase()
  const entry = V1_LEXICON[lemma]
  const phraseEntry = V1_PHRASE_LEXICON[normalized.toLowerCase()]
  const start = Math.max(0, Math.min(startOffset, Math.max(0, text.length - normalized.length)))
  const end = Math.min(text.length, Math.max(start + normalized.length, endOffset))
  return {
    term: normalized,
    lemma: entry ? lemma : normalized,
    partOfSpeech: phraseEntry ? '短语' : entry?.partOfSpeech ?? '—',
    definition: entry?.definition ?? phraseEntry ?? '',
    definitionSource: entry || phraseEntry ? '模拟词典 · 手动选择' : '模拟查询失败',
    lookupState: entry || phraseEntry ? 'success' : 'unknown',
    occurrences: page ? [occurrenceAt(page, text, start, end, `manual-${Date.now()}`)] : [],
  }
}
