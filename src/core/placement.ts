/**
 * Cross-language 18-word adaptive placement test engine.
 *
 * Inspired by word-atlas's CEFR placement model and generalized for all
 * Lexicon Press curriculum plugins (English, JLPT N5-N1, TOPIK 1-6, HSK 1-7, etc.):
 * - Samples up to 6 progressive curriculum buckets × 3 clean words = 18 items
 * - Weights answers (`know = 1.0`, `fuzzy = 0.45`, `unknown = 0`)
 * - Computes per-tier mastery, estimated known vocabulary, and recommended starting level
 */

import type { CurriculumUnit, LanguagePlugin, Lexeme } from './types'

export type PlacementAnswer = 'know' | 'fuzzy' | 'unknown'

export interface PlacementBucket {
  id: string
  title: string
  levelStart: number
  levelEnd: number
  totalWords: number
}

export interface PlacementQuestion {
  bucketIndex: number
  bucketTitle: string
  word: Lexeme
}

export interface BucketScore {
  bucketIndex: number
  id: string
  title: string
  levelStart: number
  levelEnd: number
  totalWords: number
  mastery: number
  count: number
  know: number
  fuzzy: number
  unknown: number
}

export interface PlacementResult {
  estimatedVocab: number
  totalCorpusWords: number
  overallMastery: number
  recommendedUnitId: string
  recommendedUnitTitle: string
  recommendedLevel: number
  summary: string
  buckets: BucketScore[]
}

const ANSWER_WEIGHT: Record<PlacementAnswer, number> = {
  know: 1.0,
  fuzzy: 0.45,
  unknown: 0,
}

const MASTERY_THRESHOLD = 0.7
const MAX_BUCKETS = 6
const WORDS_PER_BUCKET = 3

/** Deterministic PRNG (Mulberry32) so tests and seeded sessions are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items]
  const rand = mulberry32(seed)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = arr[i]!
    arr[i] = arr[j]!
    arr[j] = tmp
  }
  return arr
}

/** Derive 2..6 progressive curriculum buckets from a language plugin. */
export function buildPlacementBuckets(plugin: LanguagePlugin): PlacementBucket[] {
  const units = plugin.units.filter((u) => u.count > 0)
  if (units.length >= 2) {
    // Select up to MAX_BUCKETS evenly spaced units so large curricula stay concise
    const picked: CurriculumUnit[] =
      units.length <= MAX_BUCKETS
        ? units
        : Array.from({ length: MAX_BUCKETS }, (_, i) => {
            const idx = Math.round((i * (units.length - 1)) / (MAX_BUCKETS - 1))
            return units[idx]!
          })
    return picked.map((u) => ({
      id: u.id,
      title: u.title,
      levelStart: u.levelStart,
      levelEnd: u.levelEnd,
      totalWords: u.count,
    }))
  }

  // Fallback for single-unit plugins: split levels into 4 progressive bands
  const maxLevel = plugin.words.reduce((acc, w) => Math.max(acc, w.level), 1)
  const bandCount = Math.min(4, Math.max(1, maxLevel))
  const bands: PlacementBucket[] = []
  for (let i = 0; i < bandCount; i++) {
    const levelStart = Math.floor((i * maxLevel) / bandCount) + 1
    const levelEnd = i === bandCount - 1 ? maxLevel : Math.floor(((i + 1) * maxLevel) / bandCount)
    const count = plugin.words.filter((w) => w.level >= levelStart && w.level <= levelEnd).length
    if (count > 0) {
      bands.push({
        id: `band-${i + 1}`,
        title: `階段 ${i + 1}（第 ${levelStart}–${levelEnd} 課）`,
        levelStart,
        levelEnd,
        totalWords: count,
      })
    }
  }
  return bands
}

/** Pick clean, well-glossed representative words from a bucket. */
function pickBucketWords(pool: readonly Lexeme[], count: number, seed: number): Lexeme[] {
  if (pool.length <= count) return seededShuffle(pool, seed)

  const tier1: Lexeme[] = []
  const tier2: Lexeme[] = []
  for (const w of pool) {
    const text = w.script.text.trim()
    const hasGloss = Boolean(w.glosses.primary?.trim())
    const cleanLen = text.length >= 1 && text.length <= 24
    if (hasGloss && cleanLen) tier1.push(w)
    else tier2.push(w)
  }

  const ordered = [...seededShuffle(tier1, seed + 17), ...seededShuffle(tier2, seed + 53)]
  const seen = new Set<string>()
  const picked: Lexeme[] = []
  for (const w of ordered) {
    const key = w.script.text.trim().toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    picked.push(w)
    if (picked.length >= count) break
  }
  return picked
}

/** Generate a complete placement test deck (typically 12–18 questions). */
export function generatePlacementDeck(
  plugin: LanguagePlugin,
  seed = Date.now(),
): { buckets: PlacementBucket[]; questions: PlacementQuestion[] } {
  const buckets = buildPlacementBuckets(plugin)
  const questions: PlacementQuestion[] = []

  buckets.forEach((bucket, bucketIndex) => {
    const pool = plugin.words.filter(
      (w) => w.level >= bucket.levelStart && w.level <= bucket.levelEnd,
    )
    const chosen = pickBucketWords(pool, WORDS_PER_BUCKET, seed + bucketIndex * 97)
    for (const word of chosen) {
      questions.push({
        bucketIndex,
        bucketTitle: bucket.title,
        word,
      })
    }
  })

  return { buckets, questions }
}

/** Evaluate answered placement items and produce an actionable starting recommendation. */
export function evaluatePlacement(
  buckets: readonly PlacementBucket[],
  answers: readonly { bucketIndex: number; answer: PlacementAnswer }[],
  totalCorpusWords: number,
): PlacementResult {
  const scores: BucketScore[] = buckets.map((b, idx) => {
    const items = answers.filter((a) => a.bucketIndex === idx)
    let know = 0
    let fuzzy = 0
    let unknown = 0
    let weightSum = 0
    for (const it of items) {
      if (it.answer === 'know') know += 1
      else if (it.answer === 'fuzzy') fuzzy += 1
      else unknown += 1
      weightSum += ANSWER_WEIGHT[it.answer]
    }
    const mastery = items.length > 0 ? weightSum / items.length : 0
    return {
      bucketIndex: idx,
      id: b.id,
      title: b.title,
      levelStart: b.levelStart,
      levelEnd: b.levelEnd,
      totalWords: b.totalWords,
      mastery,
      count: items.length,
      know,
      fuzzy,
      unknown,
    }
  })

  // Estimate known vocabulary proportionally across bucket sizes, scaled to full corpus
  const bucketTotalWords = scores.reduce((sum, s) => sum + s.totalWords, 0)
  const weightedKnown = scores.reduce((sum, s) => sum + s.totalWords * s.mastery, 0)
  const overallMastery = bucketTotalWords > 0 ? weightedKnown / bucketTotalWords : 0
  const estimatedVocab = Math.round(totalCorpusWords * overallMastery)

  // First bucket whose mastery is below MASTERY_THRESHOLD becomes the recommended start
  const firstWeak = scores.find((s) => s.mastery < MASTERY_THRESHOLD) ?? scores[scores.length - 1]
  const recommendedUnitId = firstWeak?.id ?? ''
  const recommendedUnitTitle = firstWeak?.title ?? '基礎課程'
  const recommendedLevel = firstWeak?.levelStart ?? 1

  let summary: string
  if (overallMastery >= 0.85) {
    summary = '整體詞彙基礎相當扎實，建議直接從高階單元切入精煉，並搭配到期複習維持長期穩定度。'
  } else if (overallMastery >= 0.55) {
    summary = `基礎詞彙已具規模，建議從「${recommendedUnitTitle}」開始系統推進，補齊中高階盲區。`
  } else if (overallMastery >= 0.25) {
    summary = `已認識部分常見詞條，建議從「${recommendedUnitTitle}」起步，透過打字與 FSRS 曲線建立穩固記憶。`
  } else {
    summary = `適合從「${recommendedUnitTitle}」循序啟航，搭配鍵盤拆鍵提示快速累積核心詞彙。`
  }

  return {
    estimatedVocab,
    totalCorpusWords,
    overallMastery,
    recommendedUnitId,
    recommendedUnitTitle,
    recommendedLevel,
    summary,
    buckets: scores,
  }
}
