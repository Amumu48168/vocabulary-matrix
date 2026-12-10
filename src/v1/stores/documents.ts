import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import type { V1Word, V1WordSource } from '@/v1/types'
import {
  V1_DEFAULT_EXTRACTION_CONFIG,
  V1_DOCUMENT_SEEDS,
  V1_DOC_FOLDERS,
  V1_LEXICON,
  V1_PHRASE_LEXICON,
  V1_RESERVED_FOLDER_NAMES,
  seedPages,
} from '@/v1/documents/fixtures'
import { extractCandidateHits, manualCandidateHit } from '@/v1/documents/extraction'
import { base64ToBuffer, decodeWithEncoding } from '@/v1/documents/encoding'
import type {
  V1CandidateOccurrence,
  V1CandidateStatus,
  V1Document,
  V1DocumentCandidate,
  V1DocumentFilters,
  V1DocumentFolder,
  V1DocumentOperationResult,
  V1DocumentPage,
  V1DocumentReviewStatus,
  V1DocumentTask,
  V1DocumentUndoRecord,
  V1ExtractionConfig,
  V1ImportInput,
  V1ImportPlanItem,
  V1ImportResolvedItem,
  V1ImportResult,
} from '@/v1/documents/types'

const STORAGE_KEY = 'vm-v1-documents-v1'
const STORAGE_VERSION = 1
const DEVICE_PREFS_KEY = 'vm-v1-reader-device-v1'
const QUOTA_BYTES = 1024 * 1024 * 1024
const MAX_BATCH_FILES = 10
const PDF_MAX_BYTES = 50 * 1024 * 1024
const TXT_MAX_BYTES = 5 * 1024 * 1024
const PASTE_MAX_CHARS = 100_000
const UNDO_WINDOW_MS = 10_000
const TASK_HISTORY_MS = 30 * 24 * 60 * 60 * 1000
const NOW = new Date('2026-12-10T10:00:00+08:00')
const DAY_MS = 24 * 60 * 60 * 1000

export interface V1ReadingPreferences {
  fontSize: number
  lineHeight: number
  width: number
  extraction: V1ExtractionConfig
}

export interface V1ReaderDevicePreferences {
  candidatePanelOpen: boolean
  candidatePanelWidth: number
  highlightEnabled: boolean
}

interface V1ReadingProfile {
  fontSize: number
  lineHeight: number
  width: number
}

interface DocumentDiskState {
  version: number
  folders: V1DocumentFolder[]
  documents: V1Document[]
  candidates: V1DocumentCandidate[]
  tasks: V1DocumentTask[]
  undoRecords: V1DocumentUndoRecord[]
  quotaBytes: number
  reading: V1ReadingPreferences
  readingProfiles: Record<'pdf' | 'text', V1ReadingProfile>
  device: V1ReaderDevicePreferences
}

function defaultReadingProfiles(): Record<'pdf' | 'text', V1ReadingProfile> {
  return {
    pdf: { fontSize: 17, lineHeight: 1.75, width: 680 },
    text: { fontSize: 18, lineHeight: 1.85, width: 720 },
  }
}

function nowIso(): string {
  return new Date().toISOString()
}

function simpleHash(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function contentIdentity(input: V1ImportInput | { name: string; originalName: string; sizeBytes: number; text?: string | null }): string {
  const name = 'originalName' in input ? input.originalName : input.name
  return simpleHash(`${name.toLowerCase()}|${input.sizeBytes}|${input.text ?? ''}`)
}

function isoDaysAgo(days: number): string {
  return new Date(NOW.getTime() - days * DAY_MS).toISOString()
}

function taskId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function id(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

const IMPORTED_PDF_PAGES = [
  'A resilient team can adapt when incentives change. The manager should allocate time, establish explicit criteria, and verify the evidence before making a decision at scale. A coherent framework helps teams interpret conflicting signals and avoid an arbitrary solution.',
  'When outcomes fluctuate, leaders must scrutinize the process and mitigate avoidable risk. Collaboration can generate a sustainable improvement, but only if accountability remains transparent. The preliminary results indicate that a robust approach is beneficial.',
  'A long term strategy should integrate feedback, reinforce beneficial habits, and pursue innovation without undermining trust. Researchers should evaluate each hypothesis and demonstrate that the conclusion is not ambiguous.',
]

function importedPages(input: V1ImportInput): V1DocumentPage[] {
  const scenario = input.contentScenario ?? 'normal'
  if (input.kind === 'pdf') {
    const count = scenario === 'scanned' ? 2 : scenario === 'partial' ? 2 : 3
    return Array.from({ length: count }, (_, index) => {
      const scanned = scenario === 'scanned' || (scenario === 'partial' && index === count - 1)
      return {
        index,
        label: `P${index + 1}`,
        text: scanned ? null : IMPORTED_PDF_PAGES[index % IMPORTED_PDF_PAGES.length],
        parseStatus: scanned ? 'failed' : 'success',
        failureReason: scanned ? '扫描页无文本层（模拟）' : undefined,
        simulated: true,
      }
    })
  }
  const text = input.text?.trim() ?? ''
  if (!text) return []
  return [
    {
      index: 0,
      label: '全文',
      text,
      parseStatus: 'success',
      simulated: false,
    },
  ]
}

function defaultReading(): V1ReadingPreferences {
  return {
    fontSize: 17,
    lineHeight: 1.75,
    width: 680,
    extraction: { ...V1_DEFAULT_EXTRACTION_CONFIG },
  }
}

function defaultDevice(): V1ReaderDevicePreferences {
  return { candidatePanelOpen: true, candidatePanelWidth: 380, highlightEnabled: true }
}

function readDevicePreferences(): V1ReaderDevicePreferences {
  try {
    const raw = localStorage.getItem(DEVICE_PREFS_KEY)
    if (!raw) return defaultDevice()
    const parsed = JSON.parse(raw) as Partial<V1ReaderDevicePreferences>
    return { ...defaultDevice(), ...parsed }
  } catch {
    return defaultDevice()
  }
}

function readDisk(): DocumentDiskState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DocumentDiskState
    if (!parsed || parsed.version !== STORAGE_VERSION) return null
    return parsed
  } catch {
    return null
  }
}

function cloneReading(value: V1ReadingPreferences): V1ReadingPreferences {
  return { ...value, extraction: { ...value.extraction } }
}

export const useV1DocumentStore = defineStore('v1-documents', () => {
  const library = useV1LibraryStore()
  const learning = useV1LearningStore()
  const disk = readDisk()
  const folders = ref<V1DocumentFolder[]>(disk?.folders ?? [])
  const documents = ref<V1Document[]>(disk?.documents ?? [])
  const candidates = ref<V1DocumentCandidate[]>(disk?.candidates ?? [])
  const tasks = ref<V1DocumentTask[]>(disk?.tasks ?? [])
  const undoRecords = ref<V1DocumentUndoRecord[]>(disk?.undoRecords ?? [])
  const quotaBytes = ref(disk?.quotaBytes ?? QUOTA_BYTES)
  const reading = ref<V1ReadingPreferences>(disk?.reading ? cloneReading(disk.reading) : defaultReading())
  const readingProfiles = ref<Record<'pdf' | 'text', V1ReadingProfile>>(
    disk?.readingProfiles ?? defaultReadingProfiles(),
  )
  const device = ref<V1ReaderDevicePreferences>(disk?.device ?? readDevicePreferences())
  const clockOverrideMs = ref<number | null>(null)
  const storageError = ref(false)
  const autoAdvance = ref(true)
  let seeded = false

  function nowMs(): number {
    return clockOverrideMs.value ?? Date.now()
  }

  function now(): string {
    return new Date(nowMs()).toISOString()
  }

  function persist(): boolean {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: STORAGE_VERSION,
          folders: folders.value,
          documents: documents.value,
          candidates: candidates.value,
          tasks: tasks.value,
          undoRecords: undoRecords.value,
          quotaBytes: quotaBytes.value,
          reading: reading.value,
          readingProfiles: readingProfiles.value,
          device: device.value,
        } satisfies DocumentDiskState),
      )
      storageError.value = false
      return true
    } catch {
      storageError.value = true
      return false
    }
  }

  function persistDevice(): void {
    try {
      localStorage.setItem(DEVICE_PREFS_KEY, JSON.stringify(device.value))
    } catch {
      // 设备级偏好不可用时仅当前会话有效。
    }
  }

  function setTestClock(iso: string | null): void {
    clockOverrideMs.value = iso ? new Date(iso).getTime() : null
  }

  function setAutoAdvance(value: boolean): void {
    autoAdvance.value = value
  }

  function resetSeed(): void {
    seeded = false
    folders.value = []
    documents.value = []
    candidates.value = []
    tasks.value = []
    undoRecords.value = []
    quotaBytes.value = QUOTA_BYTES
    reading.value = defaultReading()
    readingProfiles.value = defaultReadingProfiles()
    device.value = defaultDevice()
    seedAll()
    persist()
  }

  function seedAll(): void {
    if (seeded) return
    seeded = true
    if (folders.value.length || documents.value.length) return
    folders.value = V1_DOC_FOLDERS.map((folder, index) => ({
      id: folder.id,
      name: folder.name,
      createdAt: isoDaysAgo(30 + index),
      updatedAt: isoDaysAgo(index),
      deletedAt: null,
    }))
    const created: V1Document[] = []
    const allCandidates: V1DocumentCandidate[] = []
    for (const seed of V1_DOCUMENT_SEEDS) {
      const pages = seedPages(seed)
      const deletedAt = seed.id === 'v1-doc-trash' ? isoDaysAgo(2) : null
      const doc: V1Document = {
        id: seed.id,
        displayName: seed.displayName,
        originalName: seed.originalName,
        kind: seed.kind,
        sizeBytes: seed.sizeBytes,
        folderId: deletedAt ? null : seed.folderId,
        folderNameSnapshot: seed.folderId
          ? V1_DOC_FOLDERS.find((folder) => folder.id === seed.folderId)?.name ?? null
          : null,
        favorite: deletedAt ? false : seed.favorite,
        contentIdentity: contentIdentity({
          name: seed.originalName,
          originalName: seed.originalName,
          sizeBytes: seed.sizeBytes,
          text: pages.map((page) => page.text ?? '').join('\n'),
        }),
        sourceText: seed.kind === 'pdf' ? null : pages.map((page) => page.text ?? '').join('\n\n'),
        originalStored: seed.kind !== 'pdf',
        pages,
        outline: seed.pages
          .filter((page) => Boolean(page.outline))
          .map((page, index) => ({ title: page.outline as string, pageIndex: index })),
        parseStatus: seed.scenario === 'partial' ? 'partial' : 'success',
        parseFailedPages: pages.filter((page) => page.parseStatus === 'failed').map((page) => page.index),
        parseFailureReason: seed.scenario === 'partial' ? '部分扫描页无文本层（模拟）' : null,
        extractStatus: 'success',
        extractFailureReason: null,
        reviewStatus: 'not-started',
        candidateIds: [],
        extractionConfigSnapshot: { ...V1_DEFAULT_EXTRACTION_CONFIG },
        importedAt: isoDaysAgo(seed.importedDaysAgo),
        lastReadAt: seed.lastReadDaysAgo === null ? null : isoDaysAgo(seed.lastReadDaysAgo),
        readingPosition: { pageIndex: 0, textOffset: 0, scrollTop: 0 },
        bookmarks: [],
        note: seed.note ?? '',
        noteStatus: 'idle',
        noteSavedAt: seed.note ? isoDaysAgo(seed.importedDaysAgo) : null,
        textEncoding: seed.kind === 'txt' ? 'UTF-8' : null,
        encodingNote: seed.kind === 'txt' ? '合成 UTF-8 文本夹具' : null,
        encodingSimulated: false,
        sourceBytesBase64: null,
        parseSimulatedFailure: false,
        extractSimulatedFailure: false,
        deletedAt,
        deletedFromFolderId: deletedAt ? seed.folderId : null,
        contentScenario: seed.scenario,
      }
      if (seed.id === 'v1-doc-economist') {
        doc.readingPosition = { pageIndex: 0, textOffset: 148, scrollTop: 420 }
        doc.bookmarks = [
          {
            id: 'v1-bookmark-economist-1',
            pageIndex: 1,
            textOffset: 20,
            name: 'P2 · Preliminary findings indicate…',
            createdAt: isoDaysAgo(1),
          },
        ]
      }
      const hits = deletedAt || seed.scenario === 'scanned'
        ? []
        : extractCandidateHits(pages, doc.extractionConfigSnapshot)
      for (const hit of hits) {
        const candidateUID = `v1-cand-${seed.id}-${simpleHash(`${hit.lemma}|${hit.term}`)}`
        const candidate: V1DocumentCandidate = {
          id: candidateUID,
          documentId: seed.id,
          term: hit.term,
          lemma: hit.lemma,
          partOfSpeech: hit.partOfSpeech,
          definition: hit.definition,
          definitionSource: hit.definitionSource,
          lookupState: hit.lookupState,
          occurrences: hit.occurrences,
          selectedOccurrenceId: hit.occurrences[0]?.id ?? '',
          status: 'pending',
          wordId: null,
          linkError: null,
          manuallyAdded: false,
          corrected: false,
          createdAt: isoDaysAgo(seed.importedDaysAgo),
          updatedAt: isoDaysAgo(seed.importedDaysAgo),
        }
        allCandidates.push(candidate)
        doc.candidateIds.push(candidate.id)
      }
      doc.reviewStatus = doc.candidateIds.length ? 'reviewing' : 'completed'
      created.push(doc)
    }
    documents.value = created
    candidates.value = allCandidates
    const historical: V1DocumentTask[] = [
      {
        id: 'v1-doc-task-history-parse',
        documentId: 'v1-doc-economist',
        documentName: 'The Economist · 2026-11.pdf',
        type: 'parse',
        status: 'completed',
        stage: '解析完成',
        progress: 100,
        createdAt: isoDaysAgo(6.2),
        startedAt: isoDaysAgo(6.2),
        endedAt: isoDaysAgo(6.1),
        unread: false,
        failureReason: null,
        retryOf: null,
        configSnapshot: null,
        pageIndexes: null,
        docDeleted: false,
      },
      {
        id: 'v1-doc-task-history-extract',
        documentId: 'v1-doc-economist',
        documentName: 'The Economist · 2026-11.pdf',
        type: 'extract',
        status: 'completed',
        stage: '提取完成 · 18 个候选',
        progress: 100,
        createdAt: isoDaysAgo(6.1),
        startedAt: isoDaysAgo(6.1),
        endedAt: isoDaysAgo(6.05),
        unread: false,
        failureReason: null,
        retryOf: null,
        configSnapshot: { ...V1_DEFAULT_EXTRACTION_CONFIG },
        pageIndexes: null,
        docDeleted: false,
      },
    ]
    tasks.value = historical
  }

  seedAll()
  cleanupTaskHistory()

  const activeFolders = computed(() => folders.value.filter((folder) => !folder.deletedAt))
  const activeDocuments = computed(() => documents.value.filter((doc) => !doc.deletedAt))
  const trashedDocuments = computed(() => documents.value.filter((doc) => Boolean(doc.deletedAt)))
  const usedBytes = computed(() => documents.value.reduce((sum, doc) => sum + doc.sizeBytes, 0))
  const availableBytes = computed(() => Math.max(0, quotaBytes.value - usedBytes.value))

  function getFolder(folderId: string): V1DocumentFolder | undefined {
    return folders.value.find((folder) => folder.id === folderId)
  }

  function getDocument(documentId: string, includeDeleted = false): V1Document | undefined {
    const doc = documents.value.find((item) => item.id === documentId)
    if (!doc) return undefined
    if (doc.deletedAt && !includeDeleted) return undefined
    return doc
  }

  function folderName(folderId: string | null): string {
    if (!folderId) return '未分类'
    return getFolder(folderId)?.name ?? '未分类'
  }

  function validateFolderName(name: string, exceptId = ''): string | null {
    const trimmed = name.trim()
    if (!trimmed) return '文件夹名称不能为空'
    if (trimmed.length > 40) return '文件夹名称最多 40 个字符'
    if (V1_RESERVED_FOLDER_NAMES.includes(trimmed)) return '该名称为系统保留名称'
    const conflict = activeFolders.value.some(
      (folder) => folder.id !== exceptId && folder.name.toLowerCase() === trimmed.toLowerCase(),
    )
    return conflict ? '同一账户内文件夹名称必须唯一' : null
  }

  function createFolder(name: string): { result: 'created' | 'invalid'; folder?: V1DocumentFolder; reason?: string } {
    const error = validateFolderName(name)
    if (error) return { result: 'invalid', reason: error }
    const folder: V1DocumentFolder = {
      id: id('v1-doc-folder'),
      name: name.trim(),
      createdAt: now(),
      updatedAt: now(),
      deletedAt: null,
    }
    folders.value = [folder, ...folders.value]
    persist()
    return { result: 'created', folder }
  }

  function renameFolder(folderId: string, name: string): { result: 'renamed' | 'invalid'; reason?: string } {
    const folder = getFolder(folderId)
    if (!folder || folder.deletedAt) return { result: 'invalid', reason: '文件夹不存在' }
    const error = validateFolderName(name, folderId)
    if (error) return { result: 'invalid', reason: error }
    folder.name = name.trim()
    folder.updatedAt = now()
    for (const doc of documents.value) {
      if (doc.folderId === folderId) doc.folderNameSnapshot = folder.name
    }
    persist()
    return { result: 'renamed' }
  }

  function deleteFolder(folderId: string): number {
    const folder = getFolder(folderId)
    if (!folder || folder.deletedAt) return 0
    let moved = 0
    for (const doc of documents.value) {
      if (doc.folderId === folderId) {
        doc.folderId = null
        doc.folderNameSnapshot = null
        moved += 1
      }
    }
    folders.value = folders.value.filter((item) => item.id !== folderId)
    persist()
    return moved
  }

  function moveDocuments(documentIds: string[], folderId: string | null): V1DocumentOperationResult[] {
    const target = folderId ? getFolder(folderId) : null
    return documentIds.map((documentId) => {
      const doc = getDocument(documentId)
      if (!doc) return { documentId, name: '未知文档', status: 'failure', reason: '文档不存在' }
      if (folderId && (!target || target.deletedAt)) {
        return { documentId, name: doc.displayName, status: 'failure', reason: '目标文件夹已失效' }
      }
      doc.folderId = folderId
      doc.folderNameSnapshot = target?.name ?? null
      return { documentId, name: doc.displayName, status: 'success', reason: '已移动' }
    })
  }

  function toggleFavorite(documentId: string): boolean {
    const doc = getDocument(documentId)
    if (!doc) return false
    doc.favorite = !doc.favorite
    persist()
    return doc.favorite
  }

  function compareDocuments(a: V1Document, b: V1Document, filters: V1DocumentFilters): number {
    const direction = filters.direction === 'asc' ? 1 : -1
    let result = 0
    if (filters.sort === 'name') result = a.displayName.localeCompare(b.displayName, 'zh-CN')
    else if (filters.sort === 'size') result = a.sizeBytes - b.sizeBytes
    else if (filters.sort === 'imported') result = new Date(a.importedAt).getTime() - new Date(b.importedAt).getTime()
    else if (filters.sort === 'review') {
      const order = { 'not-started': 0, reviewing: 1, completed: 2 }
      result = order[a.reviewStatus] - order[b.reviewStatus]
    } else {
      const aTime = new Date(a.lastReadAt ?? a.importedAt).getTime()
      const bTime = new Date(b.lastReadAt ?? b.importedAt).getTime()
      result = aTime - bTime
    }
    if (result === 0) result = new Date(a.importedAt).getTime() - new Date(b.importedAt).getTime()
    return result * direction
  }

  function matchesDocument(doc: V1Document, filters: V1DocumentFilters): boolean {
    if (doc.deletedAt) return false
    if (filters.folderId === 'favorites' && !doc.favorite) return false
    if (filters.folderId === 'uncategorized' && doc.folderId) return false
    if (filters.folderId !== 'all' && filters.folderId !== 'favorites' && filters.folderId !== 'uncategorized' && doc.folderId !== filters.folderId) {
      return false
    }
    const query = filters.query.trim().toLowerCase()
    if (query && !`${doc.displayName} ${doc.originalName}`.toLowerCase().includes(query)) return false
    if (filters.kinds.length && !filters.kinds.includes(doc.kind)) return false
    if (filters.parse !== 'all' && doc.parseStatus !== filters.parse) return false
    if (filters.extract !== 'all' && doc.extractStatus !== filters.extract) return false
    if (filters.review !== 'all' && doc.reviewStatus !== filters.review) return false
    return true
  }

  function queryDocuments(filters: V1DocumentFilters): V1Document[] {
    return activeDocuments.value
      .filter((doc) => matchesDocument(doc, filters))
      .sort((a, b) => compareDocuments(a, b, filters))
  }

  function queryTrash(query = ''): V1Document[] {
    const normalized = query.trim().toLowerCase()
    return trashedDocuments.value
      .filter((doc) => !normalized || `${doc.displayName} ${doc.originalName}`.toLowerCase().includes(normalized))
      .sort((a, b) => new Date(b.deletedAt ?? 0).getTime() - new Date(a.deletedAt ?? 0).getTime())
  }

  function candidatesFor(documentId: string): V1DocumentCandidate[] {
    return candidates.value.filter((candidate) => candidate.documentId === documentId)
  }

  function getCandidate(candidateId: string): V1DocumentCandidate | undefined {
    return candidates.value.find((candidate) => candidate.id === candidateId)
  }

  function candidateCounts(documentId: string): {
    pending: number
    included: number
    linked: number
    ignored: number
    linkPending: number
    total: number
    completed: number
    completion: number
  } {
    const list = candidatesFor(documentId)
    const counts = {
      pending: 0,
      included: 0,
      linked: 0,
      ignored: 0,
      linkPending: 0,
      total: list.length,
      completed: 0,
      completion: 0,
    }
    for (const candidate of list) {
      if (candidate.status === 'pending') counts.pending += 1
      if (candidate.status === 'included') counts.included += 1
      if (candidate.status === 'linked') counts.linked += 1
      if (candidate.status === 'ignored') counts.ignored += 1
      if (candidate.status === 'link-pending') counts.linkPending += 1
    }
    counts.completed = counts.included + counts.linked + counts.ignored
    counts.completion = counts.total ? Math.round((counts.completed / counts.total) * 100) : 100
    return counts
  }

  function refreshReviewStatus(doc: V1Document): void {
    const counts = candidateCounts(doc.id)
    if (!counts.total) {
      doc.reviewStatus = 'completed'
      return
    }
    doc.reviewStatus = counts.completed === counts.total ? 'completed' : 'reviewing'
  }

  function documentPagesForExtraction(doc: V1Document): V1DocumentPage[] {
    return doc.pages.filter((page) => page.parseStatus === 'success' && Boolean(page.text))
  }

  function mergeExtractedCandidates(doc: V1Document, hits: ReturnType<typeof extractCandidateHits>): number {
    let added = 0
    for (const hit of hits) {
      const existing = candidates.value.find(
        (candidate) =>
          candidate.documentId === doc.id &&
          (candidate.lemma.toLowerCase() === hit.lemma.toLowerCase() ||
            candidate.term.toLowerCase() === hit.term.toLowerCase()),
      )
      if (existing) {
        for (const occurrence of hit.occurrences) {
          if (
            !existing.occurrences.some(
              (item) => item.pageIndex === occurrence.pageIndex && item.startOffset === occurrence.startOffset,
            )
          ) {
            existing.occurrences.push(occurrence)
          }
        }
        existing.occurrences.sort((a, b) => a.pageIndex - b.pageIndex || a.startOffset - b.startOffset)
        if (!existing.occurrences.some((item) => item.id === existing.selectedOccurrenceId)) {
          existing.selectedOccurrenceId = existing.occurrences[0]?.id ?? ''
        }
        existing.updatedAt = now()
        continue
      }
      const candidate: V1DocumentCandidate = {
        id: id(`v1-cand-${doc.id}`),
        documentId: doc.id,
        term: hit.term,
        lemma: hit.lemma,
        partOfSpeech: hit.partOfSpeech,
        definition: hit.definition,
        definitionSource: hit.definitionSource,
        lookupState: hit.lookupState,
        occurrences: hit.occurrences,
        selectedOccurrenceId: hit.occurrences[0]?.id ?? '',
        status: 'pending',
        wordId: null,
        linkError: null,
        manuallyAdded: false,
        corrected: false,
        createdAt: now(),
        updatedAt: now(),
      }
      candidates.value.push(candidate)
      doc.candidateIds.push(candidate.id)
      added += 1
    }
    doc.extractStatus = 'success'
    doc.extractFailureReason = null
    refreshReviewStatus(doc)
    return added
  }

  function planImport(inputs: V1ImportInput[], targetFolderId: string | null): V1ImportPlanItem[] {
    const quotaLeft = availableBytes.value
    let reserved = 0
    const activeIdentity = new Map(activeDocuments.value.map((doc) => [doc.contentIdentity, doc.id]))
    const trashIdentity = new Map(trashedDocuments.value.map((doc) => [doc.contentIdentity, doc.id]))
    const batchIdentity = new Set<string>()
    return inputs.slice(0, MAX_BATCH_FILES).map((input) => {
      const base: V1ImportPlanItem = {
        input,
        status: 'ready',
        reason: null,
        existingDocumentId: null,
        existingTrashId: null,
        contentIdentity: null,
      }
      if (!input.name.trim()) return { ...base, status: 'invalid', reason: '文件名不能为空' }
      if (input.kind === 'pdf' && input.sizeBytes > PDF_MAX_BYTES) {
        return { ...base, status: 'invalid', reason: 'PDF 不能超过 50MB' }
      }
      if (input.kind === 'txt' && input.sizeBytes > TXT_MAX_BYTES) {
        return { ...base, status: 'invalid', reason: 'TXT 不能超过 5MB' }
      }
      if (input.kind === 'paste' && (input.text?.length ?? 0) > PASTE_MAX_CHARS) {
        return { ...base, status: 'invalid', reason: '粘贴文本不能超过 10 万字符' }
      }
      if (input.kind === 'paste' && !input.text?.trim()) {
        return { ...base, status: 'invalid', reason: '粘贴内容不能为空' }
      }
      if (input.kind === 'txt' && !input.text?.trim()) {
        return { ...base, status: 'invalid', reason: 'TXT 内容为空或无法读取' }
      }
      if (input.kind === 'pdf' && input.passwordProtected) {
        return { ...base, status: 'invalid', reason: '密码 PDF 不能导入，且不会创建记录' }
      }
      if (targetFolderId) {
        const folder = getFolder(targetFolderId)
        if (!folder || folder.deletedAt) return { ...base, status: 'invalid', reason: '目标文件夹已失效' }
      }
      const identity = contentIdentity(input)
      const existingDocumentId = activeIdentity.get(identity) ?? null
      const existingTrashId = trashIdentity.get(identity) ?? null
      if (batchIdentity.has(identity)) {
        return {
          ...base,
          status: 'duplicate-content',
          reason: '本批次内容重复',
          contentIdentity: identity,
          existingDocumentId,
        }
      }
      if (existingDocumentId) {
        return {
          ...base,
          status: 'duplicate-content',
          reason: '内容与已有文档重复',
          contentIdentity: identity,
          existingDocumentId,
        }
      }
      if (existingTrashId) {
        return {
          ...base,
          status: 'duplicate-trash',
          reason: '回收站已有相同内容文档',
          contentIdentity: identity,
          existingTrashId,
        }
      }
      const size = input.kind === 'paste' ? new Blob([input.text ?? '']).size : input.sizeBytes
      if (reserved + size > quotaLeft) {
        return { ...base, status: 'quota', reason: '模拟账户配额不足', contentIdentity: identity }
      }
      reserved += size
      batchIdentity.add(identity)
      return { ...base, status: 'ready', contentIdentity: identity }
    })
  }

  function createDocumentFromInput(input: V1ImportInput, targetFolderId: string | null, contentId: string): V1Document {
    const pages = importedPages(input)
    const folder = targetFolderId ? getFolder(targetFolderId) : null
    const doc: V1Document = {
      id: id('v1-doc'),
      displayName: input.name.replace(/\.(pdf|txt)$/i, ''),
      originalName: input.name,
      kind: input.kind,
      sizeBytes: input.kind === 'paste' ? new Blob([input.text ?? '']).size : input.sizeBytes,
      folderId: folder && !folder.deletedAt ? folder.id : null,
      folderNameSnapshot: folder && !folder.deletedAt ? folder.name : null,
      favorite: false,
      contentIdentity: contentId,
      sourceText: input.kind === 'pdf' ? null : input.text ?? '',
      originalStored: input.kind !== 'pdf',
      pages,
      outline: pages.map((page) => ({ title: page.label, pageIndex: page.index })),
      parseStatus: 'parsing',
      parseFailedPages: [],
      parseFailureReason: null,
      extractStatus: 'not-extracted',
      extractFailureReason: null,
      reviewStatus: 'not-started',
      candidateIds: [],
      extractionConfigSnapshot: { ...reading.value.extraction },
      importedAt: now(),
      lastReadAt: null,
      readingPosition: { pageIndex: 0, textOffset: 0, scrollTop: 0 },
      bookmarks: [],
      note: '',
      noteStatus: 'idle',
      noteSavedAt: null,
      textEncoding: input.kind === 'pdf' ? null : input.textEncoding ?? 'UTF-8',
      encodingNote: input.kind === 'pdf' ? null : input.encodingNote ?? '按 UTF-8 解码',
      encodingSimulated: Boolean(input.encodingSimulated),
      sourceBytesBase64: input.bytesBase64 ?? null,
      parseSimulatedFailure: Boolean(input.simulateParseFailure),
      extractSimulatedFailure: Boolean(input.simulateExtractFailure),
      deletedAt: null,
      deletedFromFolderId: null,
      contentScenario:
        input.contentScenario ?? (input.name.toLowerCase().includes('scanned') ? 'scanned' : 'normal'),
    }
    if (input.simulateParseFailure) {
      doc.parseStatus = 'unparsed'
      doc.parseFailureReason = '模拟解析失败'
    }
    documents.value = [doc, ...documents.value]
    createTask(doc, 'parse', '等待解析', null, doc.pages.map((page) => page.index), null)
    return doc
  }

  function executeImport(
    plan: V1ImportPlanItem[],
    resolutions: Array<{ action: 'import' | 'open-existing' | 'independent' | 'restore-trash' | 'skip' }>,
    targetFolderId: string | null,
  ): V1ImportResult {
    const items: V1DocumentOperationResult[] = []
    const createdDocumentIds: string[] = []
    for (let index = 0; index < plan.length; index += 1) {
      const item = plan[index]
      const action = resolutions[index]?.action ?? (item.status === 'ready' ? 'import' : 'skip')
      const name = item.input.name
      if (item.status === 'invalid') {
        items.push({ documentId: '', name, status: 'failure', reason: item.reason ?? '校验失败' })
        continue
      }
      if (action === 'skip') {
        items.push({ documentId: item.existingDocumentId ?? '', name, status: 'skipped', reason: '按选择跳过' })
        continue
      }
      if (
        (item.status === 'duplicate-content' || item.status === 'duplicate-trash') &&
        action === 'open-existing'
      ) {
        const targetId = item.existingDocumentId ?? item.existingTrashId ?? ''
        items.push({ documentId: targetId, name, status: 'skipped', reason: '打开已有文档' })
        continue
      }
      if (item.status === 'duplicate-trash' && action === 'restore-trash') {
        const doc = getDocument(item.existingTrashId ?? '', true)
        if (!doc) {
          items.push({ documentId: '', name, status: 'failure', reason: '回收站文档已不存在' })
          continue
        }
        restoreDocument(doc.id)
        items.push({ documentId: doc.id, name, status: 'success', reason: '已恢复回收站文档' })
        continue
      }
      if (item.status === 'duplicate-content' && action !== 'independent') {
        items.push({ documentId: item.existingDocumentId ?? '', name, status: 'skipped', reason: '保留已有文档' })
        continue
      }
      if (item.status === 'quota') {
        items.push({ documentId: '', name, status: 'failure', reason: '模拟账户配额不足' })
        continue
      }
      const size = item.input.kind === 'paste' ? new Blob([item.input.text ?? '']).size : item.input.sizeBytes
      if (usedBytes.value + size > quotaBytes.value) {
        items.push({ documentId: '', name, status: 'failure', reason: '模拟账户配额不足' })
        continue
      }
      const doc = createDocumentFromInput(
        item.input,
        targetFolderId,
        item.contentIdentity ?? contentIdentity(item.input),
      )
      createdDocumentIds.push(doc.id)
      items.push({ documentId: doc.id, name, status: 'success', reason: '已创建，等待模拟解析' })
    }
    persist()
    return { items, createdDocumentIds, usedBytes: usedBytes.value }
  }

  function cancelImportDocument(documentId: string): void {
    const doc = getDocument(documentId)
    if (!doc) return
    for (const task of tasks.value) {
      if (task.documentId === documentId && (task.status === 'running' || task.status === 'waiting')) {
        task.status = 'cancelled'
        task.endedAt = now()
        task.stage = '已取消'
        task.unread = true
      }
    }
    doc.parseStatus = 'unparsed'
    doc.parseFailureReason = '导入已取消'
    doc.extractStatus = 'not-extracted'
    persist()
  }

  function createTask(
    doc: V1Document,
    type: 'parse' | 'extract',
    stage: string,
    retryOf: string | null,
    pageIndexes: number[] | null,
    configSnapshot: V1ExtractionConfig | null,
  ): V1DocumentTask {
    const task: V1DocumentTask = {
      id: taskId('v1-doc-task'),
      documentId: doc.id,
      documentName: doc.originalName,
      type,
      status: 'waiting',
      stage,
      progress: null,
      createdAt: now(),
      startedAt: null,
      endedAt: null,
      unread: false,
      failureReason: null,
      retryOf,
      configSnapshot,
      pageIndexes,
      docDeleted: false,
    }
    tasks.value = [task, ...tasks.value]
    return task
  }

  function parseTaskComplete(task: V1DocumentTask, doc: V1Document): void {
    if (doc.deletedAt) {
      task.status = 'cancelled'
      task.stage = '关联文档已删除'
      task.endedAt = now()
      task.docDeleted = true
      return
    }
    if (doc.parseSimulatedFailure) {
      doc.parseStatus = 'failed'
      doc.parseFailureReason = '模拟解析失败：服务端未返回文本'
      doc.parseFailedPages = (task.pageIndexes ?? doc.pages.map((page) => page.index))
      task.status = 'failed'
      task.stage = '解析失败'
      task.failureReason = doc.parseFailureReason
      task.progress = 100
      task.endedAt = now()
      task.unread = true
      return
    }
    const targetPages = task.pageIndexes ?? doc.pages.map((page) => page.index)
    const scenario = doc.contentScenario
    for (const pageIndex of targetPages) {
      const page = doc.pages.find((item) => item.index === pageIndex)
      if (!page) continue
      if (scenario === 'partial' && page.text === null) {
        page.parseStatus = 'failed'
        page.failureReason = '扫描页无文本层（模拟）'
      } else {
        page.parseStatus = 'success'
        page.failureReason = undefined
      }
    }
    doc.parseFailedPages = doc.pages.filter((page) => page.parseStatus === 'failed').map((page) => page.index)
    if (doc.parseFailedPages.length === doc.pages.length && doc.pages.length) {
      doc.parseStatus = 'failed'
      doc.parseFailureReason = '模拟解析失败：全部页面无文本层'
      task.status = 'failed'
      task.stage = '解析失败'
      task.failureReason = doc.parseFailureReason
    } else if (doc.parseFailedPages.length) {
      doc.parseStatus = 'partial'
      doc.parseFailureReason = '部分页面解析失败'
      task.status = 'completed'
      task.stage = '部分解析完成'
    } else {
      doc.parseStatus = 'success'
      doc.parseFailureReason = null
      task.status = 'completed'
      task.stage = '解析完成'
    }
    task.progress = 100
    task.endedAt = now()
    task.unread = true
    if (doc.parseStatus === 'success' || doc.parseStatus === 'partial') {
      doc.extractStatus = 'extracting'
      createTask(doc, 'extract', '等待提取', task.id, null, { ...doc.extractionConfigSnapshot })
    }
    refreshReviewStatus(doc)
  }

  function extractTaskComplete(task: V1DocumentTask, doc: V1Document): void {
    if (doc.deletedAt) {
      task.status = 'cancelled'
      task.stage = '关联文档已删除'
      task.endedAt = now()
      task.docDeleted = true
      return
    }
    if (doc.extractSimulatedFailure) {
      doc.extractStatus = 'failed'
      doc.extractFailureReason = '模拟提取失败；旧候选保留'
      task.status = 'failed'
      task.stage = '提取失败'
      task.failureReason = doc.extractFailureReason
      task.progress = 100
      task.endedAt = now()
      task.unread = true
      return
    }
    const pages = documentPagesForExtraction(doc)
    const hits = extractCandidateHits(pages, task.configSnapshot ?? doc.extractionConfigSnapshot)
    mergeExtractedCandidates(doc, hits)
    task.status = 'completed'
    task.stage = hits.length ? `提取完成 · ${hits.length} 个候选` : '提取完成 · 0 个候选'
    task.progress = 100
    task.endedAt = now()
    task.unread = true
    doc.extractStatus = 'success'
    doc.extractFailureReason = null
    refreshReviewStatus(doc)
  }

  function advanceTasks(): void {
    const justStarted = new Set<string>()
    for (const task of tasks.value) {
      if (task.status !== 'waiting') continue
      const doc = getDocument(task.documentId)
      if (!doc) {
        task.status = 'failed'
        task.stage = '关联文档不存在'
        task.failureReason = '关联文档不存在'
        task.endedAt = now()
        task.docDeleted = true
        continue
      }
      if (doc.deletedAt) {
        task.status = 'cancelled'
        task.stage = '关联文档已删除'
        task.endedAt = now()
        task.docDeleted = true
        continue
      }
      task.status = 'running'
      task.startedAt = now()
      task.stage = task.type === 'parse' ? '解析页面文本' : '提取候选词'
      task.progress = null
      justStarted.add(task.id)
    }
    for (const task of tasks.value) {
      if (task.status !== 'running' || justStarted.has(task.id)) continue
      task.progress = Math.min(100, (task.progress ?? 0) + 30)
      if (task.progress < 100) {
        task.stage = task.type === 'parse' ? '解析页面文本' : '提取候选词'
        continue
      }
      const doc = getDocument(task.documentId, true)
      if (!doc) {
        task.status = 'failed'
        task.stage = '关联文档不存在'
        task.failureReason = '关联文档不存在'
        task.endedAt = now()
        continue
      }
      if (task.type === 'parse') parseTaskComplete(task, doc)
      else extractTaskComplete(task, doc)
    }
    cleanupTaskHistory()
    persist()
  }

  function runAllTasks(maxTicks = 20): void {
    for (let index = 0; index < maxTicks; index += 1) {
      const active = tasks.value.some((task) => task.status === 'running' || task.status === 'waiting')
      if (!active) break
      advanceTasks()
    }
  }

  function failTask(taskIdValue: string, reason = '模拟提取失败'): void {
    const task = tasks.value.find((item) => item.id === taskIdValue)
    if (!task) return
    const doc = getDocument(task.documentId, true)
    task.status = 'failed'
    task.stage = task.type === 'parse' ? '解析失败' : '提取失败'
    task.failureReason = reason
    task.endedAt = now()
    task.unread = true
    if (doc) {
      if (task.type === 'parse') {
        doc.parseStatus = 'failed'
        doc.parseFailureReason = reason
      } else {
        doc.extractStatus = 'failed'
        doc.extractFailureReason = reason
      }
      persist()
    }
  }

  function cancelTask(taskIdValue: string): void {
    const task = tasks.value.find((item) => item.id === taskIdValue)
    if (!task || (task.status !== 'waiting' && task.status !== 'running')) return
    task.status = 'cancelled'
    task.stage = '已取消'
    task.endedAt = now()
    task.unread = true
    const doc = getDocument(task.documentId, true)
    if (doc) {
      if (task.type === 'parse') {
        doc.parseStatus = 'unparsed'
        doc.parseFailureReason = '解析已取消'
      } else {
        doc.extractStatus = 'cancelled'
        doc.extractFailureReason = '提取已取消'
      }
    }
    persist()
  }

  function retryParse(documentId: string, pageIndexes: number[] | null = null): V1DocumentTask | null {
    const doc = getDocument(documentId)
    if (!doc) return null
    doc.parseStatus = 'parsing'
    doc.parseFailureReason = null
    doc.parseSimulatedFailure = false
    const task = createTask(doc, 'parse', '等待重试解析', null, pageIndexes, null)
    persist()
    return task
  }

  function retryExtract(documentId: string): V1DocumentTask | null {
    const doc = getDocument(documentId)
    if (!doc || ['unparsed', 'parsing', 'failed'].includes(doc.parseStatus)) return null
    const active = tasks.value.some(
      (task) =>
        task.documentId === documentId &&
        task.type === 'extract' &&
        (task.status === 'running' || task.status === 'waiting'),
    )
    if (active) return null
    doc.extractStatus = 'extracting'
    doc.extractSimulatedFailure = false
    const task = createTask(doc, 'extract', '等待重试提取', null, null, { ...doc.extractionConfigSnapshot })
    persist()
    return task
  }

  function markTasksRead(taskIds?: string[]): void {
    const set = taskIds ? new Set(taskIds) : null
    for (const task of tasks.value) {
      if (!set || set.has(task.id)) task.unread = false
    }
    persist()
  }

  function cleanupTaskHistory(): void {
    const cutoff = nowMs() - TASK_HISTORY_MS
    tasks.value = tasks.value.filter((task) => {
      if (task.status === 'running' || task.status === 'waiting') return true
      const end = task.endedAt ? new Date(task.endedAt).getTime() : 0
      return end >= cutoff
    })
  }

  function taskSummary(): { running: number; waiting: number; unread: number; history: number } {
    return {
      running: tasks.value.filter((task) => task.status === 'running').length,
      waiting: tasks.value.filter((task) => task.status === 'waiting').length,
      unread: tasks.value.filter((task) => task.unread).length,
      history: tasks.value.filter((task) => ['completed', 'failed', 'cancelled'].includes(task.status)).length,
    }
  }

  function getCandidateCollectionState(candidate: V1DocumentCandidate): 'active' | 'trashed' | 'missing' {
    if (!candidate.wordId) return 'missing'
    const word = library.getWord(candidate.wordId)
    if (!word) return 'missing'
    return word.deletedAt ? 'trashed' : 'active'
  }

  function sourceForCandidate(doc: V1Document, candidate: V1DocumentCandidate): V1WordSource {
    const occurrence =
      candidate.occurrences.find((item) => item.id === candidate.selectedOccurrenceId) ?? candidate.occurrences[0]
    return {
      id: `v1-source-${doc.id}-${candidate.id}`,
      title: doc.displayName,
      location: occurrence ? `${occurrence.pageLabel} · 句 ${occurrence.sentence.slice(0, 18)}` : '原文位置',
      excerpt: occurrence?.sentence ?? candidate.term,
      documentId: doc.id,
      candidateId: candidate.id,
      pageIndex: occurrence?.pageIndex ?? 0,
      startOffset: occurrence?.startOffset ?? 0,
      documentDeleted: Boolean(doc.deletedAt),
    }
  }

  function updateCandidate(
    candidateId: string,
    input: Partial<Pick<V1DocumentCandidate, 'term' | 'lemma' | 'partOfSpeech' | 'definition'>>,
  ): { result: 'updated' | 'invalid'; reason?: string } {
    const candidate = getCandidate(candidateId)
    if (!candidate) return { result: 'invalid', reason: '候选不存在' }
    const doc = getDocument(candidate.documentId)
    if (!doc) return { result: 'invalid', reason: '关联文档已删除，只读候选不可修改' }
    if (input.term !== undefined && !input.term.trim()) return { result: 'invalid', reason: '词元不能为空' }
    if (input.term !== undefined) candidate.term = input.term.trim()
    if (input.lemma !== undefined) candidate.lemma = input.lemma.trim() || candidate.term
    if (input.partOfSpeech !== undefined) candidate.partOfSpeech = input.partOfSpeech.trim() || '—'
    if (input.definition !== undefined) candidate.definition = input.definition.trim()
    candidate.corrected = true
    candidate.updatedAt = now()
    persist()
    return { result: 'updated' }
  }

  function lookupCandidate(candidateId: string, forceFailure = false): 'success' | 'unknown' | 'failed' {
    const candidate = getCandidate(candidateId)
    if (!candidate) return 'failed'
    if (!getDocument(candidate.documentId)) return 'failed'
    if (forceFailure || candidate.term.toLowerCase().startsWith('fail')) {
      candidate.lookupState = 'failed'
      candidate.updatedAt = now()
      persist()
      return 'failed'
    }
    const key = candidate.lemma.toLowerCase()
    const phrase = V1_PHRASE_LEXICON[key]
    const entry = V1_LEXICON[key]
    if (entry) {
      candidate.partOfSpeech = entry.partOfSpeech
      candidate.definition = entry.definition
      candidate.definitionSource = '模拟词典 · 重新查询'
      candidate.lookupState = 'success'
    } else if (phrase) {
      candidate.definition = phrase
      candidate.definitionSource = '模拟短语词典 · 重新查询'
      candidate.lookupState = 'success'
    } else {
      candidate.lookupState = 'unknown'
      candidate.definitionSource = '模拟词典无结果，可人工补充'
    }
    candidate.updatedAt = now()
    persist()
    return candidate.lookupState
  }

  function addManualCandidate(
    documentId: string,
    text: string,
    pageIndex = 0,
    startOffset = 0,
    endOffset = 0,
  ): V1DocumentCandidate | null {
    const doc = getDocument(documentId)
    const normalized = text.trim()
    if (!doc || !normalized) return null
    const hit = manualCandidateHit(doc.pages, normalized, pageIndex, startOffset, endOffset || startOffset + normalized.length)
    const existing = candidates.value.find(
      (candidate) =>
        candidate.documentId === documentId &&
        candidate.lemma.toLowerCase() === hit.lemma.toLowerCase() &&
        candidate.term.toLowerCase() === hit.term.toLowerCase(),
    )
    if (existing) {
      for (const occurrence of hit.occurrences) {
        if (
          !existing.occurrences.some(
            (item) => item.pageIndex === occurrence.pageIndex && item.startOffset === occurrence.startOffset,
          )
        ) {
          existing.occurrences.push(occurrence)
        }
      }
      existing.manuallyAdded = true
      if (existing.status === 'ignored') {
        existing.status = 'pending'
        existing.updatedAt = now()
      }
      refreshReviewStatus(doc)
      persist()
      return existing
    }
    const candidate: V1DocumentCandidate = {
      id: id(`v1-cand-${documentId}`),
      documentId,
      term: hit.term,
      lemma: hit.lemma,
      partOfSpeech: hit.partOfSpeech,
      definition: hit.definition,
      definitionSource: hit.definitionSource,
      lookupState: hit.lookupState,
      occurrences: hit.occurrences,
      selectedOccurrenceId: hit.occurrences[0]?.id ?? '',
      status: 'pending',
      wordId: null,
      linkError: null,
      manuallyAdded: true,
      corrected: false,
      createdAt: now(),
      updatedAt: now(),
    }
    candidates.value.push(candidate)
    doc.candidateIds.push(candidate.id)
    refreshReviewStatus(doc)
    persist()
    return candidate
  }

  function setCandidateStatus(candidateId: string, status: 'pending' | 'ignored'): boolean {
    const candidate = getCandidate(candidateId)
    if (!candidate || !getDocument(candidate.documentId)) return false
    candidate.status = status
    candidate.linkError = null
    candidate.updatedAt = now()
    const doc = getDocument(candidate.documentId, true)
    if (doc) refreshReviewStatus(doc)
    persist()
    return true
  }

  function addCandidateToLibrary(
    candidateId: string,
    options: { notebookIds?: string[]; confirmEmpty?: boolean; allowNewIdentity?: boolean } = {},
  ): {
    status: 'included' | 'linked' | 'trashed' | 'failed' | 'skipped'
    wordId?: string
    reason: string
    undoId?: string
  } {
    const candidate = getCandidate(candidateId)
    if (!candidate) return { status: 'failed', reason: '候选不存在' }
    const doc = getDocument(candidate.documentId, true)
    if (!doc || doc.deletedAt) return { status: 'failed', reason: '关联文档已删除' }
    if (candidate.status === 'included' || candidate.status === 'linked') {
      const existingWord = candidate.wordId ? library.getWord(candidate.wordId) : undefined
      if (existingWord && !existingWord.deletedAt) {
        return { status: candidate.status, wordId: candidate.wordId ?? undefined, reason: '已审核，操作幂等' }
      }
      if (existingWord?.deletedAt) return { status: 'trashed', wordId: existingWord.id, reason: '词汇已在回收站' }
    }
    const active = library.findActiveByTerm(candidate.lemma) ?? library.findActiveByTerm(candidate.term)
    const trashed = active ? undefined : library.findTrashedByTerm(candidate.lemma) ?? library.findTrashedByTerm(candidate.term)
    if (!active && !candidate.definition.trim() && !options.confirmEmpty) {
      return { status: 'failed', reason: '缺少有效释义，批量操作保留待审核' }
    }
    if (!active && trashed && !options.allowNewIdentity) {
      candidate.status = 'link-pending'
      candidate.linkError = '词汇在回收站，优先恢复或选择已有词'
      candidate.wordId = trashed.id
      candidate.updatedAt = now()
      persist()
      return { status: 'trashed', wordId: trashed.id, reason: '词汇在回收站，优先恢复' }
    }
    const source = sourceForCandidate(doc, candidate)
    if (active) {
      const sourceResult = library.addSource(active.id, source)
      const addedNotebookIds: string[] = []
      for (const notebookId of options.notebookIds ?? []) {
        const existed = active.notebookLinks.some(
          (link) => link.notebookId === notebookId && !link.removedAt,
        )
        if (!existed) addedNotebookIds.push(notebookId)
        library.addWordToNotebook(active.id, notebookId)
      }
      candidate.status = 'linked'
      candidate.wordId = active.id
      candidate.linkError = null
      candidate.updatedAt = now()
      refreshReviewStatus(doc)
      const undo = recordUndo(doc.id, [candidate.id], [active.id], [], [source.id], addedNotebookIds)
      persist()
      return {
        status: 'linked',
        wordId: active.id,
        reason: sourceResult.result === 'duplicate' ? '已关联到已有词汇（来源已存在）' : '已关联到已有词汇',
        undoId: undo.id,
      }
    }
    const created = library.addWord({
      term: candidate.lemma || candidate.term,
      partOfSpeech: candidate.partOfSpeech,
      definitions: candidate.definition.trim() ? [candidate.definition] : [],
      notebookId: (options.notebookIds ?? [])[0] ?? null,
    })
    if (created.result === 'duplicate') {
      candidate.status = 'linked'
      candidate.wordId = created.wordId
      candidate.updatedAt = now()
      refreshReviewStatus(doc)
      persist()
      return { status: 'linked', wordId: created.wordId, reason: '已关联到已有词汇' }
    }
    library.addSource(created.wordId, source)
    for (const notebookId of (options.notebookIds ?? []).slice(1)) library.addWordToNotebook(created.wordId, notebookId)
    candidate.status = 'included'
    candidate.wordId = created.wordId
    candidate.linkError = null
    candidate.updatedAt = now()
    refreshReviewStatus(doc)
    const undo = recordUndo(
      doc.id,
      [candidate.id],
      [created.wordId],
      [created.wordId],
      [source.id],
      options.notebookIds ?? [],
    )
    persist()
    return {
      status: 'included',
      wordId: created.wordId,
      reason: '已入库；10 秒内可撤销本次新建',
      undoId: undo.id,
    }
  }

  function restoreTrashedAndLink(
    candidateId: string,
    options: { notebookIds?: string[]; confirmEmpty?: boolean } = {},
  ): { status: 'included' | 'linked' | 'failed'; wordId?: string; reason: string; undoId?: string } {
    const candidate = getCandidate(candidateId)
    if (!candidate || !candidate.wordId) return { status: 'failed', reason: '没有可恢复的词汇' }
    const word = library.getWord(candidate.wordId)
    if (!word) return { status: 'failed', reason: '词汇身份已不存在' }
    if (word.deletedAt) {
      const restored = library.restoreWord(word.id)
      if (restored.result !== 'restored') return { status: 'failed', reason: '词汇恢复冲突' }
    }
    return addCandidateToLibrary(candidateId, options) as {
      status: 'included' | 'linked' | 'failed'
      wordId?: string
      reason: string
      undoId?: string
    }
  }

  function linkCandidateToExisting(
    candidateId: string,
    wordId: string,
    options: { notebookIds?: string[] } = {},
  ): { status: 'linked' | 'failed'; wordId?: string; reason: string; undoId?: string } {
    const candidate = getCandidate(candidateId)
    const doc = candidate ? getDocument(candidate.documentId, true) : undefined
    const word = library.getWord(wordId)
    if (!candidate) return { status: 'failed', reason: '候选不存在' }
    if (!doc || doc.deletedAt) return { status: 'failed', reason: '关联文档已删除' }
    if (!word || word.deletedAt) return { status: 'failed', reason: '目标词汇不存在或已删除' }
    if (candidate.status === 'linked' && candidate.wordId === word.id) {
      return { status: 'linked', wordId: word.id, reason: '已关联，操作幂等' }
    }
    const source = sourceForCandidate(doc, candidate)
    library.addSource(word.id, source)
    const addedNotebookIds: string[] = []
    for (const notebookId of options.notebookIds ?? []) {
      const existed = word.notebookLinks.some((link) => link.notebookId === notebookId && !link.removedAt)
      if (!existed) addedNotebookIds.push(notebookId)
      library.addWordToNotebook(word.id, notebookId)
    }
    candidate.status = 'linked'
    candidate.wordId = word.id
    candidate.linkError = null
    candidate.updatedAt = now()
    refreshReviewStatus(doc)
    const undo = recordUndo(doc.id, [candidate.id], [word.id], [], [source.id], addedNotebookIds)
    persist()
    return { status: 'linked', wordId: word.id, reason: '已关联到选择的已有词汇', undoId: undo.id }
  }

  function batchAddCandidates(
    candidateIds: string[],
    options: { notebookIds?: string[]; confirmEmpty?: boolean } = {},
  ): Array<{ candidateId: string; status: string; wordId?: string; reason: string; undoId?: string }> {
    return candidateIds.map((candidateId) => {
      const result = addCandidateToLibrary(candidateId, options)
      return { candidateId, ...result }
    })
  }

  function recordUndo(
    documentId: string,
    candidateIds: string[],
    wordIds: string[],
    createdWordIds: string[],
    sourceIds: string[],
    notebookIds: string[],
  ): V1DocumentUndoRecord {
    const record: V1DocumentUndoRecord = {
      id: id('v1-doc-undo'),
      documentId,
      candidateIds,
      wordIds,
      createdWordIds,
      sourceIds,
      notebookLinkIds: notebookIds,
      createdAt: now(),
      expiresAt: new Date(nowMs() + UNDO_WINDOW_MS).toISOString(),
      used: false,
    }
    undoRecords.value = [record, ...undoRecords.value]
    return record
  }

  function undoAdd(
    undoId: string,
  ): { status: 'undone' | 'expired' | 'conflict' | 'missing'; reason: string; conflictCandidateIds?: string[] } {
    const record = undoRecords.value.find((item) => item.id === undoId)
    if (!record) return { status: 'missing', reason: '撤销记录不存在' }
    if (record.used) return { status: 'conflict', reason: '本次撤销已使用' }
    if (nowMs() > new Date(record.expiresAt).getTime()) {
      record.used = true
      persist()
      return { status: 'expired', reason: '已超过 10 秒撤销窗口' }
    }
    const conflicts: string[] = []
    for (const wordId of record.createdWordIds) {
      const state = learning.stored.wordStates[wordId]
      const hasLearning =
        Boolean(state?.initialized) || learning.stored.events.some((event) => event.wordId === wordId)
      const word = library.getWord(wordId)
      // 本批新建词若已被学习/编辑或已不存在，不能静默删除。
      if (hasLearning || !word) conflicts.push(wordId)
    }
    for (const candidateId of record.candidateIds) {
      const candidate = getCandidate(candidateId)
      if (!candidate || !['included', 'linked', 'link-pending'].includes(candidate.status)) conflicts.push(candidateId)
    }
    if (conflicts.length) {
      record.used = true
      persist()
      return {
        status: 'conflict',
        reason: '后续编辑/学习/新依赖已存在，请人工处理，不静默删除',
        conflictCandidateIds: conflicts,
      }
    }
    for (const wordId of record.wordIds) {
      if (!record.createdWordIds.includes(wordId)) {
        for (const sourceId of record.sourceIds) library.removeSource(wordId, sourceId)
        for (const notebookId of record.notebookLinkIds) library.removeWordFromNotebook(wordId, notebookId)
      }
    }
    for (const wordId of record.createdWordIds) {
      const word = library.getWord(wordId)
      if (!word) continue
      if (record.notebookLinkIds.length) {
        for (const notebookId of record.notebookLinkIds) library.removeWordFromNotebook(wordId, notebookId)
      }
      library.permanentDeleteWord(wordId)
    }
    for (const candidateId of record.candidateIds) {
      const candidate = getCandidate(candidateId)
      if (!candidate) continue
      candidate.status = 'pending'
      candidate.wordId = null
      candidate.linkError = null
      candidate.updatedAt = now()
      const doc = getDocument(candidate.documentId, true)
      if (doc) refreshReviewStatus(doc)
    }
    record.used = true
    persist()
    return { status: 'undone', reason: '已撤销本次操作；已有词、原来源和学习历史保留' }
  }

  function latestUndoFor(documentId: string): V1DocumentUndoRecord | null {
    return (
      undoRecords.value
        .filter((record) => !record.used && record.documentId === documentId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ?? null
    )
  }

  function documentCandidatesFiltered(
    documentId: string,
    filters: {
      query: string
      status: 'all' | V1CandidateStatus
      collected: 'all' | 'collected' | 'not-collected'
      sort: 'first' | 'frequency' | 'alpha'
    },
  ): V1DocumentCandidate[] {
    const query = filters.query.trim().toLowerCase()
    return candidatesFor(documentId)
      .filter((candidate) => {
        if (filters.status !== 'all' && candidate.status !== filters.status) return false
        const collection = getCandidateCollectionState(candidate)
        if (filters.collected === 'collected' && collection !== 'active') return false
        if (filters.collected === 'not-collected' && collection === 'active') return false
        if (
          query &&
          !`${candidate.term} ${candidate.lemma} ${candidate.definition} ${candidate.partOfSpeech}`
            .toLowerCase()
            .includes(query)
        ) {
          return false
        }
        return true
      })
      .sort((a, b) => {
        if (filters.sort === 'frequency') return b.occurrences.length - a.occurrences.length
        if (filters.sort === 'alpha') return a.lemma.localeCompare(b.lemma, 'en')
        const firstA = a.occurrences[0]
        const firstB = b.occurrences[0]
        return (firstA?.pageIndex ?? 0) - (firstB?.pageIndex ?? 0) || (firstA?.startOffset ?? 0) - (firstB?.startOffset ?? 0)
      })
  }

  function candidateStatusLabel(status: V1CandidateStatus): string {
    return {
      pending: '待审核',
      included: '已入库',
      linked: '已关联',
      ignored: '已忽略',
      'link-pending': '关联待处理',
    }[status]
  }

  function documentStats(documentId: string): {
    candidates: number
    pending: number
    linkPending: number
    reviewStatus: V1DocumentReviewStatus
  } {
    const counts = candidateCounts(documentId)
    const doc = getDocument(documentId, true)
    return {
      candidates: counts.total,
      pending: counts.pending,
      linkPending: counts.linkPending,
      reviewStatus: doc?.reviewStatus ?? 'not-started',
    }
  }

  function pendingReviewAcrossDocuments(): Array<{ documentId: string; name: string; pending: number }> {
    return activeDocuments.value
      .map((doc) => {
        const counts = candidateCounts(doc.id)
        return { documentId: doc.id, name: doc.displayName, pending: counts.pending }
      })
      .filter((item) => item.pending > 0)
  }

  function linkPendingAcrossDocuments(): Array<{ documentId: string; name: string; pending: number }> {
    return activeDocuments.value
      .map((doc) => {
        const counts = candidateCounts(doc.id)
        return { documentId: doc.id, name: doc.displayName, pending: counts.linkPending }
      })
      .filter((item) => item.pending > 0)
  }

  function markDocumentRead(documentId: string, preview = false): void {
    if (preview) return
    const doc = getDocument(documentId)
    if (!doc) return
    doc.lastReadAt = now()
    persist()
  }

  function updateReadingPosition(
    documentId: string,
    position: Partial<{ pageIndex: number; textOffset: number; scrollTop: number }>,
    preview = false,
  ): boolean {
    if (preview) return false
    const doc = getDocument(documentId)
    if (!doc) return false
    doc.readingPosition = { ...doc.readingPosition, ...position }
    doc.lastReadAt = now()
    persist()
    return true
  }

  function resetReadingPosition(documentId: string): void {
    const doc = getDocument(documentId)
    if (!doc) return
    doc.readingPosition = { pageIndex: 0, textOffset: 0, scrollTop: 0 }
    persist()
  }

  function addBookmark(
    documentId: string,
    input: { pageIndex: number; textOffset: number; name?: string },
    preview = false,
  ): { result: 'added' | 'duplicate' | 'invalid'; bookmarkId?: string } {
    if (preview) return { result: 'invalid' }
    const doc = getDocument(documentId)
    if (!doc) return { result: 'invalid' }
    const duplicate = doc.bookmarks.find(
      (bookmark) => bookmark.pageIndex === input.pageIndex && bookmark.textOffset === input.textOffset,
    )
    if (duplicate) return { result: 'duplicate', bookmarkId: duplicate.id }
    const page = doc.pages.find((item) => item.index === input.pageIndex)
    const label = page?.text
      ? `${page.label} · ${page.text.slice(input.textOffset, input.textOffset + 28).replace(/\s+/g, ' ').trim()}`
      : page?.label ?? `P${input.pageIndex + 1}`
    const bookmark = {
      id: id('v1-doc-bookmark'),
      pageIndex: input.pageIndex,
      textOffset: input.textOffset,
      name: input.name?.trim() || label,
      createdAt: now(),
    }
    doc.bookmarks.push(bookmark)
    doc.bookmarks.sort((a, b) => a.pageIndex - b.pageIndex || a.textOffset - b.textOffset)
    persist()
    return { result: 'added', bookmarkId: bookmark.id }
  }

  function updateBookmark(documentId: string, bookmarkId: string, name: string): boolean {
    const doc = getDocument(documentId)
    const bookmark = doc?.bookmarks.find((item) => item.id === bookmarkId)
    if (!bookmark || !name.trim()) return false
    bookmark.name = name.trim()
    persist()
    return true
  }

  function deleteBookmark(documentId: string, bookmarkId: string): boolean {
    const doc = getDocument(documentId)
    if (!doc) return false
    doc.bookmarks = doc.bookmarks.filter((item) => item.id !== bookmarkId)
    persist()
    return true
  }

  function reparseTextEncoding(
    documentId: string,
    encoding: string,
  ): { status: 'success' | 'failed'; reason: string } {
    const doc = getDocument(documentId)
    if (!doc) return { status: 'failed', reason: '文档不存在或已删除' }
    if (doc.kind === 'pdf') return { status: 'failed', reason: 'PDF 不支持文本编码重解析' }
    if (!doc.sourceBytesBase64) {
      return { status: 'failed', reason: '当前合成夹具未保留原始字节，无法真实重解析；不会伪造成功' }
    }
    const decoded = decodeWithEncoding(base64ToBuffer(doc.sourceBytesBase64), encoding)
    if (!decoded.ok) return { status: 'failed', reason: decoded.note }
    doc.sourceText = decoded.text
    doc.pages = [
      {
        index: 0,
        label: '全文',
        text: decoded.text,
        parseStatus: 'success',
        simulated: decoded.simulated,
      },
    ]
    doc.textEncoding = decoded.encoding
    doc.encodingNote = decoded.note
    doc.encodingSimulated = decoded.simulated
    doc.parseStatus = 'success'
    doc.parseFailureReason = null
    doc.parseFailedPages = []
    doc.extractStatus = 'extracting'
    const active = tasks.value.some(
      (task) => task.documentId === documentId && task.type === 'extract' && (task.status === 'running' || task.status === 'waiting'),
    )
    if (!active) createTask(doc, 'extract', '编码重解析后等待提取', null, null, { ...doc.extractionConfigSnapshot })
    refreshReviewStatus(doc)
    persist()
    return { status: 'success', reason: `${decoded.note}；旧候选保留，提取任务已创建` }
  }

  function saveNote(
    documentId: string,
    content: string,
    options: { simulateFailure?: boolean } = {},
  ): { status: 'saved' | 'failed' } {
    const doc = getDocument(documentId)
    if (!doc) return { status: 'failed' }
    if (options.simulateFailure) {
      doc.noteStatus = 'failed'
      persist()
      return { status: 'failed' }
    }
    doc.note = content
    doc.noteStatus = 'saved'
    doc.noteSavedAt = now()
    persist()
    return { status: 'saved' }
  }

  function updateExtractionConfig(config: Partial<V1ExtractionConfig>): void {
    reading.value.extraction = { ...reading.value.extraction, ...config }
    persist()
  }

  function updateDocumentExtractionConfig(documentId: string, config: Partial<V1ExtractionConfig>): boolean {
    const doc = getDocument(documentId)
    if (!doc) return false
    doc.extractionConfigSnapshot = { ...doc.extractionConfigSnapshot, ...config }
    persist()
    return true
  }

  function updateReadingPrefs(
    input: Partial<Pick<V1ReadingPreferences, 'fontSize' | 'lineHeight' | 'width'>>,
    kind: 'pdf' | 'text' = 'text',
  ): void {
    readingProfiles.value = {
      ...readingProfiles.value,
      [kind]: { ...readingProfiles.value[kind], ...input },
    }
    reading.value = { ...reading.value, ...input }
    persist()
  }

  function resetReadingPrefs(kind: 'pdf' | 'text' = 'text'): void {
    readingProfiles.value = {
      ...readingProfiles.value,
      [kind]: defaultReadingProfiles()[kind],
    }
    reading.value = { ...reading.value, ...readingProfiles.value[kind] }
    persist()
  }

  function setDevicePrefs(input: Partial<V1ReaderDevicePreferences>): void {
    device.value = { ...device.value, ...input }
    persistDevice()
    persist()
  }

  function softDeleteDocument(documentId: string): V1DocumentOperationResult {
    const doc = getDocument(documentId)
    if (!doc) return { documentId, name: '未知文档', status: 'failure', reason: '文档不存在' }
    for (const task of tasks.value) {
      if (task.documentId === documentId && (task.status === 'running' || task.status === 'waiting')) {
        task.status = 'cancelled'
        task.stage = '文档已删除'
        task.endedAt = now()
        task.unread = true
      }
    }
    doc.deletedFromFolderId = doc.folderId
    doc.deletedAt = now()
    doc.favorite = false
    library.markDocumentSources(documentId, true)
    persist()
    return { documentId, name: doc.displayName, status: 'success', reason: '已移入回收站' }
  }

  function softDeleteDocuments(documentIds: string[]): V1DocumentOperationResult[] {
    return documentIds.map((documentId) => softDeleteDocument(documentId))
  }

  function restoreDocument(documentId: string): V1DocumentOperationResult {
    const doc = getDocument(documentId, true)
    if (!doc || !doc.deletedAt) return { documentId, name: '未知文档', status: 'failure', reason: '文档不在回收站' }
    doc.deletedAt = null
    const folder = doc.deletedFromFolderId ? getFolder(doc.deletedFromFolderId) : null
    doc.folderId = folder && !folder.deletedAt ? folder.id : null
    doc.folderNameSnapshot = doc.folderId ? folder?.name ?? null : null
    library.markDocumentSources(documentId, false)
    persist()
    return { documentId, name: doc.displayName, status: 'success', reason: '已恢复；未自动重启任务' }
  }

  function permanentDeleteDocument(documentId: string): V1DocumentOperationResult {
    const doc = getDocument(documentId, true)
    if (!doc) return { documentId, name: '未知文档', status: 'failure', reason: '文档不存在' }
    for (const task of tasks.value) {
      if (task.documentId === documentId) {
        if (task.status === 'running' || task.status === 'waiting') {
          task.status = 'cancelled'
          task.endedAt = now()
        }
        task.docDeleted = true
      }
    }
    documents.value = documents.value.filter((item) => item.id !== documentId)
    candidates.value = candidates.value.filter((candidate) => candidate.documentId !== documentId)
    library.markDocumentSources(documentId, true)
    persist()
    return { documentId, name: doc.displayName, status: 'success', reason: '已永久删除，来源快照保留' }
  }

  function emptyTrash(): V1DocumentOperationResult[] {
    return queryTrash().map((doc) => permanentDeleteDocument(doc.id))
  }

  function setQuota(bytes: number): void {
    quotaBytes.value = Math.max(0, Math.floor(bytes))
    persist()
  }

  function prepareDownload(documentId: string): { name: string; mime: string; content: string; simulated: boolean } | null {
    const doc = getDocument(documentId, true)
    if (!doc) return null
    const originalName = doc.originalName
    if (doc.kind === 'pdf') {
      return {
        name: originalName,
        mime: 'application/pdf',
        content: `模拟 PDF 下载占位：本原型未保存真实 PDF 二进制。\n${doc.displayName}`,
        simulated: true,
      }
    }
    return {
      name: originalName,
      mime: 'text/plain;charset=utf-8',
      content: doc.sourceText ?? doc.pages.map((page) => page.text ?? '').join('\n\n'),
      simulated: false,
    }
  }

  function batchDownload(documentIds: string[]): V1DocumentOperationResult[] {
    return documentIds.map((documentId) => {
      const payload = prepareDownload(documentId)
      if (!payload) return { documentId, name: '未知文档', status: 'failure', reason: '文档不存在' }
      return {
        documentId,
        name: payload.name,
        status: 'success',
        reason: payload.simulated ? '模拟 PDF 下载（无真实二进制）' : '文本下载',
      }
    })
  }

  function batchExtract(documentIds: string[]): V1DocumentOperationResult[] {
    return documentIds.map((documentId) => {
      const doc = getDocument(documentId)
      if (!doc) return { documentId, name: '未知文档', status: 'failure', reason: '文档不存在' }
      if (['unparsed', 'parsing', 'failed'].includes(doc.parseStatus)) {
        return { documentId, name: doc.displayName, status: 'failure', reason: '没有成功解析文本，不能提取' }
      }
      const active = tasks.value.some(
        (task) =>
          task.documentId === documentId &&
          task.type === 'extract' &&
          (task.status === 'running' || task.status === 'waiting'),
      )
      if (active) return { documentId, name: doc.displayName, status: 'skipped', reason: '已有活跃提取任务' }
      doc.extractStatus = 'extracting'
      doc.extractSimulatedFailure = false
      createTask(doc, 'extract', '等待提取', null, null, { ...doc.extractionConfigSnapshot })
      return { documentId, name: doc.displayName, status: 'success', reason: '已创建提取任务' }
    })
  }

  function moveDocumentsChecked(documentIds: string[], folderId: string | null): V1DocumentOperationResult[] {
    const results = moveDocuments(documentIds, folderId)
    persist()
    return results
  }

  function setDocumentDisplayName(documentId: string, name: string): { result: 'renamed' | 'invalid'; reason?: string } {
    const doc = getDocument(documentId)
    if (!doc) return { result: 'invalid', reason: '文档不存在' }
    const value = name.trim()
    if (!value) return { result: 'invalid', reason: '显示名不能为空' }
    if (value.length > 120) return { result: 'invalid', reason: '显示名过长' }
    doc.displayName = value
    persist()
    return { result: 'renamed' }
  }

  function undoBatch(documentId: string): { status: 'undone' | 'conflict' | 'expired' | 'missing'; undone: number; reason: string } {
    const records = undoRecords.value.filter(
      (record) => !record.used && record.documentId === documentId && nowMs() <= new Date(record.expiresAt).getTime(),
    )
    if (!records.length) return { status: 'missing', undone: 0, reason: '没有可撤销的 10 秒操作' }
    let undone = 0
    let conflict = false
    for (const record of records) {
      const result = undoAdd(record.id)
      if (result.status === 'undone') undone += 1
      else if (result.status === 'conflict') conflict = true
    }
    return {
      status: conflict ? 'conflict' : 'undone',
      undone,
      reason: conflict ? '部分操作已有后续依赖，保留人工处理' : `已撤销 ${undone} 项本次新建`,
    }
  }

  function closeAllOpenTasks(): void {
    for (const task of tasks.value) {
      if (task.status === 'running' || task.status === 'waiting') {
        task.status = 'cancelled'
        task.stage = '已取消'
        task.endedAt = now()
        task.unread = true
      }
    }
    persist()
  }

  function reviewSummaryAcross(): {
    pendingDocuments: number
    pendingCandidates: number
    linkPendingDocuments: number
    linkPendingCandidates: number
  } {
    return {
      pendingDocuments: pendingReviewAcrossDocuments().length,
      pendingCandidates: pendingReviewAcrossDocuments().reduce((sum, item) => sum + item.pending, 0),
      linkPendingDocuments: linkPendingAcrossDocuments().length,
      linkPendingCandidates: linkPendingAcrossDocuments().reduce((sum, item) => sum + item.pending, 0),
    }
  }

  return {
    folders,
    documents,
    candidates,
    tasks,
    undoRecords,
    quotaBytes,
    reading,
    readingProfiles,
    device,
    storageError,
    activeFolders,
    activeDocuments,
    trashedDocuments,
    usedBytes,
    availableBytes,
    autoAdvance,
    currentTimeMs: nowMs,
    setTestClock,
    setAutoAdvance,
    resetSeed,
    persist,
    getFolder,
    getDocument,
    folderName,
    validateFolderName,
    createFolder,
    renameFolder,
    deleteFolder,
    moveDocuments: moveDocumentsChecked,
    toggleFavorite,
    queryDocuments,
    queryTrash,
    candidatesFor,
    getCandidate,
    candidateCounts,
    candidateStatusLabel,
    documentStats,
    getCandidateCollectionState,
    documentCandidatesFiltered,
    updateCandidate,
    lookupCandidate,
    addManualCandidate,
    setCandidateStatus,
    addCandidateToLibrary,
    restoreTrashedAndLink,
    linkCandidateToExisting,
    batchAddCandidates,
    undoAdd,
    undoBatch,
    latestUndoFor,
    pendingReviewAcrossDocuments,
    linkPendingAcrossDocuments,
    reviewSummaryAcross,
    planImport,
    executeImport,
    cancelImportDocument,
    advanceTasks,
    runAllTasks,
    failTask,
    cancelTask,
    retryParse,
    retryExtract,
    batchExtract,
    markTasksRead,
    cleanupTaskHistory,
    taskSummary,
    closeAllOpenTasks,
    markDocumentRead,
    updateReadingPosition,
    resetReadingPosition,
    addBookmark,
    updateBookmark,
    deleteBookmark,
    saveNote,
    reparseTextEncoding,
    updateExtractionConfig,
    updateDocumentExtractionConfig,
    updateReadingPrefs,
    resetReadingPrefs,
    setDevicePrefs,
    softDeleteDocument,
    softDeleteDocuments,
    restoreDocument,
    permanentDeleteDocument,
    emptyTrash,
    setQuota,
    prepareDownload,
    batchDownload,
    setDocumentDisplayName,
  }
})
