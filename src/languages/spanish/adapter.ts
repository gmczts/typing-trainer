/**
 * Spanish language plugin — relaxed or strict accent matching with automatic
 * accent minimal-pair detection across all 6,000 words.
 *
 * Data: src/data/spanish-words.json (6,000 items, verbatim).
 * Row fields: w, zh (Chinese meaning or null), en, ex (or null),
 * exzh (or null), exen (or null), f.
 */
import raw from '../../data/spanish-words.json'
import {
  WORDS_PER_LEVEL,
  type AccentGuideEntry,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardProfile,
  type KeymapGroup,
  type KeyStrokeHint,
  type LanguagePlugin,
  type Lexeme,
  type LinguisticNote,
} from '../../core/types'

export interface SpanishRow {
  w: string
  zh: string | null
  en: string
  ex: string | null
  exzh: string | null
  exen: string | null
  f: number
}

const data = raw as unknown as { items: SpanishRow[]; _stub?: boolean }
const rows = data.items
const isStub = data._stub === true

/**
 * Strip diacritics for accent-insensitive comparison:
 * NFD decomposes á -> a + combining mark; combining marks are stripped,
 * and ñ/ü map to n/u. Displayed headwords always keep authentic orthography.
 */
export function normalizeSpanish(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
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
/* Auto-detect all accent minimal pairs across the corpus                     */
/* -------------------------------------------------------------------------- */

function buildMinimalPairIndex(items: SpanishRow[]): Map<string, SpanishRow[]> {
  const groups = new Map<string, Map<string, SpanishRow>>()
  for (const row of items) {
    const norm = normalizeSpanish(row.w)
    let bySpelling = groups.get(norm)
    if (!bySpelling) {
      bySpelling = new Map<string, SpanishRow>()
      groups.set(norm, bySpelling)
    }
    if (!bySpelling.has(row.w)) {
      bySpelling.set(row.w, row)
    }
  }

  const pairs = new Map<string, SpanishRow[]>()
  for (const [norm, bySpelling] of groups) {
    if (bySpelling.size > 1) {
      pairs.set(norm, [...bySpelling.values()])
    }
  }
  return pairs
}

const minimalPairsByNorm = buildMinimalPairIndex(rows)

function buildMinimalPairNote(row: SpanishRow): LinguisticNote | undefined {
  const group = minimalPairsByNorm.get(normalizeSpanish(row.w))
  if (!group) return undefined
  const counterparts = group.filter((r) => r.w !== row.w)
  if (counterparts.length === 0) return undefined

  const selfGloss = row.zh ?? row.en
  const otherSummary = counterparts
    .map((c) => `${c.w}（${c.zh ?? c.en}）`)
    .join('、')

  return {
    kind: 'minimal-pair',
    badge: '重音最小對立對',
    title: `${row.w} ↔ ${counterparts.map((c) => c.w).join(' / ')}`,
    body: `注意區分重音符號或 ñ：${row.w}（${selfGloss}）對比 ${otherSummary}。`,
  }
}

/* -------------------------------------------------------------------------- */
/* Lexeme construction                                                        */
/* -------------------------------------------------------------------------- */

function toLexeme(row: SpanishRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const translation = row.exzh ?? row.exen ?? undefined

  return {
    id: `spanish:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForLevel(level),
    script: {
      text: row.w,
      lang: 'es',
    },
    phonetics: {},
    glosses: {
      primary: row.zh ?? row.en,
      secondary: row.zh ? row.en : undefined,
    },
    example: row.ex
      ? {
          text: row.ex,
          translation,
        }
      : undefined,
    linguisticNote: buildMinimalPairNote(row),
    typing: {
      canonical: row.w,
      displayAnswer: row.w,
      strictAnswer: row.w,
    },
    searchText: [
      row.w,
      normalizeSpanish(row.w),
      row.zh ?? '',
      row.en,
      row.ex ?? '',
      row.exzh ?? '',
      row.exen ?? '',
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)
const units: CurriculumUnit[] = buildUnits(rows.length)

/* -------------------------------------------------------------------------- */
/* Evaluation (relaxed vs strict accent modes + soft orthographic reminder)   */
/* -------------------------------------------------------------------------- */

function nextCharHint(ch: string | undefined): KeyStrokeHint[] | undefined {
  if (!ch) return undefined
  return [{ key: ch, label: ch }]
}

export function spanishEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const mode = options?.accentMode ?? 'relaxed'
  const trimmed = input.trim()
  const canonical = word.typing.canonical
  const targetLower = canonical.toLowerCase()
  const targetChars = [...targetLower]

  if (mode === 'strict') {
    const inputChars = [...trimmed.toLowerCase()]
    let matched = 0
    const minLen = Math.min(inputChars.length, targetChars.length)
    while (matched < minLen && inputChars[matched] === targetChars[matched]) {
      matched++
    }

    if (matched === targetChars.length && inputChars.length === targetChars.length) {
      return {
        status: 'match',
        matchedLength: targetChars.length,
        targetLength: targetChars.length,
        expectedKeys: [],
      }
    }

    if (matched === inputChars.length && inputChars.length < targetChars.length) {
      return {
        status: 'prefix',
        matchedLength: matched,
        targetLength: targetChars.length,
        expectedKeys: nextCharHint(targetChars[matched]),
      }
    }

    return {
      status: 'mismatch',
      matchedLength: matched,
      targetLength: targetChars.length,
      expectedKeys: nextCharHint(targetChars[matched]),
    }
  }

  // Relaxed mode: accent-insensitive comparison with soft orthographic notice
  const inputNormChars = [...normalizeSpanish(trimmed)]
  const targetNormChars = [...normalizeSpanish(canonical)]

  let matched = 0
  const minLen = Math.min(inputNormChars.length, targetNormChars.length)
  while (matched < minLen && inputNormChars[matched] === targetNormChars[matched]) {
    matched++
  }

  if (matched === targetNormChars.length && inputNormChars.length === targetNormChars.length) {
    const exactAccents = trimmed.toLowerCase() === targetLower
    return {
      status: 'match',
      matchedLength: targetNormChars.length,
      targetLength: targetNormChars.length,
      expectedKeys: [],
      softNotice: exactAccents ? undefined : `正確正字法：${canonical}`,
    }
  }

  if (matched === inputNormChars.length && inputNormChars.length < targetNormChars.length) {
    return {
      status: 'prefix',
      matchedLength: matched,
      targetLength: targetNormChars.length,
      expectedKeys: nextCharHint(targetChars[matched] ?? targetNormChars[matched]),
    }
  }

  return {
    status: 'mismatch',
    matchedLength: matched,
    targetLength: targetNormChars.length,
    expectedKeys: nextCharHint(targetChars[matched] ?? targetNormChars[matched]),
  }
}

export function spanishMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return spanishEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Accent guide, keyboard profile, keymap groups & memory flashcards          */
/* -------------------------------------------------------------------------- */

const accentGuide: AccentGuideEntry[] = [
  { plain: 'a', accented: ['á'], note: 'a → á，例如 árbol（樹）' },
  { plain: 'e', accented: ['é'], note: 'e → é，例如 médico（醫生）' },
  { plain: 'i', accented: ['í'], note: 'i → í，例如 país（國家）、día（天）' },
  { plain: 'o', accented: ['ó'], note: 'o → ó，例如 canción（歌曲）' },
  { plain: 'u', accented: ['ú', 'ü'], note: 'u → ú / ü，例如 música（音樂）、pingüino（企鵝）' },
  { plain: 'n', accented: ['ñ'], note: 'n → ñ，例如 mañana（明天）' },
]

const keyboardProfile: KeyboardProfile = {
  kind: 'accent-bar',
  accentKeys: ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'],
  legend: '點擊上方重音鍵可直接插入字元',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '重音與特殊字母 · Acentos y Ñ',
    subtitle: '寬鬆模式可直接輸入無重音字母並提示正確拼法；嚴格模式須輸入完整重音與 ñ',
    keys: accentGuide.map((g) => ({
      key: g.plain,
      label: g.accented.join(' / '),
      sounds: g.accented,
      note: g.note,
    })),
  },
  {
    title: '西班牙文字母表',
    subtitle: '共 27 個字母：較英文字母多一個 ñ',
    keys: 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('').map((key) => ({
      key: key.toLowerCase(),
      label: key,
      sounds: [key],
    })),
  },
]

const keyCards: KeyCard[] = accentGuide.map((g) => ({
  key: g.plain.toUpperCase(),
  title: `${g.plain} → ${g.accented.join(' / ')}`,
  body: `在寬鬆模式下輸入「${g.plain}」即可對應 ${g.accented.map((a) => `「${a}」`).join('或')}；切換至嚴格模式時可點擊重音列輸入。${g.note}。`,
  examples: rows
    .filter((r) => g.accented.some((a) => r.w.includes(a)))
    .slice(0, 3)
    .map((r) => ({ word: r.w, code: normalizeSpanish(r.w) })),
}))

export const spanishAdapter: LanguagePlugin = {
  id: 'spanish',
  name: '西班牙文',
  nativeEmblem: 'Ñ',
  englishName: 'Spanish · Acentos',
  tagline: isStub
    ? '試行版詞庫（55 詞）· 重音寬鬆／嚴格切換'
    : '6,000 個常用詞 · 重音寬鬆／嚴格切換 · 最小對立對',
  color: '#b07410',
  speechLang: 'es-ES',
  isStub,
  words,
  units,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'es',
  },
  options: [
    {
      id: 'accentMode',
      label: '重音判定',
      defaultValue: 'relaxed',
      choices: [
        { value: 'relaxed', label: '寬鬆（免重音）' },
        { value: 'strict', label: '嚴格（須含重音／ñ）' },
      ],
    },
  ],
  defaultOptions: {
    accentMode: 'relaxed',
  },
  evaluate: spanishEvaluate,
  matches: spanishMatches,
  keyboardProfile,
  keymapGroups,
  keyCards,
  accentGuide,
}

export const spanishPlugin = spanishAdapter
