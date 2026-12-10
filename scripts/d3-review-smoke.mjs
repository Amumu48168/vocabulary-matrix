/**
 * D3 定向复核：衰减刷新、有效时长、历史日期、会话 owner/幂等与偏好边界。
 * 使用 DEV 测试桥和确定性测试时钟。
 */
import { writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const results = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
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
await sleep(1600)

const T0 = '2026-01-01T00:00:00.000Z'
const reset = async (clock = T0) => evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  if (!b) return false
  b.library.resetSeed()
  b.learning.resetAll()
  b.learning.setDevice('review-device-a')
  b.learning.setTestClock(${JSON.stringify(clock)})
  return true
})()`)
const evalL = (body) => evaluate(`(() => { const b = window.__VM_V1_TEST__; ${body} })()`)

// ---------- 1. 主动衰减刷新 ----------
await reset()
const decay = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 5 })
  const session = started.session
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'decay-init', result: 'know' })
  const wordId = session.queue[0].wordId
  const eventsBefore = b.learning.stored.events.length
  b.learning.setTestClock('2026-01-16T00:00:00.000Z')
  const after14 = {
    score: b.learning.stored.wordStates[wordId].score,
    applied: b.learning.stored.wordStates[wordId].decayPointsApplied,
    libraryScore: b.library.getWord(wordId).score,
    events: b.learning.stored.events.length,
  }
  b.learning.reconcileDecay()
  const repeated = b.learning.stored.wordStates[wordId].score
  b.learning.setTestClock('2026-01-23T00:00:00.000Z')
  const after21 = {
    score: b.learning.stored.wordStates[wordId].score,
    applied: b.learning.stored.wordStates[wordId].decayPointsApplied,
    libraryScore: b.library.getWord(wordId).score,
    events: b.learning.stored.events.length,
  }
  return { wordId, eventsBefore, after14, repeated, after21 }
`)
record(
  'D3R：仅推进时间即主动衰减，14/21 天正确且无新事件',
  decay.after14.score === 9 &&
    decay.after14.applied === 1 &&
    decay.after14.libraryScore === 9 &&
    decay.repeated === 9 &&
    decay.after21.score === 8 &&
    decay.after21.applied === 2 &&
    decay.after21.events === decay.eventsBefore,
  JSON.stringify(decay),
)

const decayDelete = await evalL(`
  const wordId = Object.keys(b.learning.stored.wordStates).find((id) => b.learning.stored.wordStates[id].initialized)
  const before = b.learning.stored.wordStates[wordId].score
  b.library.softDeleteWord(wordId)
  const paused = b.learning.stored.wordStates[wordId]
  b.learning.setTestClock('2026-06-01T00:00:00.000Z')
  b.learning.reconcileDecay()
  const whileDeletedScore = b.learning.stored.wordStates[wordId].score
  b.library.restoreWord(wordId)
  const resumed = b.learning.stored.wordStates[wordId]
  return { wordId, before, pausedAt: paused?.pausedAt ?? null, whileDeletedScore, resumedScore: resumed?.score ?? null, events: b.learning.stored.events.length }
`)
record(
  'D3R：删除前结算并暂停，删除期间不重复衰减',
  decayDelete.pausedAt !== null &&
    decayDelete.whileDeletedScore === decayDelete.before &&
    decayDelete.resumedScore === decayDelete.before,
  JSON.stringify(decayDelete),
)

await reset()
const settleOnDelete = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 61 })
  const session = started.session
  const wordId = session.queue[0].wordId
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'settle-delete', result: 'know' })
  b.learning.stored.clockOverrideMs = new Date('2026-01-16T00:00:00.000Z').getTime()
  b.library.softDeleteWord(wordId)
  const afterDelete = { score: b.learning.stored.wordStates[wordId].score, applied: b.learning.stored.wordStates[wordId].decayPointsApplied, paused: b.learning.stored.wordStates[wordId].pausedAt }
  b.library.restoreWord(wordId)
  return { afterDelete, events: b.learning.stored.events.length }
`)
record(
  'D3R：软删除前结算应扣衰减，删除/恢复不重复',
  settleOnDelete.afterDelete.score === 9 &&
    settleOnDelete.afterDelete.applied === 1 &&
    settleOnDelete.afterDelete.paused !== null &&
    settleOnDelete.events === 1,
  JSON.stringify(settleOnDelete),
)

await reset()
const masteredSkip = await evalL(`
  const wordId = b.library.activeWords[0].id
  const state = b.learning.ensureWordState ? b.learning.ensureWordState(wordId) : b.learning.stored.wordStates[wordId]
  const target = b.learning.stored.wordStates[wordId]
  Object.assign(target, { initialized: true, score: 80, streak: 6, stageIndex: 4, dueAt: '2025-01-01T00:00:00.000Z', mastered: true, decayPointsApplied: 0 })
  b.learning.stored.clockOverrideMs = new Date('2026-06-01T00:00:00.000Z').getTime()
  b.learning.reconcileDecay()
  return { score: b.learning.stored.wordStates[wordId].score, applied: b.learning.stored.wordStates[wordId].decayPointsApplied }
`)
record('D3R：已掌握不衰减', masteredSkip.score === 80 && masteredSkip.applied === 0, JSON.stringify(masteredSkip))

// ---------- 2. 有效时长/学习天数 ----------
await reset()
const continuous = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 7 })
  const session = started.session
  b.learning.reveal(session.id)
  for (let minute = 3; minute <= 12; minute += 3) {
    b.learning.setTestClock(new Date(new Date('2026-01-01T00:00:00.000Z').getTime() + minute * 60000).toISOString())
    b.learning.reveal(session.id)
  }
  b.learning.pauseSession(session.id)
  const stats = b.learning.cumulativeStats()
  return { activeMs: b.learning.stored.sessions[0].activeMs, stats }
`)
record(
  'D3R：持续交互 12 分钟不被 5 分钟起点截断',
  continuous.activeMs >= 11 * 60000 && continuous.activeMs <= 13 * 60000 && continuous.stats.durationMs >= 11 * 60000,
  JSON.stringify(continuous),
)
record(
  'D3R：仅时长没有有效反馈不计学习天数/连续天数',
  continuous.stats.learningDays === 0 && continuous.stats.currentStreak === 0 && continuous.stats.longestStreak === 0,
  JSON.stringify(continuous.stats),
)

await reset()
const idle = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 8 })
  b.learning.reveal(started.session.id)
  b.learning.setTestClock('2026-01-01T00:20:00.000Z')
  b.learning.pauseSession(started.session.id)
  return { activeMs: b.learning.stored.sessions[0].activeMs, duration: b.learning.sessionDurationMs(started.session.id) }
`)
record('D3R：空闲 5 分钟后只计 5 分钟', idle.activeMs === 5 * 60000, JSON.stringify(idle))

await reset()
const background = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 91 })
  b.learning.reveal(started.session.id)
  b.learning.setTestClock('2026-01-01T00:02:00.000Z')
  b.learning.pauseSession(started.session.id)
  const afterPause = b.learning.stored.sessions[0].activeMs
  b.learning.setTestClock('2026-01-01T00:12:00.000Z')
  b.learning.resumeSession(started.session.id)
  b.learning.setTestClock('2026-01-01T00:15:00.000Z')
  b.learning.pauseSession(started.session.id)
  const afterResume = b.learning.stored.sessions[0].activeMs
  return { afterPause, afterResume }
`)
record(
  'D3R：后台/暂停不补算，恢复从当前时刻计时',
  background.afterPause === 2 * 60000 && background.afterResume === 5 * 60000,
  JSON.stringify(background),
)

await reset()
const crossDay = await evalL(`
  b.learning.setTestClock('2026-01-01T15:50:00.000Z')
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 9 })
  b.learning.reveal(started.session.id)
  for (const time of ['2026-01-01T15:55:00.000Z', '2026-01-01T16:00:00.000Z', '2026-01-01T16:05:00.000Z', '2026-01-01T16:10:00.000Z']) {
    b.learning.setTestClock(time)
    b.learning.reveal(started.session.id)
  }
  b.learning.pauseSession(started.session.id)
  return {
    segments: b.learning.stored.timeSegments.map((s) => ({ day: s.day, ms: new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime() })),
    day1: b.learning.dailyTimeMs('2026-01-01'),
    day2: b.learning.dailyTimeMs('2026-01-02'),
  }
`)
record(
  'D3R：跨日有效时长按自然日拆分',
  crossDay.segments.length === 2 && crossDay.day1 === 10 * 60000 && crossDay.day2 === 10 * 60000,
  JSON.stringify(crossDay),
)

await reset()
const overlap = await evalL(`
  b.learning.stored.timeSegments.push(
    { id: 'overlap-a', sessionId: 'overlap', startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T10:10:00.000Z', day: '2026-01-01', deviceId: 'a' },
    { id: 'overlap-b', sessionId: 'overlap', startedAt: '2026-01-01T10:05:00.000Z', endedAt: '2026-01-01T10:15:00.000Z', day: '2026-01-01', deviceId: 'b' },
  )
  return { duration: b.learning.dailyTimeMs('2026-01-01') }
`)
record('D3R：重叠时间段合并去重', overlap.duration === 15 * 60000, JSON.stringify(overlap))

// ---------- 3. 历史日期/时区/热力图行为查询 ----------
await reset()
const historyDates = await evalL(`
  b.learning.setTestClock('2026-01-01T15:50:00.000Z')
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 10 })
  const session = started.session
  b.learning.reveal(session.id)
  b.learning.setTestClock('2026-01-01T16:10:00.000Z')
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'history-cross', result: 'know' })
  const before = {
    startDay: session.startDaySnapshot,
    behaviorDays: [...session.behaviorDays],
    behaviorQuery: b.learning.listSessions({ behaviorDay: '2026-01-02' }).map((s) => s.id),
    dayDetail: b.learning.dayDetail('2026-01-02').sessions.map((s) => s.id),
  }
  b.learning.updatePreferences({ timezone: 'UTC' })
  const after = {
    startDay: session.startDaySnapshot,
    behaviorQuery: b.learning.listSessions({ behaviorDay: '2026-01-02' }).map((s) => s.id),
    dayDetail: b.learning.dayDetail('2026-01-02').sessions.map((s) => s.id),
  }
  return { sessionId: session.id, before, after }
`)
record(
  'D3R：保存会话开始日与行为日，跨日热力图查询保留会话',
  historyDates.before.startDay === '2026-01-01' &&
    historyDates.before.behaviorDays.includes('2026-01-02') &&
    historyDates.before.behaviorQuery.includes(historyDates.sessionId) &&
    historyDates.before.dayDetail.includes(historyDates.sessionId),
  JSON.stringify(historyDates.before),
)
record(
  'D3R：更改时区不重算历史日期',
  historyDates.after.startDay === '2026-01-01' &&
    historyDates.after.behaviorQuery.includes(historyDates.sessionId) &&
    historyDates.after.dayDetail.includes(historyDates.sessionId),
  JSON.stringify(historyDates.after),
)

await reset()
const timezoneActive = await evalL(`
  b.learning.setTestClock('2026-01-01T15:50:00.000Z')
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 21 })
  b.learning.reveal(started.session.id)
  b.learning.setTestClock('2026-01-01T16:00:00.000Z')
  b.learning.updatePreferences({ timezone: 'UTC' })
  b.learning.pauseSession(started.session.id)
  const oldSegments = b.learning.stored.timeSegments.filter((s) => s.sessionId === started.session.id).map((s) => s.day)
  return { activeId: started.session.id, oldSegments, events: b.learning.stored.events.length }
`)
record('D3R：时区变更前活动区间保留旧日快照', timezoneActive.oldSegments.every((day) => day === '2026-01-01'), JSON.stringify(timezoneActive))

await reset()
const pausedTimezone = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 22 })
  b.learning.reveal(started.session.id)
  b.learning.setTestClock('2026-01-01T00:02:00.000Z')
  b.learning.pauseSession(started.session.id)
  const pausedMs = b.learning.stored.sessions[0].activeMs
  b.learning.setTestClock('2026-01-01T00:10:00.000Z')
  b.learning.updatePreferences({ timezone: 'UTC' })
  const afterChange = b.learning.stored.sessions[0].activeMs
  b.learning.setTestClock('2026-01-01T00:20:00.000Z')
  return { pausedMs, afterChange, finalMs: b.learning.stored.sessions[0].activeMs, timerStartedAt: b.learning.stored.sessions[0].timerStartedAt }
`)
record('D3R：暂停会话改时区后不重新计时', pausedTimezone.afterChange === pausedTimezone.pausedMs && pausedTimezone.finalMs === pausedTimezone.pausedMs && pausedTimezone.timerStartedAt === null, JSON.stringify(pausedTimezone))

await reset()
const liveStats = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 23 })
  b.learning.reveal(started.session.id)
  b.learning.setTestClock('2026-01-01T00:03:00.000Z')
  b.learning.reveal(started.session.id)
  return { liveDuration: b.learning.dailyTimeMs('2026-01-01'), cumulative: b.learning.cumulativeStats().durationMs, segments: b.learning.stored.timeSegments.length }
`)
record('D3R：统计可读取尚未结算的当前有效区间', liveStats.liveDuration >= 3 * 60000 && liveStats.cumulative >= 3 * 60000 && liveStats.segments === 0, JSON.stringify(liveStats))

// ---------- 4. owner / 幂等 / 响应丢失 ----------
await reset()
const lost = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 11 })
  const session = started.session
  b.learning.reveal(session.id)
  const firstWord = b.learning.currentItem(session).wordId
  const lost = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'lost-last', result: 'know', simulateLostResponse: true })
  const afterLost = { events: b.learning.stored.events.length, score: b.library.getWord(firstWord).score, current: b.learning.currentItem(session)?.wordId ?? null }
  b.learning.reveal(session.id)
  const secondWord = b.learning.currentItem(session).wordId
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'last-card', result: 'unknown' })
  const completed = { status: session.status, events: b.learning.stored.events.length, score: b.library.getWord(secondWord).score }
  const retryLast = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'last-card', result: 'unknown' })
  const afterRetry = { status: retryLast.status, events: b.learning.stored.events.length, score: b.library.getWord(secondWord).score }
  return { lost, afterLost, completed, retryLast, afterRetry }
`)
record(
  'D3R：响应丢失已写入但显示重试，重试不重复加分',
  lost.lost.status === 'lost-response' &&
    lost.lost.eventId &&
    lost.afterLost.events === 1 &&
    lost.afterRetry.status === 'duplicate' &&
    lost.afterRetry.events === 2 &&
    lost.afterRetry.score === lost.completed.score,
  JSON.stringify(lost),
)

await reset()
const owner = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 12 })
  const session = started.session
  b.learning.claimTakeover(session.id, 'review-device-b')
  const oldReveal = b.learning.reveal(session.id, 'review-device-a')
  const oldSkip = b.learning.skipCurrent(session.id, 'review-device-a')
  const oldPause = b.learning.pauseSession(session.id, 'review-device-a')
  const oldEnd = b.learning.endSession(session.id, 'ended-by-user', 'review-device-a')
  const beforeRefresh = { index: session.currentIndex, phase: session.phase, autoSkipped: session.autoSkippedWordIds.length }
  const oldRefresh = b.learning.refreshSession(session.id, 'review-device-a')
  const afterRefresh = { index: session.currentIndex, phase: session.phase, autoSkipped: session.autoSkippedWordIds.length }
  const newReveal = b.learning.reveal(session.id, 'review-device-b')
  return { oldReveal, oldSkip, oldPause, oldEnd, oldRefreshId: oldRefresh?.wordId ?? null, beforeRefresh, afterRefresh, newReveal, owner: session.ownerDeviceId, status: session.status }
`)
record(
  'D3R：接管后旧设备 reveal/skip/pause/end 全部拒绝',
  owner.oldReveal === false &&
    owner.oldSkip === false &&
    owner.oldPause === false &&
    owner.oldEnd === false &&
    owner.beforeRefresh.index === owner.afterRefresh.index &&
    owner.beforeRefresh.phase === owner.afterRefresh.phase &&
    owner.beforeRefresh.autoSkipped === owner.afterRefresh.autoSkipped &&
    owner.newReveal === true,
  JSON.stringify(owner),
)

await reset()
const saveFailure = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 1, seed: 13 })
  const session = started.session
  b.learning.reveal(session.id)
  const failed = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'save-fail', result: 'know', simulateFailure: true })
  const afterFailed = { events: b.learning.stored.events.length, current: b.learning.currentItem(session)?.wordId ?? null }
  const retried = b.learning.submitFeedback({ sessionId: session.id, submissionId: 'save-fail', result: 'know' })
  return { failed, afterFailed, retried, events: b.learning.stored.events.length, status: session.status }
`)
record(
  'D3R：模拟保存失败不写入，重试使用同一提交成功',
  saveFailure.failed.status === 'failed' && saveFailure.afterFailed.events === 0 && saveFailure.retried.status === 'success' && saveFailure.events === 1,
  JSON.stringify(saveFailure),
)

// ---------- 5. 偏好/seed/进度边界 ----------
await reset()
const preferences = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 14 })
  const session = started.session
  const defaultAutoPlay = b.learning.preferences.autoPlay
  const sessionAutoPlay = session.autoPlaySnapshot
  b.learning.setSessionAutoPlay(session.id, false)
  const globalAfterToggle = b.learning.preferences.autoPlay
  b.learning.endSession(session.id, 'test-next')
  const second = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2 })
  return { defaultAutoPlay, sessionAutoPlay, globalAfterToggle, secondSeed: second.session.seed, fixedSeed: second.session.seed === 20261210 }
`)
record(
  'D3R：默认自动播放开启，会话快照独立且普通会话 seed 不固定',
  preferences.defaultAutoPlay === true &&
    preferences.sessionAutoPlay === true &&
    preferences.globalAfterToggle === true &&
    preferences.fixedSeed === false,
  JSON.stringify(preferences),
)

await reset()
const progress = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 15 })
  const session = started.session
  b.learning.skipCurrent(session.id)
  const afterSkip = b.learning.sessionProgress(session.id)
  const remainingIds = session.queue.slice(session.currentIndex).map((item) => item.wordId)
  b.library.softDeleteWord(remainingIds[0])
  b.learning.refreshSession(session.id)
  const afterInvalid = b.learning.sessionProgress(session.id)
  return { afterSkip, afterInvalid, stillSkipped: session.stillSkippedWordIds.length, autoSkipped: session.autoSkippedWordIds.length }
`)
record(
  'D3R：进度/剩余包含复习与失效项',
  progress.afterSkip.stillSkipped === 1 &&
    progress.afterInvalid.invalid >= 1 &&
    progress.afterInvalid.remaining >= 1,
  JSON.stringify(progress),
)
await evalL(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

await reset()
const tailInvalid = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 31 })
  const session = started.session
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'tail-first', result: 'know' })
  const remaining = session.queue.slice(session.currentIndex).map((item) => item.wordId)
  for (const wordId of remaining) b.library.softDeleteWord(wordId)
  b.learning.refreshSession(session.id)
  return { status: session.status, reason: session.endReason, results: Object.keys(session.results).length, invalid: session.autoSkippedWordIds.length, remaining: b.learning.sessionProgress(session.id).remaining }
`)
record(
  'D3R：已答首词后尾部全部失效仍提前结束',
  tailInvalid.status === 'ended' && tailInvalid.reason === 'remaining-invalid' && tailInvalid.results === 1 && tailInvalid.invalid >= 1 && tailInvalid.remaining === 0,
  JSON.stringify(tailInvalid),
)
await evalL(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

await reset()
const restoredThenSkipped = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 43 })
  const session = started.session
  const ids = session.queue.map((item) => item.wordId)
  b.library.softDeleteWord(ids[0])
  b.learning.refreshSession(session.id)
  b.library.restoreWord(ids[0])
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'restored-skip-2', result: 'know' })
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'restored-skip-3', result: 'unknown' })
  const phase = session.phase
  b.learning.skipCurrent(session.id)
  return { status: session.status, reason: session.endReason, phase, auto: session.autoSkippedWordIds.includes(ids[0]), still: session.stillSkippedWordIds.includes(ids[0]), results: Object.keys(session.results).length }
`)
record(
  'D3R：曾失效后恢复再跳过不误判尾部全失效',
  restoredThenSkipped.phase === 'review-skipped' &&
    restoredThenSkipped.status === 'completed' &&
    restoredThenSkipped.reason === 'completed-with-invalid' &&
    restoredThenSkipped.auto &&
    restoredThenSkipped.still &&
    restoredThenSkipped.results === 2,
  JSON.stringify(restoredThenSkipped),
)
await evalL(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

await reset()
const reviewTailInvalid = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 41 })
  const session = started.session
  const ids = session.queue.map((item) => item.wordId)
  b.learning.skipCurrent(session.id)
  b.learning.skipCurrent(session.id)
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'review-tail-main', result: 'know' })
  b.library.softDeleteWord(ids[1])
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'review-tail-first', result: 'know' })
  b.learning.refreshSession(session.id)
  return { status: session.status, reason: session.endReason, results: Object.keys(session.results).length, invalid: session.autoSkippedWordIds.length, still: session.stillSkippedWordIds.length, phase: session.phase }
`)
record(
  'D3R：复习队列尾部全部失效提前结束并保留反馈',
  reviewTailInvalid.status === 'ended' &&
    reviewTailInvalid.reason === 'remaining-invalid' &&
    reviewTailInvalid.results === 2 &&
    reviewTailInvalid.invalid >= 1,
  JSON.stringify(reviewTailInvalid),
)

await reset()
const mainTailInvalidReviewValid = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 42 })
  const session = started.session
  const ids = session.queue.map((item) => item.wordId)
  b.learning.skipCurrent(session.id)
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'main-tail-second', result: 'know' })
  b.library.softDeleteWord(ids[2])
  b.learning.refreshSession(session.id)
  const phaseBeforeReview = session.phase
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'main-tail-review', result: 'know' })
  return { status: session.status, reason: session.endReason, results: Object.keys(session.results).length, invalid: session.autoSkippedWordIds.length, phaseBeforeReview }
`)
record(
  'D3R：主队列末项失效但复习项正常完成不算提前结束',
  mainTailInvalidReviewValid.status === 'completed' &&
    mainTailInvalidReviewValid.reason === 'completed-with-invalid' &&
    mainTailInvalidReviewValid.results === 2 &&
    mainTailInvalidReviewValid.invalid >= 1 &&
    mainTailInvalidReviewValid.phaseBeforeReview === 'review-skipped',
  JSON.stringify(mainTailInvalidReviewValid),
)
await evalL(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

await reset()
const partialInvalid = await evalL(`
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 16 })
  const session = started.session
  const queueIds = session.queue.map((item) => item.wordId)
  b.library.softDeleteWord(queueIds[1])
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'partial-1', result: 'know' })
  b.learning.refreshSession(session.id)
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'partial-2', result: 'know' })
  return {
    status: session.status,
    reason: session.endReason,
    results: Object.keys(session.results).length,
    invalid: session.autoSkippedWordIds.length,
    progress: b.learning.sessionProgress(session.id),
  }
`)
record(
  'D3R：中途失效但后续完成队列，保留结果并按完成处理',
  partialInvalid.status === 'completed' &&
    partialInvalid.reason === 'completed-with-invalid' &&
    partialInvalid.results === 2 &&
    partialInvalid.invalid >= 1,
  JSON.stringify(partialInvalid),
)
await evalL(`if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup')`)

await reset()
await evaluate(`(() => { const b = window.__VM_V1_TEST__; b.learning.resetAll(); return true })()`)

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d3-review-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D3 定向复核结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
