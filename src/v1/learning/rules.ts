import type {
  V1FeedbackResult,
  V1LearningMode,
  V1LearningWordState,
} from './types'

export const DAY_MS = 24 * 60 * 60 * 1000
export const IDLE_PAUSE_MS = 5 * 60 * 1000
export const REVIEW_STAGES_DAYS = [1, 3, 7, 14, 30] as const
export const MASTERY_SCORE = 80
export const MASTERY_STREAK = 5

export function initialWordState(wordId: string): V1LearningWordState {
  return {
    wordId,
    initialized: false,
    score: 0,
    streak: 0,
    stageIndex: 0,
    dueAt: null,
    lastFeedbackAt: null,
    mastered: false,
    feedbackCount: 0,
    decayPointsApplied: 0,
    pausedAt: null,
  }
}

export function scoreToProficiency(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score >= 80) return 4
  if (score >= 60) return 3
  if (score >= 40) return 2
  if (score >= 20) return 1
  return 0
}

export interface LearningUpdate {
  score: number
  streak: number
  stageIndex: number
  dueAt: string | null
  lastFeedbackAt: string
  initialized: boolean
  mastered: boolean
  feedbackCount: number
  decayPointsApplied: number
}

/** 逾期满 14 天首次扣 1 分，之后每满 7 天再扣 1 分，最低 0。 */
export function overdueDecayPoints(dueAt: string | null, nowMs: number): number {
  if (!dueAt) return 0
  const dueMs = new Date(dueAt).getTime()
  if (Number.isNaN(dueMs) || nowMs < dueMs) return 0
  const overdueDays = Math.floor((nowMs - dueMs) / DAY_MS)
  if (overdueDays < 14) return 0
  return 1 + Math.floor((overdueDays - 14) / 7)
}

export function applyDecay(
  state: V1LearningWordState,
  nowMs: number,
): { score: number; decayPointsApplied: number; changed: boolean } {
  if (state.mastered || !state.initialized) {
    return { score: state.score, decayPointsApplied: state.decayPointsApplied, changed: false }
  }
  const points = overdueDecayPoints(state.dueAt, nowMs)
  const delta = Math.max(0, points - state.decayPointsApplied)
  if (!delta) return { score: state.score, decayPointsApplied: state.decayPointsApplied, changed: false }
  return {
    score: Math.max(0, state.score - delta),
    decayPointsApplied: points,
    changed: true,
  }
}

/**
 * 纯规则：分数、连续成功、固定 1/3/7/14/30 天阶段与掌握判定。
 * 不在这里读写 store，也不处理统计；调用方负责原子提交。
 */
export function applyLearningFeedback(
  previous: V1LearningWordState,
  result: V1FeedbackResult,
  nowIso: string,
  mode: V1LearningMode,
): LearningUpdate {
  const nowMs = new Date(nowIso).getTime()
  const decayed = applyDecay(previous, nowMs)
  let score = decayed.score
  let streak = previous.streak
  let stageIndex = previous.stageIndex
  let dueAt = previous.dueAt
  let initialized = previous.initialized
  let mastered = previous.mastered

  if (result === 'know') {
    score = Math.min(100, score + 10)
    streak += 1
  } else {
    score = Math.max(0, score - 15)
    streak = 0
  }

  const dueMs = dueAt ? new Date(dueAt).getTime() : null
  const isDue = initialized && dueMs !== null && nowMs >= dueMs

  if (!initialized) {
    initialized = true
    stageIndex = 0
    dueAt = new Date(nowMs + REVIEW_STAGES_DAYS[0] * DAY_MS).toISOString()
    mastered = false
  } else if (result === 'unknown') {
    stageIndex = 0
    dueAt = new Date(nowMs + REVIEW_STAGES_DAYS[0] * DAY_MS).toISOString()
    mastered = false
  } else if (isDue && !mastered) {
    if (stageIndex >= REVIEW_STAGES_DAYS.length - 1) {
      if (score >= MASTERY_SCORE && streak >= MASTERY_STREAK) {
        mastered = true
        dueAt = null
      } else {
        stageIndex = REVIEW_STAGES_DAYS.length - 1
        dueAt = new Date(nowMs + REVIEW_STAGES_DAYS[stageIndex] * DAY_MS).toISOString()
      }
    } else {
      stageIndex += 1
      dueAt = new Date(nowMs + REVIEW_STAGES_DAYS[stageIndex] * DAY_MS).toISOString()
    }
  }
  // 提前认识：加分数/连续，但不推进阶段、不改变 dueAt。
  // 自由学习认识已掌握词：保持掌握、保持无自动到期。
  if (mastered) dueAt = null

  return {
    score,
    streak,
    stageIndex,
    dueAt,
    lastFeedbackAt: nowIso,
    initialized,
    mastered,
    feedbackCount: previous.feedbackCount + 1,
    decayPointsApplied: 0,
  }
}

export function isDue(state: V1LearningWordState, nowMs: number): boolean {
  if (!state.initialized || state.mastered || !state.dueAt) return false
  const dueMs = new Date(state.dueAt).getTime()
  return Number.isFinite(dueMs) && dueMs <= nowMs
}

export function shiftDatesForPause(
  state: V1LearningWordState,
  pausedAt: string,
  resumedAt: string,
): V1LearningWordState {
  const pauseMs = Math.max(0, new Date(resumedAt).getTime() - new Date(pausedAt).getTime())
  if (!pauseMs) return { ...state, pausedAt: null }
  const shift = (value: string | null): string | null =>
    value ? new Date(new Date(value).getTime() + pauseMs).toISOString() : null
  return {
    ...state,
    dueAt: shift(state.dueAt),
    lastFeedbackAt: shift(state.lastFeedbackAt),
    pausedAt: null,
  }
}

/** 可复现的确定性洗牌（mulberry32 + Fisher-Yates）。 */
export function seededShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items]
  let state = seed >>> 0
  const random = (): number => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1))
    ;[copy[index], copy[target]] = [copy[target], copy[index]]
  }
  return copy
}
