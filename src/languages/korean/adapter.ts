/**
 * Korean language plugin — KS X 5002 두벌식 (2-bulsik) Hangul typing.
 *
 * Data: src/data/korean-words.json (6,000 items, verbatim).
 * Row fields: w (Hangul), rom (Revised Romanization), zh (Chinese meaning
 * or null — 459 top-up words have English only), en, pos (품사),
 * ex (Korean example or null), exzh (example Chinese translation or null),
 * f (frequency position).
 */
import raw from '../../data/korean-words.json'
import { decomposeToKeystrokes, type HangulKeystroke } from '../../core/hangul'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardKeyCap,
  type KeyboardProfile,
  type KeymapGroup,
  type KeyStrokeHint,
  type LanguagePlugin,
  type Lexeme,
  type TypingSegment,
} from '../../core/types'

export interface KoreanRow {
  w: string
  rom: string
  zh: string | null
  en: string
  pos: string
  ex: string | null
  exzh: string | null
  f: number
}

const data = raw as unknown as { items: KoreanRow[] }
const rows = data.items

/* -------------------------------------------------------------------------- */
/* Part-of-speech translation (all 21 raw POS tags in korean-words.json)      */
/* -------------------------------------------------------------------------- */

const POS_LABELS: Record<string, string> = {
  명: '名詞 · 명사',
  동: '動詞 · 동사',
  형: '形容詞 · 형용사',
  부: '副詞 · 부사',
  의: '依存名詞 · 의존명사',
  고: '專有名詞 · 고유명사',
  관: '冠形詞 · 관형사',
  대: '代名詞 · 대명사',
  수: '數詞 · 수사',
  감: '感嘆詞 · 감탄사',
  보: '輔助用言 · 보조용언',
  불: '慣用／縮約形 · 불규칙',
  adv: '副詞',
  intj: '感嘆詞',
  pron: '代名詞',
  name: '專有名詞',
  det: '限定詞',
  phrase: '片語',
  adj: '形容詞',
  contraction: '縮約形',
  num: '數詞',
}

function translatePos(rawPos: string): string {
  return POS_LABELS[rawPos] ?? rawPos
}

/* -------------------------------------------------------------------------- */
/* Curriculum units (frequency bands)                                         */
/* -------------------------------------------------------------------------- */

const BAND_DEFS = [
  { id: 'core-500', title: '核心 500', subtitle: '最高頻基礎核心詞彙', levelStart: 1, levelEnd: 50 },
  { id: 'common-1500', title: '常用 1,500', subtitle: '日常會話與閱讀高頻詞', levelStart: 51, levelEnd: 150 },
  { id: 'intermediate-3000', title: '進階 3,000', subtitle: '中級主題與書面語詞彙', levelStart: 151, levelEnd: 300 },
  { id: 'advanced-6000', title: '高階 6,000', subtitle: '進階閱讀與精準表達詞彙', levelStart: 301, levelEnd: 600 },
] as const

function unitIdForLevel(level: number): string {
  for (const band of BAND_DEFS) {
    if (level >= band.levelStart && level <= band.levelEnd) return band.id
  }
  return BAND_DEFS[BAND_DEFS.length - 1].id
}

function buildUnits(totalWords: number): CurriculumUnit[] {
  const maxLevel = Math.ceil(totalWords / WORDS_PER_LEVEL)
  const units: CurriculumUnit[] = []
  for (const band of BAND_DEFS) {
    if (band.levelStart > maxLevel) break
    const levelEnd = Math.min(band.levelEnd, maxLevel)
    const startIdx = (band.levelStart - 1) * WORDS_PER_LEVEL
    const endIdx = Math.min(levelEnd * WORDS_PER_LEVEL, totalWords)
    units.push({
      id: band.id,
      title: band.title,
      subtitle: band.subtitle,
      levelStart: band.levelStart,
      levelEnd,
      count: Math.max(0, endIdx - startIdx),
    })
  }
  return units
}

/* -------------------------------------------------------------------------- */
/* Lexeme construction with physical 2-bulsik keystroke expansion             */
/* -------------------------------------------------------------------------- */

function formatKeyLabel(ks: HangulKeystroke): string {
  const upper = ks.key.toUpperCase()
  return ks.shift ? `⇧${upper}` : upper
}

function buildSegmentsAndBreakdown(word: string): {
  segments: TypingSegment[]
  breakdown: string
} {
  const segments: TypingSegment[] = []
  const breakdownParts: string[] = []

  for (const ch of word) {
    const keystrokes = decomposeToKeystrokes(ch)
    const jamoSeq = keystrokes.map((k) => k.jamo).join(' ')
    const keySeq = keystrokes.map(formatKeyLabel)
    segments.push({
      label: ch,
      code: jamoSeq,
      keys: keySeq,
    })
    breakdownParts.push(`${jamoSeq} [${keySeq.join(' ')}]`)
  }

  return {
    segments,
    breakdown: breakdownParts.join(' · '),
  }
}

function toLexeme(row: KoreanRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const posLabel = translatePos(row.pos)
  const { segments, breakdown } = buildSegmentsAndBreakdown(row.w)

  return {
    id: `korean:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForLevel(level),
    script: {
      text: row.w,
      lang: 'ko',
    },
    phonetics: {
      primary: row.rom,
      primaryKind: '羅馬拼音',
    },
    glosses: {
      primary: row.zh ?? row.en,
      secondary: row.zh ? row.en : undefined,
      pos: {
        raw: row.pos,
        label: posLabel,
      },
    },
    example: row.ex
      ? {
          text: row.ex,
          translation: row.exzh ?? undefined,
        }
      : undefined,
    typing: {
      canonical: row.w,
      displayAnswer: row.w,
      breakdown,
      segments,
    },
    searchText: [row.w, row.rom, row.zh ?? '', row.en, row.pos, posLabel, row.ex ?? '', row.exzh ?? '']
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)
const units: CurriculumUnit[] = buildUnits(rows.length)

/* -------------------------------------------------------------------------- */
/* Evaluation (keystroke-level prefix alignment & next-key hint)              */
/* -------------------------------------------------------------------------- */

function toHint(ks: HangulKeystroke | undefined): KeyStrokeHint[] | undefined {
  if (!ks) return undefined
  return [{ key: ks.key, shift: ks.shift, label: ks.jamo }]
}

export function koreanEvaluate(
  input: string,
  word: Lexeme,
  _options?: Record<string, string>,
): EvaluationResult {
  const target = word.typing.canonical
  const targetKeys = decomposeToKeystrokes(target)
  const trimmed = input.trim()

  if (trimmed === target) {
    return {
      status: 'match',
      matchedLength: targetKeys.length,
      targetLength: targetKeys.length,
      expectedKeys: [],
    }
  }

  if (trimmed.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: targetKeys.length,
      expectedKeys: toHint(targetKeys[0]),
    }
  }

  const inputKeys = decomposeToKeystrokes(trimmed)
  let matched = 0
  const minLen = Math.min(inputKeys.length, targetKeys.length)
  while (
    matched < minLen &&
    inputKeys[matched]?.jamo === targetKeys[matched]?.jamo
  ) {
    matched++
  }

  if (matched === inputKeys.length && inputKeys.length < targetKeys.length) {
    return {
      status: 'prefix',
      matchedLength: matched,
      targetLength: targetKeys.length,
      expectedKeys: toHint(targetKeys[matched]),
    }
  }

  return {
    status: 'mismatch',
    matchedLength: matched,
    targetLength: targetKeys.length,
    expectedKeys: toHint(targetKeys[matched]),
  }
}

export function koreanMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return koreanEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Authentic KS X 5002 두벌식 (2-bulsik) QWERTY keymap (26 letter keys)       */
/* -------------------------------------------------------------------------- */

const CONSONANTS: [string, string, string?][] = [
  // [key, jamo, shift jamo]
  ['Q', 'ㅂ', 'ㅃ'],
  ['W', 'ㅈ', 'ㅉ'],
  ['E', 'ㄷ', 'ㄸ'],
  ['R', 'ㄱ', 'ㄲ'],
  ['T', 'ㅅ', 'ㅆ'],
  ['A', 'ㅁ'],
  ['S', 'ㄴ'],
  ['D', 'ㅇ'],
  ['F', 'ㄹ'],
  ['G', 'ㅎ'],
  ['Z', 'ㅋ'],
  ['X', 'ㅌ'],
  ['C', 'ㅊ'],
  ['V', 'ㅍ'],
]

const VOWELS: [string, string, string?][] = [
  // [key, jamo, shift jamo]
  ['Y', 'ㅛ'],
  ['U', 'ㅕ'],
  ['I', 'ㅑ'],
  ['O', 'ㅐ', 'ㅒ'],
  ['P', 'ㅔ', 'ㅖ'],
  ['H', 'ㅗ'],
  ['J', 'ㅓ'],
  ['K', 'ㅏ'],
  ['L', 'ㅣ'],
  ['B', 'ㅠ'],
  ['N', 'ㅜ'],
  ['M', 'ㅡ'],
]

const keyboardCaps: Record<string, KeyboardKeyCap> = {}
for (const [key, jamo, shift] of CONSONANTS) {
  keyboardCaps[key.toLowerCase()] = shift ? { top: jamo, shift } : { top: jamo }
}
for (const [key, jamo, shift] of VOWELS) {
  keyboardCaps[key.toLowerCase()] = shift ? { top: jamo, shift } : { top: jamo }
}

const keyboardProfile: KeyboardProfile = {
  kind: 'qwerty-jamo',
  caps: keyboardCaps,
  legend: '左手輔音 · 右手元音 · ⇧＝按住 Shift 打緊音／雙元音 · 複合元音兩鍵連打（如 ㅘ = H + K）',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '자음 · 輔音（左手 14 鍵）',
    subtitle: '按住 Shift + Q / W / E / R / T 輸入緊音（ㅃ ㅉ ㄸ ㄲ ㅆ）',
    keys: CONSONANTS.map(([key, jamo, shift]) => ({
      key,
      label: shift ? `${jamo} / ${shift}` : jamo,
      sounds: shift ? [jamo, shift] : [jamo],
      note: shift ? 'Shift = 緊音' : '輔音',
    })),
  },
  {
    title: '모음 · 元音（右手 12 鍵）',
    subtitle: 'Shift + O / P 輸入 ㅒ / ㅖ · 複合元音兩鍵連打（如 ㅘ = H + K、ㅝ = N + J、ㅢ = M + L）',
    keys: VOWELS.map(([key, jamo, shift]) => ({
      key,
      label: shift ? `${jamo} / ${shift}` : jamo,
      sounds: shift ? [jamo, shift] : [jamo],
      note: shift ? 'Shift = 雙元音' : '元音',
    })),
  },
]

/** Key-memory cards: one per letter key (A–Z), with physical keystroke examples. */
function buildKeyCards(): KeyCard[] {
  const all = new Map<string, { jamo: string; shift?: string; kind: string }>()
  for (const [key, jamo, shift] of CONSONANTS) all.set(key, { jamo, shift, kind: '輔音' })
  for (const [key, jamo, shift] of VOWELS) all.set(key, { jamo, shift, kind: '元音' })

  const keystrokesOf = new Map<number, HangulKeystroke[]>()
  const keystrokesFor = (i: number): HangulKeystroke[] => {
    let ks = keystrokesOf.get(i)
    if (!ks) {
      ks = decomposeToKeystrokes(rows[i]?.w ?? '')
      keystrokesOf.set(i, ks)
    }
    return ks
  }

  return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((key) => {
    const info = all.get(key)
    if (!info) {
      return { key, title: key, body: '此鍵在標準兩套式韓文鍵盤中無對應字母。', examples: [] }
    }
    const lowerKey = key.toLowerCase()
    const examples: { word: string; code: string }[] = []
    for (let i = 0; i < rows.length && examples.length < 3; i++) {
      const row = rows[i]
      if (!row) continue
      const ks = keystrokesFor(i)
      if (ks.some((k) => k.key === lowerKey)) {
        examples.push({
          word: `${row.w} ${row.rom}`,
          code: ks.map((k) => `${k.jamo}(${formatKeyLabel(k)})`).join(' '),
        })
      }
    }
    return {
      key,
      title: `${info.jamo}${info.shift ? ` / ${info.shift} (Shift)` : ''} · ${info.kind}`,
      body: `按「${key}」鍵輸入${info.kind}「${info.jamo}」${info.shift ? `，按住 Shift 輸入「${info.shift}」` : ''}。`,
      examples,
    }
  })
}

export const koreanAdapter: LanguagePlugin = {
  id: 'korean',
  name: '韓文',
  nativeEmblem: '한',
  englishName: 'Korean · 두벌식',
  tagline: '6,000 個常用詞 · 兩套式韓文鍵盤 · 字母拆解',
  color: '#2556b8',
  speechLang: 'ko-KR',
  isStub: false,
  words,
  units,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'ko',
  },
  options: [
    {
      id: 'inputMode',
      label: '輸入方式',
      defaultValue: 'os-ime',
      choices: [
        { value: 'os-ime', label: '系統韓文輸入法' },
        { value: 'builtin-2bulsik', label: '內建兩套式直打' },
      ],
    },
  ],
  defaultOptions: {
    inputMode: 'os-ime',
  },
  evaluate: koreanEvaluate,
  matches: koreanMatches,
  keyboardProfile,
  keymapGroups,
  keyCards: buildKeyCards(),
}

export const koreanPlugin = koreanAdapter
