import type { V1ProficiencyLevel } from '@/v1/types'

export interface V1ProficiencyMeta {
  level: V1ProficiencyLevel
  label: string
  short: string
  min: number
  max: number
}

export const V1_PROFICIENCY_META: V1ProficiencyMeta[] = [
  { level: 0, label: '未学习', short: '未学习', min: 0, max: 19 },
  { level: 1, label: '初步接触', short: '初识', min: 20, max: 39 },
  { level: 2, label: '学习中', short: '学习', min: 40, max: 59 },
  { level: 3, label: '熟悉', short: '熟悉', min: 60, max: 79 },
  { level: 4, label: '高熟悉', short: '高熟悉', min: 80, max: 100 },
]

export function proficiencyMeta(level: V1ProficiencyLevel): V1ProficiencyMeta {
  return V1_PROFICIENCY_META[level]
}
