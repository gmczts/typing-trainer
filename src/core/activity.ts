/**
 * Pure daily activity log helpers for streak, daily goal ring, and 7-day chart.
 */

import type { DayActivity, LanguageId } from './types'

export const DAILY_GOAL_OPTIONS = [10, 20, 30, 50, 100] as const

export function todayKey(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function isDayActivity(x: unknown): x is DayActivity {
  if (typeof x !== 'object' || x === null) return false
  const d = x as Partial<DayActivity>
  return (
    typeof d.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(d.date) &&
    typeof d.words === 'number' &&
    Number.isFinite(d.words) &&
    typeof d.sessions === 'number' &&
    Number.isFinite(d.sessions) &&
    typeof d.byLang === 'object' &&
    d.byLang !== null
  )
}

/** Purely append/increment a completed practice session into the activity log (rolling 365 days). */
export function addActivityEntry(
  days: readonly DayActivity[],
  lang: LanguageId,
  words: number,
  now = new Date(),
): DayActivity[] {
  if (words <= 0) return [...days]
  const key = todayKey(now)
  const copy = days.map((d) => ({ ...d, byLang: { ...d.byLang } }))
  const existing = copy.find((d) => d.date === key)
  if (existing) {
    existing.words += words
    existing.sessions += 1
    existing.byLang[lang] = (existing.byLang[lang] ?? 0) + words
  } else {
    copy.push({ date: key, words, sessions: 1, byLang: { [lang]: words } })
  }
  copy.sort((a, b) => a.date.localeCompare(b.date))
  return copy.slice(-365)
}

/** Total words practiced today. */
export function getTodayWords(days: readonly DayActivity[], now = new Date()): number {
  const key = todayKey(now)
  return days.find((d) => d.date === key)?.words ?? 0
}

/** Consecutive days with practice, ending today (or yesterday if today has no sessions yet). */
export function getStreak(days: readonly DayActivity[], now = new Date()): number {
  const activeDates = new Set(days.filter((d) => d.words > 0).map((d) => d.date))
  let streak = 0
  const d = new Date(now.getTime())
  if (!activeDates.has(todayKey(d))) {
    d.setDate(d.getDate() - 1)
  }
  while (activeDates.has(todayKey(d))) {
    streak += 1
    d.setDate(d.getDate() - 1)
  }
  return streak
}

export interface DayBar {
  date: string
  /** Short Traditional Chinese weekday label, e.g. "週一" */
  label: string
  words: number
  isToday: boolean
}

const WEEKDAY_LABELS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'] as const

/** Last 7 days, oldest first, for the home dashboard chart. */
export function last7Days(days: readonly DayActivity[], now = new Date()): DayBar[] {
  const map = new Map(days.map((d) => [d.date, d.words]))
  const out: DayBar[] = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime())
    d.setDate(d.getDate() - i)
    const key = todayKey(d)
    out.push({
      date: key,
      label: WEEKDAY_LABELS[d.getDay()] ?? '',
      words: map.get(key) ?? 0,
      isToday: i === 0,
    })
  }
  return out
}
