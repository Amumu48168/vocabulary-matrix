import { DAY_MS } from './rules'

const dateFormatterCache = new Map<string, Intl.DateTimeFormat>()

function dayFormatter(timezone: string): Intl.DateTimeFormat {
  let formatter = dateFormatterCache.get(timezone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    dateFormatterCache.set(timezone, formatter)
  }
  return formatter
}

export function dayKey(isoOrMs: string | number, timezone: string): string {
  const date = new Date(isoOrMs)
  const parts = dayFormatter(timezone).formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  return `${year}-${month}-${day}`
}

export function localParts(ms: number, timezone: string): { year: number; month: number; day: number } {
  const key = dayKey(ms, timezone)
  const [year, month, day] = key.split('-').map(Number)
  return { year, month, day }
}

function offsetMs(ms: number, timezone: string): number {
  const date = new Date(ms)
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const parts = formatter.formatToParts(date)
  const read = (type: string): number => Number(parts.find((part) => part.type === type)?.value ?? 0)
  const localAsUtc = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'), read('second'))
  return localAsUtc - date.getTime()
}

export function nextLocalMidnight(ms: number, timezone: string): number {
  const { year, month, day } = localParts(ms, timezone)
  const guess = Date.UTC(year, month - 1, day + 1, 0, 0, 0)
  let candidate = guess - offsetMs(guess, timezone)
  // 夏令时边界再校准一次。
  candidate = guess - offsetMs(candidate, timezone)
  return candidate
}

export interface DayInterval {
  day: string
  startMs: number
  endMs: number
}

/** 将活动区间按账户时区自然日拆分；跨日时长分别累计。 */
export function splitIntervalByDay(startIso: string, endIso: string, timezone: string): DayInterval[] {
  const startMs = new Date(startIso).getTime()
  const endMs = new Date(endIso).getTime()
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return []
  const segments: DayInterval[] = []
  let cursor = startMs
  let guard = 0
  while (cursor < endMs && guard < 400) {
    guard += 1
    const midnight = nextLocalMidnight(cursor, timezone)
    const segmentEnd = Math.min(endMs, midnight)
    if (segmentEnd <= cursor) break
    segments.push({
      day: dayKey(cursor, timezone),
      startMs: cursor,
      endMs: segmentEnd,
    })
    cursor = segmentEnd
  }
  return segments
}

export function eachDayKey(startDay: string, endDay: string): string[] {
  const start = new Date(`${startDay}T00:00:00Z`).getTime()
  const end = new Date(`${endDay}T00:00:00Z`).getTime()
  const days: string[] = []
  for (let ms = start; ms <= end; ms += DAY_MS) {
    days.push(new Date(ms).toISOString().slice(0, 10))
  }
  return days
}

export function addDaysToDayKey(day: string, delta: number): string {
  return new Date(new Date(`${day}T00:00:00Z`).getTime() + delta * DAY_MS).toISOString().slice(0, 10)
}

export function daysBetween(startDay: string, endDay: string): number {
  const start = new Date(`${startDay}T00:00:00Z`).getTime()
  const end = new Date(`${endDay}T00:00:00Z`).getTime()
  return Math.round((end - start) / DAY_MS)
}
