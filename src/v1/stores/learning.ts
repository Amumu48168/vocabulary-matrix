import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useV1LibraryStore } from '@/v1/stores/library'
import { accountStorageKey, getActiveAccountId } from '@/v1/account/context'
import { canWriteAccountScope } from '@/v1/account/service'
import {
  onWordPermanentlyDeleted,
  onWordRestored,
  onWordSoftDeleted,
} from '@/v1/learning/lifecycle'
import {
  DAY_MS,
  IDLE_PAUSE_MS,
  REVIEW_STAGES_DAYS,
  applyDecay,
  applyLearningFeedback,
  initialWordState,
  isDue,
  scoreToProficiency,
  seededShuffle,
  shiftDatesForPause,
} from '@/v1/learning/rules'
import {
  addDaysToDayKey,
  dayKey,
  daysBetween,
  eachDayKey,
  splitIntervalByDay,
} from '@/v1/learning/time'
import type {
  V1FeedbackOutcome,
  V1FeedbackResult,
  V1LearningFeedbackEvent,
  V1LearningMode,
  V1LearningPhase,
  V1LearningPreferences,
  V1LearningSession,
  V1LearningStoredState,
  V1LearningTimeSegment,
  V1LearningWordState,
  V1QueueItemSnapshot,
  V1SessionWordResult,
} from '@/v1/learning/types'

const STORAGE_KEY = 'vm-v1-learning-v1'
const DEVICE_KEY = 'vm-v1-learning-device-v1'
const STATE_VERSION = 2

type SessionStartResult =
  | { status: 'started'; session: V1LearningSession }
  | { status: 'active-exists'; session: V1LearningSession }
  | { status: 'no-eligible'; reason: string }

type QueueConfig = {
  mode: V1LearningMode
  notebookId: string | null
  quantity: number | 'all'
  seed?: number
}

function getTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Shanghai'
  } catch {
    return 'Asia/Shanghai'
  }
}

function defaultPreferences(): V1LearningPreferences {
  return {
    defaultQuantity: 20,
    dailyGoalEnabled: true,
    dailyGoal: 20,
    autoPlay: true,
    playbackRate: 1,
    accent: 'en-US',
    timezone: getTimezone(),
  }
}

function defaultState(): V1LearningStoredState {
  return {
    version: STATE_VERSION,
    preferences: defaultPreferences(),
    wordStates: {},
    sessions: [],
    events: [],
    timeSegments: [],
    clockOverrideMs: null,
    seeded: false,
  }
}

function readStoredState(): V1LearningStoredState | null {
  try {
    const raw = localStorage.getItem(accountStorageKey(STORAGE_KEY))
    if (!raw) return null
    const parsed = JSON.parse(raw) as V1LearningStoredState
    if (!parsed || parsed.version !== STATE_VERSION) return null
    return parsed
  } catch {
    return null
  }
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function deviceId(): string {
  try {
    const existing = sessionStorage.getItem(DEVICE_KEY)
    if (existing) return existing
    const next = `device-${Math.random().toString(36).slice(2, 10)}`
    sessionStorage.setItem(DEVICE_KEY, next)
    return next
  } catch {
    return 'device-browser'
  }
}

function notionName(notebookNames: string[]): string[] {
  return notebookNames
}

export const useV1LearningStore = defineStore('v1-learning', () => {
  const accountId = getActiveAccountId()
  const library = useV1LibraryStore()
  const stored = ref<V1LearningStoredState>(import.meta.env.MODE === 'a514' ? defaultState() : readStoredState() ?? defaultState())
  const currentDeviceId = ref(deviceId())
  const initialized = ref(false)
  const storageError = ref(false)
  const currentDay = ref('')
  let lifecycleRegistered = false

  const preferences = computed(() => stored.value.preferences)
  const wordStates = computed(() => stored.value.wordStates)
  const sessions = computed(() => stored.value.sessions)

  function nowMs(): number {
    return stored.value.clockOverrideMs ?? Date.now()
  }

  function nowIso(): string {
    return new Date(nowMs()).toISOString()
  }

  function timezone(): string {
    return stored.value.preferences.timezone
  }

  function today(): string {
    return dayKey(nowIso(), timezone())
  }

  /** 轻量日期刷新：不轮询业务，不重算历史，只让跨午夜/恢复前台后的今日目标响应。 */
  function refreshDate(): void {
    const next = today()
    if (next !== currentDay.value) currentDay.value = next
  }

  function persist(): boolean {
    if (import.meta.env.MODE === 'a514' || !canWriteAccountScope(accountId)) return false
    try {
      localStorage.setItem(accountStorageKey(STORAGE_KEY, accountId), JSON.stringify(stored.value))
      storageError.value = false
      return true
    } catch {
      // 浏览器存储不可用时只保留当前内存状态；不伪造持久化成功。
      storageError.value = true
      return false
    }
  }

  function settleWordDecay(wordId: string, atMs = nowMs()): boolean {
    const state = stored.value.wordStates[wordId]
    if (!state || state.mastered || !state.initialized || state.pausedAt) return false
    const decayed = applyDecay(state, atMs)
    if (!decayed.changed) return false
    state.score = decayed.score
    state.decayPointsApplied = decayed.decayPointsApplied
    library.applyLearningScore(wordId, state.score, state.mastered)
    return true
  }

  /** 统一主动衰减刷新入口；不生成反馈事件，也不改写历史时间。 */
  function reconcileDecay(atMs = nowMs()): void {
    if (import.meta.env.MODE === 'a514' || !canWriteAccountScope(accountId)) return
    let changed = false
    for (const state of Object.values(stored.value.wordStates)) {
      if (state.mastered || !state.initialized || state.pausedAt) continue
      const word = library.getWord(state.wordId)
      if (!word || word.deletedAt) continue
      if (settleWordDecay(state.wordId, atMs)) changed = true
    }
    if (changed) persist()
  }

  function ensureWordState(wordId: string): V1LearningWordState {
    if (!stored.value.wordStates[wordId]) {
      stored.value.wordStates[wordId] = initialWordState(wordId)
    }
    return stored.value.wordStates[wordId]
  }

  function syncLibraryWord(wordId: string): void {
    const state = stored.value.wordStates[wordId]
    if (!state) return
    library.applyLearningScore(wordId, state.score, state.mastered)
  }

  function initialize(): void {
    if (import.meta.env.MODE === 'a514' || initialized.value) return
    initialized.value = true
    currentDay.value = today()
    if (!lifecycleRegistered) {
      lifecycleRegistered = true
      onWordSoftDeleted((wordId) => {
        const state = stored.value.wordStates[wordId]
        if (!state || state.pausedAt) return
        // 删除前结算截至删除时的应扣衰减，再冻结学习/复习时钟。
        settleWordDecay(wordId, nowMs())
        state.pausedAt = nowIso()
        persist()
      })
      onWordRestored((wordId) => {
        const state = stored.value.wordStates[wordId]
        if (!state || !state.pausedAt) return
        stored.value.wordStates[wordId] = shiftDatesForPause(state, state.pausedAt, nowIso())
        reconcileDecay()
        persist()
      })
      onWordPermanentlyDeleted((wordId) => {
        delete stored.value.wordStates[wordId]
        persist()
      })
    }
    // D2 静态演示分数不是 D3 学习历史：没有事件/阶段状态时统一归零，
    // 避免把静态分数冒充真实反馈或掌握。
    for (const word of library.words) {
      const state = stored.value.wordStates[word.id] ?? initialWordState(word.id)
      stored.value.wordStates[word.id] = state
      library.applyLearningScore(word.id, state.score, state.mastered)
    }
    reconcileDecay()
    persist()
  }

  function resetAll(): void {
    if (import.meta.env.MODE === 'a514' || !canWriteAccountScope(accountId)) return
    stored.value = defaultState()
    initialized.value = false
    currentDay.value = today()
    try {
      localStorage.removeItem(accountStorageKey(STORAGE_KEY, accountId))
    } catch {
      // ignore
    }
    initialize()
    persist()
  }

  function setTestClock(iso: string | null): void {
    stored.value.clockOverrideMs = iso ? new Date(iso).getTime() : null
    refreshDate()
    // 时间推进也是衰减刷新入口，但不产生反馈事件。
    reconcileDecay()
    persist()
  }

  function setDevice(id: string): void {
    currentDeviceId.value = id
    try {
      sessionStorage.setItem(DEVICE_KEY, id)
    } catch {
      // ignore
    }
  }

  function updatePreferences(input: Partial<V1LearningPreferences>): void {
    const timezoneChanged = Boolean(input.timezone && input.timezone !== stored.value.preferences.timezone)
    const activeTimingIds = stored.value.sessions
      .filter((session) => session.status === 'active' && session.timerStartedAt)
      .map((session) => session.id)
    if (timezoneChanged) {
      // 时区变更前先按旧时区结算活动区间，历史日期不重算。
      // 只恢复原先确实在计时的会话；暂停会话保持暂停，不重新启动。
      for (const id of activeTimingIds) {
        const session = getSession(id)
        if (session) flushSession(session)
      }
    }
    stored.value.preferences = { ...stored.value.preferences, ...input }
    if (timezoneChanged) {
      for (const id of activeTimingIds) {
        const session = getSession(id)
        if (session && session.status === 'active') {
          session.timerStartedAt = nowIso()
          session.lastActivityAt = session.timerStartedAt
        }
      }
    }
    refreshDate()
    persist()
  }

  function eligibleWords(mode: V1LearningMode, notebookId: string | null): Array<{ wordId: string; term: string; notebookNames: string[] }> {
    reconcileDecay()
    const time = nowMs()
    const activeDefinitions = (wordId: string): boolean => {
      const word = library.getWord(wordId)
      return Boolean(word && library.activeDefinitions(word).some((definition) => definition.text.trim()))
    }
    let candidates = library.activeWords
    if (notebookId) {
      const notebook = library.getNotebook(notebookId)
      if (!notebook || notebook.deletedAt) return []
      candidates = library.notebookWords(notebookId).map((item) => item.word)
    }
    return candidates
      .filter((word) => !word.deletedAt && activeDefinitions(word.id))
      .map((word) => {
        const state = stored.value.wordStates[word.id]
        return { word, state }
      })
      .filter(({ state }) => {
        if (mode === 'new') return !state?.initialized
        if (mode === 'due') return Boolean(state && isDue(state, time) && !state.mastered)
        return true
      })
      .sort((a, b) => {
        if (mode === 'due') {
          return new Date(a.state?.dueAt ?? 0).getTime() - new Date(b.state?.dueAt ?? 0).getTime()
        }
        return 0
      })
      .map(({ word }) => ({
        wordId: word.id,
        term: word.term,
        notebookNames: library.activeNotebookRefs(word).map((notebook) => notebook.name),
      }))
  }

  function availableCount(mode: V1LearningMode, notebookId: string | null): number {
    return eligibleWords(mode, notebookId).length
  }

  function buildQueue(config: QueueConfig): V1QueueItemSnapshot[] {
    let candidates = eligibleWords(config.mode, config.notebookId)
    if (config.mode !== 'due') {
      candidates = seededShuffle(candidates, config.seed ?? 20261210)
    }
    const quantity =
      config.quantity === 'all'
        ? candidates.length
        : Math.max(0, Math.floor(config.quantity))
    return candidates.slice(0, Math.min(candidates.length, quantity)).map((item) => ({
      wordId: item.wordId,
      termSnapshot: item.term,
      notebookNamesSnapshot: notionName(item.notebookNames),
    }))
  }

  const activeSession = computed(() =>
    stored.value.sessions.find((session) => session.status === 'active') ?? null,
  )

  function getSession(sessionId: string): V1LearningSession | undefined {
    return stored.value.sessions.find((session) => session.id === sessionId)
  }

  function noEligibleReason(mode: V1LearningMode, notebookId: string | null): string {
    if (notebookId) {
      const notebook = library.getNotebook(notebookId)
      if (!notebook || notebook.deletedAt) return '指定单词本已失效或已删除'
    }
    const base = eligibleWords('free', notebookId).length
    if (!base) return '范围内没有具备有效释义的词汇'
    if (mode === 'due') return '当前没有到期复习词汇'
    return '当前没有符合条件的新词'
  }

  function startSession(config: QueueConfig): SessionStartResult {
    initialize()
    const existing = activeSession.value
    if (existing) return { status: 'active-exists', session: existing }
    // 普通会话使用独立随机种子；测试可显式注入固定 seed。
    const seed = config.seed ?? Math.floor(Math.random() * 2147483647)
    const queue = buildQueue({ ...config, seed })
    if (!queue.length) return { status: 'no-eligible', reason: noEligibleReason(config.mode, config.notebookId) }
    const startedAt = nowIso()
    const session: V1LearningSession = {
      id: makeId('session'),
      mode: config.mode,
      scopeType: config.notebookId ? 'notebook' : 'all',
      notebookId: config.notebookId,
      notebookNameSnapshot: config.notebookId ? library.getNotebook(config.notebookId)?.name ?? null : null,
      quantityRequested: config.quantity,
      queue,
      currentIndex: 0,
      phase: 'main',
      skippedWordIds: [],
      stillSkippedWordIds: [],
      autoSkippedWordIds: [],
      reviewQueue: [],
      reviewIndex: 0,
      results: {},
      status: 'active',
      startedAt,
      endedAt: null,
      startDaySnapshot: dayKey(startedAt, timezone()),
      endDaySnapshot: null,
      timezoneSnapshot: timezone(),
      behaviorDays: [],
      autoPlaySnapshot: stored.value.preferences.autoPlay,
      activeMs: 0,
      timerStartedAt: startedAt,
      lastActivityAt: startedAt,
      ownerDeviceId: currentDeviceId.value,
      takeoverAt: null,
      endReason: null,
      seed,
      revealedWordId: null,
    }
    stored.value.sessions.push(session)
    persist()
    return { status: 'started', session }
  }

  function currentItem(session: V1LearningSession): V1QueueItemSnapshot | null {
    if (session.status !== 'active') return null
    if (session.phase === 'main') {
      while (session.currentIndex < session.queue.length) {
        const candidate = session.queue[session.currentIndex]
        const word = library.getWord(candidate.wordId)
        const valid = Boolean(word && !word.deletedAt && library.activeDefinitions(word).some((definition) => definition.text.trim()))
        if (valid) return candidate
        if (!session.autoSkippedWordIds.includes(candidate.wordId)) {
          session.autoSkippedWordIds.push(candidate.wordId)
        }
        session.currentIndex += 1
      }
      // 主队列结束后，将用户跳过和动态失效项中已恢复的词汇放回一次复习。
      const reviewIds = [...new Set([...session.skippedWordIds, ...session.autoSkippedWordIds])]
        .filter((wordId) => {
          const word = library.getWord(wordId)
          return Boolean(word && !word.deletedAt && library.activeDefinitions(word).some((definition) => definition.text.trim()))
        })
      if (reviewIds.length) {
        session.phase = 'review-skipped'
        session.reviewQueue = reviewIds
        session.reviewIndex = 0
        persist()
        return currentItem(session)
      }
      finishAfterQueue(session)
      return null
    }
    while (session.reviewIndex < session.reviewQueue.length) {
      const wordId = session.reviewQueue[session.reviewIndex]
      const word = library.getWord(wordId)
      const valid = Boolean(word && !word.deletedAt && library.activeDefinitions(word).some((definition) => definition.text.trim()))
      if (valid) {
        return session.queue.find((item) => item.wordId === wordId) ?? null
      }
      if (!session.stillSkippedWordIds.includes(wordId)) session.stillSkippedWordIds.push(wordId)
      if (!session.autoSkippedWordIds.includes(wordId)) session.autoSkippedWordIds.push(wordId)
      session.reviewIndex += 1
    }
    finishAfterQueue(session)
    return null
  }

  function finishAfterQueue(session: V1LearningSession): void {
    const hasInvalid = session.autoSkippedWordIds.length > 0
    const hasStillSkipped = session.stillSkippedWordIds.length > 0
    // 按实际最终处理队列判断：进入复习阶段后，主队列末项不再代表最终结束原因。
    const finalLastId =
      session.phase === 'review-skipped' && session.reviewQueue.length
        ? session.reviewQueue[session.reviewQueue.length - 1]
        : session.queue[session.queue.length - 1]?.wordId
    // P-02：最终末项仍位于失效名单说明尾部全部失效；仅主队列中途失效、
    // 复习项正常完成或全程有有效反馈后末项正常则正常完成。
    const finalWord = finalLastId ? library.getWord(finalLastId) : undefined
    const finalStillUsable = Boolean(
      finalWord &&
        !finalWord.deletedAt &&
        library.activeDefinitions(finalWord).some((definition) => definition.text.trim()),
    )
    // 曾失效但已恢复并再次跳过的词不应仅因历史 autoSkippedWordIds 被判为剩余全失效。
    const tailRemainingInvalid = Boolean(
      finalLastId && session.autoSkippedWordIds.includes(finalLastId) && !finalStillUsable,
    )
    if (tailRemainingInvalid) {
      finishSession(session, 'remaining-invalid', 'ended')
      return
    }
    const reason = hasInvalid
      ? 'completed-with-invalid'
      : hasStillSkipped
        ? 'completed-with-skipped'
        : 'completed'
    finishSession(session, reason, 'completed')
  }

  function touchSession(session: V1LearningSession): void {
    const time = nowMs()
    if (!session.timerStartedAt) {
      session.timerStartedAt = new Date(time).toISOString()
      session.lastActivityAt = new Date(time).toISOString()
      return
    }
    const last = session.lastActivityAt ? new Date(session.lastActivityAt).getTime() : time
    if (time - last > IDLE_PAUSE_MS) {
      // 空闲 5 分钟自动暂停：只累计到最后一个交互后 5 分钟，再开始新段。
      addSegment(session, last + IDLE_PAUSE_MS)
      session.timerStartedAt = new Date(time).toISOString()
    }
    session.lastActivityAt = new Date(time).toISOString()
  }

  function addSegment(session: V1LearningSession, endMs: number): void {
    if (!session.timerStartedAt) return
    const start = new Date(session.timerStartedAt).getTime()
    const end = endMs
    if (end <= start) return
    for (const interval of splitIntervalByDay(new Date(start).toISOString(), new Date(end).toISOString(), timezone())) {
      stored.value.timeSegments.push({
        id: makeId('segment'),
        sessionId: session.id,
        startedAt: new Date(interval.startMs).toISOString(),
        endedAt: new Date(interval.endMs).toISOString(),
        day: interval.day,
        deviceId: currentDeviceId.value,
      })
    }
    session.activeMs += end - start
    session.timerStartedAt = null
  }

  function flushSession(session: V1LearningSession): void {
    if (!session.timerStartedAt) return
    const time = nowMs()
    const last = session.lastActivityAt ? new Date(session.lastActivityAt).getTime() : time
    // 持续交互时累计到当前；只有空闲超 5 分钟才在最后交互后 5 分钟截断。
    addSegment(session, Math.min(time, last + IDLE_PAUSE_MS))
    session.lastActivityAt = new Date(time).toISOString()
  }

  function sessionDurationMs(sessionId: string): number {
    const session = getSession(sessionId)
    if (!session) return 0
    let total = session.activeMs
    if (session.timerStartedAt) {
      const start = new Date(session.timerStartedAt).getTime()
      const last = session.lastActivityAt ? new Date(session.lastActivityAt).getTime() : start
      const end = Math.min(nowMs(), last + IDLE_PAUSE_MS)
      if (end > start) total += end - start
    }
    return total
  }

  function finishSession(session: V1LearningSession, reason: string, status: 'completed' | 'ended'): void {
    flushSession(session)
    session.status = status
    session.endedAt = nowIso()
    session.endDaySnapshot = dayKey(session.endedAt, session.timezoneSnapshot)
    session.endReason = reason
    session.revealedWordId = null
    persist()
  }

  function pauseSession(sessionId: string, deviceId = currentDeviceId.value): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active') return false
    if (session.ownerDeviceId !== deviceId) return false
    flushSession(session)
    session.lastActivityAt = nowIso()
    persist()
    return true
  }

  function resumeSession(sessionId: string, deviceId = currentDeviceId.value): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active') return false
    if (session.ownerDeviceId !== deviceId) return false
    if (!session.timerStartedAt) {
      session.timerStartedAt = nowIso()
      session.lastActivityAt = session.timerStartedAt
    }
    currentItem(session)
    persist()
    return true
  }

  function endSession(sessionId: string, reason = 'ended-by-user', deviceId = currentDeviceId.value): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active') return false
    if (session.ownerDeviceId !== deviceId) return false
    finishSession(session, reason, 'ended')
    return true
  }

  function peekCurrentItem(session: V1LearningSession): V1QueueItemSnapshot | null {
    if (session.status !== 'active') return null
    if (session.phase === 'review-skipped') {
      const wordId = session.reviewQueue[session.reviewIndex]
      return wordId ? session.queue.find((item) => item.wordId === wordId) ?? null : null
    }
    return session.queue[session.currentIndex] ?? null
  }

  function refreshSession(sessionId: string, deviceId = currentDeviceId.value): V1QueueItemSnapshot | null {
    const session = getSession(sessionId)
    if (!session) return null
    // 旧设备只读：不得通过 currentItem 触发自动跳过、阶段推进或结束。
    if (session.ownerDeviceId !== deviceId) return peekCurrentItem(session)
    return currentItem(session)
  }

  function reveal(sessionId: string, deviceId = currentDeviceId.value): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active') return false
    if (session.ownerDeviceId !== deviceId) return false
    const item = currentItem(session)
    if (!item) return false
    session.revealedWordId = item.wordId
    touchSession(session)
    persist()
    return true
  }

  function setSessionAutoPlay(sessionId: string, enabled: boolean, deviceId = currentDeviceId.value): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active' || session.ownerDeviceId !== deviceId) return false
    session.autoPlaySnapshot = enabled
    persist()
    return true
  }

  function skipCurrent(sessionId: string, deviceId = currentDeviceId.value): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active') return false
    if (session.ownerDeviceId !== deviceId) return false
    const item = currentItem(session)
    if (!item) return false
    if (session.phase === 'main') {
      if (!session.skippedWordIds.includes(item.wordId)) session.skippedWordIds.push(item.wordId)
      session.currentIndex += 1
    } else {
      if (!session.stillSkippedWordIds.includes(item.wordId)) session.stillSkippedWordIds.push(item.wordId)
      session.reviewIndex += 1
    }
    session.revealedWordId = null
    touchSession(session)
    currentItem(session)
    persist()
    return true
  }

  function submitFeedback(input: {
    sessionId: string
    submissionId: string
    result: V1FeedbackResult
    deviceId?: string
    expectedWordId?: string
    simulateFailure?: boolean
    simulateLostResponse?: boolean
  }): V1FeedbackOutcome {
    const session = getSession(input.sessionId)
    if (!session) return { status: 'invalid-session' }
    const device = input.deviceId ?? currentDeviceId.value
    // 先查已生效提交：即使最后一张已完成或响应丢失，重试也返回既有结果。
    const prior = stored.value.events.find((event) => event.submissionId === input.submissionId)
    if (prior) {
      return {
        status: 'duplicate',
        message: '该提交已生效，不会重复加分',
        eventId: prior.id,
        result: prior.result,
      }
    }
    if (session.status !== 'active') return { status: 'invalid-session' }
    if (session.ownerDeviceId !== device) {
      return { status: 'takeover', message: '当前设备已被另一设备接管，操作已拒绝' }
    }
    const item = currentItem(session)
    if (!item) return { status: 'invalid-session', message: '没有当前卡片' }
    if (input.expectedWordId && item.wordId !== input.expectedWordId) {
      return { status: 'not-current', message: '目标卡片已变化，请刷新后重试' }
    }
    if (session.revealedWordId !== item.wordId) return { status: 'not-revealed', message: '翻面前不能反馈' }
    if (input.simulateFailure) {
      return { status: 'failed', message: '模拟保存失败，当前卡与选择已保留' }
    }
    const word = library.getWord(item.wordId)
    if (!word || word.deletedAt) {
      currentItem(session)
      persist()
      return { status: 'invalid-session', message: '当前词汇已失效，已自动跳过' }
    }
    const state = ensureWordState(word.id)
    const previous = { ...state }
    const update = applyLearningFeedback(previous, input.result, nowIso(), session.mode)
    const scoreBefore = previous.score
    const proficiencyBefore = scoreToProficiency(scoreBefore)
    Object.assign(state, {
      ...update,
      dueAt: update.dueAt,
      pausedAt: null,
    })
    const answeredAt = nowIso()
    const day = dayKey(answeredAt, timezone())
    const event: V1LearningFeedbackEvent = {
      id: makeId('feedback'),
      submissionId: input.submissionId,
      sessionId: session.id,
      wordId: word.id,
      termSnapshot: item.termSnapshot,
      sessionMode: session.mode,
      result: input.result,
      occurredAt: answeredAt,
      effectiveDay: day,
      scoreBefore,
      scoreAfter: update.score,
      stageBefore: previous.stageIndex,
      stageAfter: update.stageIndex,
      dueAtAfter: update.dueAt,
      deviceId: device,
    }
    const resultRecord: V1SessionWordResult = {
      wordId: word.id,
      termSnapshot: item.termSnapshot,
      notebookNamesSnapshot: item.notebookNamesSnapshot,
      result: input.result,
      occurredAt: answeredAt,
      daySnapshot: day,
      eventId: event.id,
      feedbackCount: (Object.values(session.results).find((row) => row.wordId === word.id)?.feedbackCount ?? 0) + 1,
      scoreBefore,
      scoreAfter: update.score,
      proficiencyBefore,
      proficiencyAfter: scoreToProficiency(update.score),
      stageBefore: previous.stageIndex,
      stageAfter: update.stageIndex,
      masteredBefore: previous.mastered,
      masteredAfter: update.mastered,
    }
    session.results[word.id] = resultRecord
    if (!session.behaviorDays.includes(day)) session.behaviorDays.push(day)
    session.skippedWordIds = session.skippedWordIds.filter((id) => id !== word.id)
    session.autoSkippedWordIds = session.autoSkippedWordIds.filter((id) => id !== word.id)
    session.stillSkippedWordIds = session.stillSkippedWordIds.filter((id) => id !== word.id)
    stored.value.events.push(event)
    library.applyLearningScore(word.id, update.score, update.mastered)
    session.revealedWordId = null
    touchSession(session)
    if (session.phase === 'main') session.currentIndex += 1
    else session.reviewIndex += 1
    // 提交是单次原子内存事务：状态、事件、会话结果、词库分数一起写入。
    currentItem(session)
    persist()
    if (input.simulateLostResponse) {
      return {
        status: 'lost-response',
        message: '模拟响应丢失：反馈已可能保存，请用同一提交重试确认',
        eventId: event.id,
        result: input.result,
      }
    }
    return { status: 'success', eventId: event.id }
  }

  function skipReviewNote(sessionId: string): string[] {
    const session = getSession(sessionId)
    return session ? [...session.stillSkippedWordIds] : []
  }

  function sessionProgress(sessionId: string): {
    processed: number
    planned: number
    remaining: number
    stillSkipped: number
    invalid: number
    phase: V1LearningPhase | null
    mainRemaining: number
    reviewRemaining: number
  } {
    const session = getSession(sessionId)
    if (!session) {
      return { processed: 0, planned: 0, remaining: 0, stillSkipped: 0, invalid: 0, phase: null, mainRemaining: 0, reviewRemaining: 0 }
    }
    const processed = Object.keys(session.results).length
    const inReview = session.phase === 'review-skipped'
    const mainRemaining = inReview ? 0 : Math.max(0, session.queue.length - session.currentIndex)
    const reviewRemaining = inReview ? Math.max(0, session.reviewQueue.length - session.reviewIndex) : 0
    const planned = session.queue.length + session.reviewQueue.length
    const pendingMainSkips = inReview
      ? 0
      : new Set(
          session.skippedWordIds.filter(
            (wordId) => !session.results[wordId] && !session.stillSkippedWordIds.includes(wordId),
          ),
        ).size
    const remaining = inReview ? reviewRemaining : mainRemaining + pendingMainSkips
    const stillSkipped = inReview
      ? new Set(session.stillSkippedWordIds).size
      : pendingMainSkips
    return {
      processed,
      planned,
      remaining: Math.max(0, remaining),
      stillSkipped,
      invalid: new Set(session.autoSkippedWordIds).size,
      phase: session.phase,
      mainRemaining,
      reviewRemaining,
    }
  }

  function claimTakeover(sessionId: string, nextDeviceId: string): boolean {
    const session = getSession(sessionId)
    if (!session || session.status !== 'active') return false
    // 接管前先结算旧设备的计时，后台/交接时间不计入新设备。
    flushSession(session)
    session.ownerDeviceId = nextDeviceId
    session.takeoverAt = nowIso()
    currentDeviceId.value = nextDeviceId
    persist()
    return true
  }

  function listSessions(filters: {
    fromDay?: string
    toDay?: string
    behaviorDay?: string
    status?: 'all' | 'active' | 'completed' | 'ended'
  } = {}): V1LearningSession[] {
    return stored.value.sessions
      .filter((session) => {
        const sessionDay = session.startDaySnapshot
        if (filters.fromDay && sessionDay < filters.fromDay) return false
        if (filters.toDay && sessionDay > filters.toDay) return false
        if (filters.behaviorDay) {
          const hasBehavior =
            session.startDaySnapshot === filters.behaviorDay ||
            session.behaviorDays.includes(filters.behaviorDay) ||
            stored.value.timeSegments.some(
              (segment) => segment.sessionId === session.id && segment.day === filters.behaviorDay,
            )
          if (!hasBehavior) return false
        }
        if (filters.status && filters.status !== 'all') {
          if (filters.status === 'active' && session.status !== 'active') return false
          if (filters.status === 'completed' && session.status !== 'completed') return false
          if (filters.status === 'ended' && session.status !== 'ended') return false
        }
        return true
      })
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
  }

  function eventsForDay(day: string): V1LearningFeedbackEvent[] {
    return stored.value.events.filter((event) => event.effectiveDay === day)
  }

  function dailyWordIds(day: string): Set<string> {
    return new Set(eventsForDay(day).map((event) => event.wordId))
  }

  function dailyFeedbackCount(day: string): number {
    return eventsForDay(day).length
  }

  function liveIntervalsByDay(): Array<{ day: string; start: number; end: number }> {
    const now = nowMs()
    const result: Array<{ day: string; start: number; end: number }> = []
    for (const session of stored.value.sessions) {
      if (session.status !== 'active' || !session.timerStartedAt) continue
      const start = new Date(session.timerStartedAt).getTime()
      const last = session.lastActivityAt ? new Date(session.lastActivityAt).getTime() : start
      const end = Math.min(now, last + IDLE_PAUSE_MS)
      if (end <= start) continue
      for (const interval of splitIntervalByDay(new Date(start).toISOString(), new Date(end).toISOString(), timezone())) {
        result.push({ day: interval.day, start: interval.startMs, end: interval.endMs })
      }
    }
    return result
  }

  function mergedDurationByDay(day: string): number {
    const intervals = [
      ...stored.value.timeSegments
        .filter((segment) => segment.day === day)
        .map((segment) => [new Date(segment.startedAt).getTime(), new Date(segment.endedAt).getTime()] as [number, number]),
      ...liveIntervalsByDay()
        .filter((interval) => interval.day === day)
        .map((interval) => [interval.start, interval.end] as [number, number]),
    ].sort((a, b) => a[0] - b[0])
    let total = 0
    let cursorStart: number | null = null
    let cursorEnd = 0
    for (const [start, end] of intervals) {
      if (cursorStart === null) {
        cursorStart = start
        cursorEnd = end
      } else if (start <= cursorEnd) {
        cursorEnd = Math.max(cursorEnd, end)
      } else {
        total += cursorEnd - cursorStart
        cursorStart = start
        cursorEnd = end
      }
    }
    if (cursorStart !== null) total += cursorEnd - cursorStart
    return total
  }

  function dailyTimeMs(day: string): number {
    return mergedDurationByDay(day)
  }

  function cumulativeStats(): {
    distinctWords: number
    feedbackCount: number
    durationMs: number
    learningDays: number
    currentStreak: number
    longestStreak: number
  } {
    const distinct = new Set(stored.value.events.map((event) => event.wordId))
    const feedbackDays = new Set<string>()
    for (const event of stored.value.events) feedbackDays.add(event.effectiveDay)
    const durationDays = new Set(stored.value.timeSegments.map((segment) => segment.day))
    for (const interval of liveIntervalsByDay()) durationDays.add(interval.day)
    const sortedDays = [...feedbackDays].sort()
    let longest = 0
    let running = 0
    let previous: string | null = null
    for (const day of sortedDays) {
      if (previous && daysBetween(previous, day) === 1) running += 1
      else running = 1
      longest = Math.max(longest, running)
      previous = day
    }
    let current = 0
    let cursor = today()
    if (!feedbackDays.has(cursor)) {
      const yesterday = addDaysToDayKey(cursor, -1)
      if (feedbackDays.has(yesterday)) cursor = yesterday
      else cursor = ''
    }
    while (cursor && feedbackDays.has(cursor)) {
      current += 1
      cursor = addDaysToDayKey(cursor, -1)
    }
    return {
      distinctWords: distinct.size,
      feedbackCount: stored.value.events.length,
      durationMs: [...durationDays].reduce((sum, day) => sum + dailyTimeMs(day), 0),
      learningDays: feedbackDays.size,
      currentStreak: current,
      longestStreak: longest,
    }
  }

  function trend(metric: 'words' | 'feedback' | 'duration', startDay: string, endDay: string): Array<{ day: string; value: number }> {
    return eachDayKey(startDay, endDay).map((day) => ({
      day,
      value:
        metric === 'words'
          ? dailyWordIds(day).size
          : metric === 'feedback'
            ? dailyFeedbackCount(day)
            : dailyTimeMs(day),
    }))
  }

  function heatmap(year: number): Array<{ day: string; words: number; feedback: number; durationMs: number }> {
    const start = `${year}-01-01`
    const end = `${year}-12-31`
    return eachDayKey(start, end)
      .filter((day) => new Date(`${day}T00:00:00Z`).getUTCFullYear() === year)
      .map((day) => ({
        day,
        words: dailyWordIds(day).size,
        feedback: dailyFeedbackCount(day),
        durationMs: dailyTimeMs(day),
      }))
  }

  function dayDetail(day: string): {
    day: string
    words: string[]
    feedbackCount: number
    durationMs: number
    sessions: V1LearningSession[]
  } {
    return {
      day,
      words: [...dailyWordIds(day)],
      feedbackCount: dailyFeedbackCount(day),
      durationMs: dailyTimeMs(day),
      sessions: stored.value.sessions.filter(
        (session) =>
          session.startDaySnapshot === day ||
          session.behaviorDays.includes(day) ||
          (session.status === 'active' &&
            session.timerStartedAt &&
            liveIntervalsByDay().some((interval) => interval.day === day)) ||
          stored.value.timeSegments.some(
            (segment) => segment.sessionId === session.id && segment.day === day,
          ),
      ),
    }
  }

  const goalProgress = computed(() => {
    const day = currentDay.value || today()
    return {
      day,
      enabled: stored.value.preferences.dailyGoalEnabled,
      goal: stored.value.preferences.dailyGoal,
      actual: dailyWordIds(day).size,
    }
  })

  const stats = computed(() => cumulativeStats())

  return {
    stored,
    preferences,
    wordStates,
    sessions,
    activeSession,
    currentDeviceId,
    goalProgress,
    stats,
    storageError,
    reconcileDecay,
    initialize,
    currentDay,
    refreshDate,
    resetAll,
    setTestClock,
    setDevice,
    updatePreferences,
    eligibleWords,
    availableCount,
    noEligibleReason,
    startSession,
    getSession,
    currentItem,
    refreshSession,
    reveal,
    setSessionAutoPlay,
    skipCurrent,
    submitFeedback,
    pauseSession,
    resumeSession,
    endSession,
    claimTakeover,
    sessionDurationMs,
    sessionProgress,
    listSessions,
    dailyWordIds,
    dailyFeedbackCount,
    dailyTimeMs,
    cumulativeStats,
    trend,
    heatmap,
    dayDetail,
    skipReviewNote,
    nowIso,
    today,
  }
})

export type { SessionStartResult, QueueConfig }
