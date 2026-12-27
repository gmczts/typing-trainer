/**
 * Classical Chinese Poetry plugin — 60 iconic poems/ci/qu (206 couplets/lines)
 * across 6 literary units: Tang Jueju, Tang Lvshi & Yuefu, Song Haofang Ci,
 * Song Wanyue Ci, Pre-Qin/Han-Wei, and Yuan-Qu / Qing Ci.
 *
 * Supports 6 input schemes:
 * - hanzi (default): Direct Hanzi typing with Traditional/Simplified/Variant tolerance & punctuation-free matching
 * - quanpin: Standard Mandarin Pinyin (toneless or numbered 1–4)
 * - flypy / zrm / mspy / sogou: All 4 mainstream Mandarin Shuangpin schemes (reusing chinese/shuangpin.ts)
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
  buildShuangpinKeyCards,
  buildShuangpinKeyboardProfile,
  buildShuangpinKeymapGroups,
  encodeWordShuangpin,
  isShuangpinScheme,
  type ParsedSyllable,
  type ShuangpinSchemeId,
} from '../chinese/shuangpin'

export interface PoetryLine {
  text: string
  pinyin: string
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

/** Parse space/punctuation-separated toned pinyin into exact 1-to-1 ParsedSyllable[]. */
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

function syllablesToPlain(syllables: readonly ParsedSyllable[]): string {
  return syllables.map((s) => s.plain).join('')
}

function syllablesToNumbered(syllables: readonly ParsedSyllable[]): string {
  return syllables.map((s) => (s.tone > 0 ? `${s.plain}${s.tone}` : s.plain)).join('')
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

function normalizeShuangpinInput(s: string): string {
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
    parsedSyllablesByIndex.push(syllables)

    const hanziOnly = extractHanzi(line.text)
    const plainPinyin = syllablesToPlain(syllables)
    const numberedPinyin = syllablesToNumbered(syllables)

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
        secondary: `${sourceLabel} · 第 ${lIdx + 1}/${poem.lines.length} 聯`,
        secondaryKind: poem.form,
      },
      glosses: {
        primary: line.translation,
        secondary: `詩眼：${line.poeticEyes.join('、')}`,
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
/* Multi-scheme typing resolution & evaluation (Hanzi / Pinyin / Shuangpin)   */
/* -------------------------------------------------------------------------- */

const shuangpinExampleSources = words.map((w, i) => ({
  w: extractHanzi(w.script.text),
  py: w.phonetics.primary ?? '',
  syllables: parsedSyllablesByIndex[i] ?? [],
}))

const keyboardProfileCache = new Map<ShuangpinSchemeId, KeyboardProfile>()
const keymapGroupsCache = new Map<ShuangpinSchemeId, KeymapGroup[]>()
const keyCardsCache = new Map<ShuangpinSchemeId, KeyCard[]>()

export function resolvePoetryTypingForText(
  text: string,
  pinyin: string,
  options?: Record<string, string>,
): Lexeme['typing'] {
  const scheme = options?.inputScheme ?? 'hanzi'
  const numbered = options?.toneMode === 'numbered'
  const syllables = parsePoetryPinyin(pinyin)
  const hanzi = extractHanzi(text)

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
  const syllables =
    parsedSyllablesByIndex[word.index] ?? parsePoetryPinyin(word.phonetics.primary ?? '')
  const hanzi = extractHanzi(word.script.text)
  const numbered = options?.toneMode === 'numbered'

  if (isShuangpinScheme(scheme)) {
    return encodeWordShuangpin(syllables, hanzi, scheme, numbered)
  }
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

/**
 * Evaluate user input against any arbitrary poetic verse text + its 1-to-1 pinyin.
 * Works for full couplets, single half-clauses (Couplet Q&A), and Feihualing verses.
 */
export function evaluatePoetryText(
  input: string,
  targetText: string,
  targetPinyin: string,
  options?: Record<string, string>,
): EvaluationResult {
  const scheme = options?.inputScheme ?? 'hanzi'
  const toneMode = options?.toneMode ?? 'toneless'
  const trimmed = input.trim()

  if (isShuangpinScheme(scheme)) {
    const typing = resolvePoetryTypingForText(targetText, targetPinyin, options)
    const normalized = normalizeShuangpinInput(trimmed)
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
    // Allow Latin IME preedit composition without flashing premature mismatch
    if (trimmed.length > 0 && /^[a-zA-Z0-9\s'’;,./\\-]+$/.test(trimmed)) {
      return {
        status: 'prefix',
        matchedLength: 0,
        targetLength: targetNorm.length,
      }
    }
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
  return evaluatePoetryText(input, word.script.text, word.phonetics.primary ?? '', options)
}

export function poetryMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return poetryEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Classical Poetry Phonology & Meter Reference Cards (Lab tab)               */
/* -------------------------------------------------------------------------- */

const poetryKeymapGroups: KeymapGroup[] = [
  {
    title: '古典詩詞常見體裁與章法',
    subtitle: '掌握四種核心體裁的句式與節奏，背誦與默寫事半功倍',
    keys: [
      { key: '絕', label: '五絕／七絕', sounds: ['4 句 · 20/28 字'], note: '起承轉合凝練，二四句必押平聲韻' },
      { key: '律', label: '五律／七律', sounds: ['8 句 · 40/56 字'], note: '頷聯、頸聯須工整對仗，平仄黏對嚴謹' },
      { key: '詞', label: '長短句（宋詞）', sounds: ['小令／中調／長調'], note: '依詞牌格律填字，分上下闋，可換韻與用入聲韻' },
      { key: '曲', label: '元散曲', sounds: ['小令／套數'], note: '口語襯字靈活，可平仄通押，節奏生動明快' },
      { key: '詩', label: '詩經／樂府', sounds: ['四言／雜言古體'], note: '善用重章疊句與賦比興，不拘近體詩格律' },
    ],
  },
  {
    title: '詩詞易混淆讀音速查（古音與現代通讀）',
    subtitle: '本模組拼音採用現代標準國語讀音並於註釋標明古韻背景',
    keys: [
      { key: '斜', label: '石徑斜', sounds: ['xié（古讀 xiá）'], note: '杜牧《山行》押麻韻，今通讀 xié' },
      { key: '騎', label: '輕騎逐', sounds: ['jì（名詞騎兵）'], note: '動詞讀 qí，作「騎兵」解傳統讀 jì' },
      { key: '綸', label: '羽扇綸巾', sounds: ['guān'], note: '青絲帶頭巾讀 guān，切勿誤讀 lún' },
      { key: '將', label: '將進酒', sounds: ['qiāng（請）'], note: '表「請」讀 qiāng；表「率領／拿」讀 jiāng' },
      { key: '見', label: '路轉溪橋忽見', sounds: ['xiàn（通現）'], note: '古漢語「見」作出現解讀 xiàn' },
      { key: '勝', label: '不勝簪／不勝寒', sounds: ['shēng / shèng'], note: '意為「禁得起、承受」' },
    ],
  },
]

const poetryKeyCards: KeyCard[] = [
  {
    key: '平仄',
    title: '平仄交替與音律節奏',
    body: '現代國語一、二聲多屬「平聲」（悠長舒展），三、四聲與古入聲字多屬「仄聲」（頓挫有力）。熟讀時留意平仄起伏，自然形成旋律記憶。',
    examples: [
      { word: '白日依山盡', code: '仄仄平平仄' },
      { word: '黃河入海流', code: '平平仄仄平' },
    ],
  },
  {
    key: '詩眼',
    title: '抓住「詩眼」煉字，一字帶出全句',
    body: '名句往往凝結在一兩個精妙的動詞或形容詞上（如「雲破月來花弄影」「綠肥紅瘦」「鎖清秋」）。在「階梯消隱」Lv.2 專攻詩眼，記憶效率倍增。',
    examples: [
      { word: '綠肥紅瘦', code: '李清照《如夢令》' },
      { word: '春風吹又生', code: '白居易《古原草》' },
    ],
  },
  {
    key: '飛花',
    title: '意象聯想記憶法（飛花令）',
    body: '以單一核心意象（如「月」「風」「山」「花」「酒」）串聯不同朝代名句，在腦中建立橫向網狀索引，大幅降低背誦遺忘率。',
    examples: [
      { word: '海上明月共潮生', code: '令字：月' },
      { word: '明月松間照', code: '令字：月' },
    ],
  },
  {
    key: '繁簡',
    title: '漢字直打與雙拼雙軌練習',
    body: '預設「漢字直打」自動忽略標點並相容繁簡與異體字（牀／床、裡／裏、臺／台）；若切至小鶴／自然碼／微軟／搜狗雙拼，可直接拿唐詩宋詞當雙拼文章實戰演練！',
    examples: [
      { word: '舉頭望明月', code: '繁簡皆自動過關' },
      { word: '明月光（小鶴）', code: 'mk yt gl' },
    ],
  },
]

const options: LanguageOptionDef[] = [
  {
    id: 'inputScheme',
    label: '輸入方案',
    defaultValue: 'hanzi',
    choices: [
      { value: 'hanzi', label: '漢字直打', description: '使用系統中文輸入法直接打詩句（免標點、相容繁簡）' },
      { value: 'quanpin', label: '全拼', description: '逐字輸入漢語拼音' },
      { value: 'flypy', label: '小鶴雙拼', description: '以唐詩宋詞實戰練習小鶴雙拼' },
      { value: 'zrm', label: '自然碼', description: '以經典詩詞練習自然碼雙拼' },
      { value: 'mspy', label: '微軟雙拼', description: '以經典詩詞練習微軟雙拼' },
      { value: 'sogou', label: '搜狗雙拼', description: '以經典詩詞練習搜狗雙拼' },
    ],
  },
  {
    id: 'toneMode',
    label: '拼音聲調',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無聲調', description: '拼音／雙拼模式僅輸入字母（漢字直打不受影響）' },
      { value: 'numbered', label: '數字聲調 (1–4)', description: '每字拼音／雙拼後輸入聲調數字 1–4' },
    ],
  },
]

const defaultKeyboardProfile: KeyboardProfile = {
  kind: 'none',
}

function resolvePoetryKeyboardProfile(opts?: Record<string, string>): KeyboardProfile {
  const scheme = opts?.inputScheme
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
  if (!isShuangpinScheme(scheme)) return poetryKeyCards
  let cached = keyCardsCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeyCards(scheme, shuangpinExampleSources)
    keyCardsCache.set(scheme, cached)
  }
  return cached
}

export const poetryAdapter: LanguagePlugin = {
  id: 'poetry',
  name: '古典詩詞',
  nativeEmblem: '詩',
  englishName: 'Classical Poetry · 唐詩宋詞元曲',
  tagline: '60 首名篇 · 206 聯 · 臨摹／消隱／對句／飛花令／拼句',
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
  defaultOptions: { inputScheme: 'hanzi', toneMode: 'toneless' },
  evaluate: poetryEvaluate,
  matches: poetryMatches,
  keyboardProfile: defaultKeyboardProfile,
  keymapGroups: poetryKeymapGroups,
  keyCards: poetryKeyCards,
  resolveTyping: resolvePoetryTyping,
  resolveKeyboardProfile: resolvePoetryKeyboardProfile,
  resolveKeymapGroups: resolvePoetryKeymapGroups,
  resolveKeyCards: resolvePoetryKeyCards,
}

export const poetryPlugin = poetryAdapter
