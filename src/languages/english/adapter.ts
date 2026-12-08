/**
 * English Core 10,000 language plugin — the 10,000 most frequent English words
 * (20 curated core image verbs + 9,980 frequency-ranked words from ECDICT)
 * with Traditional Chinese glosses, IPA, inflections, and 7-layer deconstruction.
 *
 * Data: src/data/english-words.json (columnar payload built via scripts/build-english-vocab.py).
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
  type LinguisticNote,
} from '../../core/types'

interface EnglishPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: string[][]
}

const payload = raw as unknown as EnglishPayload
const COL = {
  w: payload.keys.indexOf('w'),
  p: payload.keys.indexOf('p'),
  m: payload.keys.indexOf('m'),
  d: payload.keys.indexOf('d'),
  pos: payload.keys.indexOf('pos'),
  t: payload.keys.indexOf('t'),
  x: payload.keys.indexOf('x'),
  e: payload.keys.indexOf('e'),
  ez: payload.keys.indexOf('ez'),
}

const POS_ZH_MAP: Record<string, string> = {
  'n.': '名詞',
  'v.': '動詞',
  'vt.': '及物動詞',
  'vi.': '不及物動詞',
  'adj.': '形容詞',
  'a.': '形容詞',
  'adv.': '副詞',
  'prep.': '介系詞',
  'conj.': '連接詞',
  'pron.': '代名詞',
  'aux.': '助動詞',
  'art.': '冠詞',
  'num.': '數詞',
  'int.': '感嘆詞',
  'det.': '限定詞',
  'abbr.': '縮寫',
  'pl.': '複數名詞',
}

function posLabelFor(rawPos: string): { raw: string; label: string } | undefined {
  const clean = rawPos.trim().toLowerCase()
  if (!clean) return undefined
  return { raw: clean, label: POS_ZH_MAP[clean] ?? clean }
}

function normalizeEnglish(s: string): string {
  return s.trim().toLowerCase()
}

function unitIdForIndex(idx: number): string {
  for (const u of payload.units) {
    if (idx >= u.from && idx < u.from + u.count) return u.id
  }
  return payload.units[payload.units.length - 1]?.id ?? 'core-image'
}

const words: Lexeme[] = payload.items.map((row, index) => {
  const text = row[COL.w] ?? ''
  const ipa = row[COL.p] ?? ''
  const zh = row[COL.m] ?? ''
  const enDef = row[COL.d] ?? ''
  const posRaw = row[COL.pos] ?? ''
  const badge = row[COL.t] ?? ''
  const exchange = row[COL.x] ?? ''
  const ex = row[COL.e] ?? ''
  const exZh = row[COL.ez] ?? ''

  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const canonical = normalizeEnglish(text)
  const pos = posLabelFor(posRaw)

  const linguisticNote: LinguisticNote | undefined = exchange
    ? {
        kind: 'usage',
        badge: '詞形變化',
        title: '屈折與詞形變化',
        body: exchange,
      }
    : undefined

  return {
    id: `english:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForIndex(index),
    script: {
      text,
      lang: 'en',
    },
    phonetics: {
      ...(ipa ? { primary: ipa, primaryKind: 'IPA' } : {}),
      ...(badge ? { secondary: badge, secondaryKind: '級別' } : {}),
    },
    glosses: {
      primary: zh,
      ...(enDef ? { secondary: enDef } : {}),
      ...(pos ? { pos } : {}),
    },
    ...(ex
      ? {
          example: {
            text: ex,
            ...(exZh ? { translation: exZh } : {}),
          },
        }
      : {}),
    ...(linguisticNote ? { linguisticNote } : {}),
    typing: {
      canonical,
      displayAnswer: text,
      breakdown: text.toUpperCase().split('').join(' · '),
    },
    searchText: [text, ipa, zh, enDef, badge, exchange, ex, exZh]
      .filter(Boolean)
      .join(' ')
      .toLowerCase(),
  }
})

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
  while (
    matchedLength < clean.length &&
    matchedLength < target.length &&
    clean[matchedLength] === target[matchedLength]
  ) {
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
  name: '英文',
  nativeEmblem: 'A',
  englishName: 'English · 常用 10,000 詞',
  tagline: '10,000 個最常用字詞 · 詞頻 6 階 · 意象拆詞與詞形變化',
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
