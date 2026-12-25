/**
 * Chinese plugin — HSK 1–9 vocabulary with toneless & numbered-tone (1–4) pinyin
 * plus 4 Shuangpin schemes.
 *
 * Data: src/data/chinese-words.json (10,500 items, compact columnar JSON built via
 * scripts/build-chinese-vocab.py; indices 0..5999 locked verbatim).
 * Columns: w (hanzi), py (toned pinyin), pyPlain (toneless, spaceless, ü→v),
 * pos (part of speech, optional), ko, en, lv (1–8).
 */
import raw from '../../data/chinese-words.json'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardProfile,
  type KeymapGroup,
  type LanguageOptionDef,
  type LanguagePlugin,
  type Lexeme,
} from '../../core/types'
import {
  buildShuangpinKeyCards,
  buildShuangpinKeyboardProfile,
  buildShuangpinKeymapGroups,
  encodeWordShuangpin,
  isShuangpinScheme,
  type ParsedSyllable,
  type ShuangpinSchemeId,
} from './shuangpin'

export interface ChineseRow {
  w: string
  py: string
  pyPlain: string
  pos: string | null
  ko: string | null
  en: string | null
  lv: number
}

interface ChinesePayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: (string | number)[][]
}

const payload = raw as unknown as ChinesePayload
const COL = {
  w: payload.keys.indexOf('w'),
  py: payload.keys.indexOf('py'),
  pyPlain: payload.keys.indexOf('pyPlain'),
  pos: payload.keys.indexOf('pos'),
  ko: payload.keys.indexOf('ko'),
  en: payload.keys.indexOf('en'),
  lv: payload.keys.indexOf('lv'),
}

const rows: ChineseRow[] = payload.items.map((r) => ({
  w: String(r[COL.w] ?? ''),
  py: String(r[COL.py] ?? ''),
  pyPlain: String(r[COL.pyPlain] ?? ''),
  pos: r[COL.pos] ? String(r[COL.pos]) : null,
  ko: r[COL.ko] ? String(r[COL.ko]) : null,
  en: r[COL.en] ? String(r[COL.en]) : null,
  lv: Number(r[COL.lv] ?? 1),
}))

/* ------------------------------------------------------------------ */
/* Tone maps & Mandarin syllable inventory for exact numbered pinyin   */
/* ------------------------------------------------------------------ */

const TONE_INFO: Record<string, { base: string; tone: number }> = {
  ā: { base: 'a', tone: 1 }, á: { base: 'a', tone: 2 }, ǎ: { base: 'a', tone: 3 }, à: { base: 'a', tone: 4 },
  ē: { base: 'e', tone: 1 }, é: { base: 'e', tone: 2 }, ě: { base: 'e', tone: 3 }, è: { base: 'e', tone: 4 },
  ī: { base: 'i', tone: 1 }, í: { base: 'i', tone: 2 }, ǐ: { base: 'i', tone: 3 }, ì: { base: 'i', tone: 4 },
  ō: { base: 'o', tone: 1 }, ó: { base: 'o', tone: 2 }, ǒ: { base: 'o', tone: 3 }, ò: { base: 'o', tone: 4 },
  ū: { base: 'u', tone: 1 }, ú: { base: 'u', tone: 2 }, ǔ: { base: 'u', tone: 3 }, ù: { base: 'u', tone: 4 },
  ǖ: { base: 'v', tone: 1 }, ǘ: { base: 'v', tone: 2 }, ǚ: { base: 'v', tone: 3 }, ǜ: { base: 'v', tone: 4 },
  ü: { base: 'v', tone: 0 },
  ê: { base: 'e', tone: 0 },
}

const HAS_TONE_MARK_RE = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i

/** Complete standard Mandarin Pinyin syllable set (ü represented as v). */
const VALID_SYLLABLES = new Set([
  'a', 'ai', 'an', 'ang', 'ao',
  'ba', 'bai', 'ban', 'bang', 'bao', 'bei', 'ben', 'beng', 'bi', 'bian', 'biao', 'bie', 'bin', 'bing', 'bo', 'bu',
  'ca', 'cai', 'can', 'cang', 'cao', 'ce', 'cen', 'ceng', 'cha', 'chai', 'chan', 'chang', 'chao', 'che', 'chen', 'cheng', 'chi', 'chong', 'chou', 'chu', 'chua', 'chuai', 'chuan', 'chuang', 'chui', 'chun', 'chuo', 'ci', 'cong', 'cou', 'cu', 'cuan', 'cui', 'cun', 'cuo',
  'da', 'dai', 'dan', 'dang', 'dao', 'de', 'dei', 'den', 'deng', 'di', 'dia', 'dian', 'diao', 'die', 'ding', 'diu', 'dong', 'dou', 'du', 'duan', 'dui', 'dun', 'duo',
  'e', 'ei', 'en', 'eng', 'er',
  'fa', 'fan', 'fang', 'fei', 'fen', 'feng', 'fo', 'fou', 'fu',
  'ga', 'gai', 'gan', 'gang', 'gao', 'ge', 'gei', 'gen', 'geng', 'gong', 'gou', 'gu', 'gua', 'guai', 'guan', 'guang', 'gui', 'gun', 'guo',
  'ha', 'hai', 'han', 'hang', 'hao', 'he', 'hei', 'hen', 'heng', 'hm', 'hng', 'hong', 'hou', 'hu', 'hua', 'huai', 'huan', 'huang', 'hui', 'hun', 'huo',
  'ji', 'jia', 'jian', 'jiang', 'jiao', 'jie', 'jin', 'jing', 'jiong', 'jiu', 'ju', 'juan', 'jue', 'jun',
  'ka', 'kai', 'kan', 'kang', 'kao', 'ke', 'kei', 'ken', 'keng', 'kong', 'kou', 'ku', 'kua', 'kuai', 'kuan', 'kuang', 'kui', 'kun', 'kuo',
  'la', 'lai', 'lan', 'lang', 'lao', 'le', 'lei', 'leng', 'li', 'lia', 'lian', 'liang', 'liao', 'lie', 'lin', 'ling', 'liu', 'lo', 'long', 'lou', 'lu', 'luan', 'lue', 'lun', 'luo', 'lv', 'lve',
  'm', 'ma', 'mai', 'man', 'mang', 'mao', 'me', 'mei', 'men', 'meng', 'mi', 'mian', 'miao', 'mie', 'min', 'ming', 'miu', 'mo', 'mou', 'mu',
  'n', 'na', 'nai', 'nan', 'nang', 'nao', 'ne', 'nei', 'nen', 'neng', 'ng', 'ni', 'nian', 'niang', 'niao', 'nie', 'nin', 'ning', 'niu', 'nong', 'nou', 'nu', 'nuan', 'nue', 'nun', 'nuo', 'nv', 'nve',
  'o', 'ou',
  'pa', 'pai', 'pan', 'pang', 'pao', 'pei', 'pen', 'peng', 'pi', 'pian', 'piao', 'pie', 'pin', 'ping', 'po', 'pou', 'pu',
  'qi', 'qia', 'qian', 'qiang', 'qiao', 'qie', 'qin', 'qing', 'qiong', 'qiu', 'qu', 'quan', 'que', 'qun',
  'ran', 'rang', 'rao', 're', 'ren', 'reng', 'ri', 'rong', 'rou', 'ru', 'rua', 'ruan', 'rui', 'run', 'ruo',
  'sa', 'sai', 'san', 'sang', 'sao', 'se', 'sen', 'seng', 'sha', 'shai', 'shan', 'shang', 'shao', 'she', 'shei', 'shen', 'sheng', 'shi', 'shou', 'shu', 'shua', 'shuai', 'shuan', 'shuang', 'shui', 'shun', 'shuo', 'si', 'song', 'sou', 'su', 'suan', 'sui', 'sun', 'suo',
  'ta', 'tai', 'tan', 'tang', 'tao', 'te', 'tei', 'teng', 'ti', 'tian', 'tiao', 'tie', 'ting', 'tong', 'tou', 'tu', 'tuan', 'tui', 'tun', 'tuo',
  'wa', 'wai', 'wan', 'wang', 'wei', 'wen', 'weng', 'wo', 'wu',
  'xi', 'xia', 'xian', 'xiang', 'xiao', 'xie', 'xin', 'xing', 'xiong', 'xiu', 'xu', 'xuan', 'xue', 'xun',
  'ya', 'yan', 'yang', 'yao', 'ye', 'yi', 'yin', 'ying', 'yo', 'yong', 'you', 'yu', 'yuan', 'yue', 'yun',
  'za', 'zai', 'zan', 'zang', 'zao', 'ze', 'zei', 'zen', 'zeng', 'zha', 'zhai', 'zhan', 'zhang', 'zhao', 'zhe', 'zhei', 'zhen', 'zheng', 'zhi', 'zhong', 'zhou', 'zhu', 'zhua', 'zhuai', 'zhuan', 'zhuang', 'zhui', 'zhun', 'zhuo', 'zi', 'zong', 'zou', 'zu', 'zuan', 'zui', 'zun', 'zuo',
])

/**
 * Segment a single unspaced plain pinyin chunk into syllable spans [start, end),
 * using DP that prefers minimal syllable count and valid erhua (-r) endings.
 */
function segmentPlainChunk(plain: string, tones: number[]): [number, number][] {
  const n = plain.length
  if (n === 0) return []

  // dp[i] = best segmentation of plain[i..n) with minimal syllable count
  const dp: ([number, number][] | null)[] = new Array(n + 1).fill(null)
  dp[n] = []

  const isSyllable = (s: string, isEnd: boolean): boolean => {
    if (VALID_SYLLABLES.has(s)) return true
    // Erhua suffix: valid syllable + trailing 'r' (e.g. nar, huir, jinr, dunr, menr)
    if (isEnd && s.length >= 2 && s.endsWith('r') && VALID_SYLLABLES.has(s.slice(0, -1))) {
      return true
    }
    return false
  }

  for (let i = n - 1; i >= 0; i--) {
    let best: [number, number][] | null = null
    const maxEnd = Math.min(n, i + 7)
    // Try longer syllables first so ties prefer maximal-munch (e.g. chang + e vs chan + ge)
    for (let j = maxEnd; j >= i + 1; j--) {
      if (!dp[j]) continue
      const sub = plain.slice(i, j)
      if (!isSyllable(sub, j === n)) continue
      // Ensure a single syllable does not contain two distinct tone marks
      let toneCount = 0
      for (let k = i; k < j; k++) {
        if (tones[k] > 0) toneCount++
      }
      if (toneCount > 1) continue

      const candidate: [number, number][] = [[i, j], ...dp[j]!]
      if (!best || candidate.length < best.length) {
        best = candidate
      }
    }
    dp[i] = best
  }

  if (dp[0]) return dp[0]
  // Fallback: treat entire chunk as one span
  return [[0, n]]
}

/**
 * Parse toned pinyin (e.g. "nǚ'ér", "ài", "gōngshì", "bú kèqi", "dù(zhīmíngdù)")
 * into an ordered list of syllables with tone numbers (0 for neutral tone).
 */
export function parsePinyinSyllables(py: string): ParsedSyllable[] {
  // Primary reading before comma; strip parenthetical glosses like "dù(zhīmíngdù)"
  const primary = py
    .split(',')[0]
    .replace(/[（(][^）)]*[）)]/g, '')
    .trim()
    .toLowerCase()

  const chunks = primary.split(/[\s'’\-∥·/]+/).filter(Boolean)
  const out: ParsedSyllable[] = []

  for (const chunk of chunks) {
    let plain = ''
    const tones: number[] = []
    for (const ch of chunk) {
      const info = TONE_INFO[ch]
      if (info) {
        plain += info.base
        tones.push(info.tone)
      } else if (ch >= 'a' && ch <= 'z') {
        plain += ch
        tones.push(0)
      }
    }
    if (!plain) continue
    const spans = segmentPlainChunk(plain, tones)
    for (const [start, end] of spans) {
      let tone = 0
      for (let k = start; k < end; k++) {
        if (tones[k] > 0) {
          tone = tones[k]
          break
        }
      }
      out.push({ plain: plain.slice(start, end), tone })
    }
  }

  return out
}

/**
 * Convert toned pinyin (e.g. "nǚ'ér", "ài", "gōngshì", "bú kèqi", "dù(zhīmíngdù)")
 * into numbered pinyin (e.g. "nv3er2", "ai4", "gong1shi4", "bu2ke4qi", "du4").
 */
export function toNumberedPinyin(py: string): string {
  return parsePinyinSyllables(py)
    .map((s) => (s.tone > 0 ? `${s.plain}${s.tone}` : s.plain))
    .join('')
}

/** Strip tone marks (keeping letters only; ü→v). Does NOT strip digits so wrong tones are caught. */
export function normalizePlainPinyin(s: string): string {
  let out = ''
  for (const ch of s.trim().toLowerCase()) {
    const info = TONE_INFO[ch]
    if (info) {
      out += info.base
    } else if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) {
      out += ch
    }
  }
  return out
}

/** Backwards-compatible tone-stripping helper. */
export function stripTones(s: string): string {
  return normalizePlainPinyin(s).replace(/[0-9]/g, '')
}

/* ------------------------------------------------------------------ */
/* Semantic HSK 1–9 curriculum units from columnar payload             */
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
  return payload.units[payload.units.length - 1]?.id ?? 'hsk-1'
}

function levelBadgeFor(lv: number): string {
  if (lv === 8) return 'HSK 7–9'
  if (lv === 9) return '高頻進階'
  return `HSK ${lv}`
}

/* ------------------------------------------------------------------ */
/* Lexeme construction                                                 */
/* ------------------------------------------------------------------ */

function toLexeme(row: ChineseRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const canonical = row.pyPlain.toLowerCase()
  const numbered = toNumberedPinyin(row.py)

  return {
    id: `chinese:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForIndex(index),
    script: {
      text: row.w,
      lang: 'zh-CN',
    },
    phonetics: {
      primary: row.py,
      primaryKind: '漢語拼音',
      secondary: levelBadgeFor(row.lv),
      secondaryKind: '級別',
    },
    glosses: {
      primary: row.en ?? undefined,
      secondary: row.ko ?? undefined,
      pos: row.pos ? { raw: row.pos, label: row.pos } : undefined,
    },
    typing: {
      canonical,
      displayAnswer: canonical,
      strictAnswer: numbered || canonical,
    },
    searchText: [
      row.w,
      row.py,
      row.pyPlain,
      numbered,
      `hsk ${row.lv}`,
      row.pos ?? '',
      row.ko ?? '',
      row.en ?? '',
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const parsedSyllablesByIndex: ParsedSyllable[][] = rows.map((r) => parsePinyinSyllables(r.py))

const words: Lexeme[] = rows.map(toLexeme)

const shuangpinExampleSources = rows.map((r, i) => ({
  w: r.w,
  py: r.py,
  syllables: parsedSyllablesByIndex[i] ?? [],
}))

const keyboardProfileCache = new Map<ShuangpinSchemeId, KeyboardProfile>()
const keymapGroupsCache = new Map<ShuangpinSchemeId, KeymapGroup[]>()
const keyCardsCache = new Map<ShuangpinSchemeId, KeyCard[]>()

function normalizeShuangpinInput(s: string): string {
  let out = ''
  for (const ch of s.trim().toLowerCase()) {
    if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === ';') {
      out += ch
    }
  }
  return out
}

export function resolveChineseTyping(
  word: Lexeme,
  options?: Record<string, string>,
): Lexeme['typing'] {
  const scheme = options?.inputScheme
  const numbered = options?.toneMode === 'numbered'
  if (isShuangpinScheme(scheme)) {
    const syllables = parsedSyllablesByIndex[word.index] ?? parsePinyinSyllables(word.phonetics.primary ?? '')
    return encodeWordShuangpin(syllables, word.script.text, scheme, numbered)
  }
  if (numbered && word.typing.strictAnswer) {
    return {
      ...word.typing,
      displayAnswer: word.typing.strictAnswer,
    }
  }
  return word.typing
}

/* ------------------------------------------------------------------ */
/* Live evaluation & matching (toneless + strict numbered 1–4)         */
/* ------------------------------------------------------------------ */

function commonPrefixLength(a: string, b: string): number {
  const len = Math.min(a.length, b.length)
  let i = 0
  while (i < len && a[i] === b[i]) i++
  return i
}

function evaluateAgainstTarget(v: string, target: string): EvaluationResult {
  if (v.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: target.length,
      expectedKeys: target[0] ? [{ key: target[0] }] : undefined,
    }
  }
  if (target.startsWith(v)) {
    if (v.length === target.length) {
      return {
        status: 'match',
        matchedLength: target.length,
        targetLength: target.length,
      }
    }
    return {
      status: 'prefix',
      matchedLength: v.length,
      targetLength: target.length,
      expectedKeys: [{ key: target[v.length] }],
    }
  }
  const lcp = commonPrefixLength(v, target)
  return {
    status: 'mismatch',
    matchedLength: lcp,
    targetLength: target.length,
    expectedKeys: lcp < target.length ? [{ key: target[lcp] }] : undefined,
  }
}

export function chineseEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const scheme = options?.inputScheme
  const toneMode = options?.toneMode ?? 'toneless'
  const trimmed = input.trim()

  if (isShuangpinScheme(scheme)) {
    const typing = resolveChineseTyping(word, options)
    const normalized = normalizeShuangpinInput(trimmed)
    const target =
      toneMode === 'numbered' || /[0-9]/.test(normalized)
        ? (typing.strictAnswer ?? typing.canonical)
        : typing.canonical
    return evaluateAgainstTarget(normalized, target)
  }

  const canonical = word.typing.canonical
  const strict = word.typing.strictAnswer ?? canonical

  if (toneMode === 'numbered') {
    const v = HAS_TONE_MARK_RE.test(trimmed)
      ? toNumberedPinyin(trimmed)
      : normalizePlainPinyin(trimmed)
    return evaluateAgainstTarget(v, strict)
  }

  // Toneless mode:
  // - If the user typed tone marks (e.g. ài) or digits (e.g. ai4), validate strictly against numbered pinyin
  //   so wrong tones (e.g. ai1 or āi for ài) are rejected instead of silently stripped!
  if (HAS_TONE_MARK_RE.test(trimmed)) {
    const v = toNumberedPinyin(trimmed)
    return evaluateAgainstTarget(v, strict)
  }

  const normalized = normalizePlainPinyin(trimmed)
  if (/[0-9]/.test(normalized)) {
    return evaluateAgainstTarget(normalized, strict)
  }

  return evaluateAgainstTarget(normalized, canonical)
}

export function chineseMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return chineseEvaluate(input, word, options).status === 'match'
}

/* ------------------------------------------------------------------ */
/* Pinyin initials + finals keymap & phonology memory cards            */
/* ------------------------------------------------------------------ */

const INITIALS = [
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h',
  'j', 'q', 'x', 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w',
]

const FINALS = [
  'a', 'o', 'e', 'i', 'u', 'ü', 'ai', 'ei', 'ui', 'ao', 'ou', 'iu',
  'ie', 'üe', 'er', 'an', 'en', 'in', 'un', 'ün', 'ang', 'eng', 'ing', 'ong',
]

const keymapGroups: KeymapGroup[] = [
  {
    title: '聲母 · Initials',
    subtitle: '23 個聲母：b p m f d t n l g k h j q x zh ch sh r z c s y w',
    keys: INITIALS.map((s) => ({ key: s, label: s, sounds: [s] })),
  },
  {
    title: '韻母 · Finals',
    subtitle: '24 個韻母：單韻母、複韻母、鼻韻母（輸入 ü 請按鍵盤 v 鍵）',
    keys: FINALS.map((s) => ({ key: s, label: s, sounds: [s] })),
  },
]

function pickExamples(
  predicate: (r: ChineseRow) => boolean,
  limit = 3,
): { word: string; code: string }[] {
  return rows
    .filter(predicate)
    .slice(0, limit)
    .map((r) => ({ word: `${r.w} ${r.py}`, code: r.pyPlain }))
}

function buildKeyCards(): KeyCard[] {
  return [
    {
      key: 'ü / v',
      title: 'n / l 後保留 ü（輸入 v）· j / q / x / y 後省略兩點',
      body: '鍵盤輸入時以 v 代表 ü：聲母 n、l 與 ü 相拼須打 v（如女 nv、綠 lv）；聲母 j、q、x、y 後的 ü 依拼音正詞法省略兩點，直接輸入 u（如去 qu、魚 yu）。',
      examples: [
        ...pickExamples((r) => r.pyPlain.includes('nv') || r.pyPlain.includes('lv'), 2),
        ...pickExamples((r) => /^[jqxy]u$/.test(r.pyPlain), 2),
      ],
    },
    {
      key: 'zh / z',
      title: '翹舌音 zh ch sh r · 平舌音 z c s',
      body: '翹舌音（舌尖後音）zh、ch、sh、r 須帶 h，平舌音（舌尖前音）z、c、s 不帶 h。兩組在普通話中區分字義，打字時需留意平翹舌辨析。',
      examples: [
        ...pickExamples((r) => /^(zh|ch|sh)/.test(r.pyPlain) && r.w.length === 1, 2),
        ...pickExamples((r) => /^[zcs][aeiou]/.test(r.pyPlain) && r.w.length === 1, 2),
      ],
    },
    {
      key: '-in / -ing',
      title: '前鼻音 -in 與後鼻音 -ing',
      body: '-in 收尾於舌尖抵上齒齦的前鼻音 n；-ing 收尾於舌根抬起的後鼻音 ng。拼打高頻詞（如進／靜、心／星）時注意是否多按 g 鍵。',
      examples: [
        ...pickExamples((r) => /in$/.test(r.pyPlain) && r.w.length <= 2, 2),
        ...pickExamples((r) => /ing$/.test(r.pyPlain) && r.w.length <= 2, 2),
      ],
    },
    {
      key: '-en / -eng',
      title: '前鼻音 -en 與後鼻音 -eng',
      body: '-en 與 -eng 是最常見的前後鼻音混淆組。練習時可結合詞語對比（如真／正、門／夢、分／風），強化末鍵 g 的肌肉記憶。',
      examples: [
        ...pickExamples((r) => /en$/.test(r.pyPlain) && r.w.length <= 2, 2),
        ...pickExamples((r) => /eng$/.test(r.pyPlain) && r.w.length <= 2, 2),
      ],
    },
    {
      key: 'iu / ui / un',
      title: '韻母省寫規則：iou→iu · uei→ui · uen→un',
      body: '當 iou、uei、uen 前面有聲母時，正詞法省略中間主要元音，寫作 iu、ui、un（如六 liu、對 dui、春 chun）；零聲母時才寫作 you、wei、wen。',
      examples: [
        ...pickExamples((r) => /[bcdfghjklmnpqrstxz]iu/.test(r.pyPlain), 1),
        ...pickExamples((r) => /[bcdfghjklmnpqrstxz]ui/.test(r.pyPlain), 1),
        ...pickExamples((r) => /[bcdfghjklmnpqrstxz]un/.test(r.pyPlain), 2),
      ],
    },
    {
      key: '1–4 聲',
      title: '四聲調號與輕聲（數字聲調模式）',
      body: '1＝陰平（ā）、2＝陽平（á）、3＝上聲（ǎ）、4＝去聲（à）；輕聲音節（如爸爸 bàba 的第二字、杯子 bēizi 的 zi）不標調號，數字模式下不需補數字。',
      examples: pickExamples((r) => r.w === '爸爸' || r.w === '杯子' || r.w === '爱', 3).map(
        (ex) => {
          const row = rows.find((r) => `${r.w} ${r.py}` === ex.word)
          return { word: ex.word, code: row ? toNumberedPinyin(row.py) : ex.code }
        },
      ),
    },
  ]
}

/* ------------------------------------------------------------------ */
/* Practice options & plugin export                                    */
/* ------------------------------------------------------------------ */

const options: LanguageOptionDef[] = [
  {
    id: 'inputScheme',
    label: '輸入方案',
    defaultValue: 'quanpin',
    choices: [
      { value: 'quanpin', label: '全拼', description: '標準漢語拼音全拼輸入' },
      { value: 'flypy', label: '小鶴雙拼', description: '每字兩鍵（zh→V · ch→I · sh→U）' },
      { value: 'zrm', label: '自然碼', description: '經典雙拼鍵位（零聲母同小鶴）' },
      { value: 'mspy', label: '微軟雙拼', description: '系統原生雙拼（零聲母 O 引導，;＝ing）' },
      { value: 'sogou', label: '搜狗雙拼', description: '自然碼韻母＋零聲母 O 引導' },
    ],
  },
  {
    id: 'toneMode',
    label: '聲調模式',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無聲調', description: '僅輸入拼音或雙拼字母（ü 以 v 替代）' },
      { value: 'numbered', label: '數字聲調 (1–4)', description: '每音節後輸入聲調數字 1–4' },
    ],
  },
]

const keyboardProfile: KeyboardProfile = {
  kind: 'none',
}

const quanpinKeyCards: KeyCard[] = buildKeyCards()

function resolveChineseKeyboardProfile(opts?: Record<string, string>): KeyboardProfile {
  const scheme = opts?.inputScheme
  if (!isShuangpinScheme(scheme)) return keyboardProfile
  let cached = keyboardProfileCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeyboardProfile(scheme)
    keyboardProfileCache.set(scheme, cached)
  }
  return cached
}

function resolveChineseKeymapGroups(opts?: Record<string, string>): KeymapGroup[] {
  const scheme = opts?.inputScheme
  if (!isShuangpinScheme(scheme)) return keymapGroups
  let cached = keymapGroupsCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeymapGroups(scheme)
    keymapGroupsCache.set(scheme, cached)
  }
  return cached
}

function resolveChineseKeyCards(opts?: Record<string, string>): KeyCard[] {
  const scheme = opts?.inputScheme
  if (!isShuangpinScheme(scheme)) return quanpinKeyCards
  let cached = keyCardsCache.get(scheme)
  if (!cached) {
    cached = buildShuangpinKeyCards(scheme, shuangpinExampleSources)
    keyCardsCache.set(scheme, cached)
  }
  return cached
}

export const chineseAdapter: LanguagePlugin = {
  id: 'chinese',
  name: '中文',
  nativeEmblem: '拼',
  englishName: 'Chinese · HSK 1–9',
  tagline: '10,500 詞 · HSK 1→9 · 全拼與雙拼',
  color: '#0f6b64',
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
  defaultOptions: { inputScheme: 'quanpin', toneMode: 'toneless' },
  evaluate: chineseEvaluate,
  matches: chineseMatches,
  keyboardProfile,
  keymapGroups,
  keyCards: quanpinKeyCards,
  resolveTyping: resolveChineseTyping,
  resolveKeyboardProfile: resolveChineseKeyboardProfile,
  resolveKeymapGroups: resolveChineseKeymapGroups,
  resolveKeyCards: resolveChineseKeyCards,
}

export const chinesePlugin = chineseAdapter
