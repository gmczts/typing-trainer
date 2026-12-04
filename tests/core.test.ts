import { describe, expect, it } from 'vitest'
import { buildHash, parseHash, type AppRoute } from '../src/core/router'
import { createSrsRecord, getDueWordIds, MS_PER_DAY, reviewSrsRecord } from '../src/core/srs'
import {
  exportBackupJson,
  mergeStorageV2,
  migrateFromV1,
  validateAndParseBackup,
} from '../src/core/storage'
import { emptyStorageV2, type Lexeme } from '../src/core/types'
import { createInitialPracticeState, practiceReducer } from '../src/hooks/usePractice'

describe('Core SRS scheduler (src/core/srs.ts)', () => {
  it('progresses intervals and mastery 0 -> 1 -> 2 -> 3 on good reviews', () => {
    const t0 = 1_700_000_000_000
    const initial = createSrsRecord(t0)
    expect(initial.mastery).toBe(0)

    const r1 = reviewSrsRecord(initial, 'good', t0)
    expect(r1.reps).toBe(1)
    expect(r1.intervalDays).toBe(1)
    expect(r1.mastery).toBe(1)
    expect(r1.dueAt).toBe(t0 + 1 * MS_PER_DAY)

    const r2 = reviewSrsRecord(r1, 'good', r1.dueAt)
    expect(r2.reps).toBe(2)
    expect(r2.intervalDays).toBe(3)
    expect(r2.mastery).toBe(2)

    const r3 = reviewSrsRecord(r2, 'good', r2.dueAt)
    expect(r3.reps).toBe(3)
    expect(r3.intervalDays).toBe(7)
    expect(r3.mastery).toBe(3)

    const r4 = reviewSrsRecord(r3, 'good', r3.dueAt)
    expect(r4.reps).toBe(4)
    expect(r4.intervalDays).toBeGreaterThan(7)
    expect(r4.mastery).toBe(3)
  })

  it('resets reps and increments lapses on again, and orders due words most overdue first', () => {
    const t0 = 1_700_000_000_000
    const mastered = reviewSrsRecord(
      reviewSrsRecord(reviewSrsRecord(undefined, 'good', t0), 'good', t0 + MS_PER_DAY),
      'good',
      t0 + 4 * MS_PER_DAY,
    )
    expect(mastered.mastery).toBe(3)

    const lapsed = reviewSrsRecord(mastered, 'again', t0 + 11 * MS_PER_DAY)
    expect(lapsed.reps).toBe(0)
    expect(lapsed.lapses).toBe(1)
    expect(lapsed.intervalDays).toBe(0)
    expect(lapsed.mastery).toBe(1)
    expect(lapsed.ease).toBeLessThan(mastered.ease)

    const dueIds = getDueWordIds(
      {
        future: { ...mastered, dueAt: t0 + 100 * MS_PER_DAY },
        older: { ...lapsed, dueAt: t0 - 2 * MS_PER_DAY },
        recent: { ...lapsed, dueAt: t0 - 1000 },
      },
      t0,
    )
    expect(dueIds).toEqual(['older', 'recent'])
  })
})

describe('Core storage v2 & v1 migration (src/core/storage.ts)', () => {
  it('migrates v1 localStorage losslessly and converts memphis theme to light', () => {
    const store = new Map<string, string>([
      ['typing-trainer:theme', 'memphis'],
      ['typing-trainer:daily-goal', '30'],
      [
        'typing-trainer:cantonese',
        JSON.stringify({
          completedLevels: [1, 2],
          results: {
            1: {
              level: 1,
              accuracy: 0.9,
              errors: 1,
              seconds: 42,
              date: '2026-01-10T10:00:00.000Z',
              wrongWordIds: ['cantonese:3'],
            },
          },
          wrongWords: { 'cantonese:3': 2 },
          totalAnswered: 20,
          totalCorrect: 18,
          totalSessions: 2,
          lastPlayed: '2026-01-10T10:00:00.000Z',
          mastery: { 'cantonese:0': 3, 'cantonese:1': 2 },
          favorites: ['cantonese:0'],
        }),
      ],
    ])

    const mockStorage = { getItem: (k: string) => store.get(k) ?? null }
    const migrated = migrateFromV1(mockStorage, Date.parse('2026-01-11T00:00:00.000Z'))

    expect(migrated.schemaVersion).toBe(2)
    expect(migrated.preferences.theme).toBe('light')
    expect(migrated.preferences.dailyGoal).toBe(30)
    expect(migrated.progress.cantonese.completedLevels).toEqual([1, 2])
    expect(migrated.progress.cantonese.favorites).toEqual(['cantonese:0'])
    expect(migrated.progress.cantonese.wrongWords['cantonese:3']).toBe(2)
    // Legacy mastery entries are backfilled into SRS records
    expect(migrated.progress.cantonese.srs['cantonese:0']?.mastery).toBe(3)
    expect(migrated.progress.cantonese.srs['cantonese:1']?.mastery).toBe(2)
    // Activity is seeded from level results when v1 activity key is absent
    expect(migrated.activity.length).toBe(1)
  })

  it('exports, validates, rejects invalid JSON, and merges backups cleanly', () => {
    const a = emptyStorageV2('light')
    a.progress.japanese.completedLevels = [1]
    a.progress.japanese.favorites = ['japanese:0']

    const json = exportBackupJson(a)
    const parsed = validateAndParseBackup(json)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.progress.japanese.completedLevels).toEqual([1])
      expect(parsed.data.progress.japanese.favorites).toEqual(['japanese:0'])
    }

    expect(validateAndParseBackup('{not-json').ok).toBe(false)
    expect(validateAndParseBackup(JSON.stringify({ schemaVersion: 1 })).ok).toBe(false)

    const b = emptyStorageV2('dark')
    b.progress.japanese.completedLevels = [2]
    b.progress.japanese.favorites = ['japanese:5']

    const merged = mergeStorageV2(a, b)
    expect(merged.progress.japanese.completedLevels).toEqual([1, 2])
    expect(merged.progress.japanese.favorites).toEqual(['japanese:0', 'japanese:5'])
  })
})

describe('Core Hash Router (src/core/router.ts)', () => {
  it('roundtrips all AppRoute variants via buildHash and parseHash', () => {
    const routes: AppRoute[] = [
      { kind: 'home' },
      { kind: 'workspace', lang: 'cantonese', tab: 'learn' },
      { kind: 'workspace', lang: 'japanese', tab: 'review' },
      { kind: 'workspace', lang: 'korean', tab: 'lexicon' },
      { kind: 'workspace', lang: 'spanish', tab: 'lab' },
      { kind: 'practice-level', lang: 'chinese', level: 12 },
      { kind: 'practice-level', lang: 'cantonese', level: 3, focusWordId: 'cantonese:24' },
      { kind: 'practice-deck', lang: 'japanese', deckKind: 'due' },
      { kind: 'practice-deck', lang: 'spanish', deckKind: 'wrong' },
      { kind: 'practice-deck', lang: 'korean', deckKind: 'favorites' },
      { kind: 'practice-deck', lang: 'chinese', deckKind: 'sprint' },
    ]

    for (const r of routes) {
      const hash = buildHash(r)
      expect(parseHash(hash)).toEqual(r)
    }

    expect(buildHash({ kind: 'practice-deck', lang: 'chinese', deckKind: 'sprint' })).toBe(
      '#/chinese/practice/deck/sprint',
    )
    expect(parseHash('#/chinese/practice/deck/sprint')).toEqual({
      kind: 'practice-deck',
      lang: 'chinese',
      deckKind: 'sprint',
    })

    // Invalid routes fall back safely
    expect(parseHash('')).toEqual({ kind: 'home' })
    expect(parseHash('#/unknown')).toEqual({ kind: 'home' })
    expect(parseHash('#/cantonese/unknown-tab')).toEqual({
      kind: 'workspace',
      lang: 'cantonese',
      tab: 'learn',
    })
  })
})

describe('Practice reducer (src/hooks/usePractice.ts)', () => {
  const sampleLexemes: Lexeme[] = [
    {
      id: 'cantonese:0',
      index: 0,
      level: 1,
      positionInLevel: 1,
      unitId: 'core-500',
      script: { text: '我', lang: 'zh-HK' },
      phonetics: { primary: 'ngo5' },
      glosses: { primary: 'I' },
      typing: { canonical: 'vo', displayAnswer: 'vo' },
      searchText: '我 ngo5 vo',
    },
    {
      id: 'cantonese:1',
      index: 1,
      level: 1,
      positionInLevel: 2,
      unitId: 'core-500',
      script: { text: '你', lang: 'zh-HK' },
      phonetics: { primary: 'nei5' },
      glosses: { primary: 'you' },
      typing: { canonical: 'ni', displayAnswer: 'ni' },
      searchText: '你 nei5 ni',
    },
  ]

  it('tracks wrong entries, hints, elapsed time, charsTyped, and transitions to summary', () => {
    const t0 = 1_700_000_000_000
    let state = createInitialPracticeState(sampleLexemes, t0, 1)
    expect(state.phase).toBe('practicing')
    expect(state.index).toBe(0)

    // First word: correct on first try
    state = practiceReducer(state, { type: 'TICK', now: t0 + 5000 })
    expect(state.elapsedSeconds).toBe(5)
    state = practiceReducer(state, { type: 'CORRECT_MARK', charsCount: 2 })
    expect(state.correctFirstTry).toBe(1)
    expect(state.justCorrect).toBe(true)
    expect(state.charsTyped).toBe(2)

    state = practiceReducer(state, { type: 'ADVANCE', now: t0 + 6000 })
    expect(state.index).toBe(1)
    expect(state.justCorrect).toBe(false)

    // Second word: wrong attempt + hint reveal -> then correct (not first try)
    state = practiceReducer(state, { type: 'WRONG', attempt: 'na' })
    expect(state.errors).toBe(1)
    expect(state.wrongEntries).toHaveLength(1)
    expect(state.wrongEntries[0].attempts).toEqual(['na'])

    state = practiceReducer(state, { type: 'REVEAL_HINT' })
    expect(state.hintUsed).toBe(true)
    expect(state.hintsUsedCount).toBe(1)

    state = practiceReducer(state, { type: 'CORRECT_MARK', softNotice: '測試提醒', charsCount: 2 })
    expect(state.correctFirstTry).toBe(1) // did not increment
    expect(state.softNotice).toBe('測試提醒')
    expect(state.charsTyped).toBe(4)

    state = practiceReducer(state, { type: 'ADVANCE', now: t0 + 12_000 })
    expect(state.phase).toBe('summary')
    expect(state.elapsedSeconds).toBe(12)

    // Reset increments sessionId and restarts cleanly
    state = practiceReducer(state, { type: 'RESET', order: sampleLexemes, now: t0 + 20_000 })
    expect(state.sessionId).toBe(2)
    expect(state.phase).toBe('practicing')
    expect(state.errors).toBe(0)
    expect(state.wrongEntries).toEqual([])
  })

  it('handles SKIP (recording skipped word, incrementing errors, advancing and finishing)', () => {
    const t0 = 1_700_000_000_000
    let state = createInitialPracticeState(sampleLexemes, t0, 1)

    // Skip first word -> advances to index 1
    state = practiceReducer(state, { type: 'SKIP', now: t0 + 3000 })
    expect(state.phase).toBe('practicing')
    expect(state.index).toBe(1)
    expect(state.errors).toBe(1)
    expect(state.wrongEntries).toHaveLength(1)
    expect(state.wrongEntries[0].word.id).toBe('cantonese:0')
    expect(state.wrongEntries[0].attempts).toEqual(['（略過）'])

    // Skip last word -> finishes to summary
    state = practiceReducer(state, { type: 'SKIP', now: t0 + 8000 })
    expect(state.phase).toBe('summary')
    expect(state.errors).toBe(2)
    expect(state.elapsedSeconds).toBe(8)
    expect(state.wrongEntries).toHaveLength(2)
    expect(state.wrongEntries[1].word.id).toBe('cantonese:1')
    expect(state.wrongEntries[1].attempts).toEqual(['（略過）'])
  })

  it('handles FINISH_NOW for timed sprint mode by slicing order to completed words', () => {
    const t0 = 1_700_000_000_000
    let state = createInitialPracticeState(sampleLexemes, t0, 1)

    // Complete first word, now on second word (index 1)
    state = practiceReducer(state, { type: 'CORRECT_MARK', charsCount: 2 })
    state = practiceReducer(state, { type: 'ADVANCE', now: t0 + 5000 })
    expect(state.index).toBe(1)

    // Timer expires at 60s
    state = practiceReducer(state, { type: 'FINISH_NOW', now: t0 + 60_000 })
    expect(state.phase).toBe('summary')
    expect(state.elapsedSeconds).toBe(60)
    expect(state.order).toHaveLength(1)
    expect(state.order[0].id).toBe('cantonese:0')
    expect(state.correctFirstTry).toBe(1)
  })
})
