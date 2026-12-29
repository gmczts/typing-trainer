/**
 * Classical Chinese Poetry plugin — 60 iconic poems/ci/qu (206 couplets/lines)
 * across 6 literary units: Tang Jueju, Tang Lvshi & Yuefu, Song Haofang Ci,
 * Song Wanyue Ci, Pre-Qin/Han-Wei, and Yuan-Qu / Qing Ci.
 *
 * Dual Pronunciation & Recitation:
 * - Mandarin Pinyin (`zh-TW` recitation)
 * - Cantonese Jyutping (`zh-HK` recitation, preserving Middle Chinese -p/-t/-k entering tones)
 * - Side-by-side Mandarin + Cantonese (`both`)
 *
 * Supports 8 input schemes:
 * - hanzi (default): Direct Hanzi typing with Traditional/Simplified/Variant tolerance & punctuation-free matching
 * - jyutping: Full Cantonese Jyutping (toneless or toned 1–6)
 * - lichen-yue: LichenIME Zero-Conflict Cantonese Double Jyutping (2 keys/char, interactive keyboard)
 * - quanpin: Standard Mandarin Pinyin (toneless or numbered 1–4)
 * - flypy / zrm / mspy / sogou: All 4 mainstream Mandarin Shuangpin schemes
 */
import raw from '../../data/poetry-anthology.json'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardProfile,
  type KeymapGroup,
  type LanguageOptionDef,
  type LanguagePlugin,
  type Lexeme,
} from '../../core/types'
import {
  buildLichenCantoneseKeyCards,
  buildLichenCantoneseKeyboardProfile,
  buildLichenCantoneseKeymapGroups,
  encodeWordLichenCantonese,
  evaluateLichenCantoneseInput,
  LICHEN_CANTONESE_SCHEMES,
  type LichenCantoneseExampleSource,
  type LichenCantoneseSchemeId,
} from '../cantonese/lichenDouble'
import {
  buildShuangpinKeyCards,
  buildShuangpinKeyboardProfile,
  buildShuangpinKeymapGroups,
  encodeWordShuangpin,
  isShuangpinScheme,
  type ParsedSyllable,
  type ShuangpinSchemeId,
} from '../chinese/shuangpin'

export type PoetryPronunciation = 'mandarin' | 'cantonese' | 'both'

export interface PoetryLine {
  text: string
  pinyin: string
  jyutping: string
  translation: string
  poeticEyes: string[]
  note?: string
}

export interface PoemEntry {
  id: string
  title: string
  subtitle?: string
  author: string
  dynasty: string
  form: string
  unitId: string
  difficulty: 1 | 2 | 3
  rhyme?: string
  background: string
  appreciation: string
  lines: PoetryLine[]
}

export interface EnrichedPoem extends PoemEntry {
  /** 0-based index of this poem in POETRY_ANTHOLOGY */
  poemIndex: number
  /** Lexeme IDs corresponding to each line in `lines` */
  lexemeIds: string[]
  /** 0-based start index into `poetryAdapter.words` */
  startWordIndex: number
  /** 1-based starting level number */
  level: number
}

export interface ParsedJyutpingSyllable {
  /** Toneless lowercase Jyutping body (e.g. "jyut") */
  plain: string
  /** Tone digit '1'..'6' or '' */
  tone: string
  /** Full syllable with tone (e.g. "jyut6") */
  full: string
  /** True when syllable ends in Middle Chinese entering-tone stop (-p / -t / -k) */
  isEntering: boolean
}

interface PoetryUnitRaw {
  id: string
  title: string
  subtitle: string
}

interface PoetryPayload {
  version: number
  units: PoetryUnitRaw[]
  charEquiv: Record<string, string>
  poems: PoemEntry[]
}

const payload = raw as unknown as PoetryPayload
const CHAR_EQUIV: Record<string, string> = payload.charEquiv

const HANZI_CHAR_RE = /[\u4e00-\u9fff]/
const HAS_TONE_MARK_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i
const ENTERING_CODA_RE = /[ptk]$/

const TONE_INFO: Record<string, { base: string; tone: number }> = {
  ā: { base: 'a', tone: 1 }, á: { base: 'a', tone: 2 }, ǎ: { base: 'a', tone: 3 }, à: { base: 'a', tone: 4 },
  ē: { base: 'e', tone: 1 }, é: { base: 'e', tone: 2 }, ě: { base: 'e', tone: 3 }, è: { base: 'e', tone: 4 },
  ī: { base: 'i', tone: 1 }, í: { base: 'i', tone: 2 }, ǐ: { base: 'i', tone: 3 }, ì: { base: 'i', tone: 4 },
  ō: { base: 'o', tone: 1 }, ó: { base: 'o', tone: 2 }, ǒ: { base: 'o', tone: 3 }, ò: { base: 'o', tone: 4 },
  ū: { base: 'u', tone: 1 }, ú: { base: 'u', tone: 2 }, ǔ: { base: 'u', tone: 3 }, ù: { base: 'u', tone: 4 },
  ǖ: { base: 'v', tone: 1 }, ǘ: { base: 'v', tone: 2 }, ǚ: { base: 'v', tone: 3 }, ǜ: { base: 'v', tone: 4 },
  ü: { base: 'v', tone: 0 },
  ê: { base: 'e', tone: 0 },
}

export function isHanziChar(ch: string): boolean {
  return HANZI_CHAR_RE.test(ch)
}

/** Extract only CJK Hanzi characters from a verse string (strips punctuation and spaces). */
export function extractHanzi(text: string): string {
  let out = ''
  for (const ch of text) {
    if (HANZI_CHAR_RE.test(ch)) out += ch
  }
  return out
}

/**
 * Normalize Hanzi text for forgiving Traditional/Simplified/Variant matching:
 * strips all punctuation & whitespace, and folds every Traditional/Variant char
 * in CHAR_EQUIV to a shared canonical key.
 */
export function normalizePoetryHanzi(text: string): string {
  let out = ''
  for (const ch of text) {
    if (HANZI_CHAR_RE.test(ch)) {
      out += CHAR_EQUIV[ch] ?? ch
    }
  }
  return out
}

/** Parse space/punctuation-separated toned Mandarin pinyin into 1-to-1 ParsedSyllable[]. */
export function parsePoetryPinyin(py: string): ParsedSyllable[] {
  const tokens = py
    .trim()
    .toLowerCase()
    .split(/[\s,，、;；?!？！·]+/)
    .filter(Boolean)

  const out: ParsedSyllable[] = []
  for (const tok of tokens) {
    let plain = ''
    let tone = 0
    for (const ch of tok) {
      const info = TONE_INFO[ch]
      if (info) {
        plain += info.base
        if (info.tone > 0) tone = info.tone
      } else if (ch >= 'a' && ch <= 'z') {
        plain += ch
      }
    }
    if (plain) out.push({ plain, tone })
  }
  return out
}

/** Parse space/punctuation-separated Cantonese Jyutping into 1-to-1 ParsedJyutpingSyllable[]. */
export function parsePoetryJyutping(jy: string): ParsedJyutpingSyllable[] {
  const tokens = jy
    .trim()
    .toLowerCase()
    .split(/[\s,，、;；?!？！·]+/)
    .filter(Boolean)

  const out: ParsedJyutpingSyllable[] = []
  for (const tok of tokens) {
    const m = tok.match(/^([a-z]+)([1-6]?)$/)
    if (!m) continue
    const plain = m[1]!
    const tone = m[2] ?? ''
    out.push({
      plain,
      tone,
      full: `${plain}${tone}`,
      isEntering: ENTERING_CODA_RE.test(plain),
    })
  }
  return out
}

function syllablesToPlain(syllables: readonly ParsedSyllable[]): string {
  return syllables.map((s) => s.plain).join('')
}

function syllablesToNumbered(syllables: readonly ParsedSyllable[]): string {
  return syllables.map((s) => (s.tone > 0 ? `${s.plain}${s.tone}` : s.plain)).join('')
}

function jyutpingToPlain(syllables: readonly ParsedJyutpingSyllable[]): string {
  return syllables.map((s) => s.plain).join('')
}

function jyutpingToToned(syllables: readonly ParsedJyutpingSyllable[]): string {
  return syllables.map((s) => s.full).join('')
}

function normalizePlainPinyinInput(s: string): string {
  let out = ''
  for (const ch of s.trim().toLowerCase()) {
    const info = TONE_INFO[ch]
    if (info) out += info.base
    else if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) out += ch
  }
  return out
}

function normalizeAsciiAlphaNum(s: string): string {
  let out = ''
  for (const ch of s.trim().toLowerCase()) {
    if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === ';') out += ch
  }
  return out
}

function commonPrefixLength(a: string, b: string): number {
  const len = Math.min(a.length, b.length)
  let i = 0
  while (i < len && a[i] === b[i]) i++
  return i
}

function evaluateAsciiTarget(v: string, target: string): EvaluationResult {
  if (v.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: target.length,
      expectedKeys: target[0] ? [{ key: target[0] }] : undefined,
    }
  }
  if (target.startsWith(v)) {
    if (v.length === target.length) {
      return {
        status: 'match',
        matchedLength: target.length,
        targetLength: target.length,
      }
    }
    return {
      status: 'prefix',
      matchedLength: v.length,
      targetLength: target.length,
      expectedKeys: [{ key: target[v.length]! }],
    }
  }
  const lcp = commonPrefixLength(v, target)
  return {
    status: 'mismatch',
    matchedLength: lcp,
    targetLength: target.length,
    expectedKeys: lcp < target.length ? [{ key: target[lcp]! }] : undefined,
  }
}

/* -------------------------------------------------------------------------- */
/* Build enriched anthology, Lexemes, and curriculum units                    */
/* -------------------------------------------------------------------------- */

const enrichedPoems: EnrichedPoem[] = []
const poemById = new Map<string, EnrichedPoem>()
const poemByLexemeId = new Map<string, EnrichedPoem>()
const lineByLexemeId = new Map<string, { poem: EnrichedPoem; lineIndex: number; line: PoetryLine }>()
const parsedSyllablesByIndex: ParsedSyllable[][] = []
const parsedJyutpingByIndex: ParsedJyutpingSyllable[][] = []
const words: Lexeme[] = []

function formatPoemSource(poem: PoemEntry): string {
  const title = poem.subtitle ? `《${poem.title}・${poem.subtitle}》` : `《${poem.title}》`
  return `${poem.dynasty}・${poem.author}${title}`
}

let runningIdx = 0
for (let pIdx = 0; pIdx < payload.poems.length; pIdx++) {
  const poem = payload.poems[pIdx]!
  const startWordIndex = runningIdx
  const lexemeIds: string[] = []
  const enriched: EnrichedPoem = {
    ...poem,
    poemIndex: pIdx,
    lexemeIds,
    startWordIndex,
    level: Math.floor(startWordIndex / WORDS_PER_LEVEL) + 1,
  }

  const sourceLabel = formatPoemSource(poem)

  for (let lIdx = 0; lIdx < poem.lines.length; lIdx++) {
    const line = poem.lines[lIdx]!
    const idx = runningIdx++
    const id = `poetry:${idx}`
    lexemeIds.push(id)

    const level = Math.floor(idx / WORDS_PER_LEVEL) + 1
    const positionInLevel = (idx % WORDS_PER_LEVEL) + 1
    const syllables = parsePoetryPinyin(line.pinyin)
    const jySyllables = parsePoetryJyutping(line.jyutping)
    parsedSyllablesByIndex.push(syllables)
    parsedJyutpingByIndex.push(jySyllables)

    const hanziOnly = extractHanzi(line.text)
    const plainPinyin = syllablesToPlain(syllables)
    const numberedPinyin = syllablesToNumbered(syllables)
    const plainJyutping = jyutpingToPlain(jySyllables)

    // Neighbor context stanza so ReviewStudio's ClozeDrillSession can mask this verse line cleanly
    const neighborLine = poem.lines[lIdx + 1] ?? poem.lines[lIdx - 1]
    const stanzaText = neighborLine
      ? lIdx + 1 < poem.lines.length
        ? `${line.text}${neighborLine.text}`
        : `${neighborLine.text}${line.text}`
      : line.text
    const stanzaTranslation = neighborLine
      ? lIdx + 1 < poem.lines.length
        ? `${line.translation}${neighborLine.translation}`
        : `${neighborLine.translation}${line.translation}`
      : line.translation

    const noteBodyParts: string[] = []
    if (line.note) noteBodyParts.push(line.note)
    if (poem.rhyme) noteBodyParts.push(`押韻：${poem.rhyme}`)

    const lexeme: Lexeme = {
      id,
      index: idx,
      level,
      positionInLevel,
      unitId: poem.unitId,
      script: {
        text: line.text,
        lang: 'zh-TW',
      },
      phonetics: {
        primary: line.pinyin,
        primaryKind: '漢語拼音',
        secondary: line.jyutping,
        secondaryKind: '粵拼',
      },
      glosses: {
        primary: line.translation,
        secondary: `${sourceLabel} · 詩眼：${line.poeticEyes.join('、')}`,
        pos: {
          raw: poem.form,
          label: `${poem.dynasty} · ${poem.form}`,
        },
      },
      example: {
        text: stanzaText,
        translation: stanzaTranslation,
      },
      linguisticNote:
        noteBodyParts.length > 0
          ? {
              kind: line.note ? 'usage' : 'tone',
              badge: `${poem.author}《${poem.title}》`,
              title: line.note ? '賞析與字詞精解' : '格律押韻',
              body: noteBodyParts.join('｜'),
            }
          : undefined,
      typing: {
        canonical: hanziOnly,
        displayAnswer: line.text,
        strictAnswer: numberedPinyin || plainPinyin,
      },
      searchText: [
        line.text,
        hanziOnly,
        normalizePoetryHanzi(line.text),
        line.pinyin,
        plainPinyin,
        line.jyutping,
        plainJyutping,
        line.translation,
        line.poeticEyes.join(' '),
        line.note ?? '',
        poem.title,
        poem.subtitle ?? '',
        poem.author,
        poem.dynasty,
        poem.form,
        poem.background,
        poem.appreciation,
      ]
        .join(' ')
        .toLowerCase(),
    }

    words.push(lexeme)
    poemByLexemeId.set(id, enriched)
    lineByLexemeId.set(id, { poem: enriched, lineIndex: lIdx, line })
  }

  enrichedPoems.push(enriched)
  poemById.set(poem.id, enriched)
}

function buildUnits(): CurriculumUnit[] {
  const bounds = new Map<string, { firstIdx: number; lastIdx: number; count: number }>()
  words.forEach((w, idx) => {
    const entry = bounds.get(w.unitId)
    if (!entry) {
      bounds.set(w.unitId, { firstIdx: idx, lastIdx: idx, count: 1 })
    } else {
      entry.lastIdx = idx
      entry.count += 1
    }
  })

  const out: CurriculumUnit[] = []
  for (const u of payload.units) {
    const b = bounds.get(u.id)
    if (!b) continue
    out.push({
      id: u.id,
      title: u.title,
      subtitle: u.subtitle,
      levelStart: Math.floor(b.firstIdx / WORDS_PER_LEVEL) + 1,
      levelEnd: Math.floor(b.lastIdx / WORDS_PER_LEVEL) + 1,
      count: b.count,
    })
  }
  return out
}

const UNITS = buildUnits()

export const POETRY_ANTHOLOGY: readonly EnrichedPoem[] = enrichedPoems
export const POETRY_UNITS_RAW: readonly PoetryUnitRaw[] = payload.units
export const POETRY_BY_ID: ReadonlyMap<string, EnrichedPoem> = poemById
export const POEM_BY_LEXEME_ID: ReadonlyMap<string, EnrichedPoem> = poemByLexemeId
export const POETRY_LINE_BY_LEXEME_ID: ReadonlyMap<
  string,
  { poem: EnrichedPoem; lineIndex: number; line: PoetryLine }
> = lineByLexemeId

/* -------------------------------------------------------------------------- */
/* Multi-scheme typing resolution & evaluation                                */
/* -------------------------------------------------------------------------- */

const shuangpinExampleSources = words.map((w, i) => ({
  w: extractHanzi(w.script.text),
  py: w.phonetics.primary ?? '',
  syllables: parsedSyllablesByIndex[i] ?? [],
}))

function buildCantoneseSingleCharSources(
  scheme: LichenCantoneseSchemeId,
): LichenCantoneseExampleSource[] {
  const seen = new Set<string>()
  const out: LichenCantoneseExampleSource[] = []
  for (let i = 0; i < words.length; i++) {
    const hanzi = [...extractHanzi(words[i]!.script.text)]
    const jyList = parsedJyutpingByIndex[i] ?? []
    for (let k = 0; k < hanzi.length; k++) {
      const ch = hanzi[k]
      const jy = jyList[k]?.full
      if (!ch || !jy) continue
      const key = `${ch}:${jy}`
      if (seen.has(key)) continue
      seen.add(key)
      const enc = encodeWordLichenCantonese(ch, jy, scheme)
      out.push({
        w: ch,
        jy,
        code: enc.canonical,
        breakdown: enc.breakdown ?? '',
      })
    }
  }
  return out
}

const keyboardProfileCache = new Map<ShuangpinSchemeId, KeyboardProfile>()
const keymapGroupsCache = new Map<ShuangpinSchemeId, KeymapGroup[]>()
const keyCardsCache = new Map<ShuangpinSchemeId, KeyCard[]>()

const lichenYueKeyboardProfileCache = new Map<LichenCantoneseSchemeId, KeyboardProfile>()
const lichenYueKeymapGroupsCache = new Map<LichenCantoneseSchemeId, KeymapGroup[]>()
const lichenYueKeyCardsCache = new Map<LichenCantoneseSchemeId, KeyCard[]>()

export function resolvePoetryLichenCantoneseScheme(
  scheme: string | undefined,
): LichenCantoneseSchemeId | null {
  if (scheme === 'lichen-yue') return 'lichen'
  if (scheme === 'lichen-yue-v2-int') return 'lichen-v2-int'
  if (scheme === 'lichen-yue-v2-low') return 'lichen-v2-low'
  if (scheme === 'lichen-yue-v2-erg') return 'lichen-v2-erg'
  return null
}

export function isCantonesePoetryScheme(scheme: string | undefined): boolean {
  return scheme === 'jyutping' || resolvePoetryLichenCantoneseScheme(scheme) !== null
}

export function resolvePoetryTypingForText(
  text: string,
  pinyin: string,
  options?: Record<string, string>,
  jyutping?: string,
): Lexeme['typing'] {
  const scheme = options?.inputScheme ?? 'hanzi'
  const numbered = options?.toneMode === 'numbered'
  const hanzi = extractHanzi(text)

  const lichenYueScheme = resolvePoetryLichenCantoneseScheme(scheme)
  if (lichenYueScheme) {
    const jyList = parsePoetryJyutping(jyutping ?? '')
    const spacedJy = jyList.map((s) => s.full).join(' ')
    const enc = encodeWordLichenCantonese(hanzi, spacedJy, lichenYueScheme)
    if (numbered && enc.strictAnswer) {
      return {
        ...enc,
        displayAnswer: enc.strictAnswer,
      }
    }
    return enc
  }

  if (scheme === 'jyutping') {
    const jyList = parsePoetryJyutping(jyutping ?? '')
    const plain = jyutpingToPlain(jyList)
    const strict = jyutpingToToned(jyList)
    return {
      canonical: plain,
      displayAnswer: numbered ? strict : plain,
      strictAnswer: strict,
      breakdown: jyList.map((s) => (numbered ? s.full : s.plain)).join(' '),
      segments: jyList.map((s, i) => ({
        label: hanzi[i] ?? s.plain,
        code: numbered ? s.full : s.plain,
      })),
    }
  }

  const syllables = parsePoetryPinyin(pinyin)
  if (isShuangpinScheme(scheme)) {
    return encodeWordShuangpin(syllables, hanzi, scheme, numbered)
  }

  if (scheme === 'quanpin') {
    const plain = syllablesToPlain(syllables)
    const strict = syllablesToNumbered(syllables)
    return {
      canonical: plain,
      displayAnswer: numbered ? strict : plain,
      strictAnswer: strict,
      breakdown: syllables.map((s) => (numbered && s.tone > 0 ? `${s.plain}${s.tone}` : s.plain)).join(' '),
      segments: syllables.map((s, i) => ({
        label: hanzi[i] ?? s.plain,
        code: numbered && s.tone > 0 ? `${s.plain}${s.tone}` : s.plain,
      })),
    }
  }

  // Default: direct Hanzi typing
  return {
    canonical: hanzi,
    displayAnswer: text,
    strictAnswer: syllablesToNumbered(syllables),
  }
}

export function resolvePoetryTyping(
  word: Lexeme,
  options?: Record<string, string>,
): Lexeme['typing'] {
  const scheme = options?.inputScheme ?? 'hanzi'
  if (scheme === 'hanzi') return word.typing
  const jy = word.phonetics.secondary ?? POETRY_LINE_BY_LEXEME_ID.get(word.id)?.line.jyutping ?? ''
  return resolvePoetryTypingForText(word.script.text, word.phonetics.primary ?? '', options, jy)
}

/**
 * Evaluate user input against any arbitrary poetic verse text + its 1-to-1 pinyin & jyutping.
 * Works for full couplets, single half-clauses (Couplet Q&A), and Feihualing verses.
 */
export function evaluatePoetryText(
  input: string,
  targetText: string,
  targetPinyin: string,
  options?: Record<string, string>,
  targetJyutping?: string,
): EvaluationResult {
  const scheme = options?.inputScheme ?? 'hanzi'
  const toneMode = options?.toneMode ?? 'toneless'
  const trimmed = input.trim()

  const lichenYueScheme = resolvePoetryLichenCantoneseScheme(scheme)
  if (lichenYueScheme) {
    const normalized = normalizeAsciiAlphaNum(trimmed)
    const requireTone = toneMode === 'numbered'
    const res = evaluateLichenCantoneseInput(
      normalized,
      targetJyutping ?? '',
      lichenYueScheme,
      requireTone,
    )
    return {
      status: res.status,
      matchedLength: res.matchedLength,
      targetLength: res.targetLength,
      expectedKeys: res.expectedKey ? [{ key: res.expectedKey }] : undefined,
    }
  }

  if (scheme === 'jyutping') {
    const jyList = parsePoetryJyutping(targetJyutping ?? '')
    const canonical = jyutpingToPlain(jyList)
    const strict = jyutpingToToned(jyList)
    const normalized = normalizeAsciiAlphaNum(trimmed)
    const target =
      toneMode === 'numbered' || /[1-6]/.test(normalized)
        ? strict
        : canonical
    return evaluateAsciiTarget(normalized, target)
  }

  if (isShuangpinScheme(scheme)) {
    const typing = resolvePoetryTypingForText(targetText, targetPinyin, options, targetJyutping)
    const normalized = normalizeAsciiAlphaNum(trimmed)
    const target =
      toneMode === 'numbered' || /[0-9]/.test(normalized)
        ? (typing.strictAnswer ?? typing.canonical)
        : typing.canonical
    return evaluateAsciiTarget(normalized, target)
  }

  if (scheme === 'quanpin') {
    const syllables = parsePoetryPinyin(targetPinyin)
    const canonical = syllablesToPlain(syllables)
    const strict = syllablesToNumbered(syllables)

    if (toneMode === 'numbered') {
      const v = HAS_TONE_MARK_RE.test(trimmed)
        ? syllablesToNumbered(parsePoetryPinyin(trimmed))
        : normalizePlainPinyinInput(trimmed)
      return evaluateAsciiTarget(v, strict)
    }

    if (HAS_TONE_MARK_RE.test(trimmed)) {
      return evaluateAsciiTarget(syllablesToNumbered(parsePoetryPinyin(trimmed)), strict)
    }
    const normalized = normalizePlainPinyinInput(trimmed)
    if (/[0-9]/.test(normalized)) {
      return evaluateAsciiTarget(normalized, strict)
    }
    return evaluateAsciiTarget(normalized, canonical)
  }

  // Direct Hanzi mode (with Traditional/Simplified/Variant tolerance & punctuation ignored)
  const targetNorm = normalizePoetryHanzi(targetText)
  const inputNorm = normalizePoetryHanzi(trimmed)

  if (inputNorm.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: targetNorm.length,
    }
  }

  if (targetNorm.startsWith(inputNorm)) {
    if (inputNorm.length === targetNorm.length) {
      return {
        status: 'match',
        matchedLength: targetNorm.length,
        targetLength: targetNorm.length,
      }
    }
    return {
      status: 'prefix',
      matchedLength: inputNorm.length,
      targetLength: targetNorm.length,
    }
  }

  const lcp = commonPrefixLength(inputNorm, targetNorm)
  return {
    status: 'mismatch',
    matchedLength: lcp,
    targetLength: targetNorm.length,
  }
}

export function poetryEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const jy = word.phonetics.secondary ?? POETRY_LINE_BY_LEXEME_ID.get(word.id)?.line.jyutping ?? ''
  return evaluatePoetryText(input, word.script.text, word.phonetics.primary ?? '', options, jy)
}

export function poetryMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return poetryEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Classical Poetry Phonology, Cantonese Entering Tones & Meter Cards         */
/* -------------------------------------------------------------------------- */

const poetryKeymapGroups: KeymapGroup[] = [
  {
    title: '古典詩詞常見體裁與章法',
    subtitle: '掌握五種核心體裁的句式與節奏，背誦與默寫事半功倍',
    keys: [
      { key: '絕', label: '五絕／七絕', sounds: ['4 句 · 20/28 字'], note: '起承轉合凝練，二四句必押平聲韻' },
      { key: '律', label: '五律／七律', sounds: ['8 句 · 40/56 字'], note: '頷聯、頸聯須工整對仗，平仄黏對嚴謹' },
      { key: '詞', label: '長短句（宋詞）', sounds: ['小令／中調／長調'], note: '依詞牌格律填字，分上下闋，可換韻與用入聲韻' },
      { key: '曲', label: '元散曲', sounds: ['小令／套數'], note: '口語襯字靈活，可平仄通押，節奏生動明快' },
      { key: '詩', label: '詩經／樂府', sounds: ['四言／雜言古體'], note: '善用重章疊句與賦比興，不拘近體詩格律' },
    ],
  },
  {
    title: '粵音入聲韻尾與唐宋名篇（-p / -t / -k）',
    subtitle: '粵語完整保留中古漢語入聲塞音韻尾，誦讀入聲韻詩詞更見短促激越',
    keys: [
      { key: '-t', label: '舌尖入聲韻', sounds: ['絕 zyut6 · 滅 mit6 · 雪 syut3'], note: '柳宗元《江雪》、岳飛《滿江紅》全用 -t 入聲韻' },
      { key: '-k', label: '舌根入聲韻', sounds: ['戚 cik1 · 息 sik1 · 滴 dik6'], note: '李清照《聲聲慢》以短促 -k 入聲收束悲慟' },
      { key: '-p', label: '雙唇入聲韻', sounds: ['入 jap6 · 笠 lap1 · 葉 jip6'], note: '雙唇閉合收音，平添頓挫金石感' },
      { key: '麻', label: '粵韻古今合韻', sounds: ['斜 ce4 · 家 gaa1 · 花 faa1'], note: '杜牧《山行》粵讀依然同收開口元音韻腹' },
    ],
  },
  {
    title: '詩詞易混淆讀音速查（國語 × 粵音文讀）',
    subtitle: '詩箋支援國語拼音、粵音粵拼與普粵雙註一鍵切換',
    keys: [
      { key: '單', label: '單于', sounds: ['國 chán yú', '粵 sin4 jyu1'], note: '盧綸《塞下曲》匈奴君主稱號' },
      { key: '綸', label: '羽扇綸巾', sounds: ['國 guān', '粵 gwaan1'], note: '青絲帶頭巾，普粵皆不讀 lún / leon4' },
      { key: '參', label: '參差荇菜', sounds: ['國 cēn cī', '粵 cam1 ci1'], note: '《詩經・關雎》長短不齊貌' },
      { key: '勝', label: '不勝寒／不勝簪', sounds: ['國 shēng', '粵 sing1'], note: '承受、禁得起之意，粵音讀陰平 sing1' },
      { key: '見', label: '路轉溪橋忽見', sounds: ['國 xiàn', '粵 jin6'], note: '古通「現」（出現）' },
      { key: '行', label: '淚千行 vs. 徐行', sounds: ['列 hong4', '走 hang4'], note: '粵音文讀「行」作行列讀 hong4，行走讀 hang4' },
    ],
  },
]

const poetryKeyCards: KeyCard[] = [
  {
    key: '入聲',
    title: '粵音九聲六調：聽見唐詩宋詞失落的中古入聲',
    body: '普通話已派入四聲的古入聲字，在粵語中完整保留為 -p、-t、-k 促音韻尾（對應粵拼第 1、3、6 聲）。以粵語朗誦《江雪》《滿江紅》《聲聲慢》時，收音頓挫有力，最貼近唐宋原韻。',
    examples: [
      { word: '絕・滅・雪（江雪）', code: 'zyut6 · mit6 · syut3' },
      { word: '歇・烈・月・切（滿江紅）', code: 'hit3 · lit6 · jyut6 · cit3' },
    ],
  },
  {
    key: '粵雙',
    title: '用唐詩宋詞實戰練習粵拼與 LichenIME 粵語雙拼',
    body: '於詩詞工坊上方切換輸入方式為「粵拼全拼」或「LichenIME 粵雙」，即可一邊賞詩背誦、一邊練習零衝突粵語雙拼（gw→Q · kw→R · ng→V · 零聲母→O），並自動顯示互動雙拼鍵盤提示。',
    examples: [
      { word: '明月光（粵拼）', code: 'ming4 jyut6 gwong1' },
      { word: '明月光（Lichen 粵雙）', code: 'my jv qs' },
    ],
  },
  {
    key: '平仄',
    title: '平仄交替與普粵聲調對照',
    body: '粵拼第 1、4 聲多對應古平聲，第 2、3、5、6 聲及 -p/-t/-k 入聲字對應古仄聲。開啟「普粵雙註」可同時對照國語與粵音聲調，快速建立音律記憶。',
    examples: [
      { word: '白日依山盡', code: 'baak6 jat6 ji1 saan1 zeon6' },
      { word: '黃河入海流', code: 'wong4 ho4 jap6 hoi2 lau4' },
    ],
  },
  {
    key: '繁簡',
    title: '漢字直打寬容比對與階梯消隱法',
    body: '預設「漢字直打」自動忽略標點並相容繁簡與異體字（牀／床、簑／蓑、裡／裏）；建議先以「賞讀臨摹」熟讀，再依序推進「Lv.1 留首字 → Lv.2 詩眼遮罩 → Lv.3 全篇盲默」。',
    examples: [
      { word: '舉頭望明月', code: '繁簡皆自動過關' },
      { word: '孤舟簑笠翁', code: '簑 / 蓑皆可過關' },
    ],
  },
]

const options: LanguageOptionDef[] = [
  {
    id: 'pronunciation',
    label: '注音與朗誦',
    defaultValue: 'mandarin',
    choices: [
      { value: 'mandarin', label: '國語拼音', description: '顯示漢語拼音並以國語朗誦' },
      { value: 'cantonese', label: '粵音粵拼', description: '顯示香港語言學學會粵拼並以粵語朗誦' },
      { value: 'both', label: '普粵雙註', description: '詩箋同步顯示國語拼音與粵拼（入聲高亮）' },
    ],
  },
  {
    id: 'inputScheme',
    label: '輸入方案',
    defaultValue: 'hanzi',
    choices: [
      { value: 'hanzi', label: '漢字直打', description: '使用系統中文輸入法直接打詩句（免標點、相容繁簡）' },
      { value: 'jyutping', label: '粵拼全拼', description: '逐字輸入粵拼 Jyutping（支援無調或 1–6 聲）' },
      { value: 'lichen-yue', label: '粵雙經典', description: LICHEN_CANTONESE_SCHEMES.lichen.description },
      { value: 'lichen-yue-v2-int', label: '粵雙1・穩健', description: LICHEN_CANTONESE_SCHEMES['lichen-v2-int'].description },
      { value: 'lichen-yue-v2-low', label: '粵雙2・低重碼', description: LICHEN_CANTONESE_SCHEMES['lichen-v2-low'].description },
      { value: 'lichen-yue-v2-erg', label: '粵雙3・工學', description: LICHEN_CANTONESE_SCHEMES['lichen-v2-erg'].description },
      { value: 'quanpin', label: '國語全拼', description: '逐字輸入漢語拼音' },
      { value: 'flypy', label: '小鶴雙拼', description: '以唐詩宋詞實戰練習小鶴雙拼' },
      { value: 'zrm', label: '自然碼', description: '以經典詩詞練習自然碼雙拼' },
      { value: 'mspy', label: '微軟雙拼', description: '以經典詩詞練習微軟雙拼' },
      { value: 'sogou', label: '搜狗雙拼', description: '以經典詩詞練習搜狗雙拼' },
    ],
  },
  {
    id: 'toneMode',
    label: '拼音／粵拼聲調',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無聲調', description: '拼音／粵拼／雙拼模式僅輸入字母（漢字直打不受影響）' },
      { value: 'numbered', label: '數字聲調', description: '國語 1–4 聲／粵語 1–6 聲嚴格判定' },
    ],
  },
]

const defaultKeyboardProfile: KeyboardProfile = {
  kind: 'none',
}

function resolvePoetryKeyboardProfile(opts?: Record<string, string>): KeyboardProfile {
  const scheme = opts?.inputScheme
  const lichenYueScheme = resolvePoetryLichenCantoneseScheme(scheme)
  if (lichenYueScheme) {
    let cached = lichenYueKeyboardProfileCache.get(lichenYueScheme)
    if (!cached) {
      cached = buildLichenCantoneseKeyboardProfile(lichenYueScheme)
      lichenYueKeyboardProfileCache.set(lichenYueScheme, cached)
    }
    return cached
  }
  if (!isShuangpinScheme(scheme)) return defaultKeyboardProfile
  let cached = keyboardProfileCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeyboardProfile(scheme)
    keyboardProfileCache.set(scheme, cached)
  }
  return cached
}

function resolvePoetryKeymapGroups(opts?: Record<string, string>): KeymapGroup[] {
  const scheme = opts?.inputScheme
  const lichenYueScheme = resolvePoetryLichenCantoneseScheme(scheme)
  if (lichenYueScheme) {
    let cached = lichenYueKeymapGroupsCache.get(lichenYueScheme)
    if (!cached) {
      cached = buildLichenCantoneseKeymapGroups(lichenYueScheme)
      lichenYueKeymapGroupsCache.set(lichenYueScheme, cached)
    }
    return cached
  }
  if (!isShuangpinScheme(scheme)) return poetryKeymapGroups
  let cached = keymapGroupsCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeymapGroups(scheme)
    keymapGroupsCache.set(scheme, cached)
  }
  return cached
}

function resolvePoetryKeyCards(opts?: Record<string, string>): KeyCard[] {
  const scheme = opts?.inputScheme
  const lichenYueScheme = resolvePoetryLichenCantoneseScheme(scheme)
  if (lichenYueScheme) {
    let cached = lichenYueKeyCardsCache.get(lichenYueScheme)
    if (!cached) {
      cached = buildLichenCantoneseKeyCards(
        buildCantoneseSingleCharSources(lichenYueScheme),
        lichenYueScheme,
      )
      lichenYueKeyCardsCache.set(lichenYueScheme, cached)
    }
    return cached
  }
  if (!isShuangpinScheme(scheme)) return poetryKeyCards
  let cached = keyCardsCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeyCards(scheme, shuangpinExampleSources)
    keyCardsCache.set(scheme, cached)
  }
  return cached
}

function resolvePoetrySpeechLang(opts?: Record<string, string>): string {
  if (opts?.pronunciation === 'cantonese' || isCantonesePoetryScheme(opts?.inputScheme)) {
    return 'zh-HK'
  }
  return 'zh-TW'
}

export const poetryAdapter: LanguagePlugin = {
  id: 'poetry',
  name: '古典詩詞',
  nativeEmblem: '詩',
  englishName: 'Classical Poetry · 唐詩宋詞元曲',
  tagline: '120 首名篇 · 358 聯 · 普粵雙音／粵語朗讀／五種漸進模式',
  color: '#8e3226',
  speechLang: 'zh-TW',
  isStub: false,
  words,
  units: UNITS,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'zh-TW',
  },
  options,
  defaultOptions: { pronunciation: 'mandarin', inputScheme: 'hanzi', toneMode: 'toneless' },
  evaluate: poetryEvaluate,
  matches: poetryMatches,
  keyboardProfile: defaultKeyboardProfile,
  keymapGroups: poetryKeymapGroups,
  keyCards: poetryKeyCards,
  resolveTyping: resolvePoetryTyping,
  resolveSpeechLang: resolvePoetrySpeechLang,
  resolveKeyboardProfile: resolvePoetryKeyboardProfile,
  resolveKeymapGroups: resolvePoetryKeymapGroups,
  resolveKeyCards: resolvePoetryKeyCards,
}

export const poetryPlugin = poetryAdapter
