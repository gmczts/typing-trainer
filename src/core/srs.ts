/**
 * Dual-engine spaced repetition scheduler supporting both:
 * - FSRS-6 (via `ts-fsrs`, default 90% target retention, short learning steps)
 * - Legacy SM-2-lite (100% backwards compatible with existing records & tests)
 *
 * Bridges typing practice and flashcard review into a single mastery model:
 * - Mastery 0: unseen
 * - Mastery 1: learning (reps === 1, or lapsed / FSRS Learning-Relearning)
 * - Mastery 2: familiar (reps === 2 or intervalDays >= 3 / FSRS Review < 21d stability)
 * - Mastery 3: mastered (SM-2: reps >= 3 && intervalDays >= 7; FSRS: Review && stability >= 21d)
 */

import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from 'ts-fsrs'
import type { FsrsCardState, SrsAlgorithm, SrsQuality, WordSrsRecord } from './types'

export const MS_PER_DAY = 24 * 60 * 60 * 1000
export const FSRS_MASTERED_STABILITY = 21
const MIN_EASE = 1.3
const DEFAULT_EASE = 2.5

const fsrsScheduler = fsrs({
  request_retention: 0.9,
  enable_fuzz: true,
  enable_short_term: true,
  learning_steps: ['1m', '10m'],
  relearning_steps: ['10m'],
})

const QUALITY_TO_GRADE: Record<SrsQuality, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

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

function computeSm2Mastery(reps: number, intervalDays: number): 0 | 1 | 2 | 3 {
  if (reps <= 0) return 0
  if (reps >= 3 && intervalDays >= 7) return 3
  if (reps >= 2 || intervalDays >= 3) return 2
  return 1
}

function computeFsrsMastery(card: Card): 0 | 1 | 2 | 3 {
  if (card.reps <= 0) return 0
  if (card.state === State.Review && card.stability >= FSRS_MASTERED_STABILITY) return 3
  if (card.state === State.Review || card.scheduled_days >= 3) return 2
  return 1
}

/**
 * Hydrate a `ts-fsrs` Card from an existing `WordSrsRecord`.
 * Seamlessly bootstraps legacy SM-2 records without discarding prior learning progress.
 */
function toFsrsCard(record: WordSrsRecord | undefined, now: number): Card {
  if (!record || (record.reps === 0 && record.lapses === 0 && !record.fsrs)) {
    return createEmptyCard(new Date(now))
  }

  if (record.fsrs) {
    return {
      due: new Date(record.dueAt),
      stability: record.fsrs.s,
      difficulty: record.fsrs.d,
      scheduled_days: record.fsrs.sd,
      learning_steps: record.fsrs.ls,
      reps: record.reps,
      lapses: record.lapses,
      state: record.fsrs.st as State,
      last_review: record.lastReviewedAt ? new Date(record.lastReviewedAt) : undefined,
    }
  }

  // Smooth bootstrap from legacy SM-2 record
  const estStability = Math.max(0.5, record.intervalDays || (record.mastery >= 2 ? 4 : 1))
  const estDifficulty = Math.min(10, Math.max(1, Number((8 - (record.ease - 1.3) * 2.5).toFixed(2))))
  const state = record.reps >= 2 || record.intervalDays >= 3 ? State.Review : State.Learning

  return {
    due: new Date(record.dueAt),
    stability: estStability,
    difficulty: estDifficulty,
    scheduled_days: record.intervalDays,
    learning_steps: 0,
    reps: record.reps,
    lapses: record.lapses,
    state,
    last_review: record.lastReviewedAt ? new Date(record.lastReviewedAt) : undefined,
  }
}

function fromFsrsCard(card: Card, prevEase: number, now: number): WordSrsRecord {
  const dueAt = card.due.getTime()
  const intervalDays = Math.max(0, Math.round((dueAt - now) / MS_PER_DAY))
  const fsrsState: FsrsCardState = {
    s: Number((card.stability ?? 0).toFixed(3)),
    d: Number((card.difficulty ?? 5).toFixed(3)),
    el: 0,
    sd: Math.max(0, Math.round(card.scheduled_days ?? 0)),
    ls: card.learning_steps ?? 0,
    st: card.state as 0 | 1 | 2 | 3,
  }
  return {
    ease: prevEase,
    intervalDays,
    reps: card.reps,
    lapses: card.lapses,
    dueAt,
    lastReviewedAt: now,
    mastery: computeFsrsMastery(card),
    fsrs: fsrsState,
  }
}

function reviewSm2Record(
  record: WordSrsRecord | undefined,
  quality: SrsQuality,
  now: number,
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
    mastery: computeSm2Mastery(reps, intervalDays),
  }
}

/**
 * Update an SRS record after one review or typing attempt.
 * Defaults to `'sm2'` when `algorithm` is omitted to preserve existing API contracts;
 * UI store passes `preferences.srsAlgorithm` (default `'fsrs'`).
 */
export function reviewSrsRecord(
  record: WordSrsRecord | undefined,
  quality: SrsQuality,
  now = Date.now(),
  algorithm: SrsAlgorithm = 'sm2',
): WordSrsRecord {
  if (algorithm === 'fsrs') {
    const prev = record ?? createSrsRecord(now)
    const card = toFsrsCard(record, now)
    const next = fsrsScheduler.next(card, new Date(now), QUALITY_TO_GRADE[quality]).card
    return fromFsrsCard(next, prev.ease, now)
  }
  return reviewSm2Record(record, quality, now)
}

/** Preview next review interval (ms) for all four rating grades, for button labels. */
export function previewSrsIntervals(
  record: WordSrsRecord | undefined,
  now = Date.now(),
  algorithm: SrsAlgorithm = 'fsrs',
): Record<SrsQuality, number> {
  if (algorithm === 'fsrs') {
    const card = toFsrsCard(record, now)
    const preview = fsrsScheduler.repeat(card, new Date(now))
    return {
      again: Math.max(60_000, preview[Rating.Again].card.due.getTime() - now),
      hard: Math.max(60_000, preview[Rating.Hard].card.due.getTime() - now),
      good: Math.max(60_000, preview[Rating.Good].card.due.getTime() - now),
      easy: Math.max(60_000, preview[Rating.Easy].card.due.getTime() - now),
    }
  }

  return {
    again: reviewSm2Record(record, 'again', now).dueAt - now,
    hard: reviewSm2Record(record, 'hard', now).dueAt - now,
    good: reviewSm2Record(record, 'good', now).dueAt - now,
    easy: reviewSm2Record(record, 'easy', now).dueAt - now,
  }
}

/** Format an interval duration in milliseconds into concise Traditional Chinese labels. */
export function formatSrsInterval(ms: number): string {
  const mins = Math.round(ms / 60_000)
  if (mins < 1) return '<1分'
  if (mins < 60) return `${mins}分`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}時`
  const days = Math.round(hours / 24)
  if (days < 31) return `${days}天`
  const months = Math.round(days / 30)
  if (months < 12) return `${months}月`
  return `${(days / 365).toFixed(1)}年`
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
