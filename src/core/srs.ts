/**
 * Lightweight SM-2 spaced repetition scheduler (SM-2-lite).
 *
 * Bridges typing practice and flashcard review into a single mastery model:
 * - Mastery 0: unseen
 * - Mastery 1: learning (reps === 1, or lapsed)
 * - Mastery 2: familiar (reps === 2 or intervalDays >= 3)
 * - Mastery 3: mastered (reps >= 3 and intervalDays >= 7)
 */

import type { SrsQuality, WordSrsRecord } from './types'

export const MS_PER_DAY = 24 * 60 * 60 * 1000
const MIN_EASE = 1.3
const DEFAULT_EASE = 2.5

export function createSrsRecord(now = Date.now()): WordSrsRecord {
  return {
    ease: DEFAULT_EASE,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: now,
    mastery: 0,
  }
}

function computeMastery(reps: number, intervalDays: number): 0 | 1 | 2 | 3 {
  if (reps <= 0) return 0
  if (reps >= 3 && intervalDays >= 7) return 3
  if (reps >= 2 || intervalDays >= 3) return 2
  return 1
}

/**
 * Update an SRS record after one review or typing attempt.
 *
 * - `again`: resets reps to 0, increments lapses, sets mastery to 1 (learning) and due immediately (+10 min).
 * - `hard`: gentle progression (1 day -> 2 days -> interval * 1.2), slightly lowers ease.
 * - `good`: standard SM-2 progression (1 day -> 3 days -> 7 days -> interval * ease).
 *   Typing first-try correct maps to `good`, cleanly promoting mastery 0 -> 1 -> 2 -> 3.
 * - `easy`: accelerated progression (3 days -> 7 days -> interval * ease * 1.3), raises ease.
 */
export function reviewSrsRecord(
  record: WordSrsRecord | undefined,
  quality: SrsQuality,
  now = Date.now(),
): WordSrsRecord {
  const prev = record ?? createSrsRecord(now)
  let ease = prev.ease
  let reps = prev.reps
  let lapses = prev.lapses
  let intervalDays = prev.intervalDays

  switch (quality) {
    case 'again': {
      reps = 0
      lapses += 1
      ease = Math.max(MIN_EASE, Number((ease - 0.2).toFixed(2)))
      intervalDays = 0
      return {
        ease,
        intervalDays,
        reps,
        lapses,
        dueAt: now + 10 * 60 * 1000, // due again in 10 minutes
        lastReviewedAt: now,
        mastery: 1,
      }
    }
    case 'hard': {
      ease = Math.max(MIN_EASE, Number((ease - 0.15).toFixed(2)))
      reps += 1
      if (reps === 1) intervalDays = 1
      else if (reps === 2) intervalDays = 2
      else intervalDays = Math.max(2, Math.round(intervalDays * 1.2))
      break
    }
    case 'good': {
      reps += 1
      if (reps === 1) intervalDays = 1
      else if (reps === 2) intervalDays = 3
      else if (reps === 3) intervalDays = 7
      else intervalDays = Math.max(intervalDays + 1, Math.round(intervalDays * ease))
      break
    }
    case 'easy': {
      ease = Number((ease + 0.15).toFixed(2))
      reps += 1
      if (reps === 1) intervalDays = 3
      else if (reps === 2) intervalDays = 7
      else intervalDays = Math.max(intervalDays + 2, Math.round(intervalDays * ease * 1.3))
      break
    }
  }

  return {
    ease,
    intervalDays,
    reps,
    lapses,
    dueAt: now + intervalDays * MS_PER_DAY,
    lastReviewedAt: now,
    mastery: computeMastery(reps, intervalDays),
  }
}

/** Return word IDs currently due for review (`dueAt <= now`), ordered most overdue first. */
export function getDueWordIds(
  srsMap: Record<string, WordSrsRecord> | undefined,
  now = Date.now(),
): string[] {
  if (!srsMap) return []
  return Object.entries(srsMap)
    .filter(([, rec]) => rec.dueAt <= now)
    .sort((a, b) => a[1].dueAt - b[1].dueAt)
    .map(([id]) => id)
}
