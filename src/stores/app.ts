/**
 * 应用状态（Pinia）—— 纯前端原型
 * -------------------------------------------------------------
 * 所有业务规则都在此实现，数据只存在浏览器内存 + localStorage。
 * 无后端、无数据库、无文件真实解析、无 AI 服务调用。
 */
import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type {
  AppSettings,
  DocFile,
  DocFileType,
  ExtractionCandidate,
  LearningRecord,
  MasteryLevel,
  Notebook,
  Phrase,
  TrashEntry,
  VocabWord,
} from '@/types'
import { buildDemoState, DEMO_DATA_NOTICE, type DemoState } from '@/data/mock'
import { dayKey, downloadJson, isoDaysAgo, lastNDayKeys, percent, uid } from '@/utils'
import {
  applyReviewProgress,
  initialProgress,
  masteryFromScore,
  normalizeProgress,
  progressOf,
  scoreFromMastery,
} from '@/utils/progress'

export { DEMO_DATA_NOTICE }

const STORAGE_KEY = 'vm-prototype-state-v1'
const STORAGE_VERSION = 1
const NOTEBOOK_COLORS: Notebook['color'][] = ['indigo', 'violet', 'emerald', 'amber', 'rose', 'sky']
const NOTEBOOK_ICONS = ['📗', '📘', '📝', '💼', '💬', '🔥', '📦', '🎯']

function normalizeWordProgress(word: VocabWord): VocabWord {
  const progress = normalizeProgress(word)
  return {
    ...word,
    progress,
    // mastery 是旧页面的兼容字段，score 才是唯一真相
    mastery: masteryFromScore(progress.score),
  }
}

function normalizeDemoState(state: DemoState): DemoState {
  return {
    ...state,
    words: state.words.map(normalizeWordProgress),
  }
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { version?: number; data?: Partial<DemoState> }
      if (parsed.version === STORAGE_VERSION && parsed.data) {
        const fresh = buildDemoState()
        return normalizeDemoState({
          ...fresh,
          ...parsed.data,
          words: parsed.data.words ?? fresh.words,
          notebooks: parsed.data.notebooks ?? fresh.notebooks,
          documents: parsed.data.documents ?? fresh.documents,
          candidates: parsed.data.candidates ?? fresh.candidates,
          records: parsed.data.records ?? fresh.records,
          trash: parsed.data.trash ?? fresh.trash,
          settings: { ...fresh.settings, ...(parsed.data.settings ?? {}) },
        })
      }
    }
  } catch {
    /* 本地数据损坏时直接回退到演示数据 */
  }
  return normalizeDemoState(buildDemoState())
}

export interface NewWordInput {
  word: string
  phonetic?: string
  phoneticUk?: string
  partOfSpeech?: string
  definition?: string
  definitionEn?: string
  tags?: string[]
  note?: string
  source?: VocabWord['source']
  sourceDocumentId?: string
}

export interface CreateNotebookInput {
  name: string
  description?: string
  icon?: string
  color?: Notebook['color']
  wordIds?: string[]
}

export interface UploadSimulationResult {
  document: DocFile
  candidateCount: number
  duplicateCount: number
}

/** 演示用「新文档词池」：模拟文档解析出的候选词 */
const UPLOAD_WORD_POOL: Array<{
  word: string
  phonetic: string
  pos: string
  zh: string
  en: string
  context: string
}> = [
  { word: 'incremental', phonetic: '/ˌɪŋkrəˈmentl/', pos: 'adj.', zh: '逐渐增加的；增量的', en: 'increasing gradually in small amounts', context: 'The team made incremental improvements to the product each sprint.' },
  { word: 'conducive', phonetic: '/kənˈduːsɪv/', pos: 'adj.', zh: '有助于……的', en: 'making a certain situation or outcome likely', context: 'A quiet environment is conducive to deep work.' },
  { word: 'detrimental', phonetic: '/ˌdetrɪˈmentl/', pos: 'adj.', zh: '有害的；不利的', en: 'causing harm or damage', context: 'Excessive screen time is detrimental to children’s sleep.' },
  { word: 'discern', phonetic: '/dɪˈsɜːrn/', pos: 'v.', zh: '辨别；分辨', en: 'to recognize or understand something not obvious', context: 'It is hard to discern a clear trend in the data.' },
  { word: 'equivalent', phonetic: '/ɪˈkwɪvələnt/', pos: 'adj. / n.', zh: '等同的；等价物', en: 'equal in value, amount, or meaning', context: 'The two roles are roughly equivalent in responsibility.' },
  { word: 'fluctuate', phonetic: '/ˈflʌktʃueɪt/', pos: 'v.', zh: '波动；起伏', en: 'to rise and fall irregularly', context: 'Prices fluctuate widely during the holiday season.' },
  { word: 'incorporate', phonetic: '/ɪnˈkɔːrpəreɪt/', pos: 'v.', zh: '包含；纳入', en: 'to include something as part of a whole', context: 'We should incorporate user feedback into the next release.' },
  { word: 'intricate', phonetic: '/ˈɪntrɪkət/', pos: 'adj.', zh: '复杂精细的', en: 'very complicated or detailed', context: 'The report describes an intricate network of suppliers.' },
  { word: 'marginal', phonetic: '/ˈmɑːrdʒɪnl/', pos: 'adj.', zh: '边际的；微小的', en: 'small in importance or amount', context: 'The change had only a marginal effect on revenue.' },
  { word: 'notion', phonetic: '/ˈnoʊʃn/', pos: 'n.', zh: '概念；想法', en: 'a belief or idea about something', context: 'The notion that talent alone leads to success is misleading.' },
  { word: 'offset', phonetic: '/ˈɔːfset/', pos: 'v.', zh: '抵消；弥补', en: 'to balance one influence against another', context: 'Higher sales offset the increase in production costs.' },
  { word: 'preliminary', phonetic: '/prɪˈlɪmɪneri/', pos: 'adj.', zh: '初步的；预备的', en: 'coming before a more important action', context: 'Preliminary results suggest the treatment is effective.' },
  { word: 'radical', phonetic: '/ˈrædɪkl/', pos: 'adj.', zh: '根本的；激进的', en: 'fundamental or far-reaching', context: 'The company adopted a radical new pricing strategy.' },
  { word: 'retain', phonetic: '/rɪˈteɪn/', pos: 'v.', zh: '保留；留住', en: 'to keep something or continue to have it', context: 'The app helps learners retain new vocabulary longer.' },
  { word: 'streamline', phonetic: '/ˈstriːmlaɪn/', pos: 'v.', zh: '精简；提高效率', en: 'to make a process simpler and more efficient', context: 'The new workflow streamlines the review process.' },
  { word: 'viable', phonetic: '/ˈvaɪəbl/', pos: 'adj.', zh: '可行的；能存活的', en: 'capable of working successfully', context: 'The plan is viable only if we secure additional funding.' },
]

export const useAppStore = defineStore('app', () => {
  const state = ref<DemoState>(loadState())

  // ------------------------------------------------------------
  // 持久化：仅写入浏览器 localStorage（演示用）
  // ------------------------------------------------------------
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, data: state.value }))
    } catch {
      /* 忽略存储配额等异常，原型不因此中断 */
    }
  }
  watch(
    state,
    () => {
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(persist, 220)
    },
    { deep: true },
  )

  // ------------------------------------------------------------
  // 基础 getters
  // ------------------------------------------------------------
  const words = computed(() => state.value.words)
  const notebooks = computed(() => state.value.notebooks)
  const documents = computed(() => state.value.documents)
  const candidates = computed(() => state.value.candidates)
  const records = computed(() => state.value.records)
  const trash = computed(() => state.value.trash)
  const settings = computed(() => state.value.settings)

  const wordMap = computed(() => new Map(words.value.map((w) => [w.id, w])))
  const notebookMap = computed(() => new Map(notebooks.value.map((n) => [n.id, n])))

  function getWord(id: string): VocabWord | undefined {
    return wordMap.value.get(id)
  }
  function getNotebook(id: string): Notebook | undefined {
    return notebookMap.value.get(id)
  }
  function getDocument(id: string): DocFile | undefined {
    return documents.value.find((d) => d.id === id)
  }
  function candidatesOf(documentId: string): ExtractionCandidate[] {
    return candidates.value.filter((c) => c.documentId === documentId)
  }
  function notebooksForWord(wordId: string): Notebook[] {
    return notebooks.value.filter((n) => n.wordIds.includes(wordId))
  }
  function wordsOfNotebook(notebookId: string): VocabWord[] {
    const notebook = getNotebook(notebookId)
    if (!notebook) return []
    return notebook.wordIds.map((id) => getWord(id)).filter((w): w is VocabWord => Boolean(w))
  }
  function learningRecordsOfWord(wordId: string): LearningRecord[] {
    return records.value.filter((r) => r.wordId === wordId).sort((a, b) => (a.studiedAt < b.studiedAt ? 1 : -1))
  }

  const totalWords = computed(() => words.value.length)
  const totalNotebooks = computed(() => notebooks.value.length)
  const totalDocuments = computed(() => documents.value.length)

  const pendingReviewDocuments = computed(() =>
    documents.value.filter((d) => d.status === 'pending' && d.candidateCount > 0),
  )
  const pendingCandidateCount = computed(() => candidates.value.filter((c) => c.status === 'pending' && !c.isDuplicate).length)

  const todayKey = computed(() => dayKey(new Date()))
  const todayRecords = computed(() => records.value.filter((r) => dayKey(r.studiedAt) === todayKey.value))
  const todayStudyCount = computed(() => todayRecords.value.length)
  const todayGoalPercent = computed(() => percent(todayStudyCount.value, settings.value.dailyGoal))
  const totalStudyCount = computed(() => records.value.length)
  const knownCount = computed(() => records.value.filter((r) => r.result === 'known').length)
  const accuracy = computed(() => percent(knownCount.value, totalStudyCount.value))

  const masteryCounts = computed<Record<MasteryLevel, number>>(() => {
    const counts: Record<MasteryLevel, number> = { new: 0, learning: 0, mastered: 0 }
    words.value.forEach((w) => {
      counts[w.mastery] += 1
    })
    return counts
  })
  const masteredRate = computed(() => percent(masteryCounts.value.mastered, totalWords.value || 1))

  const sourceCounts = computed(() => {
    const counts = { document: 0, manual: 0, import: 0 }
    words.value.forEach((w) => {
      counts[w.source] += 1
    })
    return counts
  })

  const starredWords = computed(() => words.value.filter((w) => w.starred))

  const recentWords = computed(() =>
    [...words.value].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 6),
  )

  const newWordsThisWeek = computed(() => {
    const threshold = Date.now() - 7 * 24 * 3600 * 1000
    return words.value.filter((w) => new Date(w.createdAt).getTime() >= threshold).length
  })

  const dailyActivity = computed(() => {
    const keys = lastNDayKeys(14)
    return keys.map((key) => {
      const dayRecords = records.value.filter((r) => dayKey(r.studiedAt) === key)
      const known = dayRecords.filter((r) => r.result === 'known').length
      return {
        key,
        label: key.slice(5).replace('-', '/'),
        total: dayRecords.length,
        known,
        unknown: dayRecords.length - known,
      }
    })
  })

  const streakDays = computed(() => {
    const studied = new Set(records.value.map((r) => dayKey(r.studiedAt)))
    const cursor = new Date()
    if (!studied.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
    let streak = 0
    while (studied.has(dayKey(cursor))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }
    return streak
  })

  function notebookProgress(notebookId: string): number {
    const list = wordsOfNotebook(notebookId)
    if (!list.length) return 0
    const total = list.reduce((sum, word) => sum + progressOf(word).score, 0)
    return Math.round(total / list.length)
  }

  function dueCount(notebookId?: string): number {
    const pool = notebookId ? wordsOfNotebook(notebookId) : words.value
    const now = Date.now()
    return pool.filter((w) => {
      const progress = progressOf(w)
      if (!progress.lastReviewAt || !progress.nextReviewAt) return false
      const nextAt = new Date(progress.nextReviewAt).getTime()
      return Number.isFinite(nextAt) && nextAt <= now
    }).length
  }

  // ------------------------------------------------------------
  // 词汇：新增 / 编辑 / 删除 / 收藏 / 词组 / 例句
  // ------------------------------------------------------------
  function addWord(input: NewWordInput): VocabWord | null {
    const name = input.word.trim()
    if (!name) return null
    const exists = words.value.some((w) => w.word.toLowerCase() === name.toLowerCase())
    if (exists) return null
    const now = new Date().toISOString()
    const word: VocabWord = {
      id: uid('w'),
      word: name,
      phonetic: input.phonetic?.trim() ?? '',
      phoneticUk: input.phoneticUk?.trim() || input.phonetic?.trim() || '',
      partOfSpeech: input.partOfSpeech?.trim() ?? '',
      definition: input.definition?.trim() ?? '',
      definitionEn: input.definitionEn?.trim() ?? '',
      phrases: [],
      examples: [],
      note: input.note?.trim() ?? '',
      tags: input.tags ?? [],
      mastery: 'new',
      progress: initialProgress(),
      starred: false,
      source: input.source ?? 'manual',
      sourceDocumentId: input.sourceDocumentId,
      createdAt: now,
      updatedAt: now,
    }
    state.value.words.unshift(word)
    return word
  }

  function wordExists(name: string, exceptId?: string): boolean {
    return words.value.some((w) => w.id !== exceptId && w.word.toLowerCase() === name.trim().toLowerCase())
  }

  function updateWord(id: string, patch: Partial<VocabWord>): VocabWord | null {
    const word = getWord(id)
    if (!word) return null
    const nextPatch: Partial<VocabWord> = { ...patch }
    // 详情面板仍可手动改三档 mastery；同步换算出新的 score
    if (patch.mastery && !patch.progress) {
      nextPatch.progress = {
        ...progressOf(word),
        score: scoreFromMastery(patch.mastery),
      }
    }
    Object.assign(word, nextPatch, { updatedAt: new Date().toISOString() })
    return word
  }

  function toggleStar(id: string): void {
    const word = getWord(id)
    if (word) {
      word.starred = !word.starred
      word.updatedAt = new Date().toISOString()
    }
  }

  function setMastery(id: string, mastery: MasteryLevel): void {
    updateWord(id, { mastery })
  }

  function addPhrase(wordId: string, phrase: string, meaning: string): Phrase | null {
    const word = getWord(wordId)
    if (!word) return null
    const item: Phrase = { id: uid('ph'), phrase: phrase.trim(), meaning: meaning.trim() }
    if (!item.phrase) return null
    word.phrases.push(item)
    word.updatedAt = new Date().toISOString()
    return item
  }

  function updatePhrase(wordId: string, phraseId: string, patch: Partial<Phrase>): void {
    const word = getWord(wordId)
    const phrase = word?.phrases.find((p) => p.id === phraseId)
    if (phrase) {
      Object.assign(phrase, patch)
      word!.updatedAt = new Date().toISOString()
    }
  }

  function removePhrase(wordId: string, phraseId: string): void {
    const word = getWord(wordId)
    if (!word) return
    word.phrases = word.phrases.filter((p) => p.id !== phraseId)
    word.updatedAt = new Date().toISOString()
  }

  function addExample(wordId: string, sentence: string, translation: string): void {
    const word = getWord(wordId)
    if (!word || !sentence.trim()) return
    word.examples.push({ id: uid('ex'), sentence: sentence.trim(), translation: translation.trim() })
    word.updatedAt = new Date().toISOString()
  }

  function removeExample(wordId: string, exampleId: string): void {
    const word = getWord(wordId)
    if (!word) return
    word.examples = word.examples.filter((e) => e.id !== exampleId)
    word.updatedAt = new Date().toISOString()
  }

  function deleteWord(id: string): boolean {
    const index = words.value.findIndex((w) => w.id === id)
    if (index < 0) return false
    const [word] = words.value.splice(index, 1)
    if (!word) return false
    const notebookIds = notebooks.value.filter((n) => n.wordIds.includes(id)).map((n) => n.id)
    notebooks.value.forEach((n) => {
      n.wordIds = n.wordIds.filter((wordId) => wordId !== id)
    })
    state.value.trash.unshift({
      id: uid('trash'),
      type: 'word',
      deletedAt: new Date().toISOString(),
      word,
      notebookIds,
    })
    return true
  }

  // ------------------------------------------------------------
  // 单词本：创建 / 重命名 / 删除 / 增删词汇
  // 规则：词汇始终保留在总词汇库；删除单词本不删除词汇
  // ------------------------------------------------------------
  function notebookNameTaken(name: string, exceptId?: string): boolean {
    return notebooks.value.some((n) => n.id !== exceptId && n.name.trim() === name.trim())
  }

  function createNotebook(input: CreateNotebookInput): Notebook | null {
    const name = input.name.trim()
    if (!name) return null
    const now = new Date().toISOString()
    const notebook: Notebook = {
      id: uid('nb'),
      name,
      description: input.description?.trim() ?? '',
      color: input.color ?? NOTEBOOK_COLORS[notebooks.value.length % NOTEBOOK_COLORS.length]!,
      icon: input.icon ?? NOTEBOOK_ICONS[notebooks.value.length % NOTEBOOK_ICONS.length]!,
      wordIds: [...(input.wordIds ?? [])],
      createdAt: now,
      updatedAt: now,
      lastStudiedAt: null,
    }
    state.value.notebooks.unshift(notebook)
    return notebook
  }

  function renameNotebook(id: string, name: string): boolean {
    const notebook = getNotebook(id)
    const trimmed = name.trim()
    if (!notebook || !trimmed) return false
    notebook.name = trimmed
    notebook.updatedAt = new Date().toISOString()
    return true
  }

  function updateNotebook(id: string, patch: Partial<Notebook>): void {
    const notebook = getNotebook(id)
    if (notebook) Object.assign(notebook, patch, { updatedAt: new Date().toISOString() })
  }

  function deleteNotebook(id: string): boolean {
    const index = notebooks.value.findIndex((n) => n.id === id)
    if (index < 0) return false
    const [notebook] = notebooks.value.splice(index, 1)
    if (!notebook) return false
    // 只删除单词本本身，词汇与其它单词本关系保持不变
    state.value.trash.unshift({
      id: uid('trash'),
      type: 'notebook',
      deletedAt: new Date().toISOString(),
      notebook,
    })
    return true
  }

  function addWordsToNotebook(notebookId: string, wordIds: string[]): number {
    const notebook = getNotebook(notebookId)
    if (!notebook) return 0
    let added = 0
    wordIds.forEach((id) => {
      if (getWord(id) && !notebook.wordIds.includes(id)) {
        notebook.wordIds.push(id)
        added += 1
      }
    })
    if (added) notebook.updatedAt = new Date().toISOString()
    return added
  }

  function removeWordsFromNotebook(notebookId: string, wordIds: string[]): number {
    const notebook = getNotebook(notebookId)
    if (!notebook) return 0
    const before = notebook.wordIds.length
    notebook.wordIds = notebook.wordIds.filter((id) => !wordIds.includes(id))
    const removed = before - notebook.wordIds.length
    if (removed) notebook.updatedAt = new Date().toISOString()
    return removed
  }

  // ------------------------------------------------------------
  // 文档中心 & 提取校对
  // ------------------------------------------------------------
  function simulateUpload(fileName: string, fileType: DocFileType, sizeKB = 128): UploadSimulationResult | null {
    const isSheet = fileType === 'xlsx' || fileType === 'csv'
    const unseen = UPLOAD_WORD_POOL.filter((p) => !wordExists(p.word))
    const picked = unseen.slice(0, 10)
    const existing = words.value.slice(0, isSheet ? 6 : 2)
    if (!picked.length) return null

    const documentId = uid('d')
    const now = new Date().toISOString()
    const parsedCandidates: ExtractionCandidate[] = picked.map((item, index) => ({
      id: uid('cand'),
      documentId,
      word: item.word,
      phonetic: item.phonetic,
      partOfSpeech: item.pos,
      definition: item.zh,
      definitionEn: item.en,
      context: item.context,
      page: 1 + Math.floor(index / 2),
      confidence: 0.72 + ((index * 3) % 24) / 100,
      isDuplicate: false,
      selected: index < 7,
      status: 'pending',
    }))

    const duplicateCandidates: ExtractionCandidate[] = existing.map((word, index) => ({
      id: uid('cand'),
      documentId,
      word: word.word,
      phonetic: word.phonetic,
      partOfSpeech: word.partOfSpeech,
      definition: word.definition,
      definitionEn: word.definitionEn,
      context: `（演示）文档中出现重复词条：${word.word}`,
      page: 1,
      confidence: 0.8,
      isDuplicate: true,
      duplicateOf: word.id,
      selected: false,
      status: 'pending',
      // 演示：表格类文件重复项按规则自动跳过
    }))

    const document: DocFile = {
      id: documentId,
      name: fileName,
      type: fileType,
      sizeKB,
      uploadedAt: now,
      status: 'pending',
      candidateCount: parsedCandidates.length + duplicateCandidates.length,
      acceptedCount: 0,
      duplicateSkipped: duplicateCandidates.length,
      pages: Math.max(2, Math.ceil(sizeKB / 240)),
    }
    state.value.documents.unshift(document)
    state.value.candidates.unshift(...parsedCandidates, ...duplicateCandidates)
    return {
      document,
      candidateCount: document.candidateCount,
      duplicateCount: document.duplicateSkipped,
    }
  }

  function deleteDocument(id: string): boolean {
    const index = documents.value.findIndex((d) => d.id === id)
    if (index < 0) return false
    const [document] = documents.value.splice(index, 1)
    if (!document) return false
    state.value.trash.unshift({
      id: uid('trash'),
      type: 'document',
      deletedAt: new Date().toISOString(),
      document,
    })
    return true
  }

  function toggleCandidate(id: string, selected?: boolean): void {
    const candidate = candidates.value.find((c) => c.id === id)
    if (!candidate || candidate.isDuplicate) return
    candidate.selected = selected ?? !candidate.selected
  }

  function selectAllCandidates(documentId: string, selected: boolean): number {
    let count = 0
    candidates.value.forEach((c) => {
      if (c.documentId === documentId && !c.isDuplicate && c.status === 'pending') {
        c.selected = selected
        if (selected) count += 1
      }
    })
    return count
  }

  function updateCandidate(id: string, patch: Partial<ExtractionCandidate>): void {
    const candidate = candidates.value.find((c) => c.id === id)
    if (candidate) Object.assign(candidate, patch)
  }

  function rejectCandidate(id: string): void {
    const candidate = candidates.value.find((c) => c.id === id)
    if (!candidate) return
    candidate.status = 'rejected'
    candidate.selected = false
    syncDocumentReviewState(candidate.documentId)
  }

  function syncDocumentReviewState(documentId: string): void {
    const document = getDocument(documentId)
    if (!document) return
    const list = candidatesOf(documentId)
    const accepted = list.filter((c) => c.status === 'accepted').length
    document.acceptedCount = accepted
    const unresolved = list.some((c) => c.status === 'pending' && !c.isDuplicate)
    // 重复项按规则自动跳过，不阻塞「已校对」状态
    const duplicates = list.filter((c) => c.isDuplicate).length
    document.duplicateSkipped = duplicates
    if (!unresolved && list.length > 0) {
      document.status = 'reviewed'
      list.forEach((c) => {
        if (c.isDuplicate) c.status = 'rejected'
      })
    }
  }

  function acceptSelectedCandidates(documentId: string): { added: number; skipped: number } {
    const list = candidatesOf(documentId).filter(
      (c) => c.selected && !c.isDuplicate && c.status === 'pending',
    )
    let added = 0
    let skipped = 0
    list.forEach((candidate) => {
      const word = addWord({
        word: candidate.word,
        phonetic: candidate.phonetic,
        partOfSpeech: candidate.partOfSpeech,
        definition: candidate.definition,
        definitionEn: candidate.definitionEn,
        source: 'document',
        sourceDocumentId: documentId,
      })
      if (word) {
        // 把原文语境保存为例句，便于后续校对
        word.examples.push({
          id: uid('ex'),
          sentence: candidate.context,
          translation: '',
          source: '文档提取',
        })
        candidate.status = 'accepted'
        candidate.selected = false
        added += 1
      } else {
        skipped += 1
        candidate.isDuplicate = true
        candidate.status = 'rejected'
      }
    })
    syncDocumentReviewState(documentId)
    return { added, skipped }
  }

  // ------------------------------------------------------------
  // 回收站：恢复 / 彻底删除
  // ------------------------------------------------------------
  function restoreTrashEntry(trashId: string): TrashEntry | null {
    const index = state.value.trash.findIndex((t) => t.id === trashId)
    if (index < 0) return null
    const [entry] = state.value.trash.splice(index, 1)
    if (!entry) return null
    if (entry.type === 'word') {
      if (!getWord(entry.word.id)) state.value.words.unshift(entry.word)
      entry.notebookIds.forEach((notebookId) => {
        const notebook = getNotebook(notebookId)
        if (notebook && !notebook.wordIds.includes(entry.word.id)) notebook.wordIds.push(entry.word.id)
      })
    } else if (entry.type === 'notebook') {
      if (!getNotebook(entry.notebook.id)) {
        state.value.notebooks.unshift({
          ...entry.notebook,
          updatedAt: new Date().toISOString(),
        })
      }
    } else if (entry.type === 'document') {
      if (!getDocument(entry.document.id)) {
        state.value.documents.unshift(entry.document)
      }
    }
    return entry
  }

  function purgeTrashEntry(trashId: string): void {
    state.value.trash = state.value.trash.filter((t) => t.id !== trashId)
  }

  function emptyTrash(): void {
    state.value.trash = []
  }

  // ------------------------------------------------------------
  // 学习反馈：更新 score / streak / failCount / 下次复习时间
  // ------------------------------------------------------------
  function recordFeedback(
    wordId: string,
    result: LearningRecord['result'],
    options: { notebookId?: string; durationSec?: number } = {},
  ): LearningRecord | null {
    const word = getWord(wordId)
    if (!word) return null
    const now = new Date()
    const record: LearningRecord = {
      id: uid('lr'),
      wordId,
      notebookId: options.notebookId,
      result,
      studiedAt: now.toISOString(),
      durationSec: options.durationSec ?? 6,
    }
    state.value.records.unshift(record)

    // score 是唯一真相；mastery 仅保留给旧页面兼容
    const nextProgress = applyReviewProgress(progressOf(word), result, now)
    word.progress = nextProgress
    word.mastery = masteryFromScore(nextProgress.score)
    word.updatedAt = now.toISOString()

    if (options.notebookId) {
      const notebook = getNotebook(options.notebookId)
      if (notebook) notebook.lastStudiedAt = record.studiedAt
    }
    return record
  }

  function resetLearningHistory(): void {
    state.value.records = []
    const now = new Date().toISOString()
    words.value.forEach((w) => {
      w.progress = initialProgress()
      w.mastery = 'new'
      w.updatedAt = now
    })
  }

  // ------------------------------------------------------------
  // 设置 / 演示数据管理
  // ------------------------------------------------------------
  function updateSettings(patch: Partial<AppSettings>): void {
    state.value.settings = { ...state.value.settings, ...patch }
  }

  function exportDemoData(): void {
    downloadJson(`vocabulary-matrix-demo-${dayKey(new Date())}.json`, {
      exportedAt: new Date().toISOString(),
      notice: DEMO_DATA_NOTICE,
      data: state.value,
    })
  }

  function resetDemoData(): void {
    state.value = buildDemoState()
    persist()
  }

  return {
    // state
    state,
    words,
    notebooks,
    documents,
    candidates,
    records,
    trash,
    settings,
    // lookups
    getWord,
    getNotebook,
    getDocument,
    candidatesOf,
    notebooksForWord,
    wordsOfNotebook,
    learningRecordsOfWord,
    notebookNameTaken,
    wordExists,
    // stats
    totalWords,
    totalNotebooks,
    totalDocuments,
    pendingReviewDocuments,
    pendingCandidateCount,
    todayStudyCount,
    todayGoalPercent,
    totalStudyCount,
    knownCount,
    accuracy,
    masteryCounts,
    masteredRate,
    sourceCounts,
    starredWords,
    recentWords,
    newWordsThisWeek,
    dailyActivity,
    streakDays,
    notebookProgress,
    dueCount,
    // words
    addWord,
    updateWord,
    toggleStar,
    setMastery,
    deleteWord,
    addPhrase,
    updatePhrase,
    removePhrase,
    addExample,
    removeExample,
    // notebooks
    createNotebook,
    renameNotebook,
    updateNotebook,
    deleteNotebook,
    addWordsToNotebook,
    removeWordsFromNotebook,
    // documents
    simulateUpload,
    deleteDocument,
    toggleCandidate,
    selectAllCandidates,
    updateCandidate,
    rejectCandidate,
    acceptSelectedCandidates,
    // trash
    restoreTrashEntry,
    purgeTrashEntry,
    emptyTrash,
    // learning
    recordFeedback,
    resetLearningHistory,
    // settings
    updateSettings,
    exportDemoData,
    resetDemoData,
  }
})

/** 辅助：演示时间戳（供页面展示相对时间使用） */
export const demoSeedIso = (daysAgo: number) => isoDaysAgo(daysAgo)
