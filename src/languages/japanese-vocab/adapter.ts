/**
 * Japanese vocabulary plugin — JLPT N5–N1 + 補充 10,311 詞 with Chinese glosses,
 * example sentences and kana readings.
 *
 * Distinct from `japanese` (544 grammar patterns): this plugin trains *vocabulary*
 * by typing the kana reading in romaji (Hepburn / Kunrei / IME all accepted via
 * the shared ./romaji engine) or by typing native kana directly.
 *
 * Data: src/data/japanese-vocab.json — columnar payload built from
 * JLPT_10311词_中日例句版.xlsx (keys: w k r m p e t a).
 */
import raw from '../../data/japanese-vocab.json'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardProfile,
  type KeymapGroup,
  type LanguagePlugin,
  type Lexeme,
  type LinguisticNote,
  type TypingSegment,
} from '../../core/types'
import { evaluateJapaneseInput, tokenizeRomaji, type RomajiToken } from '../japanese/romaji'

interface VocabPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: string[][]
}

const payload = raw as unknown as VocabPayload
const COL = {
  w: payload.keys.indexOf('w'),
  k: payload.keys.indexOf('k'),
  r: payload.keys.indexOf('r'),
  m: payload.keys.indexOf('m'),
  p: payload.keys.indexOf('p'),
  e: payload.keys.indexOf('e'),
  t: payload.keys.indexOf('t'),
  a: payload.keys.indexOf('a'),
}

interface VocabRow {
  form: string
  kana: string
  romaji: string
  gloss: string
  pos: string
  example: string
  translation: string
  alt: string
}

const rows: VocabRow[] = payload.items.map((r) => ({
  form: r[COL.w] ?? '',
  kana: r[COL.k] ?? '',
  romaji: r[COL.r] ?? '',
  gloss: r[COL.m] ?? '',
  pos: r[COL.p] ?? '',
  example: r[COL.e] ?? '',
  translation: r[COL.t] ?? '',
  alt: r[COL.a] ?? '',
}))

/* ------------------------------------------------------------------ */
/* Part-of-speech labels (raw JMdict codes -> 繁中)                     */
/* ------------------------------------------------------------------ */

/**
 * JMdict part-of-speech codes -> Traditional Chinese labels.
 * Ordered specific-first: longer/more precise codes must win over their prefixes
 * (e.g. `v5r` before `v5`, `n-suf` before `n`).
 */
const POS_LABELS: [string, string][] = [
  ['v5aru', '五段動詞（ある型）'],
  ['v5k-s', '五段動詞（行く型）'],
  ['v5u-s', '五段動詞（特殊ウ型）'],
  ['v5r-i', '五段動詞（ラ行・特殊）'],
  ['v1-s', '一段動詞（特殊）'],
  ['adj-nari', 'ナリ形容詞'],
  ['adj-ix', 'イ形容詞（いい型）'],
  ['adj-pn', '連體詞'],
  ['adj-f', '連體詞'],
  ['adj-no', '連體詞'],
  ['adj-t', 'タル形容詞'],
  ['adj-na', 'ナ形容詞'],
  ['adj-i', 'イ形容詞'],
  ['v5r', '五段動詞（ラ行）'],
  ['v5s', '五段動詞（サ行）'],
  ['v5m', '五段動詞（マ行）'],
  ['v5u', '五段動詞（ウ行）'],
  ['v5k', '五段動詞（カ行）'],
  ['v5g', '五段動詞（ガ行）'],
  ['v5t', '五段動詞（タ行）'],
  ['v5b', '五段動詞（バ行）'],
  ['v5n', '五段動詞（ナ行）'],
  ['v5', '五段動詞'],
  ['v4b', '四段動詞'],
  ['v1', '一段動詞'],
  ['vs-s', 'サ変動詞（特殊）'],
  ['vs-i', 'サ変動詞（イ音）'],
  ['vs', 'サ変動詞'],
  ['vk', 'カ変動詞'],
  ['vz', 'ズ変動詞'],
  ['vr', '変則動詞'],
  ['vi', '自動詞'],
  ['vt', '他動詞'],
  ['aux-v', '助動詞'],
  ['aux-adj', '補助形容詞'],
  ['aux', '助動詞'],
  ['cop', '斷定詞'],
  ['n-adv', '副詞名詞'],
  ['n-t', '時間名詞'],
  ['n-suf', '名詞接尾'],
  ['n-pref', '名詞接頭'],
  ['n', '名詞'],
  ['pn', '代名詞'],
  ['adv-to', '副詞（と）'],
  ['adv', '副詞'],
  ['prt', '助詞'],
  ['conj', '接續詞'],
  ['int', '感嘆詞'],
  ['num', '數詞'],
  ['ctr', '量詞'],
  ['pref', '接頭詞'],
  ['suf', '接尾詞'],
  ['exp', '慣用語'],
  ['unc', '未分類'],
]

function posLabel(code: string): string {
  if (!code) return ''
  const parts = code
    .split(/[;,]/)
    .map((c) => c.trim())
    .filter(Boolean)
  const out: string[] = []
  for (const c of parts) {
    const hit = POS_LABELS.find(([prefix]) => c.startsWith(prefix))
    const label = hit ? hit[1] : c
    if (!out.includes(label)) out.push(label)
  }
  return out.join('・')
}

/* ------------------------------------------------------------------ */
/* Units from the source workbook tiers                                */
/* ------------------------------------------------------------------ */

const units: CurriculumUnit[] = payload.units.map((u) => {
  const levelStart = Math.floor(u.from / WORDS_PER_LEVEL) + 1
  const levelEnd = Math.floor((u.from + Math.max(0, u.count - 1)) / WORDS_PER_LEVEL) + 1
  return {
    id: u.id,
    title: u.title,
    subtitle: u.subtitle,
    levelStart,
    levelEnd,
    count: u.count,
  }
})

/* ------------------------------------------------------------------ */
/* Mora segmentation for the phoneme ribbon                            */
/* ------------------------------------------------------------------ */

/** Split romaji into mora-sized chunks so the ribbon aligns with kana. */
function segmentRomaji(romaji: string, tokens: RomajiToken[]): TypingSegment[] {
  if (tokens.length === 0) return [{ label: romaji, code: romaji }]
  return tokens.map((tok, i) => {
    const start = tok.offset
    const end = i + 1 < tokens.length ? tokens[i + 1].offset : romaji.length
    return {
      label: romaji.slice(start, end),
      code: romaji.slice(start, end),
    }
  })
}

/**
 * Tokens are built against the *kana* reading (not the kanji headword) so that
 * ん + や/ゆ/よ can be disambiguated and so native kana input can be compared
 * against the reading rather than against kanji.
 */
const tokensByIndex: RomajiToken[][] = rows.map((r) => tokenizeRomaji(r.romaji, r.kana))

/* ------------------------------------------------------------------ */
/* Lexeme construction                                                 */
/* ------------------------------------------------------------------ */

/** Exact source row ranges per unit (from the workbook), not derived from levels. */
const UNIT_RANGES = payload.units.map((u) => ({
  id: u.id,
  from: u.from,
  to: u.from + Math.max(0, u.count - 1),
}))

const unitTitleById = new Map(units.map((u) => [u.id, u.title]))

function unitIdFor(index: number): string {
  for (const range of UNIT_RANGES) {
    if (index >= range.from && index <= range.to) return range.id
  }
  return UNIT_RANGES[UNIT_RANGES.length - 1]?.id ?? 'n5'
}

/** Duplicate headwords get a sense tag so homographs are distinguishable. */
const formCounts = new Map<string, number>()
for (const r of rows) formCounts.set(r.form, (formCounts.get(r.form) ?? 0) + 1)

function buildNote(row: VocabRow): LinguisticNote | undefined {
  if (!row.alt) return undefined
  return {
    kind: 'usage',
    badge: `其他寫法 · ${row.alt}`,
    body: `此詞另有寫法「${row.alt}」，讀音同為 ${row.kana}。`,
  }
}

function toLexeme(row: VocabRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const unitId = unitIdFor(index)
  const pos = posLabel(row.pos)
  const duplicated = (formCounts.get(row.form) ?? 0) > 1
  const tokens = tokensByIndex[index] ?? []

  return {
    id: `japanese-vocab:${index}`,
    index,
    level,
    positionInLevel,
    unitId,
    script: {
      text: row.form,
      lang: 'ja',
      senseTag: duplicated ? `${unitTitleById.get(unitId) ?? ''} · ${row.kana}` : undefined,
    },
    phonetics: {
      primary: row.kana,
      primaryKind: '假名',
      secondary: row.romaji,
      secondaryKind: '羅馬音',
    },
    glosses: {
      primary: row.gloss || undefined,
      // `pos.label` already renders as the card's badge — do not duplicate it here.
      secondary: undefined,
      pos: row.pos ? { raw: row.pos, label: pos || row.pos } : undefined,
    },
    example: row.example
      ? {
          text: row.example,
          reading: undefined,
          translation: row.translation || undefined,
        }
      : undefined,
    linguisticNote: buildNote(row),
    typing: {
      canonical: row.romaji,
      displayAnswer: row.romaji,
      breakdown: row.kana,
      segments: segmentRomaji(row.romaji, tokens),
    },
    searchText: [
      row.form,
      row.kana,
      row.romaji,
      row.gloss,
      row.pos,
      pos,
      row.example,
      row.translation,
      row.alt,
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)

/* ------------------------------------------------------------------ */
/* Evaluation — accept romaji (multi-system) or native kana            */
/* ------------------------------------------------------------------ */

export function japaneseVocabEvaluate(input: string, word: Lexeme): EvaluationResult {
  const tokens =
    tokensByIndex[word.index] ?? tokenizeRomaji(word.typing.canonical, word.phonetics.primary)
  // Native kana input is compared against the *reading*, never the kanji headword.
  return evaluateJapaneseInput(
    input,
    word.typing.canonical,
    tokens,
    word.phonetics.primary ?? word.script.text,
  )
}

export function japaneseVocabMatches(input: string, word: Lexeme): boolean {
  return japaneseVocabEvaluate(input, word).status === 'match'
}

/* ------------------------------------------------------------------ */
/* Keymap reference — reuse the kana chart, add long-vowel guidance    */
/* ------------------------------------------------------------------ */

const KANA_ROWS: [string, 'basic' | 'dakuten' | 'youon', [string, string][]][] = [
  ['あ行 · a', 'basic', [['a', 'あ'], ['i', 'い'], ['u', 'う'], ['e', 'え'], ['o', 'お']]],
  ['か行 · k', 'basic', [['ka', 'か'], ['ki', 'き'], ['ku', 'く'], ['ke', 'け'], ['ko', 'こ']]],
  ['さ行 · s', 'basic', [['sa', 'さ'], ['shi', 'し'], ['su', 'す'], ['se', 'せ'], ['so', 'そ']]],
  ['た行 · t', 'basic', [['ta', 'た'], ['chi', 'ち'], ['tsu', 'つ'], ['te', 'て'], ['to', 'と']]],
  ['な行 · n', 'basic', [['na', 'な'], ['ni', 'に'], ['nu', 'ぬ'], ['ne', 'ね'], ['no', 'の']]],
  ['は行 · h', 'basic', [['ha', 'は'], ['hi', 'ひ'], ['fu', 'ふ'], ['he', 'へ'], ['ho', 'ほ']]],
  ['ま行 · m', 'basic', [['ma', 'ま'], ['mi', 'み'], ['mu', 'む'], ['me', 'め'], ['mo', 'も']]],
  ['や行 · y', 'basic', [['ya', 'や'], ['yu', 'ゆ'], ['yo', 'よ']]],
  ['ら行 · r', 'basic', [['ra', 'ら'], ['ri', 'り'], ['ru', 'る'], ['re', 'れ'], ['ro', 'ろ']]],
  ['わ行 · w', 'basic', [['wa', 'わ'], ['wo', 'を'], ['n', 'ん']]],
  ['が行 · g', 'dakuten', [['ga', 'が'], ['gi', 'ぎ'], ['gu', 'ぐ'], ['ge', 'げ'], ['go', 'ご']]],
  ['ざ行 · z', 'dakuten', [['za', 'ざ'], ['ji', 'じ'], ['zu', 'ず'], ['ze', 'ぜ'], ['zo', 'ぞ']]],
  ['だ行 · d', 'dakuten', [['da', 'だ'], ['di', 'ぢ'], ['du', 'づ'], ['de', 'で'], ['do', 'ど']]],
  ['ば行 · b', 'dakuten', [['ba', 'ば'], ['bi', 'び'], ['bu', 'ぶ'], ['be', 'べ'], ['bo', 'ぼ']]],
  ['ぱ行 · p', 'dakuten', [['pa', 'ぱ'], ['pi', 'ぴ'], ['pu', 'ぷ'], ['pe', 'ぺ'], ['po', 'ぽ']]],
  ['きゃ行 · ky', 'youon', [['kya', 'きゃ'], ['kyu', 'きゅ'], ['kyo', 'きょ']]],
  ['しゃ行 · sh', 'youon', [['sha', 'しゃ'], ['shu', 'しゅ'], ['sho', 'しょ']]],
  ['ちゃ行 · ch', 'youon', [['cha', 'ちゃ'], ['chu', 'ちゅ'], ['cho', 'ちょ']]],
  ['にゃ行 · ny', 'youon', [['nya', 'にゃ'], ['nyu', 'にゅ'], ['nyo', 'にょ']]],
  ['ひゃ行 · hy', 'youon', [['hya', 'ひゃ'], ['hyu', 'ひゅ'], ['hyo', 'ひょ']]],
  ['みゃ行 · my', 'youon', [['mya', 'みゃ'], ['myu', 'みゅ'], ['myo', 'みょ']]],
  ['りゃ行 · ry', 'youon', [['rya', 'りゃ'], ['ryu', 'りゅ'], ['ryo', 'りょ']]],
  ['ぎゃ行 · gy', 'youon', [['gya', 'ぎゃ'], ['gyu', 'ぎゅ'], ['gyo', 'ぎょ']]],
  ['じゃ行 · j', 'youon', [['ja', 'じゃ'], ['ju', 'じゅ'], ['jo', 'じょ']]],
  ['びゃ行 · by', 'youon', [['bya', 'びゃ'], ['byu', 'びゅ'], ['byo', 'びょ']]],
  ['ぴゃ行 · py', 'youon', [['pya', 'ぴゃ'], ['pyu', 'ぴゅ'], ['pyo', 'ぴょ']]],
]

const SPECIAL_MORA_GROUP: KeymapGroup = {
  title: '詞彙常見音拍規則',
  subtitle: '促音、撥音、長音與外來語長音符（同時支援平邦式、訓令式與直接輸入假名）',
  keys: [
    {
      key: 'っ',
      label: '促音',
      sounds: ['重複子音', 'xtu', 'ltu'],
      note: '重疊後方子音（がっこう → gakkou），或輸入 xtu／ltu',
    },
    {
      key: 'ん',
      label: '撥音',
      sounds: ['n', 'nn', "n'"],
      note: '子音前與詞尾用 n（しんぶん → shinbun）；元音或 y 前用 nn（こんや → konnya）',
    },
    {
      key: 'ー',
      label: '長音符',
      sounds: ['重複前一元音'],
      note: '外來語長音符重複前一元音：アパート → apaato、コーヒー → koohii',
    },
    {
      key: 'は / を / へ',
      label: '助詞讀音',
      sounds: ['wa', 'wo / o', 'e'],
      note: '作助詞時 は 讀 wa、を 可輸 wo 或 o、へ 讀 e（詞彙本身仍按假名拼寫）',
    },
  ],
}

const keymapGroups: KeymapGroup[] = [
  ...KANA_ROWS.map(([title, kind, pairs]) => ({
    title,
    subtitle:
      kind === 'youon'
        ? '拗音：子音 + ya / yu / yo（亦相容 sya / tya / zya 等訓令式拼法）'
        : kind === 'dakuten'
          ? '濁音／半濁音（だ行輸入 ぢ＝di、づ＝du）'
          : undefined,
    keys: pairs.map(([romaji, kana]) => ({
      key: romaji,
      label: kana,
      sounds: [romaji],
    })),
  })),
  SPECIAL_MORA_GROUP,
]

/** Key-memory cards built from real corpus words (first 3 hits per row). */
function buildKeyCards(): KeyCard[] {
  return KANA_ROWS.map(([title, , pairs]) => {
    const rowName = title.split(' ')[0]
    const prefixes = pairs.map(([romaji]) => romaji).filter((p) => p !== 'n')

    const pick = (predicate: (r: VocabRow) => boolean, limit = 3) =>
      rows.filter(predicate).slice(0, limit).map((r) => ({ word: r.form, code: r.romaji }))

    // 1. exact row prefixes, 2. any word using the row's kana, 3. shared consonant
    let examples = pick((r) => prefixes.some((p) => r.romaji.startsWith(p)))
    if (examples.length === 0) {
      const kanaChars = pairs.map(([, kana]) => kana)
      examples = pick((r) => kanaChars.some((k) => r.kana.includes(k)))
    }
    if (examples.length === 0) {
      const consonant = prefixes[0]?.[0] ?? ''
      examples = consonant ? pick((r) => r.romaji.startsWith(consonant)) : []
    }
    if (examples.length === 0) examples = pick(() => true)

    const kanaList = pairs.map(([, kana]) => kana).join(' ')
    const romaList = pairs.map(([romaji]) => romaji).join(' ')
    return {
      key: rowName,
      title: `${rowName} · ${romaList}`,
      body: `「${rowName}」包含 ${kanaList}（${romaList}）。輸入時可直接鍵入平邦式或訓令式羅馬音，亦可切換日文輸入法輸入假名。`,
      examples,
    }
  })
}

const keyboardProfile: KeyboardProfile = { kind: 'none' }

export const japaneseVocabAdapter: LanguagePlugin = {
  id: 'japanese-vocab',
  name: '日文詞彙',
  nativeEmblem: '語',
  englishName: 'Japanese · 詞彙 N5–N1',
  tagline: '10,311 詞 · JLPT N5→N1 + 補充 · 假名／羅馬音輸入',
  color: '#a8451f',
  speechLang: 'ja-JP',
  isStub: false,
  words,
  units,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'ja',
  },
  evaluate: japaneseVocabEvaluate,
  matches: japaneseVocabMatches,
  keyboardProfile,
  keymapGroups,
  keyCards: buildKeyCards(),
}

export const japaneseVocabPlugin = japaneseVocabAdapter
