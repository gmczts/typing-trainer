/**
 * Japanese plugin — JLPT N5–N1 grammar forms with multi-system romaji & kana input.
 *
 * Data: src/data/japanese-words.json (544 items, verbatim copy).
 * Row fields: form, formClean, romaji, lv (N5–N1), cat, conn, mean,
 * ko, koNote, ex, exzh, note.
 */
import raw from '../../data/japanese-words.json'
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
} from '../../core/types'
import { evaluateJapaneseInput, tokenizeRomaji, type RomajiToken } from './romaji'

export interface JapaneseRow {
  form: string
  formClean: string
  romaji: string
  lv: string
  cat: string
  conn: string | null
  mean: string | null
  ko: string | null
  koNote: string | null
  ex: string | null
  exzh: string | null
  note: string | null
}

const data = raw as unknown as { items: JapaneseRow[] }
const rows = data.items

/* ------------------------------------------------------------------ */
/* Semantic JLPT units computed dynamically from row.lv (N5 → N1)      */
/* ------------------------------------------------------------------ */

const JLPT_META: Record<string, { title: string; subtitle: string }> = {
  N5: { title: 'JLPT N5', subtitle: '入門基礎助詞、時態與核心句型' },
  N4: { title: 'JLPT N4', subtitle: '初級接續、敬語與條件表達' },
  N3: { title: 'JLPT N3', subtitle: '中級日常語氣、推量與複合文法' },
  N2: { title: 'JLPT N2', subtitle: '中高級書面語、論理與正式文體' },
  N1: { title: 'JLPT N1', subtitle: '高級慣用句型與古語殘留表達' },
}

function buildUnits(): CurriculumUnit[] {
  const order = ['N5', 'N4', 'N3', 'N2', 'N1']
  const bounds = new Map<string, { firstIdx: number; lastIdx: number; count: number }>()

  rows.forEach((row, idx) => {
    const entry = bounds.get(row.lv)
    if (!entry) {
      bounds.set(row.lv, { firstIdx: idx, lastIdx: idx, count: 1 })
    } else {
      entry.lastIdx = idx
      entry.count += 1
    }
  })

  const units: CurriculumUnit[] = []
  for (const lv of order) {
    const b = bounds.get(lv)
    if (!b) continue
    const meta = JLPT_META[lv] ?? { title: `JLPT ${lv}`, subtitle: undefined }
    units.push({
      id: lv.toLowerCase(),
      title: meta.title,
      subtitle: meta.subtitle,
      levelStart: Math.floor(b.firstIdx / WORDS_PER_LEVEL) + 1,
      levelEnd: Math.floor(b.lastIdx / WORDS_PER_LEVEL) + 1,
      count: b.count,
    })
  }
  return units
}

const UNITS = buildUnits()

/* ------------------------------------------------------------------ */
/* Sense tag extraction & disambiguation for duplicate formClean       */
/* ------------------------------------------------------------------ */

const SENSE_TAG_TRAD: Record<string, string> = {
  '并列・共同': '並列・共同',
  格助词: '格助詞',
  起点: '起點',
  终点: '終點',
  疑问: '疑問',
  对比: '對比',
  数量: '數量',
  连接: '連接',
  状态: '狀態',
  条件: '條件',
  接续助词: '接續助詞',
  语气: '語氣',
  刚刚: '剛剛',
  样态: '樣態',
  传闻: '傳聞',
  形式名词: '形式名詞',
  持续: '持續',
  轻视: '輕視',
}

const formCleanCounts = new Map<string, number>()
for (const r of rows) {
  formCleanCounts.set(r.formClean, (formCleanCounts.get(r.formClean) ?? 0) + 1)
}

function extractSenseTag(row: JapaneseRow): string | undefined {
  const m = row.form.match(/[（(]([^）)]+)[）)]/)
  if (m) {
    const rawTag = m[1].trim()
    return SENSE_TAG_TRAD[rawTag] ?? rawTag
  }
  // For duplicate formClean entries without parenthetical tags, disambiguate via category / level
  if ((formCleanCounts.get(row.formClean) ?? 0) > 1) {
    return `${row.lv} · ${row.cat}`
  }
  return undefined
}

function buildLinguisticNote(row: JapaneseRow): LinguisticNote | undefined {
  if (row.koNote && row.note) {
    return {
      kind: 'contrastive',
      badge: row.ko ? `日韓對比 · ${row.ko}` : '日韓對比',
      title: '韓語對照與用法要點',
      body: `${row.koNote}｜用法備註：${row.note}`,
    }
  }
  if (row.koNote) {
    return {
      kind: 'contrastive',
      badge: row.ko ? `日韓對比 · ${row.ko}` : '日韓對比',
      body: row.koNote,
    }
  }
  if (row.note) {
    return {
      kind: 'usage',
      badge: row.ko ? `用法備註 · 韓 ${row.ko}` : '用法備註',
      body: row.note,
    }
  }
  if (row.ko) {
    return {
      kind: 'contrastive',
      badge: `韓語對應 · ${row.ko}`,
      body: `韓語對應表達：${row.ko}`,
    }
  }
  return undefined
}

/* ------------------------------------------------------------------ */
/* Lexeme construction & precomputed romaji token table                */
/* ------------------------------------------------------------------ */

const tokensByIndex: RomajiToken[][] = rows.map((r) => tokenizeRomaji(r.romaji, r.formClean))

function toLexeme(row: JapaneseRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const senseTag = extractSenseTag(row)

  return {
    id: `japanese:${index}`,
    index,
    level,
    positionInLevel,
    unitId: row.lv.toLowerCase(),
    script: {
      text: row.formClean,
      lang: 'ja',
      senseTag,
    },
    phonetics: {
      primary: row.romaji,
      primaryKind: '羅馬音',
      secondary: `${row.lv} · ${row.cat}`,
      secondaryKind: '級別',
    },
    glosses: {
      primary: row.mean ?? undefined,
      secondary: row.conn ?? undefined,
      pos: { raw: row.cat, label: row.cat },
    },
    example: row.ex
      ? {
          text: row.ex,
          translation: row.exzh ?? undefined,
        }
      : undefined,
    linguisticNote: buildLinguisticNote(row),
    typing: {
      canonical: row.romaji,
      displayAnswer: row.romaji,
    },
    searchText: [
      row.form,
      row.formClean,
      senseTag ?? '',
      row.romaji,
      row.lv,
      row.cat,
      row.mean ?? '',
      row.conn ?? '',
      row.ex ?? '',
      row.exzh ?? '',
      row.ko ?? '',
      row.koNote ?? '',
      row.note ?? '',
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)

/* ------------------------------------------------------------------ */
/* Live evaluation & matching                                          */
/* ------------------------------------------------------------------ */

export function japaneseEvaluate(input: string, word: Lexeme): EvaluationResult {
  const tokens =
    tokensByIndex[word.index] ?? tokenizeRomaji(word.typing.canonical, word.script.text)
  return evaluateJapaneseInput(input, word.typing.canonical, tokens, word.script.text)
}

export function japaneseMatches(input: string, word: Lexeme): boolean {
  return japaneseEvaluate(input, word).status === 'match'
}

/* ------------------------------------------------------------------ */
/* 五十音圖 + 特殊音拍規則                                             */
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
  title: '特殊音拍規則',
  subtitle: '促音、撥音、長音與三大助詞讀音（同時支援平邦式、訓令式與直接輸入假名）',
  keys: [
    {
      key: 'っ',
      label: '促音',
      sounds: ['重複子音', 'xtu', 'ltu'],
      note: '重疊後方子音（如 datta），或輸入 xtu／ltu',
    },
    {
      key: 'ん',
      label: '撥音',
      sounds: ['n', 'nn', "n'"],
      note: '子音前與詞尾可用 n 或 nn，元音／y 前建議用 nn',
    },
    {
      key: 'ー / 母音',
      label: '長音',
      sounds: ['ou', 'ei', 'aa', 'ii', 'uu'],
      note: '按假名拼寫輸入（如 そうだ → souda、ている → teiru）',
    },
    {
      key: 'は / を / へ',
      label: '助詞讀音',
      sounds: ['wa', 'wo / o', 'e'],
      note: '作助詞時 は 讀 wa、を 可輸 wo 或 o、へ 讀 e',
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

/* Key-memory cards: one per kana row, with real example forms from the data. */
function buildKeyCards(): KeyCard[] {
  return KANA_ROWS.map(([title, , pairs]) => {
    const rowName = title.split(' ')[0]
    // Exclude ん (n) from prefix matching so わ行 does not pull in な行 words like ない.
    const prefixes = pairs.map(([romaji]) => romaji).filter((p) => p !== 'n')
    const examples = rows
      .filter((r) => prefixes.some((p) => r.romaji.startsWith(p)))
      .slice(0, 3)
      .map((r) => ({ word: r.formClean, code: r.romaji }))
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

const keyboardProfile: KeyboardProfile = {
  kind: 'none',
}

export const japaneseAdapter: LanguagePlugin = {
  id: 'japanese',
  name: '日文',
  nativeEmblem: 'あ',
  englishName: 'Japanese · 文法 N5–N1',
  tagline: '544 條文法 · N5→N1 · 羅馬音與假名輸入',
  color: '#6741b8',
  speechLang: 'ja-JP',
  isStub: false,
  words,
  units: UNITS,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'ja',
  },
  evaluate: japaneseEvaluate,
  matches: japaneseMatches,
  keyboardProfile,
  keymapGroups,
  keyCards: buildKeyCards(),
}

export const japanesePlugin = japaneseAdapter
