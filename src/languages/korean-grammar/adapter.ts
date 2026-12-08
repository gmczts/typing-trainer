/**
 * Korean Grammar language plugin — 551 TOPIK 1–6 grammar patterns with
 * KS X 5002 두벌식 (2-bulsik) Hangul typing, multi-variant matching,
 * Korean-Japanese contrastive notes, synonym cross-references, and examples.
 *
 * Data: src/data/korean-grammar.json (built via scripts/build-korean-grammar.py).
 */
import raw from '../../data/korean-grammar.json'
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
  type LinguisticNote,
  type TypingSegment,
} from '../../core/types'

export interface KoreanGrammarRow {
  id: string
  form: string
  target: string
  alts?: string[]
  lv: string
  cat: string
  zh: string
  kr?: string
  jp?: string
  syn?: string[]
  desc?: string[]
  ex?: string
  exzh?: string
  exjp?: string
}

interface KoreanGrammarPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  items: KoreanGrammarRow[]
}

const payload = raw as unknown as KoreanGrammarPayload
const rows = payload.items

/* -------------------------------------------------------------------------- */
/* Disambiguation senseTag for duplicate forms & linguistic note assembly     */
/* -------------------------------------------------------------------------- */

const formCounts = new Map<string, number>()
for (const r of rows) {
  formCounts.set(r.form, (formCounts.get(r.form) ?? 0) + 1)
}

function unitIdForIndex(idx: number): string {
  for (const u of payload.units) {
    if (idx >= u.from && idx < u.from + u.count) return u.id
  }
  return payload.units[payload.units.length - 1]?.id ?? 'topik-1-2'
}

function buildSenseTag(row: KoreanGrammarRow): string | undefined {
  if ((formCounts.get(row.form) ?? 0) <= 1) return undefined
  const firstMeaning = row.zh.split(/[；;]/)[0]?.trim()
  if (firstMeaning && firstMeaning.length <= 14) return firstMeaning
  return row.lv === '補充' ? row.cat : `TOPIK ${row.lv} · ${row.cat}`
}

function buildLinguisticNote(row: KoreanGrammarRow): LinguisticNote | undefined {
  const sections: string[] = []
  if (row.syn && row.syn.length > 0) {
    sections.push(`近義文法：${row.syn.join('、')}`)
  }
  if (row.desc && row.desc.length > 0) {
    sections.push(row.desc.join(' ／ '))
  }
  if (sections.length === 0 && !row.jp) return undefined

  const badge = row.jp ? `韓日對照 · ${row.jp}` : row.syn?.length ? '近義與接續' : '接續說明'
  const body =
    sections.length > 0
      ? sections.join('｜')
      : `對應日語表達：「${row.jp}」`

  return {
    kind: row.jp ? 'contrastive' : 'usage',
    badge,
    title: row.syn?.length ? '近義文法與接續規則' : '接續與用法要點',
    body,
  }
}

/* -------------------------------------------------------------------------- */
/* Keystroke breakdown & accepted candidate map                               */
/* -------------------------------------------------------------------------- */

function formatKeyLabel(ks: HangulKeystroke): string {
  const upper = ks.key.toUpperCase()
  return ks.shift ? `⇧${upper}` : upper
}

function buildSegmentsAndBreakdown(target: string): {
  segments: TypingSegment[]
  breakdown: string
} {
  const segments: TypingSegment[] = []
  const breakdownParts: string[] = []

  for (const ch of target) {
    if (ch === ' ') continue
    const keystrokes = decomposeToKeystrokes(ch)
    if (keystrokes.length === 0) continue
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

/** Precomputed accepted Hangul variants (with and without spaces) per Lexeme ID. */
const candidatesById = new Map<string, string[]>()

function toLexeme(row: KoreanGrammarRow, index: number): Lexeme {
  const id = `korean-grammar:${index}`
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const { segments, breakdown } = buildSegmentsAndBreakdown(row.target)
  const lvLabel = row.lv === '補充' ? '補充' : `TOPIK ${row.lv}`

  const rawVariants = [row.target, ...(row.alts ?? [])]
  const uniqueVariants = Array.from(new Set(rawVariants.filter(Boolean)))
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
      lang: 'ko',
      senseTag: buildSenseTag(row),
    },
    phonetics: {
      ...(row.kr ? { primary: row.kr, primaryKind: '實際發音' } : {}),
      secondary: `${lvLabel} · ${row.cat}`,
      secondaryKind: '分級',
    },
    glosses: {
      primary: row.zh,
      ...(row.jp ? { secondary: `日譯：${row.jp}` } : {}),
      pos: {
        raw: row.cat,
        label: row.cat,
      },
    },
    ...(row.ex
      ? {
          example: {
            text: row.ex,
            translation: row.exzh ?? (row.exjp ? `（日）${row.exjp}` : undefined),
          },
        }
      : {}),
    linguisticNote: buildLinguisticNote(row),
    typing: {
      canonical: row.target,
      displayAnswer,
      breakdown,
      segments,
    },
    searchText: [
      row.form,
      row.target,
      ...(row.alts ?? []),
      row.kr ?? '',
      row.zh,
      row.jp ?? '',
      row.cat,
      lvLabel,
      ...(row.syn ?? []),
      row.ex ?? '',
      row.exzh ?? '',
    ]
      .filter(Boolean)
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
/* Multi-variant & space-tolerant 2-bulsik evaluation                         */
/* -------------------------------------------------------------------------- */

function toHint(ks: HangulKeystroke | undefined): KeyStrokeHint[] | undefined {
  if (!ks) return undefined
  return [{ key: ks.key, shift: ks.shift, label: ks.jamo }]
}

function stripSpaces(s: string): string {
  return s.replace(/\s+/g, '')
}

function evaluateSingleTarget(trimmed: string, target: string): EvaluationResult {
  const compactInput = stripSpaces(trimmed)
  const compactTarget = stripSpaces(target)
  const targetKeys = decomposeToKeystrokes(compactTarget)

  if (compactInput === compactTarget) {
    return {
      status: 'match',
      matchedLength: targetKeys.length,
      targetLength: targetKeys.length,
      expectedKeys: [],
    }
  }

  if (compactInput.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: targetKeys.length,
      expectedKeys: toHint(targetKeys[0]),
    }
  }

  const inputKeys = decomposeToKeystrokes(compactInput)
  let matched = 0
  const minLen = Math.min(inputKeys.length, targetKeys.length)
  while (matched < minLen && inputKeys[matched]?.jamo === targetKeys[matched]?.jamo) {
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

export function koreanGrammarEvaluate(
  input: string,
  word: Lexeme,
  _options?: Record<string, string>,
): EvaluationResult {
  const trimmed = input.trim()
  const candidates = candidatesById.get(word.id) ?? [word.typing.canonical]

  let best: EvaluationResult | null = null
  for (const cand of candidates) {
    const res = evaluateSingleTarget(trimmed, cand)
    if (res.status === 'match') return res
    if (!best) {
      best = res
      continue
    }
    // Prefer a clean prefix over mismatch; otherwise pick the longest matched prefix
    if (res.status === 'prefix' && best.status !== 'prefix') {
      best = res
    } else if (res.status === best.status && res.matchedLength > best.matchedLength) {
      best = res
    }
  }

  return best ?? evaluateSingleTarget(trimmed, word.typing.canonical)
}

export function koreanGrammarMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return koreanGrammarEvaluate(input, word, options).status === 'match'
}

/* -------------------------------------------------------------------------- */
/* KS X 5002 두벌식 (2-bulsik) keyboard profile & grammar key cards            */
/* -------------------------------------------------------------------------- */

const CONSONANTS: [string, string, string?][] = [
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
  legend: '輸入文法核心韓文部分即可（免打連字號與括號；空白鍵可省略，如 을 수 있다 / 을수있다 皆可）',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: 'TOPIK 韓文文法高頻語尾結構',
    subtitle: '掌握兩大語尾家族即可舉一反三：連結語尾（句中銜接）與終結語尾（句尾語氣）',
    keys: [
      { key: 'L', label: '連結語尾（305 條）', sounds: ['－아/어서', '－(으)면', '－(ㄴ/는) 김에'], note: '銜接前後子句表原因、條件、順序或轉折' },
      { key: 'E', label: '終結語尾（246 條）', sounds: ['－아/어요', '－ㄹ/을 거예요', '－(ㄴ/는) 법이다'], note: '收束句子並表達敬語、推測、意志或感嘆' },
      { key: 'S', label: '陰陽母音交替', sounds: ['아 / 어', '았 / 었'], note: '打字判定同時接受陽性與陰性變體（如 아서 / 어서）' },
      { key: 'B', label: '收音有無交替', sounds: ['(으)', '(ㄴ/는)', '(ㄹ/을)'], note: '括號內接續條件可省略，直接打核心文法字詞即可過關' },
    ],
  },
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
    subtitle: 'Shift + O / P 輸入 ㅒ / ㅖ · 複合元音兩鍵連打',
    keys: VOWELS.map(([key, jamo, shift]) => ({
      key,
      label: shift ? `${jamo} / ${shift}` : jamo,
      sounds: shift ? [jamo, shift] : [jamo],
      note: shift ? 'Shift = 雙元音' : '元音',
    })),
  },
]

const keyCards: KeyCard[] = [
  {
    key: '아',
    title: '－아/어서（原因與先後順序）',
    body: '同時表「因為……所以……」與「做了 A 之後順勢做 B」。不可接過去式 았/었，後句不可用命令／共動句。',
    examples: [
      { word: '늦어서 미안해요', code: '아서 / 어서' },
      { word: '만나서 반가워요', code: '原因銜接' },
    ],
  },
  {
    key: '김',
    title: '－(ㄴ/는) 김에（順便趁此機會）',
    body: '趁著正在做前一件動作的空檔，順帶把後一件也辦了。實讀連音為 기메。',
    examples: [
      { word: '나온 김에', code: '김에 [기메]' },
      { word: '간 김에', code: '順便趁機' },
    ],
  },
  {
    key: '대',
    title: '－(ㄴ/는) 대로（照著……／一……就……）',
    body: '接在動詞後既有「按照對方說的去做」，也有「事情一結束立刻接著做」兩種高頻用法。',
    examples: [
      { word: '시키는 대로', code: '대로' },
      { word: '끝나는 대로', code: '一結束就' },
    ],
  },
  {
    key: '수',
    title: '－ㄹ/을 수 있다（能夠／會）',
    body: '表示客觀能力或可能性；否定只需把 있다 換成 없다。打字可輸「을 수 있다」或省略空格。',
    examples: [
      { word: '갈 수 있어요', code: '을 수 있다' },
      { word: '할 수 없다', code: '否定表不能' },
    ],
  },
]

export const koreanGrammarAdapter: LanguagePlugin = {
  id: 'korean-grammar',
  name: '韓文文法',
  nativeEmblem: '문',
  englishName: 'Korean · 文法 TOPIK 1–6',
  tagline: '551 條文法 · TOPIK 1→6 · 兩套式輸入與韓日對照',
  color: '#3b4db8',
  speechLang: 'ko-KR',
  isStub: false,
  words,
  units,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'none',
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
        {
          value: 'os-ime',
          label: '系統韓文輸入法',
          description: '使用作業系統或手機內建韓文鍵盤輸入',
        },
        {
          value: 'builtin-2bulsik',
          label: '內建兩套式直打',
          description: '直接用英文鍵盤依 KS X 5002 兩套式組字，免切換系統輸入法',
        },
      ],
    },
  ],
  defaultOptions: {
    inputMode: 'os-ime',
  },
  evaluate: koreanGrammarEvaluate,
  matches: koreanGrammarMatches,
  keyboardProfile,
  keymapGroups,
  keyCards,
}
