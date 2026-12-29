/**
 * Pure domain engines for the 5 Classical Poetry Learning Modes:
 * 1. Read & Copy (賞讀臨摹) — live per-Hanzi visual alignment with Mandarin + Cantonese ruby
 * 2. Progressive Fade Recitation (階梯消隱背誦) — Lv.1 Cue-First / Lv.2 Poetic Eyes / Lv.3 Full Blank + single-char peek
 * 3. Couplet Call & Response (上下對句) — 上句→下句 / 下句→上句 / 隨機混練 with 1-to-1 sliced Pinyin & Jyutping
 * 4. Imagery Feihualing (意象飛花令) — 14 classic imagery keywords across the full anthology
 * 5. Verse Tile Assembly (碎玉拼句) — zero-IME tactile character-tile reconstruction with optional distractors
 */

import {
  extractHanzi,
  isHanziChar,
  normalizePoetryHanzi,
  parsePoetryJyutping,
  parsePoetryPinyin,
  resolvePoetryLichenCantoneseScheme,
  type EnrichedPoem,
  type PoetryLine,
} from '../languages/poetry/adapter'

export type PoetryStudioMode = 'copy' | 'fade' | 'couplet' | 'feihualing' | 'tiles'
export type FadeLevel = 'cue-first' | 'poetic-eye' | 'blank'
export type CoupletDirection = 'next' | 'prev' | 'mixed'

/* -------------------------------------------------------------------------- */
/* 1. Per-character alignment & Progressive Fade cell model                   */
/* -------------------------------------------------------------------------- */

export interface VerseCharCell {
  /** Display character (Hanzi or punctuation) */
  char: string
  /** True if this cell is a CJK Hanzi character */
  isHanzi: boolean
  /** 0-based Hanzi index within the line (-1 for punctuation) */
  hanziIndex: number
  /** Whether this char is part of a curated poeticEye span */
  isPoeticEye: boolean
  /** Whether this char is initially visible (unmasked) in the given fade level */
  visibleByDefault: boolean
  /** Corresponding toned Mandarin pinyin syllable for this Hanzi */
  pinyin?: string
  /** Corresponding toned Cantonese Jyutping syllable for this Hanzi */
  jyutping?: string
  /** True when the Cantonese reading ends in Middle Chinese entering-tone coda (-p/-t/-k) */
  isEnteringTone?: boolean
}

/**
 * Split a verse line into annotated cells with 1-to-1 Mandarin pinyin & Cantonese jyutping
 * mapping and per-mode visibility flags for Read & Copy and Progressive Fade.
 */
export function buildVerseCells(
  line: Pick<PoetryLine, 'text' | 'pinyin' | 'jyutping' | 'poeticEyes'>,
  fadeLevel: FadeLevel | 'none',
): VerseCharCell[] {
  const text = line.text
  const pinyinTokens = line.pinyin
    .trim()
    .split(/[\s,，、;；?!？！·]+/)
    .filter(Boolean)
  const jyutpingSyllables = parsePoetryJyutping(line.jyutping)

  // Mark character offsets belonging to any poeticEye substring
  const eyeOffsets = new Set<number>()
  for (const eye of line.poeticEyes) {
    if (!eye) continue
    let start = 0
    while (start < text.length) {
      const idx = text.indexOf(eye, start)
      if (idx === -1) break
      for (let k = idx; k < idx + eye.length; k++) eyeOffsets.add(k)
      start = idx + eye.length
    }
  }

  const cells: VerseCharCell[] = []
  let hanziIndex = 0
  let atClauseStart = true

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    const hanzi = isHanziChar(ch)
    if (!hanzi) {
      cells.push({
        char: ch,
        isHanzi: false,
        hanziIndex: -1,
        isPoeticEye: false,
        visibleByDefault: true,
      })
      if (/[，。、；？！?!]/.test(ch)) {
        atClauseStart = true
      }
      continue
    }

    const isEye = eyeOffsets.has(i)
    let visibleByDefault = true
    if (fadeLevel === 'cue-first') {
      visibleByDefault = atClauseStart
    } else if (fadeLevel === 'poetic-eye') {
      visibleByDefault = !isEye
    } else if (fadeLevel === 'blank') {
      visibleByDefault = false
    }

    const jy = jyutpingSyllables[hanziIndex]
    cells.push({
      char: ch,
      isHanzi: true,
      hanziIndex,
      isPoeticEye: isEye,
      visibleByDefault,
      pinyin: pinyinTokens[hanziIndex],
      jyutping: jy?.full,
      isEnteringTone: jy?.isEntering,
    })
    hanziIndex++
    atClauseStart = false
  }

  return cells
}

/**
 * Compute how many leading Hanzi characters of `targetText` are currently matched
 * by `userInput`, under Hanzi, Jyutping, LichenIME Cantonese Double, Quanpin, or Mandarin Shuangpin.
 */
export function countMatchedHanzi(
  userInput: string,
  targetText: string,
  targetPinyin: string,
  options?: Record<string, string>,
  targetJyutping?: string,
): { matchedHanzi: number; hasMismatch: boolean } {
  const scheme = options?.inputScheme ?? 'hanzi'
  const toneMode = options?.toneMode ?? 'toneless'
  const trimmed = userInput.trim()
  if (!trimmed) return { matchedHanzi: 0, hasMismatch: false }

  if (scheme === 'hanzi') {
    const normTarget = normalizePoetryHanzi(targetText)
    const normInput = normalizePoetryHanzi(trimmed)
    if (!normInput) {
      return { matchedHanzi: 0, hasMismatch: false }
    }
    let matched = 0
    const len = Math.min(normInput.length, normTarget.length)
    while (matched < len && normInput[matched] === normTarget[matched]) matched++
    return {
      matchedHanzi: matched,
      hasMismatch: matched < normInput.length,
    }
  }

  if (scheme === 'jyutping') {
    const jyList = parsePoetryJyutping(targetJyutping ?? '')
    const numbered = toneMode === 'numbered' || /[1-6]/.test(trimmed)
    const normInput = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '')
    let cursor = 0
    let matchedHanzi = 0
    for (const syl of jyList) {
      const code = numbered ? syl.full : syl.plain
      const slice = normInput.slice(cursor, cursor + code.length)
      if (slice.length === 0) return { matchedHanzi, hasMismatch: false }
      if (slice === code) {
        cursor += code.length
        matchedHanzi++
      } else if (code.startsWith(slice)) {
        return { matchedHanzi, hasMismatch: false }
      } else {
        return { matchedHanzi, hasMismatch: true }
      }
    }
    return { matchedHanzi, hasMismatch: cursor < normInput.length }
  }

  if (resolvePoetryLichenCantoneseScheme(scheme)) {
    const jyList = parsePoetryJyutping(targetJyutping ?? '')
    const numbered = toneMode === 'numbered' || /[1-6]/.test(trimmed)
    const normInput = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '')
    const perCharLen = numbered ? 3 : 2
    const fullMatched = Math.min(jyList.length, Math.floor(normInput.length / perCharLen))
    return { matchedHanzi: fullMatched, hasMismatch: false }
  }

  // Mandarin Quanpin or Shuangpin
  const syllables = parsePoetryPinyin(targetPinyin)
  const numbered = toneMode === 'numbered' || /[0-9]/.test(trimmed)

  if (scheme === 'quanpin') {
    const normInput = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '')
    let cursor = 0
    let matchedHanzi = 0
    for (const syl of syllables) {
      const code = numbered && syl.tone > 0 ? `${syl.plain}${syl.tone}` : syl.plain
      const slice = normInput.slice(cursor, cursor + code.length)
      if (slice.length === 0) return { matchedHanzi, hasMismatch: false }
      if (slice === code) {
        cursor += code.length
        matchedHanzi++
      } else if (code.startsWith(slice)) {
        return { matchedHanzi, hasMismatch: false }
      } else {
        return { matchedHanzi, hasMismatch: true }
      }
    }
    return { matchedHanzi, hasMismatch: cursor < normInput.length }
  }

  // Mandarin Shuangpin: 2 keys per char (or 3 with tone digit)
  const normInput = trimmed.toLowerCase().replace(/[^a-z0-9;]/g, '')
  const perCharLen = numbered ? 3 : 2
  const fullMatched = Math.min(syllables.length, Math.floor(normInput.length / perCharLen))
  return { matchedHanzi: fullMatched, hasMismatch: false }
}

/* -------------------------------------------------------------------------- */
/* Exact clause slicer (preserves 1-to-1 pinyin & jyutping alignment)         */
/* -------------------------------------------------------------------------- */

export interface SlicedClause {
  text: string
  pinyin: string
  jyutping: string
  hanziCount: number
}

/**
 * Split a verse line on major clause punctuation (`，`, `；`, `？`, `！`, `。`)
 * while slicing both its 1-to-1 Mandarin pinyin and Cantonese jyutping tokens accurately.
 */
export function splitLineIntoClauses(
  line: Pick<PoetryLine, 'text' | 'pinyin' | 'jyutping'>,
): SlicedClause[] {
  const pinyinTokens = line.pinyin
    .trim()
    .split(/[\s,，、;；?!？！·]+/)
    .filter(Boolean)
  const jyutpingTokens = line.jyutping
    .trim()
    .split(/[\s,，、;；?!？！·]+/)
    .filter(Boolean)

  const rawParts = line.text.split(/[，。；？！?!]+/).map((s) => s.trim()).filter(Boolean)
  const clauses: SlicedClause[] = []
  let cursor = 0

  for (const part of rawParts) {
    const hanziCount = extractHanzi(part).length
    if (hanziCount === 0) continue
    const pySlice = pinyinTokens.slice(cursor, cursor + hanziCount)
    const jySlice = jyutpingTokens.slice(cursor, cursor + hanziCount)
    cursor += hanziCount
    clauses.push({
      text: part,
      pinyin: pySlice.join(' '),
      jyutping: jySlice.join(' '),
      hanziCount,
    })
  }

  return clauses
}

/* -------------------------------------------------------------------------- */
/* 3. Couplet Call & Response (上下對句)                                      */
/* -------------------------------------------------------------------------- */

export interface CoupletPrompt {
  id: string
  poem: EnrichedPoem
  lexemeId: string
  direction: 'next' | 'prev'
  promptText: string
  answerText: string
  answerPinyin: string
  answerJyutping: string
  fullLineText: string
  translation: string
  note?: string
}

export function buildCoupletPrompts(
  poems: readonly EnrichedPoem[],
  direction: CoupletDirection,
  unitFilter?: string,
): CoupletPrompt[] {
  const filtered =
    unitFilter && unitFilter !== 'all'
      ? poems.filter((p) => p.unitId === unitFilter)
      : poems

  const prompts: CoupletPrompt[] = []
  let idx = 0

  for (const poem of filtered) {
    for (let lIdx = 0; lIdx < poem.lines.length; lIdx++) {
      const line = poem.lines[lIdx]!
      const lexemeId = poem.lexemeIds[lIdx]!
      const clauses = splitLineIntoClauses(line)

      if (clauses.length === 2 && clauses[0]!.hanziCount >= 3 && clauses[1]!.hanziCount >= 3) {
        const [first, second] = [clauses[0]!, clauses[1]!]
        const resolvedDir: 'next' | 'prev' =
          direction === 'mixed' ? (idx % 2 === 0 ? 'next' : 'prev') : direction
        idx++
        prompts.push({
          id: `${poem.id}:l${lIdx}:${resolvedDir}`,
          poem,
          lexemeId,
          direction: resolvedDir,
          promptText: resolvedDir === 'next' ? first.text : second.text,
          answerText: resolvedDir === 'next' ? second.text : first.text,
          answerPinyin: resolvedDir === 'next' ? second.pinyin : first.pinyin,
          answerJyutping: resolvedDir === 'next' ? second.jyutping : first.jyutping,
          fullLineText: line.text,
          translation: line.translation,
          note: line.note,
        })
      } else if (clauses.length >= 3) {
        const last = clauses[clauses.length - 1]!
        const headText = clauses.slice(0, -1).map((c) => c.text).join('，')
        const headPinyin = clauses.slice(0, -1).map((c) => c.pinyin).join(' ')
        const headJyutping = clauses.slice(0, -1).map((c) => c.jyutping).join(' ')
        if (last.hanziCount >= 3) {
          const resolvedDir: 'next' | 'prev' =
            direction === 'mixed' ? (idx % 2 === 0 ? 'next' : 'prev') : direction
          idx++
          prompts.push({
            id: `${poem.id}:l${lIdx}:${resolvedDir}`,
            poem,
            lexemeId,
            direction: resolvedDir,
            promptText: resolvedDir === 'next' ? headText : last.text,
            answerText: resolvedDir === 'next' ? last.text : headText,
            answerPinyin: resolvedDir === 'next' ? last.pinyin : headPinyin,
            answerJyutping: resolvedDir === 'next' ? last.jyutping : headJyutping,
            fullLineText: line.text,
            translation: line.translation,
            note: line.note,
          })
        }
      }
    }
  }

  return prompts
}

/* -------------------------------------------------------------------------- */
/* 4. Imagery Feihualing (意象飛花令)                                         */
/* -------------------------------------------------------------------------- */

export interface FeihualingKeywordInfo {
  keyword: string
  themeLabel: string
  count: number
}

export interface FeihualingItem {
  id: string
  keyword: string
  poem: EnrichedPoem
  lexemeId: string
  /** Target poetic clause containing the keyword */
  clauseText: string
  clausePinyin: string
  clauseJyutping: string
  /** Neighboring clause clue from the same line (makes every prompt uniquely solvable) */
  companionClause?: string
  companionPosition?: 'before' | 'after'
  translation: string
  /** Masked display with keyword highlighted, e.g. "□□明月□" */
  maskedPreview: string
}

export const FEIHUALING_THEMES: readonly { keyword: string; label: string }[] = [
  { keyword: '月', label: '明月清輝' },
  { keyword: '風', label: '清風長吟' },
  { keyword: '山', label: '青山遠嶂' },
  { keyword: '春', label: '春色芳華' },
  { keyword: '花', label: '繁花落英' },
  { keyword: '江', label: '大江潮湧' },
  { keyword: '夜', label: '孤夜深沉' },
  { keyword: '天', label: '長天寥廓' },
  { keyword: '心', label: '丹心故情' },
  { keyword: '酒', label: '把酒放歌' },
  { keyword: '歸', label: '歸途鄉心' },
  { keyword: '秋', label: '秋聲霜葉' },
  { keyword: '雲', label: '白雲煙霞' },
  { keyword: '雪', label: '寒江飛雪' },
] as const

export function buildFeihualingDeck(
  poems: readonly EnrichedPoem[],
  keyword: string,
): FeihualingItem[] {
  const normKw = normalizePoetryHanzi(keyword)
  if (!normKw) return []

  const items: FeihualingItem[] = []
  const seenClause = new Set<string>()

  for (const poem of poems) {
    for (let lIdx = 0; lIdx < poem.lines.length; lIdx++) {
      const line = poem.lines[lIdx]!
      const lexemeId = poem.lexemeIds[lIdx]!
      const clauses = splitLineIntoClauses(line)

      for (let cIdx = 0; cIdx < clauses.length; cIdx++) {
        const clause = clauses[cIdx]!
        if (clause.hanziCount < 3) continue
        if (!normalizePoetryHanzi(clause.text).includes(normKw)) continue
        if (seenClause.has(clause.text)) continue
        seenClause.add(clause.text)

        const prevClause = cIdx > 0 ? clauses[cIdx - 1] : undefined
        const nextClause = cIdx + 1 < clauses.length ? clauses[cIdx + 1] : undefined
        const companionClause = prevClause?.text ?? nextClause?.text
        const companionPosition: 'before' | 'after' | undefined = prevClause
          ? 'before'
          : nextClause
            ? 'after'
            : undefined

        let maskedPreview = ''
        for (const ch of clause.text) {
          if (!isHanziChar(ch)) {
            maskedPreview += ch
          } else if (normalizePoetryHanzi(ch) === normKw) {
            maskedPreview += ch
          } else {
            maskedPreview += '□'
          }
        }

        items.push({
          id: `fhl:${keyword}:${poem.id}:l${lIdx}:c${cIdx}`,
          keyword,
          poem,
          lexemeId,
          clauseText: clause.text,
          clausePinyin: clause.pinyin,
          clauseJyutping: clause.jyutping,
          companionClause,
          companionPosition,
          translation: line.translation,
          maskedPreview,
        })
      }
    }
  }

  return items
}

export function getFeihualingKeywordStats(
  poems: readonly EnrichedPoem[],
): FeihualingKeywordInfo[] {
  return FEIHUALING_THEMES.map((t) => ({
    keyword: t.keyword,
    themeLabel: t.label,
    count: buildFeihualingDeck(poems, t.keyword).length,
  }))
}

/* -------------------------------------------------------------------------- */
/* 5. Verse Tile Assembly (碎玉拼句)                                          */
/* -------------------------------------------------------------------------- */

export interface TileSlot {
  char: string
  isHanzi: boolean
  hanziIndex: number
}

export interface TilePiece {
  id: string
  char: string
  isDistractor: boolean
}

export interface TilePuzzle {
  poem: EnrichedPoem
  lineIndex: number
  lexemeId: string
  line: PoetryLine
  slots: TileSlot[]
  targetHanzi: string[]
  tiles: TilePiece[]
}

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

export function buildTilePuzzle(
  poem: EnrichedPoem,
  lineIndex: number,
  distractorCount: number,
  pool: readonly EnrichedPoem[],
  seed = Date.now(),
): TilePuzzle {
  const safeIndex = Math.max(0, Math.min(poem.lines.length - 1, lineIndex))
  const line = poem.lines[safeIndex]!
  const lexemeId = poem.lexemeIds[safeIndex]!

  const slots: TileSlot[] = []
  const targetHanzi: string[] = []
  let hIdx = 0
  for (const ch of line.text) {
    if (isHanziChar(ch)) {
      slots.push({ char: ch, isHanzi: true, hanziIndex: hIdx })
      targetHanzi.push(ch)
      hIdx++
    } else {
      slots.push({ char: ch, isHanzi: false, hanziIndex: -1 })
    }
  }

  const pieces: TilePiece[] = targetHanzi.map((ch, idx) => ({
    id: `t-${idx}-${ch}`,
    char: ch,
    isDistractor: false,
  }))

  if (distractorCount > 0) {
    const targetSet = new Set(targetHanzi)
    const candidateChars: string[] = []
    for (const other of pool) {
      if (other.id === poem.id) continue
      for (const l of other.lines) {
        for (const ch of extractHanzi(l.text)) {
          if (!targetSet.has(ch)) candidateChars.push(ch)
        }
      }
    }
    const shuffledCands = seededShuffle(Array.from(new Set(candidateChars)), seed + 31)
    for (let i = 0; i < Math.min(distractorCount, shuffledCands.length); i++) {
      const ch = shuffledCands[i]!
      pieces.push({
        id: `d-${i}-${ch}`,
        char: ch,
        isDistractor: true,
      })
    }
  }

  return {
    poem,
    lineIndex: safeIndex,
    lexemeId,
    line,
    slots,
    targetHanzi,
    tiles: seededShuffle(pieces, seed),
  }
}
