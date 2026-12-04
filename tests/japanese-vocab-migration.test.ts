import { describe, expect, it } from 'vitest'
import { migrateFromV1, validateAndParseBackup } from '../src/core/storage'
import { ALL_LANGUAGE_IDS, emptyStorageV2 } from '../src/core/types'

describe('japanese-vocab joins the persisted schema without data loss', () => {
  it('is part of ALL_LANGUAGE_IDS exactly once', () => {
    expect(ALL_LANGUAGE_IDS).toContain('japanese-vocab')
    expect(ALL_LANGUAGE_IDS.filter((id) => id === 'japanese-vocab')).toHaveLength(1)
  })

  it('emptyStorageV2 seeds progress for every language including japanese-vocab', () => {
    const empty = emptyStorageV2('light')
    for (const id of ALL_LANGUAGE_IDS) {
      expect(empty.progress[id], `missing progress for ${id}`).toBeDefined()
      expect(empty.progress[id].completedLevels).toEqual([])
    }
  })

  it('backfills japanese-vocab when loading a snapshot saved before it existed', () => {
    // A v2 snapshot from a build that only knew the original five languages
    const old = emptyStorageV2('dark') as unknown as {
      progress: Record<string, unknown>
    }
    delete old.progress['japanese-vocab']
    old.progress.japanese = {
      completedLevels: [1, 2],
      results: {},
      wrongWords: { 'japanese:0': 3 },
      totalAnswered: 20,
      totalCorrect: 18,
      totalSessions: 2,
      lastPlayed: '2026-12-01T00:00:00.000Z',
      mastery: { 'japanese:0': 2 },
      favorites: ['japanese:0'],
      srs: {},
    }

    // Importing an older backup must not fail just because the new plugin is absent.
    const parsed = validateAndParseBackup(JSON.stringify(old))
    expect(parsed.ok).toBe(true)
    const migrated = (parsed as { ok: true; data: ReturnType<typeof emptyStorageV2> }).data

    // New language is present and empty…
    expect(migrated.progress['japanese-vocab']).toBeDefined()
    expect(migrated.progress['japanese-vocab'].completedLevels).toEqual([])
    expect(migrated.progress['japanese-vocab'].totalAnswered).toBe(0)
    // …and the pre-existing grammar progress is untouched.
    expect(migrated.progress.japanese.completedLevels).toEqual([1, 2])
    expect(migrated.progress.japanese.totalAnswered).toBe(20)
    expect(migrated.progress.japanese.favorites).toEqual(['japanese:0'])
  })

  it('backfills japanese-vocab when migrating from v1 localStorage', () => {
    const store: Record<string, string> = {
      'typing-trainer:japanese': JSON.stringify({
        completedLevels: [5],
        totalAnswered: 50,
        totalCorrect: 44,
      }),
      'typing-trainer:theme': 'dark',
    }

    const v1 = migrateFromV1({ getItem: (k: string) => store[k] ?? null })

    expect(v1.progress['japanese-vocab']).toBeDefined()
    expect(v1.progress['japanese-vocab'].totalAnswered).toBe(0)
    // The grammar plugin's v1 record still lands where it belongs.
    expect(v1.progress.japanese.completedLevels).toEqual([5])
    expect(v1.progress.japanese.totalAnswered).toBe(50)
  })
})
