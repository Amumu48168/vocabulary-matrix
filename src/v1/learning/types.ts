export type V1LearningMode = 'new' | 'due' | 'free'
export type V1FeedbackResult = 'know' | 'unknown'
export type V1LearningSessionStatus = 'active' | 'completed' | 'ended'
export type V1LearningPhase = 'main' | 'review-skipped'

export interface V1LearningWordState {
  wordId: string
  initialized: boolean
  score: number
  streak: number
  stageIndex: number
  dueAt: string | null
  lastFeedbackAt: string | null
  mastered: boolean
  feedbackCount: number
  decayPointsApplied: number
  pausedAt: string | null
}

export interface V1LearningPreferences {
  defaultQuantity: number
  dailyGoalEnabled: boolean
  dailyGoal: number
  autoPlay: boolean
  playbackRate: 1
  accent: 'en-US'
  timezone: string
}

export interface V1QueueItemSnapshot {
  wordId: string
  termSnapshot: string
  notebookNamesSnapshot: string[]
}

export interface V1SessionWordResult {
  wordId: string
  termSnapshot: string
  notebookNamesSnapshot: string[]
  result: V1FeedbackResult
  occurredAt: string
  daySnapshot: string
  eventId: string | null
  feedbackCount: number
  scoreBefore: number
  scoreAfter: number
  proficiencyBefore: number
  proficiencyAfter: number
  stageBefore: number
  stageAfter: number
  masteredBefore: boolean
  masteredAfter: boolean
}

export interface V1LearningSession {
  id: string
  mode: V1LearningMode
  scopeType: 'all' | 'notebook'
  notebookId: string | null
  notebookNameSnapshot: string | null
  quantityRequested: number | 'all'
  queue: V1QueueItemSnapshot[]
  currentIndex: number
  phase: V1LearningPhase
  skippedWordIds: string[]
  stillSkippedWordIds: string[]
  autoSkippedWordIds: string[]
  reviewQueue: string[]
  reviewIndex: number
  results: Record<string, V1SessionWordResult>
  status: V1LearningSessionStatus
  startedAt: string
  endedAt: string | null
  startDaySnapshot: string
  endDaySnapshot: string | null
  timezoneSnapshot: string
  behaviorDays: string[]
  autoPlaySnapshot: boolean
  activeMs: number
  timerStartedAt: string | null
  lastActivityAt: string | null
  ownerDeviceId: string
  takeoverAt: string | null
  endReason: string | null
  seed: number
  revealedWordId: string | null
}

export interface V1LearningFeedbackEvent {
  id: string
  submissionId: string
  sessionId: string
  wordId: string
  termSnapshot: string
  sessionMode: V1LearningMode
  result: V1FeedbackResult
  occurredAt: string
  effectiveDay: string
  scoreBefore: number
  scoreAfter: number
  stageBefore: number
  stageAfter: number
  dueAtAfter: string | null
  deviceId: string
  synthetic?: boolean
}

export interface V1LearningTimeSegment {
  id: string
  sessionId: string
  startedAt: string
  endedAt: string
  day: string
  deviceId: string
}

export interface V1LearningEventSource {
  synthetic?: boolean
}

export interface V1LearningStoredState {
  version: number
  preferences: V1LearningPreferences
  wordStates: Record<string, V1LearningWordState>
  sessions: V1LearningSession[]
  events: V1LearningFeedbackEvent[]
  timeSegments: V1LearningTimeSegment[]
  clockOverrideMs: number | null
  seeded: boolean
}

export interface V1FeedbackOutcome {
  status:
    | 'success'
    | 'failed'
    | 'duplicate'
    | 'lost-response'
    | 'takeover'
    | 'invalid-session'
    | 'not-current'
    | 'not-revealed'
  message?: string
  eventId?: string
  result?: V1FeedbackResult
}
