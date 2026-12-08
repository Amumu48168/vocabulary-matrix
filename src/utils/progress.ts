import type { MasteryLevel, ProficiencyLevel, VocabWord, WordProgress } from '@/types'

export interface ProficiencyMeta {
  level: ProficiencyLevel
  min: number
  max: number
  label: string
  short: string
}

/** 六档熟练度的唯一配置；UI、数据、复习间隔都从这里取。 */
export const PROFICIENCY_META: ProficiencyMeta[] = [
  { level: 0, min: 0, max: 19, label: '新词', short: 'L0' },
  { level: 1, min: 20, max: 39, label: '初识', short: 'L1' },
  { level: 2, min: 40, max: 59, label: '巩固', short: 'L2' },
  { level: 3, min: 60, max: 79, label: '熟练', short: 'L3' },
  { level: 4, min: 80, max: 94, label: '精通', short: 'L4' },
  { level: 5, min: 95, max: 100, label: '固化', short: 'L5' },
]

export function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0
  return Math.max(0, Math.min(100, Math.round(score)))
}

export function scoreToLevel(score: number): ProficiencyLevel {
  const value = clampScore(score)
  if (value >= 95) return 5
  if (value >= 80) return 4
  if (value >= 60) return 3
  if (value >= 40) return 2
  if (value >= 20) return 1
  return 0
}

export function levelMeta(score: number): ProficiencyMeta {
  return PROFICIENCY_META[scoreToLevel(score)]
}

/** 旧页面的三档 mastery 由 score 派生，保持兼容。 */
export function masteryFromScore(score: number): MasteryLevel {
  const value = clampScore(score)
  if (value >= 80) return 'mastered'
  if (value >= 20) return 'learning'
  return 'new'
}

/** 旧数据迁移：仅有 mastery 时给一个合理的初始 score。 */
export function scoreFromMastery(mastery: MasteryLevel): number {
  if (mastery === 'mastered') return 85
  if (mastery === 'learning') return 45
  return 0
}

export function initialProgress(): WordProgress {
  return {
    score: 0,
    lastReviewAt: null,
    nextReviewAt: null,
    streak: 0,
    failCount: 0,
  }
}

/** 把旧数据 / 不完整数据补成完整 WordProgress。 */
export function normalizeProgress(word: Pick<VocabWord, 'mastery' | 'progress'>): WordProgress {
  const saved = word.progress
  return {
    score: clampScore(saved?.score ?? scoreFromMastery(word.mastery)),
    lastReviewAt: saved?.lastReviewAt ?? null,
    nextReviewAt: saved?.nextReviewAt ?? null,
    streak: Math.max(0, saved?.streak ?? 0),
    failCount: Math.max(0, saved?.failCount ?? 0),
  }
}

export function progressOf(word: Pick<VocabWord, 'mastery' | 'progress'>): WordProgress {
  return normalizeProgress(word)
}

/** 同档内 0–1 的进度，用来计算词块底色深浅。 */
export function levelProgress(score: number): number {
  const meta = levelMeta(score)
  if (meta.max === meta.min) return 1
  return Math.max(0, Math.min(1, (clampScore(score) - meta.min) / (meta.max - meta.min)))
}

/**
 * 一次学习反馈后的进度。
 * 轻量改良 SM-2：分数增量 + 由等级决定的基础间隔。
 */
export function applyReviewProgress(
  current: WordProgress,
  result: 'known' | 'unknown',
  now = new Date(),
): WordProgress {
  const next = { ...current }
  if (result === 'known') {
    next.streak += 1
    next.score = clampScore(current.score + 10 + Math.min(next.streak, 5) * 2)
  } else {
    next.failCount += 1
    next.streak = 0
    next.score = clampScore(current.score - (16 + Math.min(next.failCount, 3) * 3))
  }

  const level = scoreToLevel(next.score)
  // L0 当天很快再看；L1–L5 分别 1 / 3 / 7 / 21 / 60 天。
  const baseDays = [0.25, 1, 3, 7, 21, 60][level]
  const days =
    result === 'known'
      ? baseDays * (1 + Math.min(next.streak, 5) * 0.08)
      : 1
  next.lastReviewAt = now.toISOString()
  next.nextReviewAt = new Date(now.getTime() + days * 86_400_000).toISOString()
  return next
}
