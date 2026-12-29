/**
 * Cantonese plugin — supports 6 selectable input schemes:
 * 1. `lichen`        (default): LichenIME Cantonese Double Jyutping v1 (`yue_double_jyutping`)
 * 2. `lichen-v2-int`: LichenIME Cantonese Double Jyutping v2・穩健升級 (`yue_double_v2_int`)
 * 3. `lichen-v2-low`: LichenIME Cantonese Double Jyutping v2・極低重碼 (`yue_double_v2_low`)
 * 4. `lichen-v2-erg`: LichenIME Cantonese Double Jyutping v2・極致工學 (`yue_double_v2_erg`)
 * 5. `jyutping`:      Full LSHK Jyutping (`yue_jyutping`, toneless or 1–6 tones)
 * 6. `sgpb`:          Legacy SGPB double-pinyin (rime-sg1pb3) with optional 1–9 tones (entering tones 7/8/9)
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
  evaluateLichenCantoneseInput,
  isLichenCantoneseScheme,
  LICHEN_CANTONESE_SCHEMES,
  type CantoneseInputScheme,
  type LichenCantoneseExampleSource,
  type LichenCantoneseSchemeId,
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
/* Lazy per-scheme typing caches (LichenIME v1/v2, Jyutping & SGPB)    */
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

function encodeWordFullJyutping(wordText: string, jyutping: string): Lexeme['typing'] {
  const chars = [...wordText]
  const syllables = jyutping
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
  const tonelessParts: string[] = []
  const tonedParts: string[] = []
  const segments: TypingSegment[] = []

  syllables.forEach((syl, idx) => {
    const m = syl.match(/^([a-z]+)([1-6]?)$/)
    const plain = m ? m[1]! : syl.replace(/[^a-z]/g, '')
    const tone = m ? (m[2] ?? '') : ''
    tonelessParts.push(plain)
    tonedParts.push(`${plain}${tone}`)
    segments.push({
      label: chars[idx] ?? plain,
      code: plain,
    })
  })

  const canonical = tonelessParts.join('')
  return {
    canonical,
    displayAnswer: canonical,
    strictAnswer: tonedParts.join(''),
    breakdown: tonelessParts.join(' '),
    segments,
  }
}

const lichenTypingByIndex: Lexeme['typing'][] = rows.map((row) =>
  encodeWordLichenCantonese(row.w, row.jy, 'lichen'),
)

const typingTableCache = new Map<CantoneseInputScheme, Lexeme['typing'][]>()
typingTableCache.set('lichen', lichenTypingByIndex)

function getTypingTableForScheme(scheme: CantoneseInputScheme): Lexeme['typing'][] {
  let cached = typingTableCache.get(scheme)
  if (cached) return cached

  if (scheme === 'sgpb') {
    cached = rows.map((row) => ({
      canonical: row.sg,
      displayAnswer: row.sg,
      strictAnswer: row.sgt,
      breakdown: row.bd,
      segments: buildSgpbSegments(row.w, row.bd),
    }))
  } else if (scheme === 'jyutping') {
    cached = rows.map((row) => encodeWordFullJyutping(row.w, row.jy))
  } else {
    cached = rows.map((row) => encodeWordLichenCantonese(row.w, row.jy, scheme))
  }

  typingTableCache.set(scheme, cached)
  return cached
}

export function activeCantoneseSchemeOf(options?: Record<string, string>): CantoneseInputScheme {
  const rawScheme = options?.inputScheme
  if (rawScheme === 'sgpb' || rawScheme === 'jyutping' || isLichenCantoneseScheme(rawScheme)) {
    return rawScheme
  }
  return 'lichen'
}

export function resolveCantoneseTyping(
  word: Lexeme,
  options?: Record<string, string>,
): Lexeme['typing'] {
  const scheme = activeCantoneseSchemeOf(options)
  const table = getTypingTableForScheme(scheme)
  return table[word.index] ?? word.typing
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
      title: `${row.w}（${row.jy}）→ 經典 ${lichenTyping.breakdown ?? lichenTyping.canonical.toUpperCase()}`,
      body: 'LichenIME 粵語雙拼（v1／v2 全系列）中，零聲母與獨立鼻音字一律以 O 鍵引導，維持每字固定兩鍵零衝突。',
    }
  }

  if (enteringDigits.length > 0) {
    const toneDesc = enteringDigits.map((d) => ENTERING_TONE_LABELS[d]).join('；')
    return {
      kind: 'tone',
      badge: '入聲韻尾',
      title: `粵拼 1–6 聲：${row.jy}｜SGPB 九聲：${row.sgt}`,
      body: `本詞含入聲塞音韻尾（-p／-t／-k）：LichenIME 粵雙 v1／v2 與粵拼全拼均沿用粵拼 1／3／6 聲；若切換至 SGPB 九聲模式則使用 ${toneDesc}。`,
    }
  }

  return undefined
}

function toLexeme(row: CantoneseRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  const lichenTyping = lichenTypingByIndex[index]!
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
/* Live evaluation & matching (toneless + toned across all 6 schemes)  */
/* ------------------------------------------------------------------ */

function commonPrefixLength(a: string, b: string): number {
  const len = Math.min(a.length, b.length)
  let i = 0
  while (i < len && a[i] === b[i]) i++
  return i
}

const HAS_CJK_RE = /[\u3400-\u9fff]/

function evaluateDirectHanziCommit(input: string, wordText: string): EvaluationResult {
  const inputChars = [...input.trim().replace(/\s+/g, '')]
  const targetChars = [...wordText.trim()]
  const targetLength = targetChars.length
  let matched = 0
  while (
    matched < inputChars.length &&
    matched < targetLength &&
    inputChars[matched] === targetChars[matched]
  ) {
    matched++
  }

  if (matched === inputChars.length) {
    if (matched === targetLength) {
      return { status: 'match', matchedLength: targetLength, targetLength }
    }
    return { status: 'prefix', matchedLength: matched, targetLength }
  }
  return { status: 'mismatch', matchedLength: matched, targetLength }
}

export function cantoneseEvaluate(
  input: string,
  word: Lexeme,
  options?: Record<string, string>,
): EvaluationResult {
  const scheme = activeCantoneseSchemeOf(options)
  const toneMode = options?.toneMode ?? 'toneless'
  const rawTrimmed = input.trim()

  // Allow mobile OS Cantonese IME (e.g. LichenIME 粵雙3 in Chinese mode) to commit target Hanzi directly in toneless mode
  if (toneMode !== 'toned' && rawTrimmed.length > 0 && HAS_CJK_RE.test(rawTrimmed)) {
    return evaluateDirectHanziCommit(rawTrimmed, word.script.text)
  }

  // LichenIME v1/v2 Cantonese Double Jyutping: accept canonical + all Rime derive aliases (y->j, mm, vv/ii, vowel double-tap)
  if (isLichenCantoneseScheme(scheme) && word.phonetics.primary) {
    const res = evaluateLichenCantoneseInput(
      rawTrimmed,
      word.phonetics.primary,
      scheme,
      toneMode === 'toned',
    )
    return {
      status: res.status,
      matchedLength: res.matchedLength,
      targetLength: res.targetLength,
      expectedKeys: res.expectedKey ? [{ key: res.expectedKey }] : undefined,
    }
  }

  const activeTyping = resolveCantoneseTyping(word, options)
  const v = rawTrimmed.toLowerCase().replace(/\s+/g, '')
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
        expectedKeys: [{ key: strict[v.length]! }],
      }
    }
    const lcp = commonPrefixLength(v, strict)
    return {
      status: 'mismatch',
      matchedLength: lcp,
      targetLength: strict.length,
      expectedKeys: lcp < strict.length ? [{ key: strict[lcp]! }] : undefined,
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
      expectedKeys: [{ key: canonical[v.length]! }],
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
      expectedKeys: [{ key: strict[v.length]! }],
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
    expectedKeys: lcp < canonical.length ? [{ key: canonical[lcp]! }] : undefined,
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
/* Keymaps, Keyboard Profiles & 26-Key Flashcards                      */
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
  const bottom = sgpbFinalMap.get(key)
  const toks = bottom ? bottom.split(' · ').filter(Boolean) : []
  const bottomLines =
    toks.length >= 3
      ? [toks.slice(0, 2).join(' '), toks.slice(2).join(' ')]
      : toks.length > 0
        ? [toks.join(' ')]
        : undefined
  sgpbKeyboardCaps[key] = {
    top: sgpbInitialMap.get(key),
    bottom,
    bottomLines,
  }
}

const sgpbKeyboardProfile: KeyboardProfile = {
  kind: 'qwerty-dual',
  caps: sgpbKeyboardCaps,
  finalColorFamily: 'cantonese',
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
        `本詞庫共收錄 ${shortcutCount} 個單鍵簡碼字（如「${shortcutEx[0]!.word.split(' ')[0]}」直按 ${upper}），遇零聲母或自成音節字可單鍵輸出。`,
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

/* ------------------------------------------------------------------ */
/* Full Jyutping (LSHK) reference tables & flashcards                  */
/* ------------------------------------------------------------------ */

const jyutpingKeyboardProfile: KeyboardProfile = {
  kind: 'none',
}

const JYUTPING_INITIALS = [
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'ng', 'h', 'gw', 'kw', 'w',
  'z', 'c', 's', 'j',
] as const

const jyutpingKeymapGroups: KeymapGroup[] = [
  {
    title: '香港語言學學會粵拼 · 19 聲母',
    subtitle: '注意舌葉音寫作 z / c / s，半元音寫作 j（非 y），圓唇舌根音為 gw / kw',
    keys: JYUTPING_INITIALS.map((s) => ({ key: s, label: s, sounds: [s], note: '聲母' })),
  },
  {
    title: '粵拼核心韻腹與長短對立',
    subtitle: 'aa（長）vs a（短）、oe（長）vs eo（短）、yu（圓唇前元音）',
    keys: [
      { key: 'aa', label: 'aa · aai · aan · aat · aau · aam · aap · aang · aak', sounds: ['長 a'] },
      { key: 'a', label: 'ai · an · at · au · am · ap · ang · ak', sounds: ['短 a'] },
      { key: 'e', label: 'e · ei · eng · ek', sounds: ['e 韻'] },
      { key: 'i', label: 'i · iu · im · in · ing · ip · it · ik', sounds: ['i 韻'] },
      { key: 'o', label: 'o · oi · ou · on · ong · ot · ok', sounds: ['o 韻'] },
      { key: 'oe / eo', label: 'oe · oeng · oek ｜ eoi · eon · eot', sounds: ['圓唇中元音'] },
      { key: 'u / yu', label: 'u · ui · un · ung · ut · uk ｜ yu · yun · yut', sounds: ['u / yu 韻'] },
    ],
  },
  {
    title: '粵語九聲六調（數字 1–6）',
    subtitle: '第 1、3、6 聲搭配 -p / -t / -k 塞音韻尾即為陰入、中入、陽入',
    keys: [
      { key: '1', label: '陰平 55（詩 si1 · 色 sik1）', sounds: ['高平／高降'] },
      { key: '2', label: '陰上 35（史 si2）', sounds: ['高升'] },
      { key: '3', label: '陰去 33（試 si3 · 錫 sek3）', sounds: ['中平'] },
      { key: '4', label: '陽平 21（時 si4）', sounds: ['低降'] },
      { key: '5', label: '陽上 23（市 si5）', sounds: ['低升'] },
      { key: '6', label: '陽去 22（事 si6 · 食 sik6）', sounds: ['低平'] },
    ],
  },
]

const jyutpingKeyCards: KeyCard[] = [
  {
    key: 'aa / a',
    title: '長短元音對立：aa（開長）vs. a（央短）',
    body: '粵拼中「aa」代表長元音（如街 gaai1、山 saan1、三 saam1），「a」代表短元音（如雞 gai1、新 san1、心 sam1）。單韻母「家」亦寫作 gaa1。',
    examples: [
      { word: '家 gaa1 · 街 gaai1', code: 'gaa / gaai' },
      { word: '雞 gai1 · 心 sam1', code: 'gai / sam' },
    ],
  },
  {
    key: 'j / z / c',
    title: '粵拼特殊聲母：j＝[j] · z＝[ts] · c＝[tsʰ]',
    body: '粵拼以 j 代表硬顎近音（如日 jat6、月 jyut6，切勿寫成 y）；送氣與不送氣塞擦音分別為 c（茶 caa4）與 z（早 zou2）。',
    examples: [
      { word: '日 jat6 · 一 jat1', code: 'jat' },
      { word: '早 zou2 · 茶 caa4', code: 'zou / caa' },
    ],
  },
  {
    key: 'oe / eo / yu',
    title: '圓唇前中元音：oe · eo · yu',
    body: 'oe 配零尾或 -ng/-k（如香 hoeng1、腳 goek3）；eo 配 -i/-n/-t（如水 seoi2、信 seon3、出 ceot1）；yu 對應普通話 ü（如書 syu1、月 jyut6）。',
    examples: [
      { word: '香 hoeng1 · 水 seoi2', code: 'hoeng / seoi' },
      { word: '書 syu1 · 月 jyut6', code: 'syu / jyut' },
    ],
  },
  {
    key: '-p / -t / -k',
    title: '中古入聲塞音韻尾與六調標記',
    body: '粵語完整保留 -p（雙唇）、-t（舌尖）、-k（舌根）三組唯閉塞音韻尾，與鼻音尾 -m / -n / -ng 嚴格成對，標調沿用 1（陰入）、3（中入）、6（陽入）。',
    examples: [
      { word: '十 sap6 · 一 jat1 · 食 sik6', code: 'sap6 / jat1 / sik6' },
      { word: '香港 hoeng1 gong2', code: 'hoeng1gong2' },
    ],
  },
]

/* ------------------------------------------------------------------ */
/* Per-scheme profile / keymap / keyCard lazy caches                   */
/* ------------------------------------------------------------------ */

const lichenKeyboardProfileCache = new Map<LichenCantoneseSchemeId, KeyboardProfile>()
const lichenKeymapGroupsCache = new Map<LichenCantoneseSchemeId, KeymapGroup[]>()
const lichenKeyCardsCache = new Map<LichenCantoneseSchemeId, KeyCard[]>()

function getLichenKeyboardProfile(scheme: LichenCantoneseSchemeId): KeyboardProfile {
  let cached = lichenKeyboardProfileCache.get(scheme)
  if (!cached) {
    cached = buildLichenCantoneseKeyboardProfile(scheme)
    lichenKeyboardProfileCache.set(scheme, cached)
  }
  return cached
}

function getLichenKeymapGroups(scheme: LichenCantoneseSchemeId): KeymapGroup[] {
  let cached = lichenKeymapGroupsCache.get(scheme)
  if (!cached) {
    cached = buildLichenCantoneseKeymapGroups(scheme)
    lichenKeymapGroupsCache.set(scheme, cached)
  }
  return cached
}

function getLichenKeyCards(scheme: LichenCantoneseSchemeId): KeyCard[] {
  let cached = lichenKeyCardsCache.get(scheme)
  if (!cached) {
    const typingTable = getTypingTableForScheme(scheme)
    const examples: LichenCantoneseExampleSource[] = rows
      .map((r, idx) => ({
        w: r.w,
        jy: r.jy,
        code: typingTable[idx]!.canonical,
        breakdown: typingTable[idx]!.breakdown ?? '',
      }))
      .filter((r) => [...r.w].length === 1)
    cached = buildLichenCantoneseKeyCards(examples, scheme)
    lichenKeyCardsCache.set(scheme, cached)
  }
  return cached
}

const defaultLichenKeyboardProfile: KeyboardProfile = getLichenKeyboardProfile('lichen')
const defaultLichenKeymapGroups: KeymapGroup[] = getLichenKeymapGroups('lichen')
const defaultLichenKeyCards: KeyCard[] = getLichenKeyCards('lichen')
let sgpbKeyCardsCache: KeyCard[] | null = null

function resolveCantoneseKeyboardProfile(options?: Record<string, string>): KeyboardProfile {
  const scheme = activeCantoneseSchemeOf(options)
  if (scheme === 'sgpb') return sgpbKeyboardProfile
  if (scheme === 'jyutping') return jyutpingKeyboardProfile
  return getLichenKeyboardProfile(scheme)
}

function resolveCantoneseKeymapGroups(options?: Record<string, string>): KeymapGroup[] {
  const scheme = activeCantoneseSchemeOf(options)
  if (scheme === 'sgpb') return sgpbKeymapGroups
  if (scheme === 'jyutping') return jyutpingKeymapGroups
  return getLichenKeymapGroups(scheme)
}

function resolveCantoneseKeyCards(options?: Record<string, string>): KeyCard[] {
  const scheme = activeCantoneseSchemeOf(options)
  if (scheme === 'sgpb') {
    if (!sgpbKeyCardsCache) sgpbKeyCardsCache = buildSgpbKeyCards()
    return sgpbKeyCardsCache
  }
  if (scheme === 'jyutping') return jyutpingKeyCards
  return getLichenKeyCards(scheme)
}

/* ------------------------------------------------------------------ */
/* Practice options & plugin export                                    */
/* ------------------------------------------------------------------ */

const options: LanguageOptionDef[] = [
  {
    id: 'inputScheme',
    label: '粵拼方案',
    defaultValue: 'lichen',
    choices: [
      {
        value: 'lichen',
        label: LICHEN_CANTONESE_SCHEMES.lichen.shortLabel,
        description: LICHEN_CANTONESE_SCHEMES.lichen.description,
      },
      {
        value: 'lichen-v2-int',
        label: LICHEN_CANTONESE_SCHEMES['lichen-v2-int'].shortLabel,
        description: LICHEN_CANTONESE_SCHEMES['lichen-v2-int'].description,
      },
      {
        value: 'lichen-v2-low',
        label: LICHEN_CANTONESE_SCHEMES['lichen-v2-low'].shortLabel,
        description: LICHEN_CANTONESE_SCHEMES['lichen-v2-low'].description,
      },
      {
        value: 'lichen-v2-erg',
        label: LICHEN_CANTONESE_SCHEMES['lichen-v2-erg'].shortLabel,
        description: LICHEN_CANTONESE_SCHEMES['lichen-v2-erg'].description,
      },
      {
        value: 'jyutping',
        label: '粵拼全拼',
        description: '香港語言學學會 Jyutping 全拼（無調或 1–6 聲）',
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
      { value: 'toneless', label: '無調', description: '僅輸入聲母與韻母字母' },
      {
        value: 'toned',
        label: '帶調',
        description: 'LichenIME 粵雙 v1/v2 與粵拼全拼補 1–6 聲；SGPB 補 1–9（含入聲 7–9）',
      },
    ],
  },
]

export const cantoneseAdapter: LanguagePlugin = {
  id: 'cantonese',
  name: '粵語',
  nativeEmblem: '粵',
  englishName: 'Cantonese · LichenIME 粵語雙拼',
  tagline: '10,500 個常用詞 · LichenIME 粵雙 v1/v2・粵拼全拼・SGPB · 聲調練習',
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
  keyboardProfile: defaultLichenKeyboardProfile,
  keymapGroups: defaultLichenKeymapGroups,
  keyCards: defaultLichenKeyCards,
  resolveTyping: resolveCantoneseTyping,
  resolveKeyboardProfile: resolveCantoneseKeyboardProfile,
  resolveKeymapGroups: resolveCantoneseKeymapGroups,
  resolveKeyCards: resolveCantoneseKeyCards,
}

export const cantonesePlugin = cantoneseAdapter
