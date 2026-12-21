import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { V1_NOTEBOOKS, V1_VOCABULARY_SEED } from '@/v1/data/vocabulary.mock'
import {
  emitWordPermanentlyDeleted,
  emitWordRestored,
  emitWordSoftDeleted,
} from '@/v1/learning/lifecycle'
import { scoreToProficiency } from '@/v1/learning/rules'
import { makeUniqueId } from '@/v1/utils/id'
import { accountIsSeeded, accountStorageKey, getActiveAccountId } from '@/v1/account/context'
import { canWriteAccountScope } from '@/v1/account/service'
import type {
  V1ChildItem,
  V1Definition,
  V1Example,
  V1Note,
  V1NoteCategory,
  V1Notebook,
  V1NotebookWord,
  V1Phrase,
  V1Pronunciation,
  V1RestoreChildResult,
  V1VocabularyRow,
  V1Word,
  V1WordSource,
} from '@/v1/types'

const NOW = new Date('2026-12-10T10:00:00+08:00')
const NOTEBOOK_COLORS = ['#DBEAFE', '#DCFCE7', '#FEF3C7', '#FCE7F3', '#E0E7FF']
const NOTEBOOK_ICONS = ['Collection', 'Notebook', 'Reading', 'Document', 'FolderOpened']
const LIBRARY_STORAGE_KEY = 'vm-v1-library-v1'
const LIBRARY_STORAGE_VERSION = 1

function isoDaysAgo(days: number): string {
  const date = new Date(NOW)
  date.setDate(date.getDate() - days)
  return date.toISOString()
}

function nowIso(): string {
  return new Date().toISOString()
}

function normalizedTerm(term: string): string {
  return term.trim().toLowerCase()
}

function seedNotebooks(): V1Notebook[] {
  return V1_NOTEBOOKS.map((notebook, index) => {
    const linked = V1_VOCABULARY_SEED.filter((word) =>
      word.notebooks.some((ref) => ref.id === notebook.id),
    )
    return {
      id: notebook.id,
      name: notebook.name,
      description: ['阅读积累', '商务表达', '考试高频词', '课堂笔记', '跨文化表达'][index] ?? '模拟单词本',
      color: NOTEBOOK_COLORS[index % NOTEBOOK_COLORS.length],
      icon: NOTEBOOK_ICONS[index % NOTEBOOK_ICONS.length],
      wordOrder: linked.map((word) => word.id),
      createdAt: isoDaysAgo(30 + index),
      updatedAt: isoDaysAgo(index),
      lastVisitedAt: index < 2 ? isoDaysAgo(index + 0.5) : null,
      deletedAt: null,
    }
  })
}

function seedAllNotebooks(): V1Notebook[] {
  return [
    ...seedNotebooks(),
    {
      id: 'v1-trash-nb-1',
      name: '旧版讲义生词',
      description: '已删除的演示单词本。',
      color: '#F1F5F9',
      icon: 'FolderOpened',
      wordOrder: [],
      createdAt: isoDaysAgo(40),
      updatedAt: isoDaysAgo(6),
      lastVisitedAt: null,
      deletedAt: isoDaysAgo(2),
    },
  ]
}

interface V1LibraryDiskState {
  version: number
  words: V1Word[]
  notebooks: V1Notebook[]
}

function readLibraryDisk(): V1LibraryDiskState | null {
  try {
    const raw = localStorage.getItem(accountStorageKey(LIBRARY_STORAGE_KEY))
    if (!raw) return null
    const parsed = JSON.parse(raw) as V1LibraryDiskState
    if (!parsed || parsed.version !== LIBRARY_STORAGE_VERSION || !Array.isArray(parsed.words) || !Array.isArray(parsed.notebooks)) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function normalizeDefinitionPos(value: string | null): string | null {
  const normalized = value?.trim()
  return normalized && normalized !== '—' ? normalized : null
}

function seedWords(): V1Word[] {
  const words = V1_VOCABULARY_SEED.map((row, index) => {
    const definitions: V1Definition[] = row.definition
      ? [
          {
            id: `v1-def-${row.id}-1`,
            text: row.definition,
            partOfSpeech: normalizeDefinitionPos(row.partOfSpeech),
            source: '系统释义（模拟）',
            order: 0,
            deletedAt: null,
            isSystem: true,
            sourceSnapshot: index % 2 === 0
              ? '雅思阅读真题 · Passage 2 · P3 段落 4 · 句 2'
              : 'The Economist · 2026-11 · P7 段落 3 · 句 1',
            copiedFromId: null,
          },
        ]
      : []
    if (['ambiguous', 'mitigate', 'advocate', 'resilient'].includes(row.term)) {
      definitions.push({
        id: `v1-def-${row.id}-2`,
        text: row.term === 'ambiguous' ? '存在两种或更多解释的' : '补充释义（模拟）',
        partOfSpeech: null,
        source: '手动补充（模拟）',
        order: 1,
        deletedAt: null,
        isSystem: false,
        sourceSnapshot: '手动补充（模拟）',
        copiedFromId: null,
      })
    }
    const sources: V1WordSource[] = row.notebooks.length
      ? [
          {
            id: `v1-source-${row.id}`,
            title: index % 2 === 0 ? '雅思阅读真题 · Passage 2' : 'The Economist · 2026-11',
            location: `P${(index % 9) + 1} · 段落 ${(index % 4) + 1} · 句 ${(index % 3) + 1}`,
            excerpt: `A simulated context excerpt containing "${row.term}".`,
          },
        ]
      : []
    return {
      id: row.id,
      term: row.term,
      partOfSpeech: row.partOfSpeech,
      definitions,
      pronunciations: index < 12
        ? [
            {
              id: `v1-pron-${row.id}-1`,
              label: '模拟美式发音',
              source: '美式英语 · 正常速度 1.0x · 模拟语音资源（无真实音频）',
              deletedAt: null,
            },
          ]
        : [],
      notes: index === 3
        ? [
            {
              id: `v1-note-${row.id}-1`,
              category: '用法' as V1NoteCategory,
              content: '模拟笔记：注意该词在学术写作中的常见搭配。',
              deletedAt: null,
            },
          ]
        : [],
      phrases: row.definition && index < 8
        ? [
            {
              id: `v1-phrase-${row.id}-1`,
              phrase: `${row.term} in context`,
              meaning: '模拟搭配：在语境中使用',
              definitionId: definitions[0]?.id ?? null,
              deletedAt: null,
            },
          ]
        : [],
      examples: row.definition && index < 8
        ? [
            {
              id: `v1-example-${row.id}-1`,
              sentence: `This is a simulated example using "${row.term}".`,
              translation: '这是用于原型演示的模拟例句。',
              definitionId: definitions[0]?.id ?? null,
              deletedAt: null,
            },
          ]
        : [],
      sources,
      proficiency: row.proficiency,
      score: row.score,
      mastered: ['advocate', 'scrutinize', 'mitigate'].includes(row.term),
      notebookLinks: row.notebooks.map((notebook) => ({
        notebookId: notebook.id,
        addedAt: row.addedAt,
        removedAt: null,
      })),
      addedAt: row.addedAt,
      deletedAt: null,
    }
  })

  const trashed: V1Word[] = [
    {
      id: 'v1-trash-word-1',
      term: 'obsolete',
      partOfSpeech: 'adj.',
      definitions: [
        {
          id: 'v1-def-trash-1',
          text: '过时的；不再使用的',
          source: '模拟回收站数据',
          order: 0,
          deletedAt: null,
          isSystem: false,
          sourceSnapshot: '模拟回收站数据',
          copiedFromId: null,
        },
      ],
      phrases: [],
      examples: [],
      notes: [],
      pronunciations: [],
      sources: [],
      proficiency: 1,
      score: 24,
      mastered: false,
      notebookLinks: [],
      addedAt: isoDaysAgo(18),
      deletedAt: isoDaysAgo(3),
    },
    {
      id: 'v1-trash-word-2',
      term: 'redundant',
      partOfSpeech: 'adj.',
      definitions: [],
      phrases: [],
      examples: [],
      notes: [],
      pronunciations: [],
      sources: [],
      proficiency: 0,
      score: 12,
      mastered: false,
      notebookLinks: [],
      addedAt: isoDaysAgo(22),
      deletedAt: isoDaysAgo(1),
    },
  ]
  return [...words, ...trashed]
}

export const useV1LibraryStore = defineStore('v1-library', () => {
  const accountId = getActiveAccountId()
  const disk = import.meta.env.MODE === 'a514' ? null : readLibraryDisk()
  const seededAccount = import.meta.env.MODE !== 'a514' && accountIsSeeded()
  const words = ref<V1Word[]>(disk?.words ?? (seededAccount ? seedWords() : []))
  const notebooks = ref<V1Notebook[]>(disk?.notebooks ?? (seededAccount ? seedAllNotebooks() : []))
  const version = ref(0)

  let persistencePausedForTests = false

  function setPersistencePausedForTests(value: boolean): void {
    persistencePausedForTests = value
  }

  function persist(): void {
    if (persistencePausedForTests || !canWriteAccountScope(accountId)) return
    try {
      localStorage.setItem(
        accountStorageKey(LIBRARY_STORAGE_KEY, accountId),
        JSON.stringify({
          version: LIBRARY_STORAGE_VERSION,
          words: words.value,
          notebooks: notebooks.value,
        } satisfies V1LibraryDiskState),
      )
    } catch {
      // 浏览器存储不可用时保留内存状态，不伪造持久化成功。
    }
  }

  function bump(): void {
    version.value += 1
    persist()
  }

  function resetSeed(): void {
    words.value = seedWords()
    notebooks.value = seedAllNotebooks()
    bump()
  }

  function resetEmpty(): void {
    words.value = []
    notebooks.value = []
    bump()
  }

  const activeWords = computed(() => words.value.filter((word) => !word.deletedAt))
  const trashedWords = computed(() => words.value.filter((word) => Boolean(word.deletedAt)))
  const activeNotebooks = computed(() => notebooks.value.filter((notebook) => !notebook.deletedAt))
  const trashedNotebooks = computed(() => notebooks.value.filter((notebook) => Boolean(notebook.deletedAt)))

  function getWord(id: string): V1Word | undefined {
    return words.value.find((word) => word.id === id)
  }

  function getNotebook(id: string): V1Notebook | undefined {
    return notebooks.value.find((notebook) => notebook.id === id)
  }

  function activeDefinitions(word: V1Word): V1Definition[] {
    return word.definitions.filter((item) => !item.deletedAt).sort((a, b) => a.order - b.order)
  }

  function activePhrases(word: V1Word): V1Phrase[] {
    return word.phrases.filter((item) => !item.deletedAt)
  }

  function activeExamples(word: V1Word): V1Example[] {
    return word.examples.filter((item) => !item.deletedAt)
  }

  function activeNotes(word: V1Word): V1Note[] {
    return word.notes.filter((item) => !item.deletedAt)
  }

  function activePronunciations(word: V1Word): V1Pronunciation[] {
    return word.pronunciations.filter((item) => !item.deletedAt)
  }

  function activeNotebookRefs(word: V1Word): Array<{ id: string; name: string }> {
    return word.notebookLinks
      .filter((link) => !link.removedAt)
      .map((link) => notebooks.value.find((notebook) => notebook.id === link.notebookId && !notebook.deletedAt))
      .filter((notebook): notebook is V1Notebook => Boolean(notebook))
      .map((notebook) => ({ id: notebook.id, name: notebook.name }))
  }

  function effectivePartsOfSpeech(word: V1Word, definitions = activeDefinitions(word)): string[] {
    const values = new Set<string>()
    const add = (value: string | null | undefined) => {
      for (const part of (value ?? '').split('/')) {
        const normalized = normalizeDefinitionPos(part)
        if (normalized) values.add(normalized)
      }
    }
    for (const definition of definitions) add(definition.partOfSpeech)
    // Do not manufacture a per-definition attribution from historical word-level metadata.
    if (definitions.some((item) => item.partOfSpeech === undefined) || !word.definitions.length) add(word.partOfSpeech)
    return [...values]
  }

  function displayPartOfSpeech(word: V1Word): string {
    return effectivePartsOfSpeech(word).join(' / ') || '—'
  }

  function toRow(word: V1Word): V1VocabularyRow {
    const definitions = activeDefinitions(word)
    const partsOfSpeech = effectivePartsOfSpeech(word, definitions)
    return {
      id: word.id,
      term: word.term,
      partOfSpeech: partsOfSpeech.join(' / ') || '—',
      partsOfSpeech,
      definition: definitions.map((item) => item.text).join('；'),
      notebooks: activeNotebookRefs(word),
      addedAt: word.addedAt,
      proficiency: word.proficiency,
      score: word.score,
      sourceNote: word.sources[0]?.title ?? '模拟数据 · 手动添加',
    }
  }

  const vocabularyRows = computed(() => activeWords.value.map(toRow))

  function findActiveByTerm(term: string): V1Word | undefined {
    const key = normalizedTerm(term)
    return activeWords.value.find((word) => normalizedTerm(word.term) === key)
  }

  function findTrashedByTerm(term: string): V1Word | undefined {
    const key = normalizedTerm(term)
    return trashedWords.value.find((word) => normalizedTerm(word.term) === key)
  }

  function notebookWordCount(notebookId: string): number {
    return words.value.filter(
      (word) =>
        !word.deletedAt &&
        word.notebookLinks.some((link) => link.notebookId === notebookId && !link.removedAt),
    ).length
  }

  function notebookWords(notebookId: string): V1NotebookWord[] {
    const notebook = getNotebook(notebookId)
    if (!notebook || notebook.deletedAt) return []
    return notebook.wordOrder
      .map((wordId) => {
        const word = getWord(wordId)
        const link = word?.notebookLinks.find(
          (candidate) => candidate.notebookId === notebookId && !candidate.removedAt,
        )
        if (!word || word.deletedAt || !link) return null
        return { word, addedAt: link.addedAt }
      })
      .filter((item): item is V1NotebookWord => Boolean(item))
  }

  function addNotebookLink(word: V1Word, notebookId: string): void {
    const notebook = getNotebook(notebookId)
    if (!notebook || notebook.deletedAt) return
    word.notebookLinks.push({ notebookId, addedAt: nowIso(), removedAt: null })
    if (!notebook.wordOrder.includes(word.id)) notebook.wordOrder.push(word.id)
    notebook.updatedAt = nowIso()
  }

  function addWord(input: {
    term: string
    partOfSpeech: string
    definitions: string[]
    definitionPartsOfSpeech?: (string | null)[]
    notebookId?: string | null
    note?: string
  }): { result: 'created' | 'duplicate'; wordId: string } {
    const existing = findActiveByTerm(input.term)
    if (existing) return { result: 'duplicate', wordId: existing.id }
    const singleDefinition = input.definitions.filter((item) => item.trim()).length === 1
    const word: V1Word = {
      id: makeUniqueId('v1-word-local'),
      term: input.term.trim(),
      partOfSpeech: input.partOfSpeech.trim() || '—',
      definitions: input.definitions
        .map((text, index) => ({
          id: makeUniqueId('v1-def'),
          text: text.trim(),
          // Single explicit input is unambiguous; multi-definition legacy callers retain word-level metadata.
          ...(input.definitionPartsOfSpeech?.[index] !== undefined
            ? { partOfSpeech: normalizeDefinitionPos(input.definitionPartsOfSpeech[index]) }
            : singleDefinition ? { partOfSpeech: normalizeDefinitionPos(input.partOfSpeech) } : {}),
          source: '手动添加（模拟）',
          order: index,
          deletedAt: null,
          isSystem: false,
          sourceSnapshot: '手动添加（模拟）',
          copiedFromId: null,
        }))
        .filter((item) => Boolean(item.text)),
      phrases: [],
      examples: [],
      notes: input.note?.trim()
        ? [
            {
              id: makeUniqueId('v1-note'),
              category: '用法' as V1NoteCategory,
              content: input.note.trim(),
              deletedAt: null,
            },
          ]
        : [],
      pronunciations: [],
      sources: [],
      proficiency: 0,
      score: 0,
      mastered: false,
      notebookLinks: [],
      addedAt: nowIso(),
      deletedAt: null,
    }
    if (input.notebookId) addNotebookLink(word, input.notebookId)
    words.value = [word, ...words.value]
    if (input.notebookId) addWordToNotebook(word.id, input.notebookId)
    bump()
    return { result: 'created', wordId: word.id }
  }

  function mergeWord(wordId: string, input: { definitions: string[]; definitionPartsOfSpeech?: (string | null)[]; notebookIds?: string[]; note?: string }): void {
    const word = getWord(wordId)
    if (!word) return
    for (const [index, text] of input.definitions.entries()) {
      const value = text.trim()
      const inputPos = input.definitionPartsOfSpeech?.[index]
      const pos = inputPos === undefined ? undefined : normalizeDefinitionPos(inputPos)
      // Legacy callers keep text-only matching; explicit new POS is not discarded or assigned to old senses.
      if (!value || word.definitions.some((item) => !item.deletedAt && item.text === value && (pos === undefined || pos === null || item.partOfSpeech === pos))) continue
      word.definitions.push({
        id: makeUniqueId('v1-def'),
        text: value,
        partOfSpeech: pos,
        source: '合并补充（模拟）',
        order: word.definitions.length,
        deletedAt: null,
        isSystem: false,
        sourceSnapshot: '合并补充（模拟）',
        copiedFromId: null,
      })
    }
    for (const notebookId of input.notebookIds ?? []) addWordToNotebook(wordId, notebookId)
    if (input.note?.trim()) {
      word.notes.push({
        id: makeUniqueId('v1-note'),
        category: '用法',
        content: input.note.trim(),
        deletedAt: null,
      })
    }
    bump()
  }

  function softDeleteWord(wordId: string): void {
    const word = getWord(wordId)
    if (word && !word.deletedAt) {
      const at = nowIso()
      word.deletedAt = at
      emitWordSoftDeleted(word.id, at)
    }
    bump()
  }

  function restoreWord(wordId: string): { result: 'restored' | 'conflict'; conflictId?: string } {
    const word = getWord(wordId)
    if (!word) return { result: 'conflict' }
    const conflict = activeWords.value.find(
      (candidate) => candidate.id !== wordId && normalizedTerm(candidate.term) === normalizedTerm(word.term),
    )
    if (conflict) return { result: 'conflict', conflictId: conflict.id }
    const at = nowIso()
    word.deletedAt = null
    emitWordRestored(word.id, at)
    bump()
    return { result: 'restored' }
  }

  /** 撤销本次新建词专用：不触发用户“永久删除”语义/学习生命周期。 */
  function undoCreatedWord(wordId: string): boolean {
    const word = getWord(wordId)
    if (!word) return false
    for (const notebook of notebooks.value) notebook.wordOrder = notebook.wordOrder.filter((id) => id !== wordId)
    words.value = words.value.filter((item) => item.id !== wordId)
    bump()
    return true
  }

  function permanentDeleteWord(wordId: string): void {
    const word = getWord(wordId)
    if (!word) return
    for (const notebook of notebooks.value) notebook.wordOrder = notebook.wordOrder.filter((id) => id !== wordId)
    words.value = words.value.filter((item) => item.id !== wordId)
    emitWordPermanentlyDeleted(wordId, nowIso())
    bump()
  }

  function createNotebook(input: { name: string; description: string; color: string; icon: string }): V1Notebook {
    const notebook: V1Notebook = {
      id: makeUniqueId('v1-nb-local'),
      name: input.name.trim(),
      description: input.description.trim(),
      color: input.color,
      icon: input.icon,
      wordOrder: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
      lastVisitedAt: null,
      deletedAt: null,
    }
    notebooks.value = [notebook, ...notebooks.value]
    bump()
    return notebook
  }

  function visitNotebook(id: string): void {
    const notebook = getNotebook(id)
    if (!notebook || notebook.deletedAt) return
    notebook.lastVisitedAt = nowIso()
    bump()
  }

  function updateNotebook(id: string, input: Partial<Pick<V1Notebook, 'name' | 'description' | 'color' | 'icon'>>): void {
    const notebook = getNotebook(id)
    if (!notebook) return
    Object.assign(notebook, input, { updatedAt: nowIso() })
    bump()
  }

  function softDeleteNotebook(id: string): void {
    const notebook = getNotebook(id)
    if (notebook) notebook.deletedAt = nowIso()
    bump()
  }

  function restoreNotebook(id: string): void {
    const notebook = getNotebook(id)
    if (notebook) notebook.deletedAt = null
    bump()
  }

  function permanentDeleteNotebook(id: string): void {
    notebooks.value = notebooks.value.filter((notebook) => notebook.id !== id)
    for (const word of words.value) {
      word.notebookLinks = word.notebookLinks.filter((link) => link.notebookId !== id)
    }
    bump()
  }

  function addWordToNotebook(
    wordId: string,
    notebookId: string,
  ): { result: 'added' | 'duplicate' | 'invalid-word' | 'invalid-target' } {
    const word = getWord(wordId)
    const notebook = getNotebook(notebookId)
    if (!word || word.deletedAt) return { result: 'invalid-word' }
    if (!notebook || notebook.deletedAt) return { result: 'invalid-target' }
    if (word.notebookLinks.some((link) => link.notebookId === notebookId && !link.removedAt)) {
      return { result: 'duplicate' }
    }
    addNotebookLink(word, notebookId)
    bump()
    return { result: 'added' }
  }

  function removeWordFromNotebook(wordId: string, notebookId: string): void {
    const word = getWord(wordId)
    const notebook = getNotebook(notebookId)
    if (!word || !notebook) return
    const link = word.notebookLinks.find((item) => item.notebookId === notebookId && !item.removedAt)
    if (link) link.removedAt = nowIso()
    notebook.wordOrder = notebook.wordOrder.filter((id) => id !== wordId)
    notebook.updatedAt = nowIso()
    bump()
  }

  function moveNotebookWord(notebookId: string, wordId: string, direction: -1 | 1): void {
    const notebook = getNotebook(notebookId)
    if (!notebook) return
    const index = notebook.wordOrder.indexOf(wordId)
    const next = index + direction
    if (index < 0 || next < 0 || next >= notebook.wordOrder.length) return
    ;[notebook.wordOrder[index], notebook.wordOrder[next]] = [notebook.wordOrder[next], notebook.wordOrder[index]]
    bump()
  }

  function addSource(
    wordId: string,
    source: V1WordSource,
  ): { result: 'added' | 'duplicate' | 'missing' } {
    const word = getWord(wordId)
    if (!word || word.deletedAt) return { result: 'missing' }
    if (word.sources.some((item) => item.id === source.id)) return { result: 'duplicate' }
    word.sources.push({ ...source })
    bump()
    return { result: 'added' }
  }

  function markDocumentSources(documentId: string, deleted: boolean): void {
    for (const word of words.value) {
      for (const source of word.sources) {
        if (source.documentId === documentId) source.documentDeleted = deleted
      }
    }
    bump()
  }

  function updateSourceSnapshot(
    wordId: string,
    sourceId: string,
    input: { location: string; excerpt: string; occurrences: NonNullable<V1WordSource['occurrences']> },
  ): boolean {
    const word = getWord(wordId)
    const source = word?.sources.find((item) => item.id === sourceId)
    if (!source) return false
    source.location = input.location
    source.excerpt = input.excerpt
    source.occurrences = input.occurrences.map((item) => ({ ...item }))
    bump()
    return true
  }

  function removeSource(wordId: string, sourceId: string): boolean {
    const word = getWord(wordId)
    if (!word) return false
    const before = word.sources.length
    word.sources = word.sources.filter((source) => source.id !== sourceId)
    if (word.sources.length === before) return false
    bump()
    return true
  }

  function addDefinition(wordId: string, text: string, partOfSpeech: string | null = null): V1Definition | undefined {
    const word = getWord(wordId)
    if (!word || !text.trim()) return undefined
    const definition: V1Definition = {
      id: makeUniqueId('v1-def-local'),
      text: text.trim(),
      partOfSpeech: normalizeDefinitionPos(partOfSpeech),
      source: '手动添加（模拟）',
      order: word.definitions.length,
      deletedAt: null,
      isSystem: false,
      sourceSnapshot: '手动添加（模拟）',
      copiedFromId: null,
    }
    word.definitions.push(definition)
    bump()
    return definition
  }

  function copyDefinition(wordId: string, definitionId: string, text?: string, partOfSpeech?: string | null): V1Definition | undefined {
    const word = getWord(wordId)
    const sourceDefinition = word?.definitions.find(
      (item) => item.id === definitionId && !item.deletedAt,
    )
    if (!word || !sourceDefinition) return undefined
    const definition: V1Definition = {
      id: makeUniqueId('v1-def-copy'),
      text: text?.trim() || sourceDefinition.text,
      partOfSpeech: partOfSpeech === undefined ? sourceDefinition.partOfSpeech : normalizeDefinitionPos(partOfSpeech),
      source: '复制自系统释义（模拟）',
      order: word.definitions.length,
      deletedAt: null,
      isSystem: false,
      sourceSnapshot: sourceDefinition.sourceSnapshot,
      copiedFromId: sourceDefinition.id,
    }
    word.definitions.push(definition)
    bump()
    return definition
  }

  function updateDefinition(
    wordId: string,
    definitionId: string,
    text: string,
    partOfSpeech?: string | null,
  ): { result: 'updated' | 'protected' | 'missing' } {
    const definition = getWord(wordId)?.definitions.find((item) => item.id === definitionId)
    if (!definition) return { result: 'missing' }
    if (definition.isSystem) return { result: 'protected' }
    if (!text.trim()) return { result: 'missing' }
    definition.text = text.trim()
    if (partOfSpeech !== undefined) definition.partOfSpeech = normalizeDefinitionPos(partOfSpeech)
    definition.source = '手动编辑（模拟）'
    bump()
    return { result: 'updated' }
  }

  function reorderDefinition(wordId: string, definitionId: string, direction: -1 | 1): void {
    const word = getWord(wordId)
    if (!word) return
    const active = activeDefinitions(word)
    const index = active.findIndex((item) => item.id === definitionId)
    const next = index + direction
    if (index < 0 || next < 0 || next >= active.length) return
    const order = active[index].order
    active[index].order = active[next].order
    active[next].order = order
    bump()
  }

  function softDeleteDefinition(wordId: string, definitionId: string): void {
    const word = getWord(wordId)
    const definition = word?.definitions.find((item) => item.id === definitionId)
    if (!word || !definition) return
    definition.deletedAt = nowIso()
    for (const phrase of word.phrases) if (phrase.definitionId === definitionId) phrase.definitionId = null
    for (const example of word.examples) if (example.definitionId === definitionId) example.definitionId = null
    bump()
  }

  function restoreDefinition(wordId: string, definitionId: string): { result: V1RestoreChildResult } {
    return restoreChild(wordId, 'definition', definitionId)
  }

  function permanentDeleteDefinition(wordId: string, definitionId: string): void {
    const word = getWord(wordId)
    if (word) word.definitions = word.definitions.filter((item) => item.id !== definitionId)
    bump()
  }

  function addPhrase(wordId: string, phrase: string, meaning: string, definitionId: string | null): void {
    const word = getWord(wordId)
    if (!word || !phrase.trim()) return
    word.phrases.push({
      id: makeUniqueId('v1-phrase-local'),
      phrase: phrase.trim(),
      meaning: meaning.trim(),
      definitionId,
      deletedAt: null,
    })
    bump()
  }

  function addExample(wordId: string, sentence: string, translation: string, definitionId: string | null): void {
    const word = getWord(wordId)
    if (!word || !sentence.trim()) return
    word.examples.push({
      id: makeUniqueId('v1-example-local'),
      sentence: sentence.trim(),
      translation: translation.trim(),
      definitionId,
      deletedAt: null,
    })
    bump()
  }

  function updatePhrase(wordId: string, phraseId: string, phrase: string, meaning: string): void {
    const item = getWord(wordId)?.phrases.find((candidate) => candidate.id === phraseId)
    if (!item || !phrase.trim()) return
    item.phrase = phrase.trim()
    item.meaning = meaning.trim()
    bump()
  }

  function updateExample(wordId: string, exampleId: string, sentence: string, translation: string): void {
    const item = getWord(wordId)?.examples.find((candidate) => candidate.id === exampleId)
    if (!item || !sentence.trim()) return
    item.sentence = sentence.trim()
    item.translation = translation.trim()
    bump()
  }

  function softDeletePhrase(wordId: string, phraseId: string): void {
    const phrase = getWord(wordId)?.phrases.find((item) => item.id === phraseId)
    if (phrase) phrase.deletedAt = nowIso()
    bump()
  }

  function softDeleteExample(wordId: string, exampleId: string): void {
    const example = getWord(wordId)?.examples.find((item) => item.id === exampleId)
    if (example) example.deletedAt = nowIso()
    bump()
  }

  function addNote(wordId: string, category: V1NoteCategory, content: string): V1Note | undefined {
    const word = getWord(wordId)
    if (!word || !content.trim()) return undefined
    const note: V1Note = {
      id: makeUniqueId('v1-note-local'),
      category,
      content: content.trim(),
      deletedAt: null,
    }
    word.notes.push(note)
    bump()
    return note
  }

  function updateNoteItem(wordId: string, noteId: string, category: V1NoteCategory, content: string): void {
    const note = getWord(wordId)?.notes.find((item) => item.id === noteId)
    if (!note || !content.trim()) return
    note.category = category
    note.content = content.trim()
    bump()
  }

  function softDeleteNote(wordId: string, noteId: string): void {
    const note = getWord(wordId)?.notes.find((item) => item.id === noteId)
    if (note) note.deletedAt = nowIso()
    bump()
  }

  function addPronunciation(wordId: string, label: string): V1Pronunciation | undefined {
    const word = getWord(wordId)
    if (!word || !label.trim()) return undefined
    const pronunciation: V1Pronunciation = {
      id: makeUniqueId('v1-pron-local'),
      label: label.trim(),
      source: '美式英语 · 正常速度 1.0x · 模拟语音资源（无真实音频）',
      deletedAt: null,
    }
    word.pronunciations.push(pronunciation)
    bump()
    return pronunciation
  }

  function softDeletePronunciation(wordId: string, pronunciationId: string): void {
    const item = getWord(wordId)?.pronunciations.find((candidate) => candidate.id === pronunciationId)
    if (item) item.deletedAt = nowIso()
    bump()
  }

  function restoreChild(
    wordId: string,
    kind: V1ChildItem['kind'],
    childId: string,
  ): { result: V1RestoreChildResult } {
    const word = getWord(wordId)
    if (!word) return { result: 'parent-missing' }
    if (word.deletedAt) return { result: 'parent-deleted' }
    let child: { deletedAt: string | null } | undefined
    if (kind === 'definition') child = word.definitions.find((item) => item.id === childId)
    else if (kind === 'phrase') child = word.phrases.find((item) => item.id === childId)
    else if (kind === 'example') child = word.examples.find((item) => item.id === childId)
    else if (kind === 'note') child = word.notes.find((item) => item.id === childId)
    else child = word.pronunciations.find((item) => item.id === childId)
    if (!child) return { result: 'child-missing' }
    if (!child.deletedAt) return { result: 'child-active' }
    child.deletedAt = null
    bump()
    return { result: 'restored' }
  }

  function permanentDeleteChild(wordId: string, kind: V1ChildItem['kind'], childId: string): void {
    const word = getWord(wordId)
    if (!word) return
    if (kind === 'definition') word.definitions = word.definitions.filter((item) => item.id !== childId)
    if (kind === 'phrase') word.phrases = word.phrases.filter((item) => item.id !== childId)
    if (kind === 'example') word.examples = word.examples.filter((item) => item.id !== childId)
    if (kind === 'note') word.notes = word.notes.filter((item) => item.id !== childId)
    if (kind === 'pronunciation') word.pronunciations = word.pronunciations.filter((item) => item.id !== childId)
    bump()
  }

  function applyLearningScore(wordId: string, score: number, mastered: boolean): void {
    const word = getWord(wordId)
    if (!word) return
    const bounded = Math.max(0, Math.min(100, Math.round(score)))
    word.score = bounded
    word.proficiency = scoreToProficiency(bounded)
    word.mastered = mastered
    bump()
  }

  function childTrash(wordId: string): V1ChildItem[] {
    const word = getWord(wordId)
    if (!word) return []
    return [
      ...word.definitions.filter((item) => item.deletedAt).map((item) => ({
        id: item.id,
        kind: 'definition' as const,
        label: item.text,
        detail: item.isSystem ? '系统释义原文' : item.source,
        deletedAt: item.deletedAt,
        parentId: word.id,
      })),
      ...word.phrases.filter((item) => item.deletedAt).map((item) => ({
        id: item.id,
        kind: 'phrase' as const,
        label: item.phrase,
        detail: item.meaning,
        deletedAt: item.deletedAt,
        parentId: word.id,
      })),
      ...word.examples.filter((item) => item.deletedAt).map((item) => ({
        id: item.id,
        kind: 'example' as const,
        label: item.sentence,
        detail: item.translation,
        deletedAt: item.deletedAt,
        parentId: word.id,
      })),
      ...word.notes.filter((item) => item.deletedAt).map((item) => ({
        id: item.id,
        kind: 'note' as const,
        label: `[${item.category}] ${item.content}`,
        detail: '模拟笔记',
        deletedAt: item.deletedAt,
        parentId: word.id,
      })),
      ...word.pronunciations.filter((item) => item.deletedAt).map((item) => ({
        id: item.id,
        kind: 'pronunciation' as const,
        label: item.label,
        detail: item.source,
        deletedAt: item.deletedAt,
        parentId: word.id,
      })),
    ]
  }

  return {
    words,
    notebooks,
    version,
    activeWords,
    trashedWords,
    activeNotebooks,
    trashedNotebooks,
    vocabularyRows,
    getWord,
    getNotebook,
    activeDefinitions,
    effectivePartsOfSpeech,
    displayPartOfSpeech,
    activePhrases,
    activeExamples,
    activeNotes,
    activePronunciations,
    activeNotebookRefs,
    toRow,
    findActiveByTerm,
    findTrashedByTerm,
    notebookWordCount,
    notebookWords,
    addWord,
    addSource,
    markDocumentSources,
    updateSourceSnapshot,
    removeSource,
    mergeWord,
    softDeleteWord,
    restoreWord,
    undoCreatedWord,
    permanentDeleteWord,
    createNotebook,
    updateNotebook,
    visitNotebook,
    softDeleteNotebook,
    restoreNotebook,
    permanentDeleteNotebook,
    addWordToNotebook,
    removeWordFromNotebook,
    moveNotebookWord,
    addDefinition,
    copyDefinition,
    updateDefinition,
    reorderDefinition,
    softDeleteDefinition,
    restoreDefinition,
    permanentDeleteDefinition,
    addPhrase,
    updatePhrase,
    addExample,
    updateExample,
    softDeletePhrase,
    softDeleteExample,
    addNote,
    updateNoteItem,
    softDeleteNote,
    addPronunciation,
    softDeletePronunciation,
    restoreChild,
    permanentDeleteChild,
    childTrash,
    applyLearningScore,
    resetSeed,
    resetEmpty,
    setPersistencePausedForTests,
  }
})
