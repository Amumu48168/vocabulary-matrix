import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { accountStorageKey, getActiveAccountId } from '@/v1/account/context'
import { canWriteAccountScope, peekSession } from '@/v1/account/service'
import { V1_LEXICON } from '@/v1/documents/fixtures'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { makeUniqueId } from '@/v1/utils/id'
import { generateExportContent, type V1ExportFormat, type V1ExportRange } from '@/v1/data/export-file'
import type { V1ImportCounts, V1ImportPreviewRow, V1ImportResult, V1ImportRowInput, V1DataTask, V1UnifiedTask } from './types'
import type { V1Word } from '@/v1/types'

const STORAGE_KEY = 'vm-v1-data-tasks-v1'
const STORAGE_VERSION = 1
const HISTORY_DAYS = 30

interface DataTaskDisk {
  version: number
  tasks: V1DataTask[]
}

function readDisk(): V1DataTask[] {
  try {
    const raw = localStorage.getItem(accountStorageKey(STORAGE_KEY))
    if (!raw) return []
    const parsed = JSON.parse(raw) as DataTaskDisk
    if (!parsed || parsed.version !== STORAGE_VERSION || !Array.isArray(parsed.tasks)) return []
    return parsed.tasks
  } catch {
    return []
  }
}

function emptyCounts(): V1ImportCounts {
  return { new: 0, merge: 0, duplicate: 0, invalid: 0, lookupMissing: 0, trashConflict: 0, failed: 0, skipped: 0 }
}

function normalized(value: string): string {
  return value.trim().toLowerCase()
}

export const useV1TaskCenterStore = defineStore('v1-task-center', () => {
  const library = useV1LibraryStore()
  const learning = useV1LearningStore()
  const documents = useV1DocumentStore()
  const accountId = getActiveAccountId()
  const dataTasks = ref<V1DataTask[]>(readDisk().filter((task) => task.accountId === accountId))
  const clockOverrideMs = ref<number | null>(null)
  const autoAdvance = ref(true)
  const lastError = ref('')

  const dataTaskSummary = computed(() => ({
    running: dataTasks.value.filter((task) => task.status === 'running').length,
    waiting: dataTasks.value.filter((task) => task.status === 'waiting').length,
    action: dataTasks.value.filter((task) => task.status === 'action').length,
    unread: dataTasks.value.filter((task) => task.unread).length,
  }))

  function nowMs(): number {
    return clockOverrideMs.value ?? Date.now()
  }

  function nowIso(): string {
    return new Date(nowMs()).toISOString()
  }

  function persist(): boolean {
    if (!canWriteAccountScope(accountId)) return false
    try {
      localStorage.setItem(
        accountStorageKey(STORAGE_KEY, accountId),
        JSON.stringify({ version: STORAGE_VERSION, tasks: dataTasks.value } satisfies DataTaskDisk),
      )
      return true
    } catch {
      lastError.value = '模拟数据任务存储写入失败'
      return false
    }
  }

  function setTestClock(iso: string | null): void {
    clockOverrideMs.value = iso ? new Date(iso).getTime() : null
  }

  function setAutoAdvance(value: boolean): void {
    autoAdvance.value = value
  }

  function cleanupHistory(): void {
    const cutoff = nowMs() - HISTORY_DAYS * 24 * 60 * 60 * 1000
    const before = dataTasks.value.length
    dataTasks.value = dataTasks.value.filter((task) => {
      if (task.status !== 'completed' && task.status !== 'failed' && task.status !== 'cancelled') return true
      return new Date(task.endedAt ?? task.createdAt).getTime() >= cutoff
    })
    if (dataTasks.value.length !== before) persist()
  }

  function activeImportTask(): V1DataTask | undefined {
    return dataTasks.value.find(
      (task) => task.kind === 'import' && (task.status === 'waiting' || task.status === 'running' || task.status === 'action'),
    )
  }

  function previewCounts(rows: V1ImportPreviewRow[]): V1ImportCounts {
    const counts = emptyCounts()
    for (const row of rows) {
      if (row.status === 'new') counts.new += 1
      else if (row.status === 'merge') counts.merge += 1
      else if (row.status === 'duplicate') counts.duplicate += 1
      else if (row.status === 'invalid') counts.invalid += 1
      else if (row.status === 'lookup-missing') counts.lookupMissing += 1
      else if (row.status === 'trash-conflict') counts.trashConflict += 1
    }
    return counts
  }

  function buildPreview(rows: V1ImportRowInput[], targetNotebookId: string | null): V1ImportPreviewRow[] {
    const seen = new Map<string, Set<string>>()
    const validNotebook = targetNotebookId ? library.getNotebook(targetNotebookId) : undefined
    return rows.map((input, index) => {
      const term = input.term.trim()
      const definition = input.definition.trim()
      const partOfSpeech = input.partOfSpeech.trim() || '—'
      const row: V1ImportPreviewRow = {
        id: makeUniqueId('v1-import-row'),
        rowNumber: index + 1,
        term,
        partOfSpeech,
        definition,
        status: 'new',
        reason: '',
        existingWordId: null,
      }
      if (!term) {
        row.status = 'invalid'
        row.reason = '词/短语不能为空'
        return row
      }
      const trashed = library.trashedWords.find((word) => normalized(word.term) === normalized(term))
      if (trashed) {
        row.status = 'trash-conflict'
        row.existingWordId = trashed.id
        row.reason = '词汇在回收站，需先恢复或明确冲突处理；导入不会静默复活'
        return row
      }
      let resolvedDefinition = definition
      let lookupNote = ''
      if (!resolvedDefinition) {
        const lookup = V1_LEXICON[normalized(term)]
        if (lookup) {
          resolvedDefinition = lookup.definition
          lookupNote = '模拟词典已补全，请人工核对'
          row.definition = resolvedDefinition
        } else {
          row.status = 'lookup-missing'
          row.reason = '缺少释义且模拟词典未知，请人工补充或跳过'
          return row
        }
      }
      const active = library.activeWords.find((word) => normalized(word.term) === normalized(term))
      if (validNotebook === undefined && targetNotebookId) {
        row.status = 'invalid'
        row.reason = '目标单词本已失效'
        return row
      }
      const key = JSON.stringify([normalized(term), normalized(resolvedDefinition)])
      const pos = normalized(partOfSpeech === '—' ? '' : partOfSpeech)
      const prior = seen.get(key) ?? new Set<string>()
      if (pos ? prior.has(pos) : prior.size > 0) {
        row.status = 'duplicate'
        row.reason = '本次文件内重复（词、释义及明确词性一致）'
        return row
      }
      prior.add(pos)
      seen.set(key, prior)
      if (!active) {
        row.status = 'new'
        row.reason = lookupNote || '将新增词汇'
        return row
      }
      row.existingWordId = active.id
      const existing = active.definitions
        .filter((item) => !item.deletedAt)
        .some((item) => normalized(item.text) === normalized(resolvedDefinition) && (!pos || (item.partOfSpeech !== undefined && normalized(item.partOfSpeech ?? '') === pos)))
      if (existing) {
        row.status = 'duplicate'
        row.reason = '词库已有相同词、释义及明确词性，跳过'
      } else {
        row.status = 'merge'
        row.reason = lookupNote || '将增量合并释义，不覆盖系统/人工释义、熟练度和历史'
      }
      return row
    })
  }

  function createImportTask(input: {
    fileName: string
    format: 'csv' | 'json'
    rows: V1ImportRowInput[]
    targetNotebookId: string | null
  }): { status: 'created'; task: V1DataTask } | { status: 'failed'; reason: string } {
    if (activeImportTask()) return { status: 'failed', reason: '每账户同时只能有一个进行中的词汇导入' }
    const previewRows = buildPreview(input.rows, input.targetNotebookId)
    const task: V1DataTask = {
      id: makeUniqueId('v1-import-task'),
      accountId,
      kind: 'import',
      title: `导入词汇 · ${input.fileName}`,
      status: 'waiting',
      stage: '等待模拟校验',
      progress: null,
      createdAt: nowIso(),
      startedAt: null,
      endedAt: null,
      unread: false,
      reason: null,
      sourceTaskId: null,
      fileName: input.fileName,
      format: input.format,
      targetNotebookId: input.targetNotebookId,
      previewRows,
      previewCounts: previewCounts(previewRows),
      processedIndex: 0,
    }
    dataTasks.value = [task, ...dataTasks.value]
    persist()
    return { status: 'created', task }
  }

  function getDataTask(id: string): V1DataTask | undefined {
    return dataTasks.value.find((task) => task.id === id && task.accountId === accountId)
  }

  function updateImportRow(taskId: string, rowId: string, patch: Partial<V1ImportPreviewRow>): boolean {
    const task = getDataTask(taskId)
    if (!task || task.kind !== 'import' || task.status !== 'action') return false
    const row = task.previewRows?.find((item) => item.id === rowId)
    if (!row) return false
    Object.assign(row, patch)
    if (row.definition.trim() && row.status === 'lookup-missing') {
      row.status = library.activeWords.some((word) => normalized(word.term) === normalized(row.term)) ? 'merge' : 'new'
      row.reason = '人工补充释义，等待确认'
    }
    task.previewCounts = previewCounts(task.previewRows ?? [])
    persist()
    return true
  }

  function confirmImportTask(taskId: string): { status: 'started' | 'failed'; reason?: string } {
    const task = getDataTask(taskId)
    if (!task || task.kind !== 'import' || task.status !== 'action') return { status: 'failed', reason: '任务不处于待操作状态' }
    if (task.targetNotebookId) {
      const notebook = library.getNotebook(task.targetNotebookId)
      if (!notebook || notebook.deletedAt) {
        task.status = 'failed'
        task.stage = '目标单词本已失效'
        task.reason = '目标单词本已删除或失效，请重新选择后重试'
        task.endedAt = nowIso()
        task.unread = true
        persist()
        return { status: 'failed', reason: task.reason }
      }
    }
    task.status = 'running'
    task.stage = '写入共享词库（逐项真实结果）'
    task.startedAt = nowIso()
    task.processedIndex = 0
    task.progress = 0
    task.resultCounts = { added: 0, merged: 0, duplicate: 0, failed: 0, skipped: 0 }
    task.reason = null
    persist()
    return { status: 'started' }
  }

  function importRow(task: V1DataTask, row: V1ImportPreviewRow): 'added' | 'merged' | 'duplicate' | 'failed' | 'skipped' {
    if (row.status === 'invalid') return 'failed'
    if (row.status === 'lookup-missing') return row.definition.trim() ? 'failed' : 'skipped'
    if (row.status === 'trash-conflict') return 'skipped'
    if (row.status === 'duplicate') return 'duplicate'
    const definition = row.definition.trim()
    if (!definition) return 'skipped'
    const active = library.activeWords.find((word) => normalized(word.term) === normalized(row.term))
    let wordId = active?.id ?? ''
    let outcome: 'added' | 'merged' = 'merged'
    if (!active) {
      const created = library.addWord({
        term: row.term,
        partOfSpeech: row.partOfSpeech,
        definitions: [definition],
        notebookId: task.targetNotebookId ?? null,
      })
      wordId = created.wordId
      outcome = 'added'
    } else {
      const pos = normalized(row.partOfSpeech === '—' ? '' : row.partOfSpeech)
      const hasDefinition = active.definitions
        .filter((item) => !item.deletedAt)
        .some((item) => normalized(item.text) === normalized(definition) && (!pos || (item.partOfSpeech !== undefined && normalized(item.partOfSpeech ?? '') === pos)))
      if (hasDefinition) return 'duplicate'
      library.addDefinition(active.id, definition, row.partOfSpeech)
      if (task.targetNotebookId) library.addWordToNotebook(active.id, task.targetNotebookId)
    }
    library.addSource(wordId, {
      id: makeUniqueId('v1-source-import'),
      title: `词汇导入 · ${task.fileName ?? '文件'}`,
      location: `${String(task.format).toUpperCase()} 第 ${row.rowNumber} 行`,
      excerpt: definition,
    })
    return outcome
  }

  function advanceImportWrite(task: V1DataTask): void {
    const rows = task.previewRows ?? []
    const batch = 5
    const counts = task.resultCounts ?? { added: 0, merged: 0, duplicate: 0, failed: 0, skipped: 0 }
    let index = task.processedIndex ?? 0
    let processed = 0
    while (index < rows.length && processed < batch) {
      const row = rows[index]
      const result = importRow(task, row)
      counts[result] += 1
      index += 1
      processed += 1
    }
    task.processedIndex = index
    task.resultCounts = counts
    task.progress = rows.length ? Math.round((index / rows.length) * 100) : 100
    if (index >= rows.length) {
      task.status = 'completed'
      task.stage = '导入完成'
      task.endedAt = nowIso()
      task.unread = true
      task.reason = `新增 ${counts.added}，合并 ${counts.merged}，重复 ${counts.duplicate}，失败 ${counts.failed}，跳过 ${counts.skipped}`
    }
    persist()
  }

  function advance(force = false): void {
    if ((!autoAdvance.value && !force) || !canWriteAccountScope(accountId)) return
    const currentAccount = getActiveAccountId()
    for (const task of dataTasks.value) {
      if (task.accountId !== currentAccount) continue
      if (task.status === 'waiting') {
        task.status = 'running'
        task.startedAt = nowIso()
        task.stage = task.kind === 'import' ? '校验文件与模拟词典' : '生成导出文件'
        task.progress = null
        continue
      }
      if (task.status === 'running') {
        if (task.kind === 'import') {
          if ((task.processedIndex ?? 0) === 0 && task.stage === '校验文件与模拟词典') {
            task.status = 'action'
            task.stage = '待确认导入'
            task.progress = 100
            task.unread = true
            task.reason = '预览已生成，等待确认写入'
            continue
          }
          advanceImportWrite(task)
        } else {
          completeExport(task)
        }
      }
    }
    persist()
    cleanupHistory()
  }

  function completeExport(task: V1DataTask): void {
    const range = (task.ranges?.[0] ?? 'words') as V1ExportRange
    const format = (task.exportFormat ?? 'csv') as V1ExportFormat
    const generated = generateExportContent({
      range,
      format,
      words: library.words,
      notebooks: library.notebooks,
      sessions: learning.sessions,
      events: learning.stored.events,
      exportedAt: nowIso(),
    })
    task.exportContent = generated.content
    task.exportFileName = generated.fileName
    task.status = 'completed'
    task.stage = '导出文件已生成'
    task.progress = 100
    task.endedAt = nowIso()
    task.expiresAt = new Date(Date.parse(task.endedAt) + 24 * 60 * 60 * 1000).toISOString()
    task.unread = true
    task.reason = `范围：${range} · 格式：${format.toUpperCase()} · 文件保留 24 小时`
  }

  function createExportTask(input: {
    ranges: V1ExportRange[]
    format: V1ExportFormat
  }): { status: 'created'; task: V1DataTask } | { status: 'failed'; reason: string } {
    const ranges = [...new Set(input.ranges)]
    if (!ranges.length) return { status: 'failed', reason: '至少选择一个导出范围' }
    if (ranges.length > 1) return { status: 'failed', reason: '原型一次导出一个范围，避免打包 ZIP 的假实现' }
    const task: V1DataTask = {
      id: makeUniqueId('v1-export-task'),
      accountId,
      kind: 'export',
      title: `导出数据 · ${ranges[0]} · ${input.format.toUpperCase()}`,
      status: 'waiting',
      stage: '等待模拟导出',
      progress: null,
      createdAt: nowIso(),
      startedAt: null,
      endedAt: null,
      unread: false,
      reason: null,
      sourceTaskId: null,
      ranges,
      exportFormat: input.format,
      expiresAt: null,
    }
    dataTasks.value = [task, ...dataTasks.value]
    persist()
    return { status: 'created', task }
  }

  function downloadExport(taskId: string): { status: 'success'; fileName: string; content: string; mime: string } | { status: 'failed'; reason: string } {
    const task = getDataTask(taskId)
    if (!task || task.kind !== 'export') return { status: 'failed', reason: '导出任务不存在' }
    const session = peekSession()
    if (session.status !== 'valid' || session.account.id !== task.accountId || session.account.id !== getActiveAccountId()) {
      return { status: 'failed', reason: '文件所有权校验失败或会话已失效' }
    }
    if (task.status !== 'completed' || !task.exportContent) return { status: 'failed', reason: '导出文件尚未生成' }
    if (task.expiresAt && new Date(task.expiresAt).getTime() <= nowMs()) {
      return { status: 'failed', reason: '导出文件已过期（保留 24 小时），请重新生成' }
    }
    const mime = task.exportFormat === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8'
    return { status: 'success', fileName: task.exportFileName ?? 'export.txt', content: task.exportContent, mime }
  }

  function regenerateExport(taskId: string): { status: 'created'; task: V1DataTask } | { status: 'failed'; reason: string } {
    const source = getDataTask(taskId)
    if (!source || source.kind !== 'export') return { status: 'failed', reason: '导出任务不存在' }
    return createExportTask({ ranges: source.ranges ?? ['words'], format: source.exportFormat ?? 'csv' })
  }

  function cancelDataTask(taskId: string): boolean {
    const task = getDataTask(taskId)
    if (!task || (task.status !== 'waiting' && task.status !== 'running' && task.status !== 'action')) return false
    task.status = 'cancelled'
    task.stage = '已取消'
    task.endedAt = nowIso()
    task.unread = true
    if (task.kind === 'import') {
      task.reason = `已取消，保留已成功写入的逐项结果；${task.resultCounts ? `新增 ${task.resultCounts.added}，合并 ${task.resultCounts.merged}` : '尚无写入'}`
    } else {
      task.reason = '已取消，不生成文件'
    }
    persist()
    return true
  }

  function retryDataTask(taskId: string): { status: 'created'; task: V1DataTask } | { status: 'failed'; reason: string } {
    const source = getDataTask(taskId)
    if (!source) return { status: 'failed', reason: '任务不存在' }
    if (source.kind === 'export') {
      const regenerated = regenerateExport(taskId)
      if (regenerated.status === 'created') {
        regenerated.task.sourceTaskId = taskId
        persist()
      }
      return regenerated
    }
    if (activeImportTask()) return { status: 'failed', reason: '已有进行中的词汇导入' }
    const rows = (source.previewRows ?? []).map((row) => ({
      term: row.term,
      partOfSpeech: row.partOfSpeech,
      definition: row.definition,
    }))
    const created = createImportTask({
      fileName: source.fileName ?? 'retry.csv',
      format: source.format ?? 'csv',
      rows,
      targetNotebookId: source.targetNotebookId ?? null,
    })
    if (created.status === 'created') {
      created.task.sourceTaskId = taskId
      persist()
    }
    return created
  }

  function resetDataTasks(): void {
    dataTasks.value = []
    persist()
  }

  function markDataTasksRead(): void {
    for (const task of dataTasks.value) task.unread = false
    persist()
  }

  function removeDataHistory(taskId: string): boolean {
    const task = getDataTask(taskId)
    if (!task || (task.status !== 'completed' && task.status !== 'failed' && task.status !== 'cancelled')) return false
    dataTasks.value = dataTasks.value.filter((item) => item.id !== taskId)
    persist()
    return true
  }

  function clearDataHistory(): number {
    const before = dataTasks.value.length
    dataTasks.value = dataTasks.value.filter(
      (task) => task.status !== 'completed' && task.status !== 'failed' && task.status !== 'cancelled',
    )
    persist()
    return before - dataTasks.value.length
  }

  function documentUnifiedTasks(): V1UnifiedTask[] {
    return documents.tasks.map((task) => {
      const doc = documents.getDocument(task.documentId, true)
      const relationDeleted = task.docDeleted || !doc || Boolean(doc.deletedAt)
      const status =
        task.status === 'waiting'
          ? 'waiting'
          : task.status === 'running'
            ? 'running'
            : task.status === 'completed'
              ? 'completed'
              : task.status === 'failed'
                ? 'failed'
                : 'cancelled'
      return {
        id: task.id,
        kind: task.type,
        title: task.documentName,
        status,
        stage: task.stage,
        progress: task.progress,
        createdAt: task.createdAt,
        startedAt: task.startedAt,
        endedAt: task.endedAt,
        unread: task.unread,
        reason: task.failureReason,
        relationDeleted,
        documentId: task.documentId,
        sourceTaskId: task.retryOf ?? undefined,
      }
    })
  }

  function dataUnifiedTasks(): V1UnifiedTask[] {
    return dataTasks.value.map((task) => ({
      id: task.id,
      kind: task.kind,
      title: task.title,
      status: task.status,
      stage: task.stage,
      progress: task.progress,
      createdAt: task.createdAt,
      startedAt: task.startedAt,
      endedAt: task.endedAt,
      unread: task.unread,
      reason: task.reason,
      relationDeleted: false,
      actionable: task.status === 'action',
    }))
  }

  const unifiedTasks = computed(() => [...documentUnifiedTasks(), ...dataUnifiedTasks()])

  const summary = computed(() => ({
    running: unifiedTasks.value.filter((task) => task.status === 'running').length,
    waiting: unifiedTasks.value.filter((task) => task.status === 'waiting').length,
    action: unifiedTasks.value.filter((task) => task.status === 'action').length,
    unread: unifiedTasks.value.filter((task) => task.unread).length,
    history: unifiedTasks.value.filter(
      (task) => task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled',
    ).length,
  }))

  function tasksFor(tab: 'running' | 'waiting' | 'action' | 'history', typeFilter: 'all' | 'parse' | 'extract' | 'import' | 'export'): V1UnifiedTask[] {
    const list = unifiedTasks.value.filter((task) => {
      if (typeFilter !== 'all' && task.kind !== typeFilter) return false
      if (tab === 'running') return task.status === 'running'
      if (tab === 'waiting') return task.status === 'waiting'
      if (tab === 'action') return task.status === 'action'
      return task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled'
    })
    return list.sort((a, b) => {
      if (tab === 'running') return new Date(a.startedAt ?? a.createdAt).getTime() - new Date(b.startedAt ?? b.createdAt).getTime()
      if (tab === 'waiting') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      if (tab === 'action') return new Date(b.endedAt ?? b.createdAt).getTime() - new Date(a.endedAt ?? a.createdAt).getTime()
      return new Date(b.endedAt ?? b.createdAt).getTime() - new Date(a.endedAt ?? a.createdAt).getTime()
    })
  }

  function markAllRead(): void {
    documents.markTasksRead()
    markDataTasksRead()
  }

  function cancelUnified(taskId: string): boolean {
    if (documents.tasks.some((task) => task.id === taskId)) {
      documents.cancelTask(taskId)
      return true
    }
    return cancelDataTask(taskId)
  }

  function removeHistory(taskId: string): boolean {
    if (getDataTask(taskId)) return removeDataHistory(taskId)
    return documents.deleteTaskHistory(taskId)
  }

  function clearHistory(): number {
    const own = clearDataHistory()
    const docs = documents.clearTaskHistory()
    return own + docs
  }

  function retryUnified(taskId: string): { status: 'created' | 'failed'; reason?: string } {
    const own = getDataTask(taskId)
    if (own) return retryDataTask(taskId)
    const docTask = documents.tasks.find((task) => task.id === taskId)
    if (!docTask) return { status: 'failed', reason: '任务不存在' }
    const doc = documents.getDocument(docTask.documentId, true)
    if (!doc || doc.deletedAt) return { status: 'failed', reason: '关联文档已删除，不能重试' }
    if (docTask.type === 'parse') documents.retryParse(doc.id)
    else documents.retryExtract(doc.id)
    return { status: 'created' }
  }

  function activeImport(): V1DataTask | undefined {
    return activeImportTask()
  }

  function lastImportResult(taskId: string): V1ImportResult | undefined {
    const task = getDataTask(taskId)
    if (!task || task.kind !== 'import') return undefined
    return {
      taskId: task.id,
      fileName: task.fileName ?? '',
      status: task.status,
      reason: task.reason ?? undefined,
      added: task.resultCounts?.added ?? 0,
      merged: task.resultCounts?.merged ?? 0,
      duplicate: task.resultCounts?.duplicate ?? 0,
      failed: task.resultCounts?.failed ?? 0,
      skipped: task.resultCounts?.skipped ?? 0,
    }
  }

  function activeOrRecentImport(): V1DataTask | undefined {
    return dataTasks.value.find((task) => task.kind === 'import')
  }

  cleanupHistory()

  return {
    dataTasks,
    summary,
    unifiedTasks,
    dataTaskSummary,
    autoAdvance,
    lastError,
    setTestClock,
    setAutoAdvance,
    advance,
    createImportTask,
    createExportTask,
    confirmImportTask,
    downloadExport,
    regenerateExport,
    cancelDataTask,
    retryDataTask,
    markDataTasksRead,
    removeDataHistory,
    clearDataHistory,
    getDataTask,
    updateImportRow,
    tasksFor,
    markAllRead,
    cancelUnified,
    removeHistory,
    clearHistory,
    retryUnified,
    activeImport,
    lastImportResult,
    activeOrRecentImport,
    cleanupHistory,
    resetDataTasks,
  }
})
