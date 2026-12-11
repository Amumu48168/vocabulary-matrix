/**
 * D4 规则与共享 store 直接测试。
 * 使用开发测试桥、确定性时钟与合成夹具，不连接真实解析/词典/后端。
 */
import { writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const results = []
function record(name, pass, detail = '') {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
const page = targets.find((target) => target.type === 'page')
if (!page) throw new Error('没有找到 Chrome page target')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (!message.id) return
  const callback = pending.get(message.id)
  if (!callback) return
  pending.delete(message.id)
  if (message.error) callback.reject(new Error(message.error.message))
  else callback.resolve(message.result)
}
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = () => reject(new Error('CDP 连接失败'))
})
function send(method, params = {}) {
  const requestId = ++id
  return new Promise((resolve, reject) => {
    pending.set(requestId, { resolve, reject })
    ws.send(JSON.stringify({ id: requestId, method, params }))
  })
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
  return response.result.value
}
await send('Page.enable')
await send('Network.enable')
await send('Network.setCacheDisabled', { cacheDisabled: true })
await send('Page.navigate', { url: `${BASE_URL}/v1/documents` })
await new Promise((resolve) => setTimeout(resolve, 1500))

const T0 = '2026-12-10T02:00:00.000Z'
const reset = async () =>
  evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    if (!b || !b.documents) return false
    b.library.resetSeed()
    b.learning.resetAll()
    b.documents.resetSeed()
    b.documents.setAutoAdvance(false)
    b.documents.setTestClock(${JSON.stringify(T0)})
    return true
  })()`)
const evalD = (body) => evaluate(`(() => { const b = window.__VM_V1_TEST__; const d = b.documents; ${body} })()`)

await reset()
const seeded = await evalD(`
  return {
    active: d.activeDocuments.length,
    trash: d.trashedDocuments.length,
    candidates: d.candidates.length,
    folders: d.activeFolders.length,
    used: d.usedBytes,
    tasks: d.tasks.length,
    reading: d.reading,
  }
`)
record(
  'D4：合成文档库/文件夹/候选/任务种子可用',
  seeded.active >= 4 && seeded.trash >= 1 && seeded.candidates > 0 && seeded.folders >= 2 && seeded.used > 0,
  JSON.stringify(seeded),
)

const folder = await evalD(`
  const created = d.createFolder('测试文件夹')
  const duplicate = d.createFolder('测试文件夹')
  const reserved = d.createFolder('未分类')
  const renamed = d.renameFolder(created.folder.id, '测试改名')
  const target = d.activeDocuments[0]
  const moved = d.moveDocuments([target.id], created.folder.id)
  const deleted = d.deleteFolder(created.folder.id)
  const after = d.getDocument(target.id)
  return { created, duplicate, reserved, renamed, moved, deleted, folderId: after.folderId, name: after.displayName }
`)
record(
  'D4：文件夹唯一/保留名校验，删除文件夹移动文档到未分类',
  folder.created.result === 'created' &&
    folder.duplicate.result === 'invalid' &&
    folder.reserved.result === 'invalid' &&
    folder.renamed.result === 'renamed' &&
    folder.moved[0].status === 'success' &&
    folder.deleted === 1 &&
    folder.folderId === null,
  JSON.stringify(folder),
)

const imported = await evalD(`
  const input = { name: '导入测试.txt', kind: 'txt', sizeBytes: 1200, text: 'A resilient team can mitigate risk. The manager should scrutinize evidence and allocate resources. In context, transparency is beneficial.' }
  const plan = d.planImport([input], null)
  const result = d.executeImport(plan, [{ action: 'import' }], null)
  d.runAllTasks(20)
  const doc = d.getDocument(result.createdDocumentIds[0])
  const counts = d.candidateCounts(doc.id)
  return { plan: plan[0], result, parse: doc.parseStatus, extract: doc.extractStatus, review: doc.reviewStatus, counts, pages: doc.pages.length }
`)
record(
  'D4：TXT 导入后解析/提取/候选/审核状态联动',
  imported.plan.status === 'ready' &&
    imported.result.items[0].status === 'success' &&
    imported.parse === 'success' &&
    imported.extract === 'success' &&
    imported.counts.total > 0 &&
    imported.counts.completion === 0 &&
    imported.review === 'reviewing',
  JSON.stringify(imported),
)

const duplicate = await evalD(`
  const input = { name: '导入测试.txt', kind: 'txt', sizeBytes: 1200, text: 'A resilient team can mitigate risk. The manager should scrutinize evidence and allocate resources. In context, transparency is beneficial.' }
  const plan = d.planImport([input], null)
  return { status: plan[0].status, existing: plan[0].existingDocumentId, reason: plan[0].reason }
`)
record('D4：内容重复识别并关联已有文档', duplicate.status === 'duplicate-content' && Boolean(duplicate.existing), JSON.stringify(duplicate))

const rejected = await evalD(`
  const passwordPlan = d.planImport([{ name: 'secret.pdf', kind: 'pdf', sizeBytes: 1000, passwordProtected: true }], null)
  const tooLarge = d.planImport([{ name: 'big.txt', kind: 'txt', sizeBytes: 6 * 1024 * 1024, text: 'x' }], null)
  const empty = d.planImport([{ name: 'empty.txt', kind: 'txt', sizeBytes: 1, text: '  ' }], null)
  const before = d.documents.length
  d.executeImport(passwordPlan, [{ action: 'import' }], null)
  return { password: passwordPlan[0], tooLarge: tooLarge[0], empty: empty[0], noNewDoc: d.documents.length === before }
`)
record(
  'D4：密码/超限/空内容拒绝且不创建记录',
  rejected.password.status === 'invalid' &&
    rejected.tooLarge.status === 'invalid' &&
    rejected.empty.status === 'invalid' &&
    rejected.noNewDoc,
  JSON.stringify(rejected),
)

const partial = await evalD(`
  const input = { name: 'partial-fixture.pdf', kind: 'pdf', sizeBytes: 2000, contentScenario: 'partial', contentIdentity: 'fixture:partial-pdf' }
  const plan = d.planImport([input], null)
  const result = d.executeImport(plan, [{ action: 'import' }], null)
  d.runAllTasks(20)
  const doc = d.getDocument(result.createdDocumentIds[0])
  return {
    parse: doc.parseStatus,
    failedPages: doc.parseFailedPages.length,
    page2: doc.pages[1].text === null,
    extract: doc.extractStatus,
    candidates: d.candidateCounts(doc.id).total,
    simulated: doc.pages.every((page) => page.simulated),
  }
`)
record(
  'D4：部分解析保留成功页/失败页并从未失败页提取',
  partial.parse === 'partial' && partial.failedPages >= 1 && partial.page2 && partial.extract === 'success' && partial.simulated,
  JSON.stringify(partial),
)

const scanned = await evalD(`
  const result = d.executeImport(d.planImport([{ name: 'scan-fixture.pdf', kind: 'pdf', sizeBytes: 2000, contentScenario: 'scanned', contentIdentity: 'fixture:scan-pdf' }], null), [{ action: 'import' }], null)
  d.runAllTasks(20)
  const doc = d.getDocument(result.createdDocumentIds[0])
  return { parse: doc.parseStatus, extract: doc.extractStatus, review: doc.reviewStatus, counts: d.candidateCounts(doc.id) }
`)
record(
  'D4：无文本扫描件可解析浏览，0 候选完成 0/0',
  scanned.parse === 'success' && scanned.extract === 'success' && scanned.review === 'completed' && scanned.counts.total === 0,
  JSON.stringify(scanned),
)

const parseFailure = await evalD(`
  const result = d.executeImport(d.planImport([{ name: 'broken.pdf', kind: 'pdf', sizeBytes: 2000, simulateParseFailure: true, contentIdentity: 'fixture:broken-pdf' }], null), [{ action: 'import' }], null)
  d.runAllTasks(20)
  const doc = d.getDocument(result.createdDocumentIds[0])
  const first = doc.parseStatus
  const failedTask = d.tasks.find((task) => task.documentId === doc.id && task.type === 'parse')
  d.retryParse(doc.id)
  d.runAllTasks(20)
  const afterRetry = d.getDocument(doc.id)
  return { first, task: failedTask?.status, afterRetry: afterRetry.parseStatus, extract: afterRetry.extractStatus, retried: d.tasks.some((task) => task.documentId === doc.id && task.retryOf) }
`)
record(
  'D4：解析失败保留原件，重试后自动提取',
  parseFailure.first === 'failed' && parseFailure.task === 'failed' && parseFailure.afterRetry === 'success' && parseFailure.extract === 'success',
  JSON.stringify(parseFailure),
)

const extractFailure = await evalD(`
  const result = d.executeImport(d.planImport([{ name: 'extract-fail.txt', kind: 'txt', sizeBytes: 1200, text: 'The resilient team must evaluate evidence and mitigate risk.' }], null), [{ action: 'import' }], null)
  const doc = d.getDocument(result.createdDocumentIds[0])
  d.runAllTasks(20)
  const before = d.candidateCounts(doc.id).total
  const firstStatus = d.getDocument(doc.id).extractStatus
  const retryTask = d.retryExtract(doc.id)
  d.failTask(retryTask.id)
  const failedStatus = d.getDocument(doc.id).extractStatus
  const failedCandidates = d.candidateCounts(doc.id).total
  d.retryExtract(doc.id)
  d.runAllTasks(20)
  const after = d.getDocument(doc.id)
  return { firstStatus, failedStatus, before, failedCandidates, afterStatus: after.extractStatus, afterCandidates: d.candidateCounts(doc.id).total }
`)
record(
  'D4：提取失败保留旧候选，可重试',
  extractFailure.firstStatus === 'success' &&
    extractFailure.failedStatus === 'failed' &&
    extractFailure.failedCandidates === extractFailure.before &&
    extractFailure.afterStatus === 'success' &&
    extractFailure.afterCandidates === extractFailure.before,
  JSON.stringify(extractFailure),
)

const manual = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const page = doc.pages[0]
  const text = page.text ?? ''
  const start = text.indexOf('resilient')
  const known = d.addManualCandidate(doc.id, 'resilient', 0, start, start + 9)
  const unknown = d.addManualCandidate(doc.id, 'quuxprobe', 0, 0, 9)
  const failedLookup = d.lookupCandidate(known.id, true)
  const relookup = d.lookupCandidate(known.id)
  return { known: known?.term, knownDefinition: known?.definition, manual: known?.manuallyAdded, unknown: unknown?.lookupState, failedLookup, relookup }
`)
record(
  'D4：手选绕过过滤；未知词与查询失败分离',
  manual.known === 'resilient' && manual.knownDefinition.length > 0 && manual.unknown === 'unknown' && manual.failedLookup === 'failed' && manual.relookup === 'success',
  JSON.stringify(manual),
)

const merge = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const target = d.addManualCandidate(doc.id, 'mergeprobe', 0, 0, 10)
  d.updateCandidate(target.id, { definition: '人工纠正释义', lemma: 'manuallemma' })
  d.setCandidateStatus(target.id, 'ignored')
  const beforeOccurrences = target.occurrences.length
  const newTask = d.retryExtract(doc.id)
  d.runAllTasks(20)
  const after = d.getCandidate(target.id)
  return { status: after.status, definition: after.definition, occurrencesBefore: beforeOccurrences, occurrencesAfter: after.occurrences.length, corrected: after.corrected, task: newTask?.status }
`)
record(
  'D4：增量提取合并位置且保护人工纠正/状态',
  merge.status === 'ignored' && merge.definition === '人工纠正释义' && merge.occurrencesAfter >= merge.occurrencesBefore && merge.corrected,
  JSON.stringify(merge),
)

const addNew = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const candidate = d.addManualCandidate(doc.id, 'novelprobe', 0, 0, 10)
  d.updateCandidate(candidate.id, { definition: '新词人工释义', partOfSpeech: 'n.' })
  const notebook = b.library.activeNotebooks[0]
  const result = d.addCandidateToLibrary(candidate.id, { notebookIds: [notebook.id] })
  const word = result.wordId ? b.library.getWord(result.wordId) : null
  const source = word?.sources.find((item) => item.candidateId === candidate.id)
  const second = d.addCandidateToLibrary(candidate.id, {})
  return {
    status: result.status,
    wordTerm: word?.term,
    sourceDocument: source?.documentId,
    sourcePage: source?.pageIndex,
    notebookLinked: Boolean(word?.notebookLinks.find((link) => link.notebookId === notebook.id && !link.removedAt)),
    secondStatus: second.status,
    candidateStatus: d.getCandidate(candidate.id).status,
    undo: result.undoId,
  }
`)
record(
  'D4：新候选入库并写来源/单词本，重复操作幂等',
  addNew.status === 'included' &&
    addNew.wordTerm &&
    addNew.sourceDocument &&
    addNew.sourcePage !== undefined &&
    addNew.notebookLinked &&
    addNew.secondStatus === 'included' &&
    addNew.candidateStatus === 'included',
  JSON.stringify(addNew),
)

const existingLink = await evalD(`
  const doc = d.activeDocuments[0]
  const existing = b.library.activeWords.find(
    (word) =>
      !word.deletedAt &&
      !d.candidatesFor(doc.id).some(
        (candidate) =>
          candidate.term.toLowerCase() === word.term.toLowerCase() ||
          candidate.lemma.toLowerCase() === word.term.toLowerCase(),
      ),
  )
  const candidate = d.addManualCandidate(doc.id, existing.term, 0, 0, existing.term.length)
  d.updateCandidate(candidate.id, { definition: '已有词来源上下文' })
  const definitionBefore = existing.definitions[0]?.text
  const scoreBefore = existing.score
  const result = d.addCandidateToLibrary(candidate.id, {})
  const after = b.library.getWord(existing.id)
  return { result, candidateStatus: d.getCandidate(candidate.id).status, wordId: result.wordId, sameWord: result.wordId === existing.id, definitionSame: after.definitions[0]?.text === definitionBefore, scoreSame: after.score === scoreBefore, sourceAdded: after.sources.some((source) => source.candidateId === candidate.id) }
`)
record(
  'D4：已有有效词关联来源，不改释义/熟练度',
  existingLink.result.status === 'linked' && existingLink.sameWord && existingLink.definitionSame && existingLink.scoreSame && existingLink.sourceAdded,
  JSON.stringify(existingLink),
)

const undo = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const candidate = d.addManualCandidate(doc.id, 'undoprobe', 0, 0, 8)
  d.updateCandidate(candidate.id, { definition: '撤销测试释义' })
  const beforeWords = b.library.words.length
  const result = d.addCandidateToLibrary(candidate.id, {})
  const undoResult = d.undoAdd(result.undoId)
  return { result, undoResult, wordsBefore: beforeWords, wordsAfter: b.library.words.length, candidateStatus: d.getCandidate(candidate.id).status }
`)
record(
  'D4：10 秒内撤销新建词汇/来源，候选回待审核',
  undo.result.status === 'included' && undo.undoResult.status === 'undone' && undo.wordsAfter === undo.wordsBefore && undo.candidateStatus === 'pending',
  JSON.stringify(undo),
)

const trashed = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const word = b.library.activeWords.find(
    (item) =>
      !item.deletedAt &&
      !d.candidatesFor(doc.id).some(
        (candidate) =>
          candidate.term.toLowerCase() === item.term.toLowerCase() ||
          candidate.lemma.toLowerCase() === item.term.toLowerCase(),
      ),
  )
  b.library.softDeleteWord(word.id)
  const candidate = d.addManualCandidate(doc.id, word.term, 0, 0, word.term.length)
  d.updateCandidate(candidate.id, { definition: '回收站关联测试' })
  const result = d.addCandidateToLibrary(candidate.id, {})
  const restored = d.restoreTrashedAndLink(candidate.id, {})
  return { result, restored, wordActive: !b.library.getWord(word.id)?.deletedAt, candidate: d.getCandidate(candidate.id)?.status, wordId: word.id }
`)
record(
  'D4：回收站已有词优先恢复关联，不新建重复',
  trashed.result.status === 'trashed' &&
    (trashed.restored.status === 'linked' || trashed.restored.status === 'included') &&
    trashed.restored.wordId === trashed.wordId &&
    trashed.wordActive,
  JSON.stringify(trashed),
)

const trashDoc = await evalD(`
  const doc = d.activeDocuments.find((item) => item.id === 'v1-doc-economist')
  const linkWord = b.library.activeWords[0]
  const linkCandidate = d.addManualCandidate(doc.id, linkWord.term, 0, 0, linkWord.term.length)
  d.updateCandidate(linkCandidate.id, { definition: '来源失效测试' })
  d.addCandidateToLibrary(linkCandidate.id, {})
  const candidatesBefore = d.candidatesFor(doc.id).length
  const wordWithSource = b.library.activeWords.find((word) => word.sources.some((source) => source.documentId === doc.id))
  const deleted = d.softDeleteDocument(doc.id)
  const sourceUnavailable = wordWithSource?.sources.find((source) => source.documentId === doc.id)?.documentDeleted
  const restored = d.restoreDocument(doc.id)
  const sourceAvailable = wordWithSource?.sources.find((source) => source.documentId === doc.id)?.documentDeleted
  return { deleted, restored, candidatesBefore, candidatesAfter: d.candidatesFor(doc.id).length, favorite: doc.favorite, folder: doc.folderId, sourceUnavailable, sourceAvailable }
`)
record(
  'D4：文档软删/恢复保留候选、文件夹关系和来源失效态',
  trashDoc.deleted.status === 'success' &&
    trashDoc.restored.status === 'success' &&
    trashDoc.candidatesAfter === trashDoc.candidatesBefore &&
    trashDoc.sourceUnavailable === true &&
    trashDoc.sourceAvailable === false,
  JSON.stringify(trashDoc),
)

const reader = await evalD(`
  const doc = d.getDocument('v1-doc-economist')
  d.markDocumentRead(doc.id)
  d.updateReadingPosition(doc.id, { pageIndex: 1, textOffset: 40, scrollTop: 800 })
  const previewRejected = d.updateReadingPosition(doc.id, { pageIndex: 2 }, true)
  const bookmark = d.addBookmark(doc.id, { pageIndex: 1, textOffset: 40 })
  const duplicateBookmark = d.addBookmark(doc.id, { pageIndex: 1, textOffset: 40 })
  const renamed = d.updateBookmark(doc.id, bookmark.bookmarkId, '自定义书签')
  const note = d.saveNote(doc.id, '阅读笔记')
  const failedNote = d.saveNote(doc.id, '失败草稿', { simulateFailure: true })
  return { page: doc.readingPosition.pageIndex, offset: doc.readingPosition.textOffset, previewRejected, bookmark, duplicateBookmark, renamed, note, failedNote, noteStatus: doc.noteStatus, bookmarks: doc.bookmarks.length }
`)
record(
  'D4：阅读位置/书签/笔记持久化，只读模式拒绝写入',
  reader.page === 1 && reader.offset === 40 && reader.previewRejected === false && reader.bookmark.result === 'added' && reader.duplicateBookmark.result === 'duplicate' && reader.note.status === 'saved' && reader.failedNote.status === 'failed',
  JSON.stringify(reader),
)

const tasks = await evalD(`
  const result = d.executeImport(d.planImport([{ name: 'task-cancel.txt', kind: 'txt', sizeBytes: 500, text: 'The manager should evaluate evidence and maintain transparency.' }], null), [{ action: 'import' }], null)
  const doc = d.getDocument(result.createdDocumentIds[0])
  const active = d.tasks.find((task) => task.documentId === doc.id && task.status === 'waiting')
  d.cancelTask(active.id)
  const cancelled = d.tasks.find((task) => task.id === active.id)
  d.softDeleteDocument(doc.id)
  const afterDelete = d.getDocument(doc.id, true)
  d.permanentDeleteDocument(doc.id)
  return { cancelled: cancelled.status, parse: doc.parseStatus, deleted: Boolean(afterDelete?.deletedAt), gone: !d.getDocument(doc.id, true) }
`)
record(
  'D4：任务取消/删除文档阻止迟到写入',
  tasks.cancelled === 'cancelled' && tasks.deleted && tasks.gone,
  JSON.stringify(tasks),
)

const encoding = await evalD(`
  const text = 'The resilient team must mitigate risk and maintain transparency.'
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  bytes.forEach((value) => { binary += String.fromCharCode(value) })
  const base64 = btoa(binary)
  const result = d.executeImport(
    d.planImport([{ name: 'encoding-fixture.txt', kind: 'txt', sizeBytes: bytes.length, text, textEncoding: 'UTF-8', encodingNote: 'fixture', bytesBase64: base64 }], null),
    [{ action: 'import' }], null)
  const doc = d.getDocument(result.createdDocumentIds[0])
  const reparse = d.reparseTextEncoding(doc.id, 'utf-8')
  d.runAllTasks(20)
  const pdf = d.getDocument('v1-doc-economist')
  const pdfReparse = d.reparseTextEncoding(pdf.id, 'utf-8')
  return { reparse, encoding: doc.textEncoding, bytesKept: Boolean(doc.sourceBytesBase64), extract: d.getDocument(doc.id).extractStatus, pdfReparse }
`)
record(
  'D4：TXT 编码重解析保留原始字节并明确模拟范围',
  encoding.reparse.status === 'success' && encoding.bytesKept && encoding.extract === 'success' && encoding.pdfReparse.status === 'failed',
  JSON.stringify(encoding),
)

const readonlyGuards = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const candidate = d.candidatesFor(doc.id).find((item) => item.status === 'pending')
  d.softDeleteDocument(doc.id)
  const updated = d.updateCandidate(candidate.id, { definition: '不应写入' })
  const status = d.setCandidateStatus(candidate.id, 'ignored')
  const lookup = d.lookupCandidate(candidate.id)
  const manual = d.addManualCandidate(doc.id, 'readonlyprobe', 0, 0, 12)
  const bookmark = d.addBookmark(doc.id, { pageIndex: 0, textOffset: 0 })
  const note = d.saveNote(doc.id, '不应写入')
  d.restoreDocument(doc.id)
  return { updated, status, lookup, manual, bookmark, note }
`)
record(
  'D4：回收站文档 store 拒绝候选/书签/笔记写入',
  readonlyGuards.updated.result === 'invalid' &&
    readonlyGuards.status === false &&
    readonlyGuards.lookup === 'failed' &&
    readonlyGuards.manual === null &&
    readonlyGuards.bookmark.result === 'invalid' &&
    readonlyGuards.note.status === 'failed',
  JSON.stringify(readonlyGuards),
)

const quota = await evalD(`
  const used = d.usedBytes
  d.setQuota(used + 500)
  const first = { name: 'quota-a.txt', kind: 'txt', sizeBytes: 300, text: 'The resilient team should verify evidence.' }
  const second = { name: 'quota-b.txt', kind: 'txt', sizeBytes: 900, text: 'A coherent framework can facilitate collaboration.' }
  const plan = d.planImport([first, second], null)
  const result = d.executeImport(plan, [{ action: 'import' }, { action: 'import' }], null)
  const activeAfter = d.activeDocuments.length
  d.setQuota(1024 * 1024 * 1024)
  return { statuses: plan.map((item) => item.status), result, activeAfter }
`)
record(
  'D4：配额逐项预留允许部分成功',
  quota.statuses[0] === 'ready' && quota.statuses[1] === 'quota' && quota.result.items[0].status === 'success' && quota.result.items[1].status === 'failure',
  JSON.stringify(quota),
)

const trashDuplicate = await evalD(`
  const doc = d.activeDocuments.find((item) => item.originalName === '学术写作高频词.txt')
  const input = { name: '学术写作高频词.txt', kind: 'txt', sizeBytes: doc.sizeBytes, text: doc.sourceText ?? '' }
  const before = d.activeDocuments.length
  d.softDeleteDocument(doc.id)
  const plan = d.planImport([input], null)
  const result = d.executeImport(plan, [{ action: 'restore-trash' }], null)
  const sameNameDifferent = d.planImport([{ name: '学术写作高频词.txt', kind: 'txt', sizeBytes: doc.sizeBytes + 1, text: 'Different content ' + Math.random() }], null)
  return { status: plan[0].status, result, active: Boolean(d.getDocument(doc.id)), before, after: d.activeDocuments.length, sameNameDifferent: sameNameDifferent[0].status }
`)
record(
  'D4：回收站重复可恢复，同名不同内容允许独立导入',
  trashDuplicate.status === 'duplicate-trash' &&
    trashDuplicate.result.items[0].status === 'success' &&
    trashDuplicate.active &&
    trashDuplicate.after === trashDuplicate.before &&
    trashDuplicate.sameNameDifferent === 'ready',
  JSON.stringify(trashDuplicate),
)

const dynamicCollection = await evalD(`
  const result = d.executeImport(d.planImport([{ name: 'identity-fixture.txt', kind: 'txt', sizeBytes: 500, text: 'The resilient team must verify evidence.' }], null), [{ action: 'import' }], null)
  d.runAllTasks(20)
  const doc = d.getDocument(result.createdDocumentIds[0])
  const candidate = d.addManualCandidate(doc.id, 'identityprobe', 0, 0, 13)
  d.updateCandidate(candidate.id, { definition: '身份变化测试' })
  const first = d.addCandidateToLibrary(candidate.id, {})
  const firstId = first.wordId
  const reviewBefore = d.getDocument(doc.id).reviewStatus
  b.library.softDeleteWord(firstId)
  const trashedState = d.getCandidateCollectionState(d.getCandidate(candidate.id))
  const reviewAfterTrash = d.getDocument(doc.id).reviewStatus
  b.library.permanentDeleteWord(firstId)
  const missingState = d.getCandidateCollectionState(d.getCandidate(candidate.id))
  const reinclude = d.addCandidateToLibrary(candidate.id, { confirmEmpty: true })
  return { firstId, trashedState, missingState, reinclude, newId: reinclude.wordId, reviewBefore, reviewAfterTrash, candidateStatus: d.getCandidate(candidate.id).status }
`)
record(
  'D4：词汇删除动态更新收录状态，永久删除后可重新收录新身份',
  dynamicCollection.trashedState === 'trashed' &&
    dynamicCollection.missingState === 'missing' &&
    dynamicCollection.reinclude.status === 'included' &&
    dynamicCollection.newId !== dynamicCollection.firstId &&
    dynamicCollection.reviewAfterTrash === dynamicCollection.reviewBefore,
  JSON.stringify(dynamicCollection),
)

const undoExisting = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const existing = b.library.activeWords.find(
    (word) => !word.deletedAt && !d.candidatesFor(doc.id).some((candidate) => candidate.term.toLowerCase() === word.term.toLowerCase()),
  )
  const candidate = d.addManualCandidate(doc.id, existing.term, 0, 0, existing.term.length)
  const record = d.latestUndoFor(doc.id)
  const sourceBefore = b.library.getWord(existing.id).sources.length
  const undo = d.undoAdd(record.id)
  const sourceAfter = b.library.getWord(existing.id).sources.length
  return { undo, sourceBefore, sourceAfter, candidateStatus: d.getCandidate(candidate.id).status, wordExists: Boolean(b.library.getWord(existing.id)) }
`)
record(
  'D4：撤销已有词关联只移除本次来源，保留已有词汇',
  undoExisting.undo.status === 'undone' && undoExisting.sourceAfter === undoExisting.sourceBefore - 1 && undoExisting.candidateStatus === 'pending' && undoExisting.wordExists,
  JSON.stringify(undoExisting),
)

const undoConflict = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const candidate = d.addManualCandidate(doc.id, 'conflictprobe', 0, 0, 13)
  d.updateCandidate(candidate.id, { definition: '冲突测试释义' })
  const added = d.addCandidateToLibrary(candidate.id, {})
  b.learning.stored.wordStates[added.wordId] = { ...(b.learning.stored.wordStates[added.wordId] ?? {}), wordId: added.wordId, initialized: true }
  const undo = d.undoAdd(added.undoId)
  return { undo, wordExists: Boolean(b.library.getWord(added.wordId)), candidateStatus: d.getCandidate(candidate.id).status }
`)
record(
  'D4：学习依赖存在时撤销冲突且不静默删除',
  undoConflict.undo.status === 'conflict' && undoConflict.wordExists && undoConflict.candidateStatus === 'included',
  JSON.stringify(undoConflict),
)

const batchMissing = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const a = d.addManualCandidate(doc.id, 'emptyprobeone', 0, 0, 13)
  const c = d.addManualCandidate(doc.id, 'emptyprobetwo', 0, 0, 13)
  const results = d.batchAddCandidates([a.id, c.id], {})
  return { results, statuses: [d.getCandidate(a.id).status, d.getCandidate(c.id).status] }
`)
record(
  'D4：批量缺释义保留待审核并逐项结果',
  batchMissing.results.every((item) => item.status === 'failed') && batchMissing.statuses.every((status) => status === 'pending'),
  JSON.stringify(batchMissing),
)

const folderRestore = await evalD(`
  const folder = d.createFolder('待删目录').folder
  const doc = d.activeDocuments[0]
  d.moveDocuments([doc.id], folder.id)
  d.softDeleteDocument(doc.id)
  d.deleteFolder(folder.id)
  d.restoreDocument(doc.id)
  const after = d.getDocument(doc.id)
  return { folderId: after.folderId, nameSnapshot: after.folderNameSnapshot }
`)
record('D4：原文件夹删除后恢复文档到未分类', folderRestore.folderId === null, JSON.stringify(folderRestore))

const taskHistory = await evalD(`
  const doc = d.activeDocuments[0]
  d.setTestClock('2026-12-10T02:00:00.000Z')
  const old = { id: 'old-task', documentId: doc.id, documentName: doc.displayName, type: 'extract', status: 'completed', stage: '完成', progress: 100, createdAt: '2026-01-01T00:00:00.000Z', startedAt: '2026-01-01T00:00:00.000Z', endedAt: '2026-01-01T00:00:01.000Z', unread: false, failureReason: null, retryOf: null, configSnapshot: null, pageIndexes: null, docDeleted: false }
  const active = { id: 'active-task', documentId: doc.id, documentName: doc.displayName, type: 'extract', status: 'running', stage: '提取中', progress: 20, createdAt: '2026-12-10T01:00:00.000Z', startedAt: '2026-12-10T01:00:00.000Z', endedAt: null, unread: false, failureReason: null, retryOf: null, configSnapshot: null, pageIndexes: null, docDeleted: false }
  d.tasks.push(old, active)
  d.cleanupTaskHistory()
  return { oldRemoved: !d.tasks.some((task) => task.id === 'old-task'), activeKept: d.tasks.some((task) => task.id === 'active-task') }
`)
record('D4：任务历史 30 天清理但活跃任务保留', taskHistory.oldRemoved && taskHistory.activeKept, JSON.stringify(taskHistory))

const batchDuplicate = await evalD(`
  const input = { name: 'same-batch.txt', kind: 'txt', sizeBytes: 800, text: 'A coherent framework should facilitate collaboration and maintain transparency.' }
  const plan = d.planImport([input, { ...input }], null)
  const before = d.activeDocuments.length
  const independent = d.executeImport(plan, [{ action: 'import' }, { action: 'independent' }], null)
  return { statuses: plan.map((item) => item.status), results: independent.items.map((item) => item.status), added: d.activeDocuments.length - before }
`)
record(
  'D4：同一批次内容重复逐项提示，可独立导入',
  batchDuplicate.statuses[0] === 'ready' && batchDuplicate.statuses[1] === 'duplicate-content' && batchDuplicate.added === 2,
  JSON.stringify(batchDuplicate),
)

const singleActiveExtract = await evalD(`
  const created = d.executeImport(d.planImport([{ name: 'single-extract.txt', kind: 'txt', sizeBytes: 600, text: 'A resilient reader should verify evidence and maintain transparency.' }], null), [{ action: 'import' }], null)
  d.runAllTasks(20)
  const doc = d.getDocument(created.createdDocumentIds[0])
  const first = d.retryExtract(doc.id)
  const second = d.retryExtract(doc.id)
  return { first: Boolean(first), second: second === null }
`)
record('D4：每文档最多一个活跃提取任务', singleActiveExtract.first && singleActiveExtract.second, JSON.stringify(singleActiveExtract))

const undoEdits = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const candidate = d.addManualCandidate(doc.id, 'undotextprobe', 0, 0, 13)
  d.updateCandidate(candidate.id, { definition: '撤销编辑保护' })
  const added = d.addCandidateToLibrary(candidate.id, {})
  b.library.addDefinition(added.wordId, '后续新增释义')
  const wordUndo = d.undoAdd(added.undoId)
  const candidate2 = d.addManualCandidate(doc.id, 'undocandidateprobe', 0, 0, 20)
  d.updateCandidate(candidate2.id, { definition: '撤销候选保护' })
  const added2 = d.addCandidateToLibrary(candidate2.id, {})
  d.updateCandidate(candidate2.id, { definition: '入库后人工修改' })
  const candidateUndo = d.undoAdd(added2.undoId)
  return { wordUndo, wordExists: Boolean(b.library.getWord(added.wordId)), candidateUndo, candidate2Status: d.getCandidate(candidate2.id)?.status, word2Exists: Boolean(b.library.getWord(added2.wordId)) }
`)
record(
  'D4：撤销检测新增释义/候选后续编辑，冲突保留数据',
  undoEdits.wordUndo.status === 'conflict' &&
    undoEdits.wordExists &&
    undoEdits.candidateUndo.status === 'conflict' &&
    undoEdits.candidate2Status === 'included' &&
    undoEdits.word2Exists,
  JSON.stringify(undoEdits),
)

const independentBatches = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const first = d.addManualCandidate(doc.id, 'batchone', 0, 0, 8)
  d.updateCandidate(first.id, { definition: '第一批' })
  const firstResult = d.addCandidateToLibrary(first.id, {})
  const second = d.addManualCandidate(doc.id, 'batchtwo', 0, 0, 8)
  d.updateCandidate(second.id, { definition: '第二批' })
  const secondResult = d.addCandidateToLibrary(second.id, {})
  const secondRecord = d.latestUndoFor(doc.id)
  const batchDifferent = firstResult.batchId !== secondResult.batchId
  const undoSecond = d.undoBatch(secondResult.batchId)
  return {
    batchDifferent,
    undoSecond,
    firstCandidate: d.getCandidate(first.id).status,
    secondCandidate: d.getCandidate(second.id).status,
    firstWordExists: Boolean(b.library.getWord(firstResult.wordId)),
    secondWordExists: Boolean(b.library.getWord(secondResult.wordId)),
    latestBatch: secondRecord?.batchId,
  }
`)
record(
  'D4：独立两次入库只撤销指定批次',
  independentBatches.batchDifferent &&
    independentBatches.firstCandidate === 'included' &&
    independentBatches.secondCandidate === 'pending' &&
    independentBatches.firstWordExists &&
    independentBatches.secondWordExists === false,
  JSON.stringify(independentBatches),
)

const sharedBatchConflict = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const first = d.addManualCandidate(doc.id, 'sharedbatchprobe', 0, 0, 16)
  d.updateCandidate(first.id, { definition: '共享批次第一候选' })
  const second = JSON.parse(JSON.stringify(first))
  second.id = 'cand-shared-batch-second'
  second.definition = '共享批次第二候选'
  second.occurrences = second.occurrences.map((item) => ({ ...item, id: item.id + '-second' }))
  second.selectedOccurrenceId = second.occurrences[0]?.id ?? ''
  b.documents.candidates.push(second)
  doc.candidateIds.push(second.id)
  const third = d.addManualCandidate(doc.id, 'independentbatchprobe', 0, 0, 22)
  d.updateCandidate(third.id, { definition: '独立批次候选' })
  const results = d.batchAddCandidates([first.id, second.id, third.id], {})
  const wordIdShared = d.getCandidate(first.id).wordId
  const wordIdIndependent = d.getCandidate(third.id).wordId
  d.updateCandidate(second.id, { definition: '入库后编辑第二候选' })
  const undo = d.undoBatch(results[0].batchId)
  return {
    statuses: results.map((item) => item.status),
    undo,
    wordIdShared,
    wordIdIndependent,
    sharedWordExists: Boolean(b.library.getWord(wordIdShared)),
    independentWordExists: Boolean(b.library.getWord(wordIdIndependent)),
    firstStatus: d.getCandidate(first.id).status,
    secondStatus: d.getCandidate(second.id).status,
    thirdStatus: d.getCandidate(third.id).status,
  }
`)
record(
  'D4：同批共享新词冲突时整组保留，独立组可撤销',
  sharedBatchConflict.statuses[0] === 'included' &&
    sharedBatchConflict.statuses[1] === 'linked' &&
    sharedBatchConflict.undo.status === 'conflict' &&
    sharedBatchConflict.undo.undone === 1 &&
    sharedBatchConflict.sharedWordExists &&
    sharedBatchConflict.independentWordExists === false &&
    sharedBatchConflict.firstStatus === 'included' &&
    sharedBatchConflict.secondStatus === 'linked' &&
    sharedBatchConflict.thirdStatus === 'pending',
  JSON.stringify(sharedBatchConflict),
)

const collectionFallback = await evalD(`
  const doc = d.getDocument('v1-doc-economist')
  const word = b.library.activeWords.find((item) =>
    d.candidatesFor(doc.id).some(
      (candidate) =>
        !candidate.wordId &&
        candidate.status === 'pending' &&
        candidate.lemma.toLowerCase() === item.term.toLowerCase(),
    ),
  )
  const candidate = d.candidatesFor(doc.id).find(
    (item) => !item.wordId && item.status === 'pending' && item.lemma.toLowerCase() === word.term.toLowerCase(),
  )
  const before = d.getCandidateCollectionState(candidate)
  b.library.softDeleteWord(word.id)
  const trashed = d.getCandidateCollectionState(candidate)
  b.library.restoreWord(word.id)
  const restored = d.getCandidateCollectionState(candidate)
  return { before, trashed, restored, wordId: candidate.wordId, status: candidate.status }
`)
record(
  'D4：未关联候选按实际词库显示收录状态且不改审核历史',
  collectionFallback.before === 'active' &&
    collectionFallback.trashed === 'trashed' &&
    collectionFallback.restored === 'active' &&
    collectionFallback.wordId === null &&
    collectionFallback.status === 'pending',
  JSON.stringify(collectionFallback),
)

const notebookSuccess = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const notebook = b.library.activeNotebooks[0]
  const candidate = d.addManualCandidate(doc.id, 'notebooksuccessprobe', 0, 0, 20)
  d.updateCandidate(candidate.id, { definition: '单词本成功入库测试' })
  const result = d.addCandidateToLibrary(candidate.id, { notebookIds: [notebook.id] })
  const word = result.wordId ? b.library.getWord(result.wordId) : null
  return {
    result,
    hasNotebook: Boolean(word?.notebookLinks.some((link) => link.notebookId === notebook.id && !link.removedAt)),
    notebooks: b.library.activeNotebookRefs(word).map((item) => item.id),
    notebookId: notebook.id,
  }
`)
record(
  'D4：新建词入库实际写入所选单词本关系',
  notebookSuccess.result.status === 'included' && notebookSuccess.hasNotebook && notebookSuccess.notebooks.includes(notebookSuccess.notebookId),
  JSON.stringify(notebookSuccess),
)

const notebookFailure = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const notebook = b.library.createNotebook({ name: '失效单词本', description: '', color: '#DBEAFE', icon: 'Collection' })
  b.library.softDeleteNotebook(notebook.id)
  const candidate = d.addManualCandidate(doc.id, 'notebookfailureprobe', 0, 0, 21)
  d.updateCandidate(candidate.id, { definition: '单词本失败测试' })
  const result = d.addCandidateToLibrary(candidate.id, { notebookIds: [notebook.id] })
  return { result, status: d.getCandidate(candidate.id).status, linkError: d.getCandidate(candidate.id).linkError, word: Boolean(d.getCandidate(candidate.id).wordId) }
`)
record(
  'D4：失效单词本返回关联待处理，不忽略非成功结果',
  notebookFailure.result.status === 'failed' && notebookFailure.status === 'link-pending' && notebookFailure.linkError && notebookFailure.word === false,
  JSON.stringify(notebookFailure),
)

const missingPdfIdentity = await evalD(`
  const plan = d.planImport([{ name: 'no-identity.pdf', kind: 'pdf', sizeBytes: 1000 }], null)
  return plan[0]
`)
record(
  'D4：缺少显式身份的 PDF 夹具拒绝导入',
  missingPdfIdentity.status === 'invalid' && missingPdfIdentity.reason.includes('显式内容身份'),
  JSON.stringify(missingPdfIdentity),
)

const sameMillisIds = await evalD(`
  const ids = []
  for (let index = 0; index < 30; index += 1) {
    const result = b.library.addWord({ term: 'idprobe' + index, partOfSpeech: 'n.', definitions: ['唯一性测试'] })
    ids.push(result.wordId)
  }
  return { unique: new Set(ids).size, total: ids.length }
`)
record('D4：同一毫秒批量新建实体 ID 唯一', sameMillisIds.unique === sameMillisIds.total, JSON.stringify(sameMillisIds))

const manualExisting = await evalD(`
  const doc = d.getDocument('v1-doc-academic-txt')
  const page = doc.pages[0]
  const text = page.text ?? ''
  const term = 'evidence'
  const first = text.indexOf(term)
  const second = text.indexOf(term, first + 1)
  let active = b.library.findActiveByTerm(term)
  if (!active) {
    const created = b.library.addWord({ term, partOfSpeech: 'n.', definitions: ['证据；依据'] })
    active = b.library.getWord(created.wordId)
  }
  const firstCandidate = d.addManualCandidate(doc.id, term, 0, first, first + term.length, { strictPosition: true })
  const candidate = d.addManualCandidate(doc.id, term, 0, second, second + term.length, { strictPosition: true })
  const invalid = d.addManualCandidate(doc.id, term, 0, first, first + 3, { strictPosition: true })
  const source = candidate?.wordId ? b.library.getWord(candidate.wordId)?.sources.find((item) => item.candidateId === candidate.id) : null
  return { active: Boolean(active), first, second, status: candidate?.status, occurrenceStarts: candidate?.occurrences.map((item) => item.startOffset), sourceCount: source?.occurrences?.length ?? 0, invalid }
`)
record(
  'D4：手选已有词直接关联，同词第二处与聚合来源可定位',
  manualExisting.active &&
    manualExisting.first >= 0 &&
    manualExisting.second > manualExisting.first &&
    manualExisting.status === 'linked' &&
    manualExisting.occurrenceStarts.some((value) => value === manualExisting.second) &&
    manualExisting.sourceCount >= 2 &&
    manualExisting.invalid === null,
  JSON.stringify(manualExisting),
)

const importIdentity = await evalD(`
  const text = 'Rename identity probe. A resilient framework should verify evidence.'
  const first = d.executeImport(d.planImport([{ name: 'identity-a.txt', kind: 'txt', sizeBytes: 700, text }], null), [{ action: 'import' }], null)
  const renamedPlan = d.planImport([{ name: 'identity-renamed.txt', kind: 'txt', sizeBytes: 900, text }], null)
  const pdfIdentityA = 'sha256:same-size-a'
  const pdfIdentityB = 'sha256:same-size-b'
  const pdfPlanA = d.planImport([{ name: 'same-name.pdf', kind: 'pdf', sizeBytes: 5000, contentIdentity: pdfIdentityA }], null)
  const pdfPlanB = d.planImport([{ name: 'same-name.pdf', kind: 'pdf', sizeBytes: 5000, contentIdentity: pdfIdentityB }], null)
  return { first, renamed: renamedPlan[0].status, pdfA: pdfPlanA[0].status, pdfB: pdfPlanB[0].status }
`)
record(
  'D4：同内容改名识别重复，同名同大小不同内容可区分',
  importIdentity.first.items[0].status === 'success' &&
    importIdentity.renamed === 'duplicate-content' &&
    importIdentity.pdfA === 'ready' &&
    importIdentity.pdfB === 'ready',
  JSON.stringify(importIdentity),
)

const batchAudit = await evalD(`
  const doc = d.activeDocuments.find((item) => item.kind === 'txt')
  const a = d.addManualCandidate(doc.id, 'ignorebatchone', 0, 0, 15)
  const c = d.addManualCandidate(doc.id, 'ignorebatchtwo', 0, 0, 15)
  const before = [a.id, c.id]
  const ignored = d.batchIgnoreCandidates(before)
  const restored = d.batchRestorePending(before)
  const trashedWord = b.library.activeWords.find((word) => !word.deletedAt)
  b.library.softDeleteWord(trashedWord.id)
  const pending = d.addManualCandidate(doc.id, trashedWord.term, 0, 0, trashedWord.term.length)
  d.updateCandidate(pending.id, { definition: '批量重试关联' })
  const linkPending = d.addCandidateToLibrary(pending.id, {})
  const retried = d.batchRetryLink([pending.id], {})
  return { ignored, restored, linkPending, retried, status: d.getCandidate(pending.id)?.status }
`)
record(
  'D4：批量忽略/恢复/重试关联逐项资格与真实结果',
  batchAudit.ignored.every((item) => item.status === 'success') &&
    batchAudit.restored.every((item) => item.status === 'success') &&
    batchAudit.linkPending.status === 'trashed' &&
    batchAudit.retried[0].status === 'success' &&
    batchAudit.status === 'linked',
  JSON.stringify(batchAudit),
)

const lifecycle = await evalD(`
  const doc = d.getDocument('v1-doc-business-txt')
  const wasFavorite = doc.favorite
  d.softDeleteDocument(doc.id)
  const afterDelete = { favorite: doc.favorite, hidden: !d.getDocument(doc.id), parse: doc.parseStatus, extract: doc.extractStatus }
  const activePermanent = d.permanentDeleteDocument('v1-doc-economist')
  d.restoreDocument(doc.id)
  const afterRestore = { favorite: d.getDocument(doc.id)?.favorite, visible: Boolean(d.getDocument(doc.id)) }
  return { wasFavorite, afterDelete, activePermanent, afterRestore }
`)
record(
  'D4：软删保留收藏，永久删除仅限回收站',
  lifecycle.wasFavorite === true &&
    lifecycle.afterDelete.favorite === true &&
    lifecycle.afterDelete.hidden &&
    lifecycle.activePermanent.status === 'failure' &&
    lifecycle.afterRestore.favorite === true &&
    lifecycle.afterRestore.visible,
  JSON.stringify(lifecycle),
)

const zeroReview = await evalD(`
  const failed = d.executeImport(d.planImport([{ name: 'zero-review-fail.pdf', kind: 'pdf', sizeBytes: 800, simulateParseFailure: true, contentIdentity: 'fixture:zero-review-pdf' }], null), [{ action: 'import' }], null)
  d.runAllTasks(20)
  const failedDoc = d.getDocument(failed.createdDocumentIds[0])
  const scanned = d.getDocument('v1-doc-scanned')
  return { failedReview: failedDoc.reviewStatus, failedCandidates: d.candidateCounts(failedDoc.id).total, scannedReview: scanned.reviewStatus, scannedCandidates: d.candidateCounts(scanned.id).total }
`)
record(
  'D4：未提取零候选审核未开始，成功提取零候选完成 0/0',
  zeroReview.failedReview === 'not-started' && zeroReview.failedCandidates === 0 && zeroReview.scannedReview === 'completed' && zeroReview.scannedCandidates === 0,
  JSON.stringify(zeroReview),
)

const originalText = await evalD(`
  const text = '\\n\\nFirst paragraph.\\n\\nSecond paragraph.\\n'
  const result = d.executeImport(d.planImport([{ name: 'blank-lines.txt', kind: 'txt', sizeBytes: 500, text }], null), [{ action: 'import' }], null)
  const doc = d.getDocument(result.createdDocumentIds[0])
  const pdf = d.prepareDownload('v1-doc-economist')
  return { preserved: doc.sourceText === text && doc.pages[0].text === text, pdfDownloadable: pdf?.downloadable, pdfReason: pdf?.reason }
`)
record(
  'D4：原文保留前后空行，PDF 不生成伪下载文件',
  originalText.preserved && originalText.pdfDownloadable === false && originalText.pdfReason.includes('未实装'),
  JSON.stringify(originalText),
)

const finalState = await evalD(`
  const counts = d.candidateCounts('v1-doc-economist')
  return { counts, review: d.getDocument('v1-doc-economist').reviewStatus, summary: d.taskSummary(), pending: d.pendingReviewAcrossDocuments().length }
`)
record('D4：审核完成判据/跨文档待办可计算', finalState.counts.completed <= finalState.counts.total && typeof finalState.summary.running === 'number', JSON.stringify(finalState))

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d4-rules-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D4 规则测试结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
