/**
 * D3 规则与共享 store 直接测试。
 * 通过开发测试桥确定性地推进时间，不等待真实天数。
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
await send('Page.navigate', { url: `${BASE_URL}/v1/learning` })
await new Promise((resolve) => setTimeout(resolve, 1600))

const T0 = '2026-01-01T00:00:00.000Z'
const reset = async (clock = T0) => evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  if (!b) return false
  b.library.resetSeed()
  b.learning.resetAll()
  b.learning.setDevice('test-device-a')
  b.learning.setTestClock(${JSON.stringify(clock)})
  return true
})()`)
const evalLearning = (body) => evaluate(`(() => { const b = window.__VM_V1_TEST__; ${body} })()`)

// ---------- D2 遗留修复：直接 store ----------
const d2Store = await evalLearning(`
  const nb = b.library.createNotebook({ name: 'D3 store 校验', description: '', color: '#DBEAFE', icon: 'Collection' })
  const word = b.library.activeWords.find((item) => item.notebookLinks.every((link) => link.notebookId !== nb.id))
  const added = b.library.addWordToNotebook(word.id, nb.id)
  const duplicate = b.library.addWordToNotebook(word.id, nb.id)
  b.library.softDeleteWord(word.id)
  const invalidWord = b.library.addWordToNotebook(word.id, nb.id)
  b.library.restoreWord(word.id)
  b.library.softDeleteNotebook(nb.id)
  const invalidTarget = b.library.addWordToNotebook(word.id, nb.id)
  b.library.restoreNotebook(nb.id)
  return { added, duplicate, invalidWord, invalidTarget }
`)
record(
  'D2 遗留：addWordToNotebook 区分新增/重复/失效词/失效目标',
  d2Store.added.result === 'added' &&
    d2Store.duplicate.result === 'duplicate' &&
    d2Store.invalidWord.result === 'invalid-word' &&
    d2Store.invalidTarget.result === 'invalid-target',
  JSON.stringify(d2Store),
)

const d2Restore = await evalLearning(`
  const word = b.library.activeWords.find((item) => item.notes.length > 0) ?? b.library.activeWords[0]
  const note = b.library.addNote(word.id, '用法', 'D3 restore validation')
  b.library.softDeleteNote(word.id, note.id)
  const restored = b.library.restoreChild(word.id, 'note', note.id)
  const active = b.library.restoreChild(word.id, 'note', note.id)
  const missing = b.library.restoreChild(word.id, 'note', 'not-exist')
  const definition = b.library.addDefinition(word.id, 'D3 definition restore')
  b.library.softDeleteDefinition(word.id, definition.id)
  const defRestored = b.library.restoreDefinition(word.id, definition.id)
  b.library.softDeleteWord(word.id)
  const parentDeleted = b.library.restoreChild(word.id, 'note', note.id)
  b.library.restoreWord(word.id)
  return { restored, active, missing, defRestored, parentDeleted }
`)
record(
  'D2 遗留：restoreDefinition/restoreChild 返回明确结果',
  d2Restore.restored.result === 'restored' &&
    d2Restore.active.result === 'child-active' &&
    d2Restore.missing.result === 'child-missing' &&
    d2Restore.defRestored.result === 'restored' &&
    d2Restore.parentDeleted.result === 'parent-deleted',
  JSON.stringify(d2Restore),
)

const pronunciationAudit = await evalLearning(`
  const labels = b.library.activeWords.flatMap((word) => word.pronunciations.map((item) => ({ label: item.label, source: item.source })))
  return {
    count: labels.length,
    british: labels.filter((item) => /英式|British|0\\.8x/i.test(item.label + ' ' + item.source)).length,
    americanSpeed: labels.filter((item) => /美式/.test(item.label) && /1\\.0x/.test(item.source)).length,
    fakeIpa: labels.filter((item) => /\\/[a-z][^/]*\\//i.test(item.label)).length,
  }
`)
record(
  'D2 遗留：仅美式英语且标注正常速度 1.0x',
  pronunciationAudit.british === 0 && pronunciationAudit.americanSpeed > 0 && pronunciationAudit.fakeIpa === 0,
  JSON.stringify(pronunciationAudit),
)

// ---------- 纯业务规则 ----------
const ruleTests = await evalLearning(`
  const r = b.rules
  const T0 = new Date('2026-01-01T00:00:00.000Z').getTime()
  const at = (ms) => new Date(ms).toISOString()
  const base = { ...r.initialWordState('rule-word') }
  const first = r.applyLearningFeedback(base, 'know', at(T0))
  const early = r.applyLearningFeedback({ ...base, ...first }, 'know', at(T0 + 12 * 3600000))
  const due = r.applyLearningFeedback({ ...base, ...first }, 'know', at(T0 + 24 * 3600000))
  const unknown = r.applyLearningFeedback({ ...base, ...due }, 'unknown', at(T0 + 48 * 3600000))
  const masteredBase = { ...r.initialWordState('master'), initialized: true, score: 70, streak: 5, stageIndex: 4, dueAt: at(T0 - 1000), mastered: false }
  const mastered = r.applyLearningFeedback(masteredBase, 'know', at(T0))
  const notMastered = r.applyLearningFeedback({ ...masteredBase, score: 69 }, 'know', at(T0))
  const decayState = { ...r.initialWordState('decay'), initialized: true, score: 50, stageIndex: 2, dueAt: at(T0 - 14 * 86400000) }
  const decay1 = r.applyDecay({ ...decayState, decayPointsApplied: 0 }, T0)
  const decayAgain = r.applyDecay({ ...decayState, score: decay1.score, decayPointsApplied: decay1.decayPointsApplied }, T0)
  const decay21 = r.applyDecay({ ...decayState, score: 50, decayPointsApplied: 0 }, T0 + 7 * 86400000)
  const shifted = r.shiftDatesForPause({ ...r.initialWordState('pause'), initialized: true, dueAt: at(T0), lastFeedbackAt: at(T0 - 86400000) }, at(T0), at(T0 + 3600000))
  const split = b.time.splitIntervalByDay('2026-01-01T15:30:00.000Z', '2026-01-02T01:00:00.000Z', 'Asia/Shanghai')
  return { first, early, due, unknown, mastered, notMastered, decay1, decayAgain, decay21, shifted, split, day: b.time.dayKey(T0, 'Asia/Shanghai') }
`)
record(
  'D3：首次认识初始化 1 天阶段',
  ruleTests.first.score === 10 && ruleTests.first.streak === 1 && ruleTests.first.stageIndex === 0 && ruleTests.first.dueAt === '2026-01-02T00:00:00.000Z',
  JSON.stringify(ruleTests.first),
)
record(
  'D3：提前认识加分但不推进阶段',
  ruleTests.early.score === 20 && ruleTests.early.streak === 2 && ruleTests.early.stageIndex === 0 && ruleTests.early.dueAt === ruleTests.first.dueAt,
  JSON.stringify(ruleTests.early),
)
record(
  'D3：到期认识推进到 3 天阶段',
  ruleTests.due.score === 20 && ruleTests.due.stageIndex === 1 && ruleTests.due.dueAt === '2026-01-05T00:00:00.000Z',
  JSON.stringify(ruleTests.due),
)
record(
  'D3：不认识扣 15、连续归零、重置 1 天',
  ruleTests.unknown.score === 5 && ruleTests.unknown.streak === 0 && ruleTests.unknown.stageIndex === 0,
  JSON.stringify(ruleTests.unknown),
)
record(
  'D3：完成 30 天阶段且分数≥80/连续≥5才掌握',
  ruleTests.mastered.mastered === true && ruleTests.mastered.score === 80 && ruleTests.notMastered.mastered === false && ruleTests.notMastered.stageIndex === 4,
  JSON.stringify({ mastered: ruleTests.mastered, notMastered: ruleTests.notMastered }),
)
record(
  'D3：衰减 14 天首次 1 分，每 7 天再扣且不重复',
  ruleTests.decay1.score === 49 &&
    ruleTests.decay1.decayPointsApplied === 1 &&
    ruleTests.decayAgain.score === 49 &&
    ruleTests.decay21.score === 48,
  JSON.stringify({ decay1: ruleTests.decay1, again: ruleTests.decayAgain, d21: ruleTests.decay21 }),
)
record(
  'D3：暂停恢复平移到期与反馈时间',
  ruleTests.shifted.dueAt === '2026-01-01T01:00:00.000Z' && ruleTests.shifted.lastFeedbackAt === '2025-12-31T01:00:00.000Z',
  JSON.stringify(ruleTests.shifted),
)
record(
  'D3：时区自然日与跨日时长拆分',
  ruleTests.day === '2026-01-01' && ruleTests.split.length === 2 && ruleTests.split[0].day === '2026-01-01' && ruleTests.split[1].day === '2026-01-02',
  JSON.stringify({ day: ruleTests.day, split: ruleTests.split }),
)

// ---------- 会话与共享状态 ----------
await reset()
const queueTests = await evalLearning(`
  const newCount = b.learning.availableCount('new', null)
  const started = b.learning.startSession({ mode: 'new', notebookId: null, quantity: 2, seed: 7 })
  const activeAgain = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 7 })
  return { newCount, started, activeAgain }
`)
record(
  'D3：新词队列按实际可用数限制且单活动会话',
  queueTests.newCount > 0 &&
    queueTests.started.status === 'started' &&
    queueTests.started.session.queue.length === Math.min(2, queueTests.newCount) &&
    queueTests.activeAgain.status === 'active-exists',
  JSON.stringify({ newCount: queueTests.newCount, queue: queueTests.started.session?.queue.length, again: queueTests.activeAgain.status }),
)
await evalLearning(`b.learning.endSession(b.learning.activeSession.id, 'test-next')`)
await reset()
const sessionTests = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 11 })
  const session = started.session
  const first = b.learning.currentItem(session)
  const beforeReveal = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'sub-no-reveal', result: 'know' })
  b.learning.reveal(session.id)
  const failed = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'sub-fail', result: 'know', simulateFailure: true })
  const eventsAfterFailure = b.learning.stored.events.length
  const success = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'sub-1', result: 'know' })
  const scoreAfter = b.learning.stored.wordStates[first.wordId]?.score ?? -1
  b.learning.reveal(session.id)
  const duplicate = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'sub-1', result: 'know' })
  const eventsAfterDuplicate = b.learning.stored.events.length
  return { firstWordId: first.wordId, beforeReveal, failed, eventsAfterFailure, success, scoreAfter, duplicate, eventsAfterDuplicate, results: Object.keys(session.results).length }
`)
record(
  'D3：翻面前禁止反馈，模拟失败不落库',
  sessionTests.beforeReveal.status === 'not-revealed' && sessionTests.failed.status === 'failed' && sessionTests.eventsAfterFailure === 0,
  JSON.stringify({ beforeReveal: sessionTests.beforeReveal, failed: sessionTests.failed, events: sessionTests.eventsAfterFailure }),
)
record(
  'D3：原子反馈更新分数/事件/会话结果',
  sessionTests.success.status === 'success' && sessionTests.scoreAfter === 10 && sessionTests.eventsAfterDuplicate === 1 && sessionTests.results === 1,
  JSON.stringify({ success: sessionTests.success, score: sessionTests.scoreAfter, events: sessionTests.eventsAfterDuplicate, results: sessionTests.results }),
)
record(
  'D3：重复提交只生效一次',
  sessionTests.duplicate.status === 'duplicate' && sessionTests.eventsAfterDuplicate === 1,
  JSON.stringify(sessionTests.duplicate),
)

const takeoverTests = await evalLearning(`
  const session = b.learning.activeSession
  b.learning.claimTakeover(session.id, 'test-device-b')
  b.learning.reveal(session.id)
  const oldDevice = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'sub-old', result: 'unknown', deviceId: 'test-device-a' })
  const newDevice = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'sub-new', result: 'know', deviceId: 'test-device-b' })
  return { oldDevice, newDevice, owner: session.ownerDeviceId }
`)
record(
  'D3：模拟设备接管后旧设备反馈被拒绝',
  takeoverTests.oldDevice.status === 'takeover' && takeoverTests.newDevice.status === 'success' && takeoverTests.owner === 'test-device-b',
  JSON.stringify(takeoverTests),
)

await reset()
const skipTests = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 3 })
  const session = started.session
  const candidate = b.learning.currentItem(session)
  b.learning.skipCurrent(session.id)
  const afterFirstSkip = b.learning.currentItem(session)
  b.learning.skipCurrent(session.id)
  const events = b.learning.stored.events.length
  return { status: session.status, reason: session.endReason, candidate: candidate?.wordId, afterFirstSkip: afterFirstSkip?.wordId, still: session.stillSkippedWordIds, events }
`)
record(
  'D3：跳过不计分/调度，复习后再跳过会结束',
  skipTests.events === 0 && skipTests.status === 'completed' && skipTests.still.length === 1 && skipTests.afterFirstSkip === skipTests.candidate,
  JSON.stringify(skipTests),
)

await reset()
const dueTests = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 5 })
  const session = started.session
  b.learning.reveal(session.id)
  const wordId = session.queue[0].wordId
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'due-sub', result: 'know' })
  b.learning.setTestClock('2026-01-02T01:00:00.000Z')
  const due = b.learning.startSession({ mode: 'due', notebookId: null, quantity: 'all', seed: 5 })
  return { wordId, dueStatus: due.status, dueQueue: due.session?.queue ?? [] }
`)
record(
  'D3：到期复习队列包含到期词汇',
  dueTests.dueStatus === 'started' && dueTests.dueQueue.some((item) => item.wordId === dueTests.wordId),
  JSON.stringify(dueTests),
)
await evalLearning(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

await reset()
const statsTests = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 13 })
  const session = started.session
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'stats-1', result: 'know' })
  b.learning.setTestClock('2026-01-01T00:10:00.000Z')
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'stats-2', result: 'unknown' })
  b.learning.pauseSession(session.id)
  const stats = b.learning.cumulativeStats()
  const goal = b.learning.goalProgress
  const history = b.learning.listSessions()
  return { stats, goal, history: history.map((item) => ({ status: item.status, results: Object.keys(item.results).length })), segments: b.learning.stored.timeSegments.length }
`)
record(
  'D3：统计/每日目标/历史由有效反馈和时长推导',
  statsTests.stats.feedbackCount === 2 &&
    statsTests.stats.distinctWords === 2 &&
    statsTests.goal.actual === 2 &&
    statsTests.history.length === 1 &&
    statsTests.history[0].status === 'completed' &&
    statsTests.segments > 0,
  JSON.stringify(statsTests),
)

await reset()
const goalDedupe = await evalLearning(`
  const first = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 5 })
  const firstSession = first.session
  b.learning.reveal(firstSession.id)
  b.learning.submitFeedback({ sessionId: firstSession.id, submissionId: 'goal-1', result: 'know' })
  const wordId = firstSession.queue[0].wordId
  const second = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 5 })
  const secondSession = second.session
  b.learning.reveal(secondSession.id)
  b.learning.submitFeedback({ sessionId: secondSession.id, submissionId: 'goal-2', result: 'know' })
  const snapshot = {
    sameWord: secondSession.queue[0].wordId === wordId,
    dailyWords: b.learning.dailyWordIds('2026-01-01').size,
    feedbackCount: b.learning.stored.events.length,
    goalBefore: b.learning.goalProgress.actual,
  }
  b.learning.updatePreferences({ dailyGoalEnabled: false })
  snapshot.goalDisabled = !b.learning.goalProgress.enabled
  snapshot.actualStillCounts = b.learning.goalProgress.actual
  return snapshot
`)
record(
  'D3：每日目标同日同词去重，停用只隐藏不停止记录',
  goalDedupe.sameWord &&
    goalDedupe.dailyWords === 1 &&
    goalDedupe.feedbackCount === 2 &&
    goalDedupe.goalBefore === 1 &&
    goalDedupe.goalDisabled &&
    goalDedupe.actualStillCounts === 1,
  JSON.stringify(goalDedupe),
)

await reset()
const allInvalid = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 31 })
  const session = started.session
  const ids = session.queue.map((item) => item.wordId)
  ids.forEach((wordId) => b.library.softDeleteWord(wordId))
  b.learning.refreshSession(session.id)
  const result = { status: session.status, reason: session.endReason, autoSkipped: [...session.autoSkippedWordIds], events: b.learning.stored.events.length }
  ids.forEach((wordId) => b.library.restoreWord(wordId))
  return result
`)
record(
  'D3：剩余全部失效自动提前结束并记录原因',
  allInvalid.status === 'ended' && allInvalid.reason === 'remaining-invalid' && allInvalid.events === 0,
  JSON.stringify(allInvalid),
)

await reset()
const invalidSession = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 17 })
  const session = started.session
  const first = b.learning.currentItem(session)
  b.library.softDeleteWord(first.wordId)
  b.learning.refreshSession(session.id)
  const next = b.learning.currentItem(session)
  b.library.restoreWord(first.wordId)
  b.learning.refreshSession(session.id)
  return { first: first.wordId, next: next?.wordId ?? null, status: session.status, autoSkipped: session.autoSkippedWordIds, current: b.learning.currentItem(session)?.wordId ?? null }
`)
record(
  'D3：固定队列遇到删除词汇自动跳过，恢复后回到复习',
  invalidSession.next !== invalidSession.first && invalidSession.autoSkipped.includes(invalidSession.first),
  JSON.stringify(invalidSession),
)
await evalLearning(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

const cycles = await evalLearning(`return (() => {
  const r = b.rules
  let state = r.initialWordState('cycle')
  let at = new Date('2026-01-01T00:00:00.000Z').getTime()
  const stages = []
  const dues = []
  for (let index = 0; index < 6; index += 1) {
    const update = r.applyLearningFeedback(state, 'know', new Date(at).toISOString())
    stages.push(update.stageIndex)
    dues.push(Math.round((new Date(update.dueAt ?? 0).getTime() - at) / 86400000))
    state = update
    at = Math.round(new Date(update.dueAt ?? at).getTime())
  }
  return { stages, dues, score: state.score, streak: state.streak, mastered: state.mastered }
})()`)
record(
  'D3：固定 1/3/7/14/30 天周期推进',
  cycles.stages.join(',') === '0,1,2,3,4,4' && cycles.dues.join(',') === '1,3,7,14,30,30' && cycles.mastered === false,
  JSON.stringify(cycles),
)

const deletionHistory = await evalLearning(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 23 })
  const session = started.session
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'delete-history', result: 'know' })
  const wordId = session.queue[0].wordId
  const term = session.queue[0].termSnapshot
  const beforePause = { ...b.learning.stored.wordStates[wordId] }
  b.learning.setTestClock('2026-01-03T00:00:00.000Z')
  b.library.softDeleteWord(wordId)
  const paused = b.learning.stored.wordStates[wordId]
  b.learning.setTestClock('2026-01-05T00:00:00.000Z')
  b.library.restoreWord(wordId)
  const resumed = b.learning.stored.wordStates[wordId]
  const eventsBefore = b.learning.stored.events.length
  b.library.permanentDeleteWord(wordId)
  const stateAfterPermanent = b.learning.stored.wordStates[wordId] ?? null
  const eventsAfter = b.learning.stored.events.length
  const added = b.library.addWord({ term, partOfSpeech: 'n.', definitions: ['新身份释义'] })
  const newState = b.learning.stored.wordStates[added.wordId] ?? null
  return { wordId, term, paused: paused?.pausedAt ?? null, beforeDue: beforePause.dueAt, resumedDue: resumed?.dueAt ?? null, stateAfterPermanent, eventsBefore, eventsAfter, newId: added.wordId, newState }
`)
record(
  'D3：软删除暂停/恢复平移，永久删除历史保留且新 ID 不继承',
  deletionHistory.paused !== null &&
    deletionHistory.resumedDue === '2026-01-04T00:00:00.000Z' &&
    deletionHistory.stateAfterPermanent === null &&
    deletionHistory.eventsAfter === deletionHistory.eventsBefore &&
    deletionHistory.newId !== deletionHistory.wordId &&
    deletionHistory.newState === null,
  JSON.stringify(deletionHistory),
)
await reset()
await evaluate(`(() => { const b = window.__VM_V1_TEST__; b.learning.resetAll(); return true })()`)

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d3-rules-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D3 规则测试结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
