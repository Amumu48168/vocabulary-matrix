/**
 * D5 首页共享统计/业务规则直接测试。所有数据来自 library/learning/documents store。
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
await send('Page.navigate', { url: `${BASE_URL}/v1/home` })
await new Promise((resolve) => setTimeout(resolve, 1500))

const T0 = '2026-12-10T02:00:00.000Z'
const reset = async () =>
  evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    if (!b || !b.home) return false
    sessionStorage.removeItem('vm-v1-documents-view-v1')
    b.library.resetSeed()
    b.learning.resetAll()
    b.documents.resetSeed()
    b.documents.setAutoAdvance(false)
    b.learning.setTestClock(${JSON.stringify(T0)})
    b.documents.setTestClock(${JSON.stringify(T0)})
    return true
  })()`)
const evalH = (body) => evaluate(`(() => { const b = window.__VM_V1_TEST__; const h = b.home; ${body} })()`)

await reset()
const seeded = await evalH(`
  const metrics = h.metrics()
  const buckets = h.buckets()
  const docs = h.recentDocuments()
  const notebooks = h.recentNotebooks()
  return {
    metrics,
    buckets,
    activeWords: b.library.activeWords.length,
    activeNotebooks: b.library.activeNotebooks.length,
    docs: docs.map((doc) => doc.id),
    notebooks: notebooks.map((notebook) => notebook.id),
  }
`)
record(
  'D5：首页词库/笔记本指标来自共享 store',
  seeded.metrics.effectiveWords === seeded.activeWords && seeded.metrics.activeNotebooks === seeded.activeNotebooks,
  JSON.stringify({ metrics: seeded.metrics, activeWords: seeded.activeWords }),
)
record(
  'D5：熟练度分段总数等于有效词汇且无 NaN',
  seeded.buckets.reduce((sum, bucket) => sum + bucket.count, 0) === seeded.activeWords &&
    seeded.buckets.every((bucket) => Number.isFinite(bucket.percent) && bucket.percent >= 0 && bucket.percent <= 100),
  JSON.stringify(seeded.buckets),
)
record(
  'D5：最近笔记本/文档只来自共享访问元数据',
  seeded.docs.length <= 3 && seeded.notebooks.length <= 3,
  JSON.stringify({ docs: seeded.docs, notebooks: seeded.notebooks }),
)

const emptySelectors = await evaluate(`(async () => {
  const mod = await import('/src/v1/home/selectors.ts')
  const buckets = mod.proficiencyBuckets([])
  return { buckets, metrics: mod.homeVocabularyMetrics([], []), notebooks: mod.recentNotebooks([]), documents: mod.recentDocuments([]) }
})()`)
record(
  'D5：空库选择器返回 0 且不产生假比例/NaN',
  emptySelectors.metrics.effectiveWords === 0 &&
    emptySelectors.metrics.masteredWords === 0 &&
    emptySelectors.buckets.every((bucket) => bucket.count === 0 && bucket.percent === 0) &&
    emptySelectors.notebooks.length === 0 &&
    emptySelectors.documents.length === 0,
  JSON.stringify(emptySelectors),
)

const wordMetrics = await evalH(`
  const word = b.library.activeWords[0]
  const before = h.metrics()
  b.library.applyLearningScore(word.id, 80, false)
  const levelFour = h.buckets().find((bucket) => bucket.level === 4)?.count ?? 0
  b.library.applyLearningScore(word.id, 90, true)
  const mastered = h.metrics().masteredWords
  const levelFourAfterMastered = h.buckets().find((bucket) => bucket.level === 4)?.count ?? 0
  b.library.softDeleteWord(word.id)
  const afterDelete = h.metrics().effectiveWords
  b.library.restoreWord(word.id)
  const afterRestore = h.metrics().effectiveWords
  return { before: before.effectiveWords, levelFour, mastered, levelFourAfterMastered, afterDelete, afterRestore }
`)
record(
  'D5：掌握独立于高熟悉等级，删除/恢复实时反映',
  wordMetrics.levelFour >= 1 &&
    wordMetrics.mastered === 1 &&
    wordMetrics.levelFourAfterMastered === wordMetrics.levelFour &&
    wordMetrics.afterDelete === wordMetrics.before - 1 &&
    wordMetrics.afterRestore === wordMetrics.before,
  JSON.stringify(wordMetrics),
)

const notebookOrder = await evalH(`
  const notebooks = b.library.activeNotebooks
  b.library.visitNotebook(notebooks[notebooks.length - 1].id)
  const first = h.recentNotebooks()[0]
  const visitedAt = first.lastVisitedAt
  const visitedUpdatedAt = first.updatedAt
  b.library.updateNotebook(first.id, { name: first.name + ' 改名' })
  const afterRename = h.recentNotebooks()[0]
  return { firstId: first.id, lastId: notebooks[notebooks.length - 1].id, visitedAt, afterRenameSameTime: afterRename.lastVisitedAt === visitedAt, updatedChanged: afterRename.updatedAt !== visitedUpdatedAt }
`)
record(
  'D5：最近笔记本按实际访问时间排序，改名不更新访问时间',
  notebookOrder.firstId === notebookOrder.lastId && notebookOrder.afterRenameSameTime,
  JSON.stringify(notebookOrder),
)

const documentOrder = await evalH(`
  const docs = b.documents.activeDocuments
  const unread = docs.find((doc) => !doc.lastReadAt) ?? docs[docs.length - 1]
  b.documents.setTestClock('2026-12-10T03:00:00.000Z')
  b.documents.markDocumentRead(unread.id)
  const recent = h.recentDocuments()
  const excludedDeleted = docs.map((doc) => doc.id).filter((id) => b.documents.getDocument(id))
  b.documents.softDeleteDocument(recent[0].id)
  const afterDelete = h.recentDocuments().map((doc) => doc.id)
  return { firstId: recent[0]?.id, unreadId: unread.id, afterDelete, excludesDeleted: !afterDelete.includes(recent[0]?.id) }
`)
record(
  'D5：最近文档按真实 lastReadAt 排序并排除删除文档',
  documentOrder.firstId === documentOrder.unreadId && documentOrder.excludesDeleted,
  JSON.stringify(documentOrder),
)

const pendingCounts = await evalH(`
  const pending = b.documents.pendingReviewAcrossDocuments()
  const linkPending = b.documents.linkPendingAcrossDocuments()
  const pendingTotal = pending.reduce((sum, item) => sum + item.pending, 0)
  const linkTotal = linkPending.reduce((sum, item) => sum + item.pending, 0)
  const doc = b.documents.activeDocuments.find((item) => b.documents.candidateCounts(item.id).pending > 0)
  const before = b.documents.candidateCounts(doc.id).pending
  b.documents.softDeleteDocument(doc.id)
  const afterDelete = b.documents.pendingReviewAcrossDocuments().reduce((sum, item) => sum + item.pending, 0)
  b.documents.restoreDocument(doc.id)
  return { pendingTotal, linkTotal, before, afterDelete }
`)
record(
  'D5：P-09 待审核/关联待处理分开计数并排除删除文档',
  pendingCounts.pendingTotal > 0 &&
    pendingCounts.linkTotal >= 0 &&
    pendingCounts.afterDelete === pendingCounts.pendingTotal - pendingCounts.before,
  JSON.stringify(pendingCounts),
)

const reviewLifecycle = await evalH(`
  const doc = b.documents.activeDocuments.find((item) => item.kind === 'txt')
  const before = h.pendingCandidates()
  const candidate = b.documents.addManualCandidate(doc.id, 'd5reviewprobe', 0, 0, 14)
  b.documents.updateCandidate(candidate.id, { definition: 'D5 待审核统计变更' })
  const afterCreate = h.pendingCandidates()
  const added = b.documents.addCandidateToLibrary(candidate.id, {})
  const afterInclude = h.pendingCandidates()
  const undo = b.documents.undoAdd(added.undoId)
  const afterUndo = h.pendingCandidates()
  return { before, afterCreate, afterInclude, afterUndo, undo }
`)
record(
  'D5：候选入库/撤销驱动待审核统计变化',
  reviewLifecycle.afterCreate.pending === reviewLifecycle.before.pending + 1 &&
    reviewLifecycle.afterInclude.pending === reviewLifecycle.before.pending &&
    reviewLifecycle.afterUndo.pending === reviewLifecycle.before.pending + 1 &&
    reviewLifecycle.undo.status === 'undone',
  JSON.stringify(reviewLifecycle),
)

const taskRefresh = await evalH(`
  const before = h.pendingCandidates()
  const text = 'A resilient team should scrutinize ambiguous evidence and mitigate avoidable risk. A coherent framework can facilitate collaboration and verify claims.'
  const imported = b.documents.executeImport(
    b.documents.planImport([{ name: 'd5-task-refresh.txt', kind: 'txt', sizeBytes: 900, text, contentIdentity: 'fixture:d5-task-refresh' }], null),
    [{ action: 'import' }],
    null,
  )
  b.documents.runAllTasks(30)
  const after = h.pendingCandidates()
  const doc = b.documents.getDocument(imported.createdDocumentIds[0])
  return { before, after, candidates: b.documents.candidateCounts(doc.id).total, parse: doc.parseStatus, extract: doc.extractStatus }
`)
record(
  'D5：任务完成/候选生成后首页待审核统计同步',
  taskRefresh.after.pending > taskRefresh.before.pending &&
    taskRefresh.candidates > 0 &&
    taskRefresh.parse === 'success' &&
    taskRefresh.extract === 'success',
  JSON.stringify(taskRefresh),
)

const goalShared = await evalH(`
  const notebook = b.library.createNotebook({ name: 'D5目标测试', description: '', color: '#DBEAFE', icon: 'Collection' })
  const word = b.library.activeWords[0]
  b.library.addWordToNotebook(word.id, notebook.id)
  const firstSession = b.learning.startSession({ mode: 'free', notebookId: notebook.id, quantity: 1, seed: 71 })
  b.learning.reveal(firstSession.session.id)
  b.learning.submitFeedback({ sessionId: firstSession.session.id, submissionId: 'd5-goal-1', result: 'know' })
  const firstGoal = { ...b.learning.goalProgress }
  const secondSession = b.learning.startSession({ mode: 'free', notebookId: notebook.id, quantity: 1, seed: 72 })
  b.learning.reveal(secondSession.session.id)
  b.learning.submitFeedback({ sessionId: secondSession.session.id, submissionId: 'd5-goal-2', result: 'unknown' })
  const secondGoal = { ...b.learning.goalProgress }
  b.learning.updatePreferences({ dailyGoalEnabled: false })
  const disabled = { ...b.learning.goalProgress }
  b.learning.updatePreferences({ dailyGoalEnabled: true })
  b.learning.setTestClock('2026-12-11T02:00:00.000Z')
  const nextDay = { ...b.learning.goalProgress }
  return { firstGoal, secondGoal, disabled, nextDay, events: b.learning.stored.events.length }
`)
record(
  'D5：今日目标同日去重、停用只隐藏、跨日归零',
  goalShared.firstGoal.actual === 1 &&
    goalShared.secondGoal.actual === 1 &&
    goalShared.disabled.enabled === false &&
    goalShared.disabled.actual === 1 &&
    goalShared.nextDay.actual === 0 &&
    goalShared.events === 2,
  JSON.stringify(goalShared),
)

const activeSession = await evalH(`
  const notebook = b.library.activeNotebooks[0]
  const started = b.learning.startSession({ mode: 'free', notebookId: notebook.id, quantity: 1, seed: 73 })
  return { activeId: b.learning.activeSession?.id ?? null, started: started.status }
`)
record('D5：首页可读取共享未完成会话', activeSession.activeId !== null, JSON.stringify(activeSession))
await evalH(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d5-rules-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D5 规则测试结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
