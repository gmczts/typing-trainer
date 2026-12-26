/**
 * Wu Chinese (Shanghainese) language plugin — Wugniu Zaonhe (吳語學堂上海話通用拼音).
 *
 * Highlights Wu's defining Middle Chinese phonological features:
 * - Three-way stop/affricate voicing contrast (voiceless / aspirated / voiced)
 * - Preserved entering-tone glottal stop (-q)
 * - Automatic per-word linguistic notes for voiced initials & entering tones
 *
 * Data: src/data/wu-words.json (10,500 items, compact columnar JSON built via
 * scripts/build-wu-vocab.py).
 * Columns: w, wu (spaced Wugniu), wuPlain (spaceless typing target), py (Mandarin),
 * zh (Traditional Chinese gloss/equivalent), en, ex, exwu.
 */
import raw from '../../data/wu-words.json'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardProfile,
  type KeymapGroup,
  type KeyStrokeHint,
  type LanguageOptionDef,
  type LanguagePlugin,
  type Lexeme,
  type LinguisticNote,
  type TypingSegment,
} from '../../core/types'

export interface WuRow {
  w: string
  wu: string
  wuPlain: string
  py: string
  zh: string | null
  en: string
  ex: string | null
  exwu: string | null
}

interface WuPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: string[][]
}

const payload = raw as unknown as WuPayload
const COL = {
  w: payload.keys.indexOf('w'),
  wu: payload.keys.indexOf('wu'),
  wuPlain: payload.keys.indexOf('wuPlain'),
  py: payload.keys.indexOf('py'),
  zh: payload.keys.indexOf('zh'),
  en: payload.keys.indexOf('en'),
  ex: payload.keys.indexOf('ex'),
  exwu: payload.keys.indexOf('exwu'),
}

const rows: WuRow[] = payload.items.map((r) => ({
  w: r[COL.w] ?? '',
  wu: r[COL.wu] ?? '',
  wuPlain: r[COL.wuPlain] ?? '',
  py: r[COL.py] ?? '',
  zh: r[COL.zh] || null,
  en: r[COL.en] ?? '',
  ex: r[COL.ex] || null,
  exwu: r[COL.exwu] || null,
}))

/* ------------------------------------------------------------------ */
/* Curriculum units from columnar payload                              */
/* ------------------------------------------------------------------ */

const UNITS: CurriculumUnit[] = payload.units.map((u) => {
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

/* ------------------------------------------------------------------ */
/* Phonological note detection (voiced initials & entering tone -q)    */
/* ------------------------------------------------------------------ */

const VOICED_INITIALS: [string, string][] = [
  ['dz', 'dz（全濁齒齦塞擦音）'],
  ['gh', 'gh（全濁軟顎／喉擦音）'],
  ['hh', 'hh（濁喉擦音）'],
  ['zh', 'zh（全濁捲舌／齦顎擦音）'],
  ['b', 'b（全濁雙唇塞音，對應清音 p／送氣 ph）'],
  ['d', 'd（全濁舌尖塞音，對應清音 t／送氣 th）'],
  ['g', 'g（全濁舌根塞音，對應清音 k／送氣 kh）'],
  ['v', 'v（全濁唇齒擦音，對應清音 f）'],
  ['z', 'z（全濁齒齦擦音，對應清音 s）'],
  ['j', 'j（全濁齦顎塞擦音，對應清音 c／送氣 ch）'],
]

function detectVoicedInitial(syl: string): string | null {
  for (const [prefix, desc] of VOICED_INITIALS) {
    if (syl.startsWith(prefix)) return desc
  }
  return null
}

function buildLinguisticNote(row: WuRow): LinguisticNote | undefined {
  const syls = row.wu.trim().split(/\s+/).filter(Boolean)
  const enteringSyls = syls.filter((s) => s.endsWith('q'))
  const voicedDescs: string[] = []
  for (const s of syls) {
    const d = detectVoicedInitial(s)
    if (d && !voicedDescs.includes(d)) voicedDescs.push(d)
  }

  if (enteringSyls.length > 0 && voicedDescs.length > 0) {
    return {
      kind: 'tone',
      badge: '全濁 · 入聲 -q',
      title: `濁聲母＋短促入聲：${row.wu}`,
      body: `本詞同時展現吳語兩大古音特徵：${voicedDescs[0]}，以及以 -q 標記的短促喉塞入聲韻尾（${enteringSyls.join('、')}）。`,
    }
  }

  if (enteringSyls.length > 0) {
    return {
      kind: 'tone',
      badge: '入聲 -q',
      title: `喉塞入聲韻尾：${enteringSyls.join(' · ')}`,
      body: `吳語完整保留中古入聲，在吳語學堂拼音中以尾字母 q 表示短促喉塞音 [ʔ]（如 ${enteringSyls[0]}）。`,
    }
  }

  if (voicedDescs.length > 0) {
    return {
      kind: 'contrastive',
      badge: '全濁聲母',
      title: `清濁三分：${row.wu}`,
      body: `吳語保留中古全濁聲母，與普通話不同：${voicedDescs.slice(0, 2).join('；')}。`,
    }
  }

  return undefined
}

function buildSegments(w: string, wu: string): TypingSegment[] {
  const chars = [...w]
  const syls = wu.trim().split(/\s+/).filter(Boolean)
  return syls.map((syl, i) => ({
    label: chars[i] ?? syl,
    code: syl,
    keys: [...syl],
  }))
}

export function stripWuEnteringQ(wuSpaced: string): string {
  return wuSpaced
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((s) => (s.length > 1 && s.endsWith('q') ? s.slice(0, -1) : s))
    .join('')
}

function toLexeme(row: WuRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const canonical = row.wuPlain.toLowerCase()

  return {
    id: `wu:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForIndex(index),
    script: {
      text: row.w,
      lang: 'zh-CN',
    },
    phonetics: {
      primary: row.wu,
      primaryKind: '吳語拼音',
      ...(row.py ? { secondary: row.py, secondaryKind: '普通話' } : {}),
    },
    glosses: {
      primary: row.zh || row.en,
      secondary: row.zh ? row.en : undefined,
    },
    example: row.ex
      ? {
          text: row.ex,
          reading: row.exwu ?? undefined,
        }
      : undefined,
    linguisticNote: buildLinguisticNote(row),
    typing: {
      canonical,
      displayAnswer: row.wu,
      strictAnswer: canonical,
      breakdown: row.wu,
      segments: buildSegments(row.w, row.wu),
    },
    searchText: [row.w, row.wu, canonical, row.py, row.zh ?? '', row.en, row.ex ?? '', row.exwu ?? '']
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)
const relaxedByIndex: string[] = rows.map((r) => stripWuEnteringQ(r.wu))

/* ------------------------------------------------------------------ */
/* Live evaluation & matching (standard Wugniu + optional relaxed -q)  */
/* ------------------------------------------------------------------ */

function normalizeWuInput(s: string): string {
  return s.trim().toLowerCase().replace(/[\s'’-]+/g, '')
}

function commonPrefixLen(a: string, b: string): number {
  let i = 0
  const len = Math.min(a.length, b.length)
  while (i < len && a[i] === b[i]) i++
  return i
}

function nextKeyHint(ch: string | undefined): KeyStrokeHint[] | undefined {
  return ch ? [{ key: ch, label: ch }] : undefined
}

export function wuEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const mode = options?.enteringMode ?? 'strict-q'
  const v = normalizeWuInput(input)
  const canonical = word.typing.canonical

  if (v.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: canonical.length,
      expectedKeys: nextKeyHint(canonical[0]),
    }
  }

  if (canonical.startsWith(v)) {
    if (v.length === canonical.length) {
      return {
        status: 'match',
        matchedLength: canonical.length,
        targetLength: canonical.length,
        expectedKeys: [],
      }
    }
    return {
      status: 'prefix',
      matchedLength: v.length,
      targetLength: canonical.length,
      expectedKeys: nextKeyHint(canonical[v.length]),
    }
  }

  if (mode === 'relaxed-q') {
    const relaxed = relaxedByIndex[word.index] ?? canonical
    if (relaxed !== canonical && relaxed.startsWith(v)) {
      if (v.length === relaxed.length) {
        return {
          status: 'match',
          matchedLength: relaxed.length,
          targetLength: relaxed.length,
          expectedKeys: [],
          softNotice: `完整入聲拼法：${word.phonetics.primary ?? canonical}`,
        }
      }
      return {
        status: 'prefix',
        matchedLength: v.length,
        targetLength: relaxed.length,
        expectedKeys: nextKeyHint(relaxed[v.length]),
      }
    }
  }

  const lcp = commonPrefixLen(v, canonical)
  return {
    status: 'mismatch',
    matchedLength: lcp,
    targetLength: canonical.length,
    expectedKeys: nextKeyHint(canonical[lcp]),
  }
}

export function wuMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return wuEvaluate(input, word, options).status === 'match'
}

/* ------------------------------------------------------------------ */
/* Keymap groups & phonology memory flashcards                         */
/* ------------------------------------------------------------------ */

const keyboardProfile: KeyboardProfile = {
  kind: 'none',
  legend: '使用標準 QWERTY 鍵盤輸入吳語學堂上海話拼音（可免空格連打，入聲以 q 收尾）',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '塞音與塞擦音 · 清濁三分（吳語核心特色）',
    subtitle: '不送氣清音（p t k ts c）｜送氣清音（ph th kh tsh ch）｜全濁音（b d g dz j）',
    keys: [
      { key: 'p/ph/b', label: '幫 滂 並', sounds: ['p', 'ph', 'b'], note: '巴 pa / 怕 pho / 白 baq' },
      { key: 't/th/d', label: '端 透 定', sounds: ['t', 'th', 'd'], note: '多 tu / 湯 thaon / 大 du' },
      { key: 'k/kh/g', label: '見 溪 群', sounds: ['k', 'kh', 'g'], note: '高 kau / 開 khe / 搿 geq' },
      { key: 'ts/tsh/dz', label: '精 清 從', sounds: ['ts', 'tsh', 'dz'], note: '早 tsau / 出 tsheq / 齊 dzi' },
      { key: 'c/ch/j', label: '齦顎三組', sounds: ['c', 'ch', 'j'], note: '交 ciau / 吃 chiq / 強 jian' },
    ],
  },
  {
    title: '擦音清濁與入聲尾 · Fricatives & -q',
    subtitle: '濁擦音（v z zh gh hh）與喉塞入聲韻尾（-q）',
    keys: [
      { key: 'f / v', label: '清濁唇齒', sounds: ['f', 'v'], note: '風 fon / 飯 ve・勿 veq' },
      { key: 's / z', label: '清濁齒齦', sounds: ['s', 'z'], note: '三 se / 上 zaon・事 zy' },
      { key: 'h / gh', label: '清濁喉擦', sounds: ['h', 'gh'], note: '好 hau / 閒話 ghe gho' },
      { key: 'ng / ny', label: '舌根與齦顎鼻音', sounds: ['ng', 'ny'], note: '我 ngu / 人 nyin・日 nyiq' },
      { key: '-q', label: '喉塞入聲尾', sounds: ['aq', 'eq', 'iq', 'oq'], note: '一 iq / 勿 veq / 白 baq / 屋 oq' },
    ],
  },
]

function pickWuExamples(pred: (r: WuRow) => boolean, limit = 3): { word: string; code: string }[] {
  return rows
    .filter(pred)
    .slice(0, limit)
    .map((r) => ({ word: `${r.w} ${r.wu}`, code: r.wuPlain }))
}

const keyCards: KeyCard[] = [
  {
    key: 'p/ph/b',
    title: '清濁三分：p（不送氣）· ph（送氣）· b（全濁）',
    body: '吳語保留中古漢語全濁音：p/t/k 為清不送氣，加 h（ph/th/kh）表送氣，b/d/g 則專門代表聲帶振動的全濁聲母。',
    examples: [
      ...pickWuExamples((r) => r.wu.startsWith('baq') || r.wu.startsWith('ban'), 2),
      ...pickWuExamples((r) => r.wu.startsWith('thaon') || r.wu.startsWith('khe'), 2),
    ],
  },
  {
    key: '-q',
    title: '入聲喉塞尾 -q（短促收聲）',
    body: '中古入聲在吳語合併為喉塞音 [ʔ]，拼音一律在音節尾加 q（如勿 veq、白相 baq sian、吃飯 chiq ve），打字時記得補上 q。',
    examples: pickWuExamples((r) => r.wu.includes('q') && r.w.length <= 2, 4),
  },
  {
    key: 'v / z',
    title: '全濁擦音 v・z・gh',
    body: '普通話無濁擦音 v / z / gh，而上海話高頻字大量使用：勿 veq、飯 ve、上 zaon、謝謝 zia zia、閒話 ghe gho。',
    examples: pickWuExamples((r) => /^(v|z|gh)/.test(r.wu), 4),
  },
  {
    key: 'ng / ny',
    title: '疑母 ng 與泥娘母 ny',
    body: '吳語完整保留古疑母 ng（我 ngu、外灘 nga the）與細音鼻音 ny（寧波 nyin pu、昨日 zoq nyiq）。',
    examples: pickWuExamples((r) => r.wu.startsWith('ng') || r.wu.includes('ny'), 4),
  },
  {
    key: 'aon / oe',
    title: '特徵韻母：aon・oe・eu',
    body: '上海話宕江攝多讀圓唇鼻音 aon（上海 zaon he、辰光 zen kuaon），山攝合口常見 oe（湯糰 thaon doe、小囡 siau noe）。',
    examples: pickWuExamples((r) => r.wu.includes('aon') || r.wu.includes('oe'), 4),
  },
]

const options: LanguageOptionDef[] = [
  {
    id: 'enteringMode',
    label: '入聲 -q 判定',
    defaultValue: 'strict-q',
    choices: [
      { value: 'strict-q', label: '標準（含入聲 -q）', description: '依吳語學堂拼音輸入完整 -q 喉塞尾' },
      { value: 'relaxed-q', label: '寬鬆（可省 -q）', description: '初學模式，省略 -q 亦可過關並提示完整拼法' },
    ],
  },
]

export const wuAdapter: LanguagePlugin = {
  id: 'wu',
  name: '吳語',
  nativeEmblem: '吳',
  englishName: 'Wu · 上海話吳語拼音',
  tagline: '10,500 個常用詞 · 吳語學堂拼音 · 清濁三分與入聲 -q',
  color: '#7c3a63',
  speechLang: 'zh-CN',
  isStub: false,
  words,
  units: UNITS,
  inputProps: {
    inputMode: 'text',
    autoCapitalize: 'off',
    autoCorrect: 'off',
    spellCheck: false,
    lang: 'en',
  },
  options,
  defaultOptions: { enteringMode: 'strict-q' },
  evaluate: wuEvaluate,
  matches: wuMatches,
  keyboardProfile,
  keymapGroups,
  keyCards,
}

export const wuPlugin = wuAdapter
