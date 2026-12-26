/**
 * Spanish Grammar language plugin — 240 CEFR A1–C2 (DELE/SIELE) grammar patterns
 * with multi-variant matching, relaxed/strict accent modes, Spanish-English
 * contrastive notes, subjunctive & perífrasis guides, and authentic examples.
 *
 * Data: src/data/spanish-grammar.json (built via scripts/build-spanish-grammar.py).
 */
import raw from '../../data/spanish-grammar.json'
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
import { normalizeSpanish } from '../spanish/adapter'

export interface SpanishGrammarRow {
  id: string
  form: string
  target: string
  alts?: string[]
  lv: string
  cat: string
  struct: string
  zh: string
  en: string
  note: string
  ex: string
  exzh: string
}

interface SpanishGrammarPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  items: SpanishGrammarRow[]
}

const payload = raw as unknown as SpanishGrammarPayload
const rows = payload.items

const formCounts = new Map<string, number>()
for (const r of rows) {
  formCounts.set(r.form, (formCounts.get(r.form) ?? 0) + 1)
}

function unitIdForIndex(idx: number): string {
  for (const u of payload.units) {
    if (idx >= u.from && idx < u.from + u.count) return u.id
  }
  return payload.units[payload.units.length - 1]?.id ?? 'a1'
}

function buildSenseTag(row: SpanishGrammarRow): string | undefined {
  if ((formCounts.get(row.form) ?? 0) <= 1) return undefined
  const firstMeaning = row.zh.split(/[；;（(]/)[0]?.trim()
  if (firstMeaning && firstMeaning.length <= 14) return firstMeaning
  return `CEFR ${row.lv} · ${row.cat}`
}

function buildLinguisticNote(row: SpanishGrammarRow): LinguisticNote {
  return {
    kind: 'contrastive',
    badge: `西英對照 · ${row.cat}`,
    title: row.en,
    body: row.note,
  }
}

const candidatesById = new Map<string, string[]>()

function normalizeSpaces(s: string): string {
  return s.trim().replace(/\s+/g, ' ')
}

function stripInvertedPunct(s: string): string {
  return normalizeSpaces(s.replace(/[¿¡]/g, ''))
}

function toLexeme(row: SpanishGrammarRow, index: number): Lexeme {
  const id = `spanish-grammar:${index}`
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1

  const rawVariants = [row.target, ...(row.alts ?? [])].map(normalizeSpaces).filter(Boolean)
  const uniqueVariants = Array.from(new Set(rawVariants))
  candidatesById.set(id, uniqueVariants)

  const displayAnswer =
    row.alts && row.alts.length > 0
      ? `${row.target}（或 ${row.alts.join(' / ')}）`
      : row.target

  return {
    id,
    index,
    level,
    positionInLevel,
    unitId: unitIdForIndex(index),
    script: {
      text: row.form,
      lang: 'es',
      senseTag: buildSenseTag(row),
    },
    phonetics: {
      primary: row.struct,
      primaryKind: '句型結構',
      secondary: `CEFR ${row.lv}`,
      secondaryKind: '級別',
    },
    glosses: {
      primary: row.zh,
      secondary: row.en,
      pos: {
        raw: row.cat,
        label: row.cat,
      },
    },
    example: {
      text: row.ex,
      translation: row.exzh,
    },
    linguisticNote: buildLinguisticNote(row),
    typing: {
      canonical: row.target,
      displayAnswer,
      strictAnswer: row.target,
      breakdown: row.struct,
    },
    searchText: [
      row.form,
      row.target,
      normalizeSpanish(row.target),
      ...(row.alts ?? []),
      `cefr ${row.lv}`,
      row.cat,
      row.struct,
      row.zh,
      row.en,
      row.note,
      row.ex,
      row.exzh,
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)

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

/* -------------------------------------------------------------------------- */
/* Multi-variant evaluation (relaxed vs strict Spanish accents & ñ)           */
/* -------------------------------------------------------------------------- */

function nextCharHint(ch: string | undefined): KeyStrokeHint[] | undefined {
  return ch ? [{ key: ch, label: ch }] : undefined
}

function prefixLen(a: string[], b: string[]): number {
  let m = 0
  const lim = Math.min(a.length, b.length)
  while (m < lim && a[m] === b[m]) m++
  return m
}

export function spanishGrammarEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const mode = options?.accentMode ?? 'relaxed'
  const cleaned = normalizeSpaces(input)
  const variants = candidatesById.get(word.id) ?? [word.typing.canonical]

  if (cleaned.length === 0) {
    const first = [...variants[0]][0]
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: [...variants[0]].length,
      expectedKeys: nextCharHint(first),
    }
  }

  const inLower = cleaned.toLowerCase()
  const inNoPunct = stripInvertedPunct(inLower)
  const inNorm = normalizeSpanish(inNoPunct)

  // 1. Exact accent & ñ match
  for (const v of variants) {
    const vl = v.toLowerCase()
    if (inLower === vl || inNoPunct === stripInvertedPunct(vl)) {
      return {
        status: 'match',
        matchedLength: [...v].length,
        targetLength: [...v].length,
        expectedKeys: [],
      }
    }
  }

  // 2. Relaxed accent-insensitive match with orthographic notice
  if (mode !== 'strict') {
    for (const v of variants) {
      if (inNorm === normalizeSpanish(stripInvertedPunct(v))) {
        return {
          status: 'match',
          matchedLength: [...v].length,
          targetLength: [...v].length,
          expectedKeys: [],
          softNotice: `正確正字法：${v}`,
        }
      }
    }
  }

  // 3. Best prefix / mismatch across variants
  let bestMatched = -1
  let bestIsPrefix = false
  let bestTargetLen = [...variants[0]].length
  let bestNext: string | undefined

  const tryPair = (inStr: string, targetStr: string, displayStr: string) => {
    const inArr = [...inStr]
    const tgtArr = [...targetStr]
    const dispArr = [...displayStr]
    const m = prefixLen(inArr, tgtArr)
    const isPrefix = m === inArr.length && inArr.length < tgtArr.length
    if ((isPrefix && !bestIsPrefix) || (isPrefix === bestIsPrefix && m > bestMatched)) {
      bestMatched = m
      bestIsPrefix = isPrefix
      bestTargetLen = tgtArr.length
      bestNext = dispArr[m] ?? tgtArr[m]
    }
  }

  for (const v of variants) {
    const vl = v.toLowerCase()
    tryPair(inLower, vl, v)
    tryPair(inNoPunct, stripInvertedPunct(vl), stripInvertedPunct(v))
    if (mode !== 'strict') {
      tryPair(inNorm, normalizeSpanish(stripInvertedPunct(v)), stripInvertedPunct(v))
    }
  }

  return {
    status: bestIsPrefix ? 'prefix' : 'mismatch',
    matchedLength: Math.max(0, bestMatched),
    targetLength: bestTargetLen,
    expectedKeys: nextCharHint(bestNext),
  }
}

export function spanishGrammarMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return spanishGrammarEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Grammar reference keyboard profile, keymap groups & flashcards             */
/* -------------------------------------------------------------------------- */

const accentGuide: AccentGuideEntry[] = [
  { plain: 'a', accented: ['á'], note: 'a → á，例如 ojalá（但願）、más（更）、quizás（也許）' },
  { plain: 'e', accented: ['é'], note: 'e → é，例如 qué（什麼）、por qué（為何）、recién（剛剛）' },
  { plain: 'i', accented: ['í'], note: 'i → í，例如 así que（所以）、todavía（仍然）' },
  { plain: 'o', accented: ['ó'], note: 'o → ó，例如 cómo（如何）、dónde（哪裡）' },
  { plain: 'u', accented: ['ú', 'ü'], note: 'u → ú / ü，例如 aún（仍然）、según（根據）' },
  { plain: 'n', accented: ['ñ'], note: 'n → ñ，例如 añadir（補充）、compañero（夥伴）' },
]

const keyboardProfile: KeyboardProfile = {
  kind: 'accent-bar',
  accentKeys: ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'],
  legend: '點擊上方重音與倒問號鍵可直接插入 · 寬鬆模式免重音並提示正字法',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '西語核心對立軸 · Contraste Esencial',
    subtitle: '掌握西語最關鍵的四組語義與語氣二元對立',
    keys: [
      { key: 'ser/estar', label: '本質 vs. 狀態位置', sounds: ['es listo / está listo'], note: 'ser 表身分與恆常屬性；estar 表位置、狀態與進行式' },
      { key: 'por/para', label: '原因路徑 vs. 目的終點', sounds: ['por ti / para ti'], note: 'por 指向起因、交換、經過；para 指向目標、對象、期限' },
      { key: 'Ind/Subj', label: '客觀事實 vs. 主觀意願假設', sounds: ['creo que es / no creo que sea'], note: '陳述式表確定事實；虛擬式表願望、懷疑、評價與未然時間' },
      { key: 'Indef/Imp', label: '完結事件 vs. 背景習慣', sounds: ['llegué / llovía'], note: '簡單過去式切出事件點；過去未完成式鋪陳背景與重複習慣' },
    ],
  },
  {
    title: '重音符號與倒置標點 · Acentos y Puntuación',
    subtitle: '疑問詞一律帶重音（qué / cómo / dónde），與關係詞（que / como / donde）明確區分',
    keys: accentGuide.map((g) => ({
      key: g.plain,
      label: g.accented.join(' / '),
      sounds: g.accented,
      note: g.note,
    })),
  },
]

const keyCards: KeyCard[] = [
  {
    key: 'ser / estar',
    title: 'ser（本質屬性）vs. estar（當下狀態與位置）',
    body: '問「它是什麼？」用 ser（職業、國籍、材質、時間、事件舉辦地）；問「它現在怎麼樣／在哪裡？」用 estar（地理位置、情緒、結果狀態、進行式）。',
    examples: [
      { word: 'Es aburrido', code: '這人／事很無聊（本質）' },
      { word: 'Está aburrido', code: '他現在感到無聊（狀態）' },
    ],
  },
  {
    key: 'por / para',
    title: 'por（推力／起因）vs. para（拉力／目標）',
    body: 'por 看向背後的原因、交換代價、穿過的路徑與時間段；para 看向前方的目的、收件人、截止期限與標準觀點。',
    examples: [
      { word: 'Gracias por venir', code: '因你前來而感謝' },
      { word: 'Estudio para aprender', code: '為了學習而讀書' },
    ],
  },
  {
    key: 'Subj.',
    title: '虛擬式觸發口訣（WEIRDO）',
    body: 'Wishes（願望）、Emotions（情緒）、Impersonal（非人稱評價）、Recommendations（建議）、Doubt（懷疑否定）、Ojalá（但願）皆觸發虛擬式。',
    examples: [
      { word: 'Espero que vengas', code: '願望 + 現虛' },
      { word: 'No creo que sea verdad', code: '否定 + 現虛' },
    ],
  },
  {
    key: 'Pasado',
    title: '簡單過去式（Indefinido）vs. 未完成式（Imperfecto）',
    body: '說故事時，Imperfecto 畫出舞台背景與進行中的畫面，Indefinido 則是突然切進來的單次推進事件。',
    examples: [
      { word: 'Llovía cuando salí', code: '背景（未完）＋事件（簡過）' },
      { word: 'Antes vivía en Lima', code: '過去習慣' },
    ],
  },
  {
    key: 'se',
    title: 'se 的多元句法角色',
    body: '除了反身與互相動詞外，se 還能替代 le（se lo di）、表無人稱（se habla español）、自發被動（se venden libros）與無意事故（se me olvidó）。',
    examples: [
      { word: 'Se me olvidó la llave', code: '意外事故結構' },
      { word: 'Se habla español aquí', code: '無人稱／被動' },
    ],
  },
  {
    key: 'Perífrasis',
    title: '動詞短語（Perífrasis Verbales）體貌系統',
    body: '西班牙語透過「助動詞＋介詞＋原形／副動詞／分詞」精準刻畫動作階段：剛完成（acabar de）、持續（llevar + gerundio）、停止（dejar de）、重複（volver a）。',
    examples: [
      { word: 'Acabo de llegar', code: '剛剛抵達' },
      { word: 'Llevo dos años aquí', code: '持續至今兩年' },
    ],
  },
]

export const spanishGrammarAdapter: LanguagePlugin = {
  id: 'spanish-grammar',
  name: '西班牙文文法',
  nativeEmblem: '¿',
  englishName: 'Spanish · 文法 CEFR A1–C2',
  tagline: '240 條文法 · CEFR A1→C2 · 虛擬式與西英對照',
  color: '#9c4a1a',
  speechLang: 'es-ES',
  isStub: false,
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
        { value: 'relaxed', label: '寬鬆（免重音）', description: '免重音輸入並提示正確拼法' },
        { value: 'strict', label: '嚴格（須含重音／ñ）', description: '須輸入精確重音符號與 ñ' },
      ],
    },
  ],
  defaultOptions: {
    accentMode: 'relaxed',
  },
  evaluate: spanishGrammarEvaluate,
  matches: spanishGrammarMatches,
  keyboardProfile,
  keymapGroups,
  keyCards,
  accentGuide,
}

export const spanishGrammarPlugin = spanishGrammarAdapter
