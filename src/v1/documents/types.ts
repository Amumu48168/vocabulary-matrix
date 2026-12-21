export type V1DocumentKind = 'pdf' | 'txt' | 'paste'

export type V1ParseStatus = 'unparsed' | 'parsing' | 'success' | 'partial' | 'failed'
export type V1ExtractStatus = 'not-extracted' | 'extracting' | 'success' | 'failed' | 'cancelled'
export type V1DocumentReviewStatus = 'not-started' | 'reviewing' | 'completed'

export interface V1DocumentPage {
  layout?: {width:number; height:number; boxes:number[][]}
  index: number
  label: string
  /** 解析后的可读文本；null 表示扫描/无文本页。 */
  text: string | null
  parseStatus: 'success' | 'failed' | 'pending'
  failureReason?: string
  /** PDF 原型明确标识为模拟页/样例文本层。 */
  simulated: boolean
}

export interface V1DocumentReadingPosition {
  pageIndex: number
  textOffset: number
  scrollTop: number
}

export interface V1DocumentBookmark {
  id: string
  pageIndex: number
  textOffset: number
  name: string
  createdAt: string
}

export interface V1Document {
  id: string
  displayName: string
  originalName: string
  kind: V1DocumentKind
  sizeBytes: number
  folderId: string | null
  folderNameSnapshot: string | null
  favorite: boolean
  contentIdentity: string
  /** 原文字节只保存合成/小文本；大型/PDF 原件只保留元数据与明确模拟页。 */
  sourceText: string | null
  originalStored: boolean
  pages: V1DocumentPage[]
  outline: Array<{ title: string; pageIndex: number; children?: Array<{ title: string; pageIndex: number }> }>
  parseStatus: V1ParseStatus
  parseFailedPages: number[]
  parseFailureReason: string | null
  extractStatus: V1ExtractStatus
  extractFailureReason: string | null
  reviewStatus: V1DocumentReviewStatus
  candidateIds: string[]
  extractionConfigSnapshot: V1ExtractionConfig
  importedAt: string
  lastReadAt: string | null
  readingPosition: V1DocumentReadingPosition
  bookmarks: V1DocumentBookmark[]
  note: string
  noteStatus: 'idle' | 'saving' | 'saved' | 'failed'
  noteSavedAt: string | null
  textEncoding: string | null
  encodingNote: string | null
  encodingSimulated: boolean
  sourceBytesBase64: string | null
  parseSimulatedFailure: boolean
  extractSimulatedFailure: boolean
  deletedAt: string | null
  deletedFromFolderId: string | null
  contentScenario: 'normal' | 'partial' | 'scanned' | 'empty'
}

export interface V1DocumentFolder {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export type V1CandidateStatus = 'pending' | 'included' | 'linked' | 'ignored' | 'link-pending'

export interface V1CandidateOccurrence {
  id: string
  pageIndex: number
  pageLabel: string
  startOffset: number
  endOffset: number
  sentence: string
  excerpt: string
}

export interface V1ExtractionConfig {
  ignoreStopwords: boolean
  ignoreProperNouns: boolean
  includePhrases: boolean
  includeInflections: boolean
}

export interface V1DocumentCandidate {
  id: string
  documentId: string
  term: string
  lemma: string
  originalTerm: string
  originalLemma: string
  partOfSpeech: string
  definition: string
  definitionSource: string
  lookupState: 'success' | 'unknown' | 'failed'
  occurrences: V1CandidateOccurrence[]
  selectedOccurrenceId: string
  status: V1CandidateStatus
  wordId: string | null
  linkError: string | null
  manuallyAdded: boolean
  corrected: boolean
  createdAt: string
  updatedAt: string
}

export type V1DocumentTaskType = 'parse' | 'extract'
export type V1DocumentTaskStatus = 'waiting' | 'running' | 'completed' | 'failed' | 'cancelled'

export interface V1DocumentTask {
  id: string
  documentId: string
  documentName: string
  type: V1DocumentTaskType
  status: V1DocumentTaskStatus
  stage: string
  progress: number | null
  createdAt: string
  startedAt: string | null
  endedAt: string | null
  unread: boolean
  failureReason: string | null
  retryOf: string | null
  configSnapshot: V1ExtractionConfig | null
  pageIndexes: number[] | null
  docDeleted: boolean
}

export interface V1DocumentOperationResult {
  documentId: string
  name: string
  status: 'success' | 'failure' | 'skipped'
  reason: string
}

export interface V1DocumentUndoRecord {
  id: string
  batchId: string
  sequence: number
  documentId: string
  candidateIds: string[]
  wordIds: string[]
  createdWordIds: string[]
  addedSources: Array<{ wordId: string; sourceId: string }>
  addedNotebookLinks: Array<{ wordId: string; notebookId: string }>
  candidateSnapshots: Record<string, string>
  wordSnapshots: Record<string, string>
  createdAt: string
  expiresAt: string
  used: boolean
}

export interface V1DocumentFilters {
  folderId: 'all' | 'favorites' | 'uncategorized' | string
  query: string
  kinds: V1DocumentKind[]
  parse: V1ParseStatus | 'all'
  extract: V1ExtractStatus | 'all'
  review: V1DocumentReviewStatus | 'all'
  sort: 'recent' | 'imported' | 'name' | 'size' | 'review'
  direction: 'asc' | 'desc'
}

export interface V1ImportInput {
  name: string
  kind: V1DocumentKind
  sizeBytes: number
  text?: string | null
  folderId?: string | null
  passwordProtected?: boolean
  simulateParseFailure?: boolean
  simulateExtractFailure?: boolean
  contentScenario?: 'normal' | 'partial' | 'scanned' | 'empty'
  textEncoding?: string | null
  encodingNote?: string | null
  encodingSimulated?: boolean
  bytesBase64?: string | null
  contentIdentity?: string | null
}

export interface V1ImportPlanItem {
  input: V1ImportInput
  status: 'ready' | 'invalid' | 'duplicate-content' | 'duplicate-trash' | 'quota'
  reason: string | null
  existingDocumentId: string | null
  existingTrashId: string | null
  contentIdentity: string | null
}

export interface V1ImportResolvedItem {
  input: V1ImportInput
  action: 'import' | 'open-existing' | 'independent' | 'restore-trash' | 'skip'
}

export interface V1ImportResult {
  items: V1DocumentOperationResult[]
  createdDocumentIds: string[]
  usedBytes: number
}
