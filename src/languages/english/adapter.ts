/**
 * English Core Deconstruction language plugin — high-frequency core image verbs
 * designed for both rapid touch-typing and 7-layer semantic word deconstruction.
 */
import raw from '../../data/english-words.json'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardProfile,
  type KeymapGroup,
  type KeyStrokeHint,
  type LanguagePlugin,
  type Lexeme,
} from '../../core/types'

interface EnglishRow {
  w: string
  ipa: string
  pos: string
  zh: string
  en: string
  ex: string
  exzh: string
  unit: string
}

const data = raw as unknown as { items: EnglishRow[] }
const rows = data.items

const UNIT_DEFS = [
  {
    id: 'core-action',
    title: '核心動作 10 詞',
    subtitle: 'make · know · take · get · give · do · put · set · keep · hold',
  },
  {
    id: 'core-motion',
    title: '位移與感知 10 詞',
    subtitle: 'run · turn · break · bring · come · go · see · look · feel · let',
  },
] as const

function normalizeEnglish(s: string): string {
  return s.trim().toLowerCase()
}

const words: Lexeme[] = rows.map((row, index) => {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const canonical = normalizeEnglish(row.w)
  return {
    id: `english:${index}`,
    index,
    level,
    positionInLevel,
    unitId: row.unit,
    script: {
      text: row.w,
      lang: 'en',
    },
    phonetics: {
      primary: row.ipa,
      primaryKind: 'IPA',
    },
    glosses: {
      primary: row.zh,
      secondary: row.en,
      pos: { raw: row.pos, label: '動詞' },
    },
    example: {
      text: row.ex,
      translation: row.exzh,
    },
    typing: {
      canonical,
      displayAnswer: row.w,
      breakdown: row.w.toUpperCase().split('').join(' · '),
    },
    searchText: [row.w, row.ipa, row.zh, row.en, row.ex, row.exzh].join(' ').toLowerCase(),
  }
})

const units: CurriculumUnit[] = UNIT_DEFS.map((def) => {
  const matching = words.filter((w) => w.unitId === def.id)
  const levelStart = matching.length > 0 ? matching[0].level : 1
  const levelEnd = matching.length > 0 ? matching[matching.length - 1].level : 1
  return {
    id: def.id,
    title: def.title,
    subtitle: def.subtitle,
    levelStart,
    levelEnd,
    count: matching.length,
  }
})

function evaluateEnglish(input: string, word: Lexeme): EvaluationResult {
  const clean = normalizeEnglish(input)
  const target = word.typing.canonical

  if (clean === target) {
    return {
      status: 'match',
      matchedLength: target.length,
      targetLength: target.length,
    }
  }

  let matchedLength = 0
  while (matchedLength < clean.length && matchedLength < target.length && clean[matchedLength] === target[matchedLength]) {
    matchedLength++
  }

  const nextChar = target[matchedLength]
  const expectedKeys: KeyStrokeHint[] | undefined = nextChar
    ? [{ key: nextChar, label: nextChar.toUpperCase() }]
    : undefined

  return {
    status: matchedLength === clean.length ? 'prefix' : 'mismatch',
    matchedLength,
    targetLength: target.length,
    expectedKeys,
  }
}

const keyboardProfile: KeyboardProfile = {
  kind: 'none',
  legend: '使用標準 QWERTY 鍵盤直接拼寫英文詞彙（大小寫皆可）。',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '核心意象動詞記憶法則',
    subtitle: '以物理空間畫面串聯高頻多義詞，而非背誦零散中文譯義',
    keys: [
      { key: '1', label: '無中生有', sounds: ['make', 'do'], note: 'make 造出原本沒有的；do 處理原本就在的' },
      { key: '2', label: '方向進出', sounds: ['take', 'give', 'bring', 'come', 'go'], note: '所有抽象片語都守住同一個空間方向' },
      { key: '3', label: '穩態定位', sounds: ['know', 'put', 'set', 'keep', 'hold'], note: '放妥、裝穩、抓牢的物理邊界' },
      { key: '4', label: '動態與感知', sounds: ['run', 'turn', 'break', 'see', 'look', 'feel', 'let'], note: '軌跡、轉向、斷裂與感官焦點' },
    ],
  },
]

const keyCards: KeyCard[] = [
  {
    key: 'M',
    title: 'Make vs Do',
    body: '先問後面的東西是原本就有，還是做完才出現：原本沒有用 make，現成去處理用 do。',
    examples: [
      { word: 'make a cake', code: '無中生有' },
      { word: 'do the dishes', code: '處理現成' },
    ],
  },
  {
    key: 'K',
    title: 'Know vs Think',
    body: '還在腦袋裡轉來轉去、推測的是 think；已經轉完、穩穩裝好能直接拿出來用的是 know。',
    examples: [
      { word: 'know the answer', code: '穩穩裝定' },
      { word: 'think about it', code: '念頭運轉' },
    ],
  },
  {
    key: 'T',
    title: 'Take vs Give',
    body: '一進一出：從那邊往自己這邊拿過來是 take，從自己這邊往外遞出去是 give。',
    examples: [
      { word: 'take a bus', code: '拿來用' },
      { word: 'give a hand', code: '遞出去' },
    ],
  },
]

export const englishAdapter: LanguagePlugin = {
  id: 'english',
  name: '英文核心詞',
  nativeEmblem: 'A',
  englishName: 'English · 意象拆詞',
  tagline: '20 個核心意象動詞 · 7 層拆詞卡與互動填空',
  color: '#1d5c8c',
  speechLang: 'en-US',
  isStub: false,
  words,
  units,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'none',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'en',
  },
  evaluate: evaluateEnglish,
  matches: (input, word) => evaluateEnglish(input, word).status === 'match',
  keyboardProfile,
  keymapGroups,
  keyCards,
}
