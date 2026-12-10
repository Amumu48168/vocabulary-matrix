import type { V1ExtractionConfig } from '@/v1/documents/types'

export type V1UnifiedTaskKind = 'parse' | 'extract' | 'import' | 'export'
export type V1UnifiedTaskStatus = 'waiting' | 'running' | 'action' | 'completed' | 'failed' | 'cancelled'

export interface V1UnifiedTask {
  id: string
  kind: V1UnifiedTaskKind
  title: string
  status: V1UnifiedTaskStatus
  stage: string
  progress: number | null
  createdAt: string
  startedAt: string | null
  endedAt: string | null
  unread: boolean
  reason: string | null
  relationDeleted: boolean
  documentId?: string
  sourceTaskId?: string
  actionable?: boolean
}

export interface V1ImportRowInput {
  term: string
  partOfSpeech: string
  definition: string
}

export type V1ImportPreviewStatus =
  | 'new'
  | 'merge'
  | 'duplicate'
  | 'invalid'
  | 'lookup-missing'
  | 'trash-conflict'

export interface V1ImportPreviewRow extends V1ImportRowInput {
  id: string
  rowNumber: number
  status: V1ImportPreviewStatus
  reason: string
  existingWordId: string | null
}

export interface V1ImportCounts {
  new: number
  merge: number
  duplicate: number
  invalid: number
  lookupMissing: number
  trashConflict: number
  failed: number
  skipped: number
}

export interface V1ImportResultCounts {
  added: number
  merged: number
  duplicate: number
  failed: number
  skipped: number
}

export interface V1DataTask {
  id: string
  accountId: string
  kind: 'import' | 'export'
  title: string
  status: 'waiting' | 'running' | 'action' | 'completed' | 'failed' | 'cancelled'
  stage: string
  progress: number | null
  createdAt: string
  startedAt: string | null
  endedAt: string | null
  unread: boolean
  reason: string | null
  sourceTaskId: string | null
  // import
  fileName?: string
  format?: 'csv' | 'json'
  targetNotebookId?: string | null
  previewRows?: V1ImportPreviewRow[]
  previewCounts?: V1ImportCounts
  processedIndex?: number
  resultCounts?: V1ImportResultCounts
  // export
  ranges?: Array<'words' | 'notebooks' | 'learning'>
  exportFormat?: 'csv' | 'json'
  exportContent?: string
  exportFileName?: string
  expiresAt?: string | null
  extractionConfig?: V1ExtractionConfig | null
}

export interface V1ImportResult extends V1ImportResultCounts {
  taskId: string
  fileName: string
  status: V1DataTask['status']
  reason?: string
}

export interface V1ExportResult {
  taskId: string
  fileName: string
  content: string
  mime: string
  expiresAt: string
}
