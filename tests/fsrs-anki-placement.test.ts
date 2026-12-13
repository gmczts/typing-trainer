import { describe, expect, test } from 'vitest'
import { csvEscape, exportAnkiCsv } from '../src/core/ankiExport'
import {
  buildPlacementBuckets,
  evaluatePlacement,
  generatePlacementDeck,
} from '../src/core/placement'
import {
  FSRS_MASTERED_STABILITY,
  MS_PER_DAY,
  formatSrsInterval,
  previewSrsIntervals,
  reviewSrsRecord,
} from '../src/core/srs'
import { emptyProgress, type LanguagePlugin, type Lexeme } from '../src/core/types'

function makeLexeme(idx: number, level: number, unitId: string): Lexeme {
  return {
    id: `english:${idx}`,
    index: idx,
    level,
    positionInLevel: (idx % 10) + 1,
    unitId,
    script: { text: `word${idx}`, lang: 'en' },
    phonetics: { primary: `/wɜːrd${idx}/` },
    glosses: { primary: `釋義 ${idx}`, pos: { raw: 'n.', label: '名詞' } },
    example: { text: `Sample sentence ${idx}, "quoted".`, translation: `例句翻譯 ${idx}` },
    typing: { canonical: `word${idx}`, displayAnswer: `word${idx}`, breakdown: `W O R D ${idx}` },
    searchText: `word${idx} 釋義 ${idx}`,
  }
}

function makeMockPlugin(): LanguagePlugin {
  const units = [
    { id: 'u1', title: '核心 A1', levelStart: 1, levelEnd: 2, count: 20 },
    { id: 'u2', title: '進階 B1', levelStart: 3, levelEnd: 4, count: 20 },
    { id: 'u3', title: '高階 C1', levelStart: 5, levelEnd: 6, count: 20 },
  ]
  const words: Lexeme[] = []
  let idx = 0
  for (const u of units) {
    for (let lvl = u.levelStart; lvl <= u.levelEnd; lvl++) {
      for (let i = 0; i < 10; i++) {
        words.push(makeLexeme(idx++, lvl, u.id))
      }
    }
  }
  return {
    id: 'english',
    name: '英語',
    englishName: 'English',
    tagline: '測試用詞庫',
    color: '#c9381f',
    speechLang: 'en-US',
    words,
    units,
    options: [],
    defaultOptions: {},
    evaluate: () => ({ status: 'match', matchedLength: 1, targetLength: 1 }),
    matches: () => true,
    keyboardProfile: { kind: 'none' },
    keymapGroups: [],
    keyCards: [],
  }
}

describe('FSRS-6 scheduler (src/core/srs.ts)', () => {
  test('schedules new card with FSRS-6, persists compact fsrs state, and promotes mastery', () => {
    const t0 = Date.UTC(2026, 11, 1, 8, 0, 0)
    const r1 = reviewSrsRecord(undefined, 'good', t0, 'fsrs')
    expect(r1.fsrs).toBeDefined()
    expect(r1.reps).toBe(1)
    expect(r1.dueAt).toBeGreaterThan(t0)

    // Subsequent well-spaced reviews grow stability past mastered threshold
    let rec = r1
    let now = rec.dueAt
    for (let i = 0; i < 5; i++) {
      rec = reviewSrsRecord(rec, 'easy', now, 'fsrs')
      now = rec.dueAt + MS_PER_DAY
    }
    expect(rec.fsrs!.s).toBeGreaterThanOrEqual(FSRS_MASTERED_STABILITY)
    expect(rec.mastery).toBe(3)
  })

  test('smoothly bootstraps legacy SM-2 record into FSRS without losing progress', () => {
    const t0 = Date.UTC(2026, 11, 1, 8, 0, 0)
    const legacy = reviewSrsRecord(
      reviewSrsRecord(undefined, 'good', t0 - 10 * MS_PER_DAY, 'sm2'),
      'good',
      t0 - 7 * MS_PER_DAY,
      'sm2',
    )
    expect(legacy.fsrs).toBeUndefined()
    expect(legacy.reps).toBe(2)

    const migrated = reviewSrsRecord(legacy, 'good', t0, 'fsrs')
    expect(migrated.fsrs).toBeDefined()
    expect(migrated.reps).toBe(3)
    expect(migrated.intervalDays).toBeGreaterThanOrEqual(3)
  })

  test('previews all four interval grades monotonically and formats concise zh-TW labels', () => {
    const t0 = Date.UTC(2026, 11, 1, 8, 0, 0)
    const preview = previewSrsIntervals(undefined, t0, 'fsrs')
    expect(preview.again).toBeLessThanOrEqual(preview.hard)
    expect(preview.hard).toBeLessThanOrEqual(preview.good)
    expect(preview.good).toBeLessThanOrEqual(preview.easy)

    expect(formatSrsInterval(30_000)).toBe('1分')
    expect(formatSrsInterval(10 * 60_000)).toBe('10分')
    expect(formatSrsInterval(5 * 3600_000)).toBe('5時')
    expect(formatSrsInterval(4 * MS_PER_DAY)).toBe('4天')
    expect(formatSrsInterval(60 * MS_PER_DAY)).toBe('2月')
  })
})

describe('Anki UTF-8 CSV exporter (src/core/ankiExport.ts)', () => {
  test('escapes RFC 4180 commas/quotes and exports active words with deconstruction tagline', () => {
    expect(csvEscape('plain')).toBe('plain')
    expect(csvEscape('a, "b"')).toBe('"a, ""b"""')

    const plugin = makeMockPlugin()
    const progress = emptyProgress()
    progress.favorites = ['english:0']
    progress.wrongWords = { 'english:1': 2 }
    progress.srs['english:0'] = reviewSrsRecord(undefined, 'good', Date.UTC(2026, 11, 1), 'fsrs')

    const res = exportAnkiCsv(plugin, progress, {
      scope: 'all-active',
      dateTag: '2026-12-13',
      deconstructions: {
        'english:0': {
          wordId: 'english:0',
          languageId: 'english',
          word: 'word0',
          tagline: '核心意象：測試拆詞',
          diagram: '<svg></svg>',
          formula: 'A + B = C',
          primitiveScene: 'scene',
          explanation: [],
          clozeItems: [],
          punchline: { target: 't', translation: 'z' },
          source: 'custom',
        },
      },
    })

    expect(res.count).toBe(2)
    expect(res.filename).toBe('lexicon-press-english-anki-2026-12-13.csv')
    expect(res.csv.startsWith('\uFEFFWord,Phonetic,Meaning')).toBe(true)
    expect(res.csv).toContain('核心意象：測試拆詞')
    expect(res.csv).toContain('"Sample sentence 0, ""quoted""."')
    expect(res.csv).toContain('lexicon-press english u1')
    expect(res.csv).toContain('bookmarked')
    expect(res.csv).toContain('mistake')
  })
})

describe('Cross-language placement test (src/core/placement.ts)', () => {
  test('samples balanced buckets deterministically and recommends first non-mastered tier', () => {
    const plugin = makeMockPlugin()
    const buckets = buildPlacementBuckets(plugin)
    expect(buckets.length).toBe(3)

    const deck = generatePlacementDeck(plugin, 42)
    expect(deck.questions.length).toBe(9) // 3 units × 3 words

    // Master u1 (3/3 know), weak on u2 (1 fuzzy, 2 unknown), unknown on u3
    const answers = deck.questions.map((q, idx) => {
      if (q.bucketIndex === 0) return { bucketIndex: 0, answer: 'know' as const }
      if (q.bucketIndex === 1) return { bucketIndex: 1, answer: idx === 3 ? ('fuzzy' as const) : ('unknown' as const) }
      return { bucketIndex: 2, answer: 'unknown' as const }
    })

    const res = evaluatePlacement(deck.buckets, answers, plugin.words.length)
    expect(res.recommendedUnitId).toBe('u2')
    expect(res.recommendedLevel).toBe(3)
    expect(res.buckets[0]!.mastery).toBe(1)
    expect(res.buckets[1]!.mastery).toBeCloseTo(0.15, 2)
    expect(res.estimatedVocab).toBeGreaterThan(20)
    expect(res.estimatedVocab).toBeLessThan(35)
  })
})
