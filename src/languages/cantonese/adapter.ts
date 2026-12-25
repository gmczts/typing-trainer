/**
 * Cantonese plugin — supports two selectable double-pinyin schemes:
 * 1. `lichen` (default): LichenIME Zero-Conflict Cantonese Double Jyutping (`yue_double_jyutping`),
 *    strictly 2 keys per syllable (gw→Q · kw→R · ng→V · zero-initial→O) with optional 1–6 tones.
 * 2. `sgpb`: Legacy SGPB double-pinyin (rime-sg1pb3) with optional 1–9 tones (entering tones 7/8/9).
 *
 * Data: src/data/cantonese-words.json (10,500 items, compact columnar JSON built via
 * scripts/build-cantonese-vocab.py; indices 0..5999 locked verbatim).
 * Columns: w, jy (toned Jyutping), py (Mandarin pinyin), sg (toneless
 * SGPB code), sgt (toned SGPB code, 1-6 + entering tones 7/8/9),
 * bd (key breakdown, e.g. "V+O" or "G+A Z+B"), en, ex, exjy, exen.
 */
import sgpbKeymapUrl from '../../assets/sgpb-keymap.png'
import raw from '../../data/cantonese-words.json'
import {
  WORDS_PER_LEVEL,
  type CurriculumUnit,
  type EvaluationResult,
  type KeyCard,
  type KeyboardKeyCap,
  type KeyboardProfile,
  type KeymapGroup,
  type LanguageOptionDef,
  type LanguagePlugin,
  type Lexeme,
  type LinguisticNote,
  type TypingSegment,
} from '../../core/types'
import {
  buildLichenCantoneseKeyCards,
  buildLichenCantoneseKeyboardProfile,
  buildLichenCantoneseKeymapGroups,
  encodeWordLichenCantonese,
  type CantoneseInputScheme,
  type LichenCantoneseExampleSource,
} from './lichenDouble'

export interface CantoneseRow {
  w: string
  jy: string
  py: string
  sg: string
  sgt: string
  bd: string
  en: string
  ex: string | null
  exjy: string | null
  exen: string | null
}

interface CantonesePayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: string[][]
}

const payload = raw as unknown as CantonesePayload
const COL = {
  w: payload.keys.indexOf('w'),
  jy: payload.keys.indexOf('jy'),
  py: payload.keys.indexOf('py'),
  sg: payload.keys.indexOf('sg'),
  sgt: payload.keys.indexOf('sgt'),
  bd: payload.keys.indexOf('bd'),
  en: payload.keys.indexOf('en'),
  ex: payload.keys.indexOf('ex'),
  exjy: payload.keys.indexOf('exjy'),
  exen: payload.keys.indexOf('exen'),
}

const rows: CantoneseRow[] = payload.items.map((r) => ({
  w: r[COL.w] ?? '',
  jy: r[COL.jy] ?? '',
  py: r[COL.py] ?? '',
  sg: r[COL.sg] ?? '',
  sgt: r[COL.sgt] ?? '',
  bd: r[COL.bd] ?? '',
  en: r[COL.en] ?? '',
  ex: r[COL.ex] || null,
  exjy: r[COL.exjy] || null,
  exen: r[COL.exen] || null,
}))

/* ------------------------------------------------------------------ */
/* Curriculum units — frequency bands from columnar payload            */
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
/* Precomputed per-scheme typing targets (LichenIME & SGPB)            */
/* ------------------------------------------------------------------ */

function buildSgpbSegments(w: string, bd: string): TypingSegment[] {
  const chars = [...w]
  const tokens = bd.trim().split(/\s+/).filter(Boolean)
  return tokens.map((tok, i) => {
    const keys = tok
      .split('+')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean)
    return {
      label: chars[i] ?? tok,
      code: keys.join(''),
      keys,
    }
  })
}

const lichenTypingByIndex: Lexeme['typing'][] = rows.map((row) =>
  encodeWordLichenCantonese(row.w, row.jy),
)

const sgpbTypingByIndex: Lexeme['typing'][] = rows.map((row) => ({
  canonical: row.sg,
  displayAnswer: row.sg,
  strictAnswer: row.sgt,
  breakdown: row.bd,
  segments: buildSgpbSegments(row.w, row.bd),
}))

function activeSchemeOf(options?: Record<string, string>): CantoneseInputScheme {
  return options?.inputScheme === 'sgpb' ? 'sgpb' : 'lichen'
}

export function resolveCantoneseTyping(
  word: Lexeme,
  options?: Record<string, string>,
): Lexeme['typing'] {
  if (activeSchemeOf(options) === 'sgpb') {
    return sgpbTypingByIndex[word.index] ?? word.typing
  }
  return lichenTypingByIndex[word.index] ?? word.typing
}

const ENTERING_TONE_LABELS: Record<string, string> = {
  '7': '7 陰入（粵拼 1 聲 -p/-t/-k）',
  '8': '8 中入（粵拼 3 聲 -p/-t/-k）',
  '9': '9 陽入（粵拼 6 聲 -p/-t/-k）',
}

function buildLinguisticNote(
  row: CantoneseRow,
  lichenTyping: Lexeme['typing'],
): LinguisticNote | undefined {
  const syls = row.jy.trim().split(/\s+/).filter(Boolean)
  const hasZeroInitOrNasal = syls.some((s) => /^(m|ng|[aeiouy])[1-6]?$/i.test(s))
  const enteringDigits = [...new Set(row.sgt.match(/[789]/g) ?? [])]

  if (hasZeroInitOrNasal && [...row.w].length === 1) {
    return {
      kind: 'usage',
      badge: '零聲母 O 引導',
      title: `${row.w}（${row.jy}）→ ${lichenTyping.breakdown ?? lichenTyping.canonical.toUpperCase()}`,
      body: `LichenIME 粵語雙拼中，零聲母與獨立鼻音字一律以 O 引導（如唔 om、五 ov、愛 ol、安 oh），維持每字固定兩鍵零衝突。`,
    }
  }

  if (enteringDigits.length > 0) {
    const toneDesc = enteringDigits.map((d) => ENTERING_TONE_LABELS[d]).join('；')
    return {
      kind: 'tone',
      badge: `入聲韻尾`,
      title: `LichenIME：${lichenTyping.strictAnswer}｜SGPB 九聲：${row.sgt}`,
      body: `本詞含入聲塞音韻尾（-p／-t／-k）：LichenIME 粵雙直接沿用粵拼 1／3／6 聲；若切換至 SGPB 九聲模式則使用 ${toneDesc}。`,
    }
  }

  return undefined
}

function toLexeme(row: CantoneseRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const lichenTyping = lichenTypingByIndex[index]
  return {
    id: `cantonese:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForIndex(index),
    script: {
      text: row.w,
      lang: 'zh-HK',
    },
    phonetics: {
      primary: row.jy,
      primaryKind: '粵拼',
      secondary: row.py,
      secondaryKind: '普通話',
    },
    glosses: {
      primary: row.en,
    },
    example: row.ex
      ? {
          text: row.ex,
          reading: row.exjy ?? undefined,
          translation: row.exen ?? undefined,
        }
      : undefined,
    linguisticNote: buildLinguisticNote(row, lichenTyping),
    typing: lichenTyping,
    searchText: [
      row.w,
      row.jy,
      row.py,
      lichenTyping.canonical,
      lichenTyping.strictAnswer ?? '',
      row.sg,
      row.sgt,
      row.en,
      row.ex ?? '',
      row.exjy ?? '',
    ]
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)

/* ------------------------------------------------------------------ */
/* Live evaluation & matching (toneless + toned across both schemes)   */
/* ------------------------------------------------------------------ */

function commonPrefixLength(a: string, b: string): number {
  const len = Math.min(a.length, b.length)
  let i = 0
  while (i < len && a[i] === b[i]) i++
  return i
}

export function cantoneseEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const toneMode = options?.toneMode ?? 'toneless'
  const activeTyping = resolveCantoneseTyping(word, options)
  const v = input.trim().toLowerCase().replace(/\s+/g, '')
  const canonical = activeTyping.canonical
  const strict = activeTyping.strictAnswer ?? canonical

  if (toneMode === 'toned') {
    if (v.length === 0) {
      return {
        status: 'prefix',
        matchedLength: 0,
        targetLength: strict.length,
        expectedKeys: strict[0] ? [{ key: strict[0] }] : undefined,
      }
    }
    if (strict.startsWith(v)) {
      if (v.length === strict.length) {
        return {
          status: 'match',
          matchedLength: strict.length,
          targetLength: strict.length,
        }
      }
      return {
        status: 'prefix',
        matchedLength: v.length,
        targetLength: strict.length,
        expectedKeys: [{ key: strict[v.length] }],
      }
    }
    const lcp = commonPrefixLength(v, strict)
    return {
      status: 'mismatch',
      matchedLength: lcp,
      targetLength: strict.length,
      expectedKeys: lcp < strict.length ? [{ key: strict[lcp] }] : undefined,
    }
  }

  // Toneless mode: accept canonical as primary target, and also allow exact/prefix toned strictAnswer
  if (v.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: canonical.length,
      expectedKeys: canonical[0] ? [{ key: canonical[0] }] : undefined,
    }
  }

  if (canonical.startsWith(v)) {
    if (v.length === canonical.length) {
      return {
        status: 'match',
        matchedLength: canonical.length,
        targetLength: canonical.length,
      }
    }
    return {
      status: 'prefix',
      matchedLength: v.length,
      targetLength: canonical.length,
      expectedKeys: [{ key: canonical[v.length] }],
    }
  }

  if (strict.startsWith(v)) {
    if (v.length === strict.length) {
      return {
        status: 'match',
        matchedLength: strict.length,
        targetLength: strict.length,
      }
    }
    return {
      status: 'prefix',
      matchedLength: v.length,
      targetLength: strict.length,
      expectedKeys: [{ key: strict[v.length] }],
    }
  }

  const stripped = v.replace(/[1-9]/g, '')
  if (stripped !== v && stripped === canonical && v === strict) {
    return {
      status: 'match',
      matchedLength: strict.length,
      targetLength: strict.length,
    }
  }

  const lcp = commonPrefixLength(v, canonical)
  return {
    status: 'mismatch',
    matchedLength: lcp,
    targetLength: canonical.length,
    expectedKeys: lcp < canonical.length ? [{ key: canonical[lcp] }] : undefined,
  }
}

export function cantoneseMatches(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): boolean {
  return cantoneseEvaluate(input, word, options).status === 'match'
}

/* ------------------------------------------------------------------ */
/* Keymaps, Keyboard Profiles & 26-Key Flashcards (LichenIME + SGPB)   */
/* ------------------------------------------------------------------ */

const SGPB_INITIALS: [string, string][] = [
  ['b', 'b'], ['c', 'c'], ['d', 'd'], ['f', 'f'], ['g', 'g'], ['h', 'h'],
  ['j', 'j'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['p', 'p'],
  ['r', 'gw'], ['s', 's'], ['t', 't'], ['u', 'kw'], ['v', 'ng'], ['w', 'w'], ['z', 'z'],
]

const SGPB_FINAL_GROUPS: { title: string; subtitle: string; finals: [string, string][] }[] = [
  {
    title: '韻母 · a 韻',
    subtitle: 'aa / aai / aau / an / aan / aam / aak',
    finals: [
      ['a', 'aa'], ['w', 'aai'], ['q', 'aau'], ['s', 'an · at'],
      ['z', 'aan · aat'], ['x', 'aam · aap'], ['c', 'aak · aang · ak · ang'],
    ],
  },
  {
    title: '韻母 · e / i 韻',
    subtitle: 'e / ei / ai / iu / eoi / in / ing / im',
    finals: [
      ['e', 'e'], ['i', 'ei · i'], ['f', 'ai'], ['k', 'iu'],
      ['j', 'eoi · ui'], ['h', 'in · it'], ['b', 'ek · eng · ik · ing'],
      ['l', 'im · ip'],
    ],
  },
  {
    title: '韻母 · o 韻',
    subtitle: 'o / oi / oek / ok / eon',
    finals: [
      ['o', 'o'], ['p', 'oi'], ['g', 'oek · oeng'], ['m', 'ok · ong'],
      ['t', 'eon · eot · on · ot'],
    ],
  },
  {
    title: '韻母 · u 韻',
    subtitle: 'ou / au / un / uk',
    finals: [
      ['u', 'ou · u'], ['d', 'au'], ['r', 'un · ut · yun · yut'], ['n', 'uk · ung'],
    ],
  },
  {
    title: '韻母 · 其他',
    subtitle: 'am / oe',
    finals: [['v', 'am · ap'], ['y', 'oe · yu']],
  },
]

const sgpbInitialMap = new Map(SGPB_INITIALS)
const sgpbFinalMap = new Map<string, string>()
for (const g of SGPB_FINAL_GROUPS) {
  for (const [k, s] of g.finals) sgpbFinalMap.set(k, s)
}

const sgpbKeyboardCaps: Record<string, KeyboardKeyCap> = {}
for (const key of 'abcdefghijklmnopqrstuvwxyz') {
  sgpbKeyboardCaps[key] = {
    top: sgpbInitialMap.get(key),
    bottom: sgpbFinalMap.get(key),
  }
}

const sgpbKeyboardProfile: KeyboardProfile = {
  kind: 'qwerty-dual',
  caps: sgpbKeyboardCaps,
  referenceImageUrl: sgpbKeymapUrl,
  referenceImageAlt: 'SGPB 粵語雙拼完整鍵位圖',
  legend: 'SGPB 雙拼 · 上行聲母（gw→R · kw→U · ng→V）｜下行韻母家族',
}

const sgpbKeymapGroups: KeymapGroup[] = [
  {
    title: '聲母（SGPB）',
    subtitle: '鍵位即聲母本身，例外：gw → R，kw → U，ng → V（零聲母與單鍵簡碼無需按聲母鍵）',
    keys: SGPB_INITIALS.map(([key, sound]) => ({
      key,
      label: sound,
      sounds: [sound],
      note: '聲母',
    })),
  },
  ...SGPB_FINAL_GROUPS.map((g) => ({
    title: g.title,
    subtitle: g.subtitle,
    keys: g.finals.map(([key, sound]) => ({
      key,
      label: sound,
      sounds: sound.split(' · '),
      note: '韻母',
    })),
  })),
]

function buildSgpbKeyCards(): KeyCard[] {
  const singleChar = rows.filter((r) => [...r.w].length === 1)
  const shortcutCount = singleChar.filter((r) => r.sg.length === 1).length

  return 'abcdefghijklmnopqrstuvwxyz'.split('').map((key) => {
    const upper = key.toUpperCase()
    const initSound = sgpbInitialMap.get(key)
    const finSound = sgpbFinalMap.get(key)

    const roles: string[] = []
    if (initSound) roles.push(`聲母 ${initSound}`)
    if (finSound) roles.push(`韻母 ${finSound}`)

    const initEx = singleChar
      .filter((r) => r.bd.startsWith(`${upper}+`))
      .slice(0, 2)
      .map((r) => ({ word: `${r.w} ${r.jy}（聲）`, code: r.sg }))

    const finEx = singleChar
      .filter((r) => r.bd.endsWith(`+${upper}`))
      .slice(0, 2)
      .map((r) => ({ word: `${r.w} ${r.jy}（韻）`, code: r.sg }))

    const shortcutEx = singleChar
      .filter((r) => r.bd === upper)
      .slice(0, 1)
      .map((r) => ({ word: `${r.w} ${r.jy}（簡碼）`, code: r.sg }))

    const examples = [...initEx, ...finEx, ...shortcutEx]

    const bodyParts: string[] = []
    if (initSound && finSound) {
      bodyParts.push(
        `「${upper}」鍵同時擔任聲母 ${initSound} 與韻母 ${finSound}。身份由按鍵順序決定：首鍵為聲母，次鍵為韻母。`,
      )
    } else if (initSound) {
      bodyParts.push(`「${upper}」鍵代表聲母 ${initSound}。`)
    } else if (finSound) {
      bodyParts.push(`「${upper}」鍵代表韻母 ${finSound}（無對應聲母）。`)
    }

    if (shortcutEx.length > 0) {
      bodyParts.push(
        `本詞庫共收錄 ${shortcutCount} 個單鍵簡碼字（如「${shortcutEx[0].word.split(' ')[0]}」直按 ${upper}），遇零聲母或自成音節字可單鍵輸出。`,
      )
    }

    return {
      key: upper,
      title: roles.join(' · ') || upper,
      body: bodyParts.join(' '),
      examples,
    }
  })
}

const lichenSingleCharExamples: LichenCantoneseExampleSource[] = rows
  .map((r, idx) => ({
    w: r.w,
    jy: r.jy,
    code: lichenTypingByIndex[idx].canonical,
    breakdown: lichenTypingByIndex[idx].breakdown ?? '',
  }))
  .filter((r) => [...r.w].length === 1)

const lichenKeyboardProfile: KeyboardProfile = buildLichenCantoneseKeyboardProfile()
const lichenKeymapGroups: KeymapGroup[] = buildLichenCantoneseKeymapGroups()
const lichenKeyCards: KeyCard[] = buildLichenCantoneseKeyCards(lichenSingleCharExamples)
const sgpbKeyCards: KeyCard[] = buildSgpbKeyCards()

function resolveCantoneseKeyboardProfile(options?: Record<string, string>): KeyboardProfile {
  return activeSchemeOf(options) === 'sgpb' ? sgpbKeyboardProfile : lichenKeyboardProfile
}

function resolveCantoneseKeymapGroups(options?: Record<string, string>): KeymapGroup[] {
  return activeSchemeOf(options) === 'sgpb' ? sgpbKeymapGroups : lichenKeymapGroups
}

function resolveCantoneseKeyCards(options?: Record<string, string>): KeyCard[] {
  return activeSchemeOf(options) === 'sgpb' ? sgpbKeyCards : lichenKeyCards
}

/* ------------------------------------------------------------------ */
/* Practice options & plugin export                                    */
/* ------------------------------------------------------------------ */

const options: LanguageOptionDef[] = [
  {
    id: 'inputScheme',
    label: '雙拼方案',
    defaultValue: 'lichen',
    choices: [
      {
        value: 'lichen',
        label: 'LichenIME 粵語雙拼',
        description: '每字兩鍵零衝突（gw→Q · kw→R · ng→V · 零聲母→O）',
      },
      {
        value: 'sgpb',
        label: 'SGPB 雙拼',
        description: 'rime-sg1pb3 方案（gw→R · kw→U · ng→V · 含九聲入聲 7–9）',
      },
    ],
  },
  {
    id: 'toneMode',
    label: '聲調模式',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無調', description: '僅輸入聲母與韻母鍵位' },
      { value: 'toned', label: '帶調', description: 'LichenIME 補 1–6 粵拼聲調；SGPB 補 1–9（含入聲 7–9）' },
    ],
  },
]

export const cantoneseAdapter: LanguagePlugin = {
  id: 'cantonese',
  name: '粵語',
  nativeEmblem: '粵',
  englishName: 'Cantonese · LichenIME 粵語雙拼',
  tagline: '10,500 個常用詞 · LichenIME 粵語雙拼／SGPB · 粵拼聲調',
  color: '#c9381f',
  speechLang: 'zh-HK',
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
  defaultOptions: { inputScheme: 'lichen', toneMode: 'toneless' },
  evaluate: cantoneseEvaluate,
  matches: cantoneseMatches,
  keyboardProfile: lichenKeyboardProfile,
  keymapGroups: lichenKeymapGroups,
  keyCards: lichenKeyCards,
  resolveTyping: resolveCantoneseTyping,
  resolveKeyboardProfile: resolveCantoneseKeyboardProfile,
  resolveKeymapGroups: resolveCantoneseKeymapGroups,
  resolveKeyCards: resolveCantoneseKeyCards,
}

export const cantonesePlugin = cantoneseAdapter
