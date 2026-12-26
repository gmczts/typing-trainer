/**
 * German Grammar language plugin — 240 CEFR A1–C2 grammar patterns with
 * multi-variant matching, relaxed/strict umlaut & ß modes, German-English
 * contrastive notes, case/word-order cheat tables, and authentic examples.
 *
 * Data: src/data/german-grammar.json (built via scripts/build-german-grammar.py).
 */
import raw from '../../data/german-grammar.json'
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
import { expandGermanDigraphs, normalizeGermanPlain } from '../german/adapter'

export interface GermanGrammarRow {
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

interface GermanGrammarPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  items: GermanGrammarRow[]
}

const payload = raw as unknown as GermanGrammarPayload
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

function buildSenseTag(row: GermanGrammarRow): string | undefined {
  if ((formCounts.get(row.form) ?? 0) <= 1) return undefined
  const firstMeaning = row.zh.split(/[；;（(]/)[0]?.trim()
  if (firstMeaning && firstMeaning.length <= 14) return firstMeaning
  return `CEFR ${row.lv} · ${row.cat}`
}

function buildLinguisticNote(row: GermanGrammarRow): LinguisticNote {
  return {
    kind: 'contrastive',
    badge: `德英對照 · ${row.cat}`,
    title: row.en,
    body: row.note,
  }
}

const candidatesById = new Map<string, string[]>()

function normalizeSpaces(s: string): string {
  return s.trim().replace(/\s+/g, ' ')
}

function toLexeme(row: GermanGrammarRow, index: number): Lexeme {
  const id = `german-grammar:${index}`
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
      lang: 'de',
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
      normalizeGermanPlain(row.target),
      expandGermanDigraphs(row.target),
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
/* Multi-variant evaluation (relaxed digraph/plain vs strict umlaut/ß)        */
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

export function germanGrammarEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const mode = options?.umlautMode ?? 'relaxed'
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
  const inDigraph = expandGermanDigraphs(cleaned)
  const inPlain = normalizeGermanPlain(cleaned)

  // 1. Exact umlaut/ß match (case-insensitive for grammar markers)
  for (const v of variants) {
    if (inLower === v.toLowerCase()) {
      return {
        status: 'match',
        matchedLength: [...v].length,
        targetLength: [...v].length,
        expectedKeys: [],
      }
    }
  }

  // 2. Relaxed match (ae/oe/ue/ss or plain a/o/u/ss)
  if (mode !== 'strict') {
    for (const v of variants) {
      if (inDigraph === expandGermanDigraphs(v) || inPlain === normalizeGermanPlain(v)) {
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
    tryPair(inLower, v.toLowerCase(), v)
    if (mode !== 'strict') {
      tryPair(inDigraph, expandGermanDigraphs(v), expandGermanDigraphs(v))
      tryPair(inPlain, normalizeGermanPlain(v), v)
    }
  }

  return {
    status: bestIsPrefix ? 'prefix' : 'mismatch',
    matchedLength: Math.max(0, bestMatched),
    targetLength: bestTargetLen,
    expectedKeys: nextCharHint(bestNext),
  }
}

export function germanGrammarMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return germanGrammarEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* Grammar reference keyboard profile, keymap groups & flashcards             */
/* -------------------------------------------------------------------------- */

const accentGuide: AccentGuideEntry[] = [
  { plain: 'a', accented: ['ä', 'Ä'], note: 'a → ä（替代 ae），如 wäre（Konj. II）、während（在……期間）' },
  { plain: 'o', accented: ['ö', 'Ö'], note: 'o → ö（替代 oe），如 könnte（可能）、möchten（想要）' },
  { plain: 'u', accented: ['ü', 'Ü'], note: 'u → ü（替代 ue），如 würde（將會）、müsste（應該）' },
  { plain: 's', accented: ['ß'], note: 'ss → ß，如 außer（除了）、heißt（意指）' },
]

const keyboardProfile: KeyboardProfile = {
  kind: 'accent-bar',
  accentKeys: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'],
  legend: '點擊上方變音與 ß 鍵可直接插入 · 寬鬆模式支援 ae / oe / ue / ss 替代拼法',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '德語四大格位定冠詞 · Vier Kasus',
    subtitle: '掌握 Nominativ（主格）、Akkusativ（賓格）、Dativ（與格）與 Genitiv（屬格）變化',
    keys: [
      { key: 'Nom', label: '主格（誰／什麼）', sounds: ['der / die / das / die'], note: '主語與 sein/werden 表語' },
      { key: 'Akk', label: '第四格（直接受詞）', sounds: ['den / die / das / die'], note: '僅陽性 der→den；für/durch/ohne/um/gegen' },
      { key: 'Dat', label: '第三格（間接受詞）', sounds: ['dem / der / dem / den+n'], note: 'mit/nach/aus/zu/von/bei/seit；靜態位置' },
      { key: 'Gen', label: '第二格（所有與書面）', sounds: ['des+s / der / des+s / der'], note: 'wegen/trotz/während/statt/aufgrund' },
    ],
  },
  {
    title: '德語語序三大鐵律 · Wortstellung',
    subtitle: '變位動詞的位置決定句子類型：第 2 位（主句）、第 1 位（是非／條件）、句尾（從句）',
    keys: [
      { key: 'V2', label: '主句動詞第 2 位', sounds: ['Heute gehe ich...'], note: '任何成分佔第 1 位時主語倒裝至第 3 位' },
      { key: 'VE', label: '從句動詞居句尾', sounds: ['weil / dass / obwohl / wenn'], note: '從屬連接詞將變位動詞推到從句最末端' },
      { key: 'Klammer', label: '動詞括號結構', sounds: ['Ich habe ... gemacht'], note: '助動詞／情態動詞第 2 位，分詞／原形置尾' },
      { key: 'TeKaMoLo', label: '狀語黃金順序', sounds: ['時間→原因→方式→地點'], note: 'Ich fahre morgen wegen der Arbeit schnell nach Berlin.' },
    ],
  },
]

const keyCards: KeyCard[] = [
  {
    key: 'V2 / VE',
    title: 'weil（動詞末位）vs. denn（不變語序）',
    body: '兩者都表「因為」，但 denn 屬 ADUSO 並列連接詞（第 0 位），不影響語序；weil 屬從屬連接詞，必將變位動詞推至句尾。',
    examples: [
      { word: 'weil ich müde bin', code: '動詞置尾' },
      { word: 'denn ich bin müde', code: '動詞第2位' },
    ],
  },
  {
    key: 'Akk/Dat',
    title: '雙向介系詞（Wechselpräpositionen）',
    body: 'an / auf / hinter / in / neben / über / unter / vor / zwischen：表「動態移動方向（Wohin?）」配第四格 Akk，表「靜態位置（Wo?）」配第三格 Dat。',
    examples: [
      { word: 'in die Schule gehen', code: '動態 + Akk' },
      { word: 'in der Schule sein', code: '靜態 + Dat' },
    ],
  },
  {
    key: 'Passiv',
    title: '過程被動（werden）vs. 狀態被動（sein）',
    body: 'Vorgangspassiv（werden + Partizip II）強調動作正在進行；Zustandspassiv（sein + Partizip II）強調動作完成後留下的結果狀態。',
    examples: [
      { word: 'Die Tür wird geöffnet.', code: '正在被打開' },
      { word: 'Die Tür ist geöffnet.', code: '呈打開狀態' },
    ],
  },
  {
    key: 'Konj. II',
    title: '第二虛擬式（禮貌請求與非現實假設）',
    body: '日常高頻直接記核心不規則形 wäre / hätte / könnte / müsste / sollte；一般動詞以 würde + Infinitiv 構成，過去假設用 hätte/wäre + P.II。',
    examples: [
      { word: 'Wenn ich Zeit hätte...', code: '現在非現實' },
      { word: 'Ich würde gern helfen.', code: '禮貌表達' },
    ],
  },
  {
    key: 'Konj. I',
    title: '第一虛擬式（新聞與學術間接引語）',
    body: 'C1–C2 新聞報導轉述他人言論必備（er sei / er habe / er komme）；當第一虛擬式與陳述式同形時，自動改用第二虛擬式替代。',
    examples: [
      { word: 'Er sagt, er sei bereit.', code: '客觀轉述' },
      { word: 'Sie erklärte, sie habe Zeit.', code: '新聞報導體' },
    ],
  },
  {
    key: 'FVG',
    title: '功能動詞結構（Funktionsverbgefüge）',
    body: 'B2–C2 書面與公文核心：由名詞承載核心語義、功能動詞承擔時態與語態（如 eine Entscheidung treffen、zur Verfügung stehen）。',
    examples: [
      { word: 'eine Entscheidung treffen', code: '＝ entscheiden' },
      { word: 'in Frage kommen', code: '納入考慮' },
    ],
  },
]

export const germanGrammarAdapter: LanguagePlugin = {
  id: 'german-grammar',
  name: '德語文法',
  nativeEmblem: '§',
  englishName: 'German · 文法 CEFR A1–C2',
  tagline: '240 條文法 · CEFR A1→C2 · 格位語序與德英對照',
  color: '#1f4e5f',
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
        { value: 'relaxed', label: '寬鬆（支援 ae/oe/ue/ss）', description: '支援替代拼法並提示正確變音與 ß' },
        { value: 'strict', label: '嚴格（須含變音／ß）', description: '須輸入精確 ä / ö / ü / ß 符號' },
      ],
    },
  ],
  defaultOptions: {
    umlautMode: 'relaxed',
  },
  evaluate: germanGrammarEvaluate,
  matches: germanGrammarMatches,
  keyboardProfile,
  keymapGroups,
  keyCards,
  accentGuide,
}

export const germanGrammarPlugin = germanGrammarAdapter
