/**
 * German language plugin — Umlaute (ä/ö/ü), Eszett (ß), grammatical gender
 * (der/die/das), relaxed/strict orthography modes, and automatic umlaut/ß
 * minimal-pair detection across 10,500 words.
 *
 * Data: src/data/german-words.json (10,500 items, compact columnar JSON built via
 * scripts/build-german-vocab.py).
 * Columns: w, g (m/f/n or empty), pos, zh, en, ex, exen.
 */
import raw from '../../data/german-words.json'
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

export interface GermanRow {
  w: string
  g: string
  pos: string
  zh: string
  en: string
  ex: string | null
  exen: string | null
}

interface GermanPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: string[][]
}

const payload = raw as unknown as GermanPayload
const COL = {
  w: payload.keys.indexOf('w'),
  g: payload.keys.indexOf('g'),
  pos: payload.keys.indexOf('pos'),
  zh: payload.keys.indexOf('zh'),
  en: payload.keys.indexOf('en'),
  ex: payload.keys.indexOf('ex'),
  exen: payload.keys.indexOf('exen'),
}

const rows: GermanRow[] = payload.items.map((r) => ({
  w: r[COL.w] ?? '',
  g: r[COL.g] ?? '',
  pos: r[COL.pos] ?? '',
  zh: r[COL.zh] ?? '',
  en: r[COL.en] ?? '',
  ex: r[COL.ex] || null,
  exen: r[COL.exen] || null,
}))

const POS_LABELS: Record<string, string> = {
  n: '名詞',
  v: '動詞',
  adj: '形容詞',
  adv: '副詞',
  prep: '介系詞',
  conj: '連接詞',
  pron: '代名詞',
  art: '冠詞',
  num: '數詞',
  intj: '感嘆詞',
}

const GENDER_ARTICLE: Record<string, string> = {
  m: 'der（陽性）',
  f: 'die（陰性）',
  n: 'das（中性）',
}

/**
 * Strip umlauts and map ß -> ss (lowercase) for relaxed & minimal-pair grouping:
 * ä -> a, ö -> o, ü -> u, ß -> ss.
 */
export function normalizeGermanPlain(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
}

/**
 * Standard German ASCII digraph expansion (DIN 5007-2):
 * ä -> ae, ö -> oe, ü -> ue, ß -> ss.
 */
export function expandGermanDigraphs(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
}

/* -------------------------------------------------------------------------- */
/* Curriculum units from columnar payload                                     */
/* -------------------------------------------------------------------------- */

const units: CurriculumUnit[] = payload.units.map((u) => {
  const levelStart = Math.floor(u.from / WORDS_PER_LEVEL) + 1
  const lastIndex = Math.max(u.from, u.from + u.count - 1)
  const levelEnd = Math.floor(lastIndex / WORDS_PER_LEVEL) + 1
  return {
    id: u.id,
    title: u.title,
    subtitle: u.subtitle,
    levelStart,
    levelEnd,
    count: u.count,
  }
})

function unitIdForIndex(index: number): string {
  for (const u of payload.units) {
    if (index >= u.from && index < u.from + u.count) return u.id
  }
  return payload.units[payload.units.length - 1]?.id ?? 'core-500'
}

/* -------------------------------------------------------------------------- */
/* Auto-detect umlaut & ß minimal pairs across all 10,500 words               */
/* -------------------------------------------------------------------------- */

function buildMinimalPairIndex(items: GermanRow[]): Map<string, GermanRow[]> {
  const groups = new Map<string, Map<string, GermanRow>>()
  for (const row of items) {
    const norm = normalizeGermanPlain(row.w)
    let bySpelling = groups.get(norm)
    if (!bySpelling) {
      bySpelling = new Map<string, GermanRow>()
      groups.set(norm, bySpelling)
    }
    const key = row.w.toLowerCase()
    if (!bySpelling.has(key)) {
      bySpelling.set(key, row)
    }
  }

  const pairs = new Map<string, GermanRow[]>()
  for (const [norm, bySpelling] of groups) {
    if (bySpelling.size > 1) {
      pairs.set(norm, [...bySpelling.values()])
    }
  }
  return pairs
}

const minimalPairsByNorm = buildMinimalPairIndex(rows)

function buildLinguisticNote(row: GermanRow): LinguisticNote | undefined {
  const group = minimalPairsByNorm.get(normalizeGermanPlain(row.w))
  if (group) {
    const counterparts = group.filter((r) => r.w.toLowerCase() !== row.w.toLowerCase())
    if (counterparts.length > 0) {
      const otherSummary = counterparts
        .map((c) => `${c.w}（${c.zh || c.en}）`)
        .join('、')
      return {
        kind: 'minimal-pair',
        badge: '變音／ß 對立對',
        title: `${row.w} ↔ ${counterparts.map((c) => c.w).join(' / ')}`,
        body: `注意區分變音符號（ä/ö/ü）或 ß：${row.w}（${row.zh || row.en}）對比 ${otherSummary}。`,
      }
    }
  }

  if (row.g && GENDER_ARTICLE[row.g]) {
    const art = row.g === 'm' ? 'der' : row.g === 'f' ? 'die' : 'das'
    return {
      kind: 'usage',
      badge: `名詞性屬 · ${art}`,
      title: `${art} ${row.w}`,
      body: `德語名詞首字母須大寫，建議連同定冠詞一起記憶：${art} ${row.w}（${GENDER_ARTICLE[row.g]}）。`,
    }
  }

  return undefined
}

/* -------------------------------------------------------------------------- */
/* Lexeme construction                                                        */
/* -------------------------------------------------------------------------- */

function toLexeme(row: GermanRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const articleLabel = row.g ? GENDER_ARTICLE[row.g] : undefined
  const posLabel = POS_LABELS[row.pos] ?? row.pos

  return {
    id: `german:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForIndex(index),
    script: {
      text: row.w,
      lang: 'de',
    },
    phonetics: {
      ...(articleLabel ? { primary: articleLabel, primaryKind: '定冠詞' } : {}),
      ...(row.w !== normalizeGermanPlain(row.w)
        ? { secondary: expandGermanDigraphs(row.w), secondaryKind: '替代拼法' }
        : {}),
    },
    glosses: {
      primary: row.zh || row.en,
      secondary: row.zh ? row.en : undefined,
      pos: row.pos ? { raw: row.pos, label: posLabel } : undefined,
    },
    example: row.ex
      ? {
          text: row.ex,
          translation: row.exen ?? undefined,
        }
      : undefined,
    linguisticNote: buildLinguisticNote(row),
    typing: {
      canonical: row.w,
      displayAnswer: row.w,
      strictAnswer: row.w,
    },
    searchText: [
      row.w,
      normalizeGermanPlain(row.w),
      expandGermanDigraphs(row.w),
      articleLabel ?? '',
      row.zh,
      row.en,
      row.ex ?? '',
      row.exen ?? '',
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)

/* -------------------------------------------------------------------------- */
/* Evaluation: relaxed (case-insensitive + ae/oe/ue/ss or a/o/u/ss) vs strict */
/* -------------------------------------------------------------------------- */

function nextCharHint(ch: string | undefined): KeyStrokeHint[] | undefined {
  if (!ch) return undefined
  return [{ key: ch, label: ch }]
}

function prefixMatchLen(a: string[], b: string[]): number {
  let m = 0
  const lim = Math.min(a.length, b.length)
  while (m < lim && a[m] === b[m]) m++
  return m
}

export function germanEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const mode = options?.umlautMode ?? 'relaxed'
  const trimmed = input.trim()
  const canonical = word.typing.canonical

  if (mode === 'strict') {
    // Strict mode: exact umlauts, ß, AND authentic German capitalization (nouns uppercase)
    const targetChars = [...canonical]
    const inputChars = [...trimmed]
    const matched = prefixMatchLen(inputChars, targetChars)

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

  // Relaxed mode: accepts exact (case-insensitive), DIN digraphs (ae/oe/ue/ss), or plain stripped (a/o/u/ss)
  const targetExactLower = canonical.toLowerCase()
  const targetDigraph = expandGermanDigraphs(canonical)
  const targetPlain = normalizeGermanPlain(canonical)

  const inLower = trimmed.toLowerCase()
  const inDigraph = expandGermanDigraphs(trimmed)
  const inPlain = normalizeGermanPlain(trimmed)

  const exactSpecialsMatch = inLower === targetExactLower
  const digraphMatch = inDigraph === targetDigraph
  const plainMatch = inPlain === targetPlain

  if (exactSpecialsMatch || digraphMatch || plainMatch) {
    const exactAll = trimmed === canonical
    const needsUmlautNotice = !exactSpecialsMatch
    const needsCaseNotice = exactSpecialsMatch && !exactAll && canonical[0] !== canonical[0]?.toLowerCase()
    return {
      status: 'match',
      matchedLength: [...canonical].length,
      targetLength: [...canonical].length,
      expectedKeys: [],
      softNotice: needsUmlautNotice
        ? `正確正字法：${canonical}`
        : needsCaseNotice
          ? `德語名詞大寫：${canonical}`
          : undefined,
    }
  }

  // Check prefix against all 3 accepted relaxed representations and pick the furthest match
  const candidates: { inputArr: string[]; targetArr: string[]; displayTarget: string[] }[] = [
    { inputArr: [...inLower], targetArr: [...targetExactLower], displayTarget: [...canonical] },
    { inputArr: [...inDigraph], targetArr: [...targetDigraph], displayTarget: [...targetDigraph] },
    { inputArr: [...inPlain], targetArr: [...targetPlain], displayTarget: [...canonical] },
  ]

  let bestMatched = -1
  let bestIsPrefix = false
  let bestTargetLen = [...canonical].length
  let bestNext: string | undefined

  for (const c of candidates) {
    const m = prefixMatchLen(c.inputArr, c.targetArr)
    const isPrefix = m === c.inputArr.length && c.inputArr.length < c.targetArr.length
    if ((isPrefix && !bestIsPrefix) || (isPrefix === bestIsPrefix && m > bestMatched)) {
      bestMatched = m
      bestIsPrefix = isPrefix
      bestTargetLen = c.targetArr.length
      bestNext = c.displayTarget[m] ?? c.targetArr[m]
    }
  }

  return {
    status: bestIsPrefix ? 'prefix' : 'mismatch',
    matchedLength: Math.max(0, bestMatched),
    targetLength: bestTargetLen,
    expectedKeys: nextCharHint(bestNext),
  }
}

export function germanMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return germanEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Accent guide, keyboard profile, keymap groups & memory flashcards          */
/* -------------------------------------------------------------------------- */

const accentGuide: AccentGuideEntry[] = [
  { plain: 'a', accented: ['ä', 'Ä'], note: 'a → ä（替代拼法 ae），例如 ändern（改變）、Mädchen（女孩）' },
  { plain: 'o', accented: ['ö', 'Ö'], note: 'o → ö（替代拼法 oe），例如 schön（美麗的）、können（能夠）' },
  { plain: 'u', accented: ['ü', 'Ü'], note: 'u → ü（替代拼法 ue），例如 für（為了）、müssen（必須）' },
  { plain: 's', accented: ['ß'], note: 'ss → ß（長母音／雙母音後），例如 Straße（街道）、groß（大的）' },
]

const keyboardProfile: KeyboardProfile = {
  kind: 'accent-bar',
  accentKeys: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'],
  legend: '點擊上方變音與 ß 鍵可直接插入 · 寬鬆模式支援 ae / oe / ue / ss 替代拼法',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '變音符號與 Eszett · Umlaute & ß',
    subtitle: '寬鬆模式支援 ae/oe/ue/ss 或免變音輸入；嚴格模式須輸入完整變音、ß 與名詞首字母大寫',
    keys: accentGuide.map((g) => ({
      key: g.plain,
      label: g.accented.join(' / '),
      sounds: g.accented,
      note: g.note,
    })),
  },
  {
    title: '名詞三性定冠詞 · Genus（der / die / das）',
    subtitle: '德語名詞首字母一律大寫，練習時建議連同冠詞性屬同步記憶',
    keys: [
      { key: 'der', label: '陽性 · Maskulinum', sounds: ['der Tag', 'der Mensch'], note: '-er / -ig / -ling 常見陽性' },
      { key: 'die', label: '陰性 · Femininum', sounds: ['die Zeit', 'die Straße'], note: '-ung / -heit / -keit / -tion 必為陰性' },
      { key: 'das', label: '中性 · Neutrum', sounds: ['das Haus', 'das Wasser'], note: '-chen / -lein / -ment 常見中性' },
    ],
  },
]

const keyCards: KeyCard[] = accentGuide.map((g) => ({
  key: g.plain.toUpperCase(),
  title: `${g.plain} → ${g.accented.join(' / ')}`,
  body: `在寬鬆模式下可輸入「${g.plain}」或標準德語替代拼法（${g.plain === 's' ? 'ss' : `${g.plain}e`}）；切換至嚴格模式須輸入精確變音符號與名詞大寫。${g.note}。`,
  examples: rows
    .filter((r) => g.accented.some((a) => r.w.includes(a)))
    .slice(0, 3)
    .map((r) => ({ word: r.w, code: expandGermanDigraphs(r.w) })),
}))

export const germanAdapter: LanguagePlugin = {
  id: 'german',
  name: '德語',
  nativeEmblem: 'ß',
  englishName: 'German · Umlaute & Genus',
  tagline: '10,500 個常用詞 · 變音／ß 寬鬆與嚴格模式 · der/die/das 性別標註',
  color: '#2e5d4b',
  speechLang: 'de-DE',
  isStub: false,
  words,
  units,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'de',
  },
  options: [
    {
      id: 'umlautMode',
      label: '拼寫判定',
      defaultValue: 'relaxed',
      choices: [
        { value: 'relaxed', label: '寬鬆（支援 ae/oe/ue/ss）', description: '免區分大小寫，支援替代拼法並提示正字法' },
        { value: 'strict', label: '嚴格（變音／ß／名詞大寫）', description: '須輸入精確 ä/ö/ü/ß 與名詞首字母大寫' },
      ],
    },
  ],
  defaultOptions: {
    umlautMode: 'relaxed',
  },
  evaluate: germanEvaluate,
  matches: germanMatches,
  keyboardProfile,
  keymapGroups,
  keyCards,
  accentGuide,
}

export const germanPlugin = germanAdapter
