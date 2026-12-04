/**
 * Cantonese plugin — SGPB double-pinyin (rime-sg1pb3).
 *
 * Data: src/data/cantonese-words.json (6,000 items, verbatim copy).
 * Row fields: w, jy (toned Jyutping), py (Mandarin pinyin), sg (toneless
 * SGPB code), sgt (toned SGPB code, 1-6 + entering tones 7/8/9),
 * bd (key breakdown, e.g. "V+O" or "G+A Z+B"), en, ex, exjy, exen, f.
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
  f: number
}

const data = raw as unknown as { items: CantoneseRow[] }
const rows = data.items

/* ------------------------------------------------------------------ */
/* Curriculum units — frequency bands across 6,000 words (600 levels)  */
/* ------------------------------------------------------------------ */

const UNITS: CurriculumUnit[] = [
  {
    id: 'core-500',
    title: '核心 500',
    subtitle: '最高頻粵語日常字詞（第 1–50 關）',
    levelStart: 1,
    levelEnd: 50,
    count: Math.min(500, rows.length),
  },
  {
    id: 'common-1500',
    title: '常用 1,500',
    subtitle: '生活口語與常見短語（第 51–150 關）',
    levelStart: 51,
    levelEnd: 150,
    count: Math.max(0, Math.min(1500, rows.length) - 500),
  },
  {
    id: 'intermediate-3000',
    title: '進階 3,000',
    subtitle: '進階詞彙與雙字複合詞（第 151–300 關）',
    levelStart: 151,
    levelEnd: 300,
    count: Math.max(0, Math.min(3000, rows.length) - 1500),
  },
  {
    id: 'advanced-6000',
    title: '高階 6,000',
    subtitle: '完整詞庫高階覆蓋（第 301–600 關）',
    levelStart: 301,
    levelEnd: Math.ceil(rows.length / WORDS_PER_LEVEL),
    count: Math.max(0, rows.length - 3000),
  },
]

function unitIdForLevel(level: number): string {
  for (const u of UNITS) {
    if (level >= u.levelStart && level <= u.levelEnd) return u.id
  }
  return UNITS[UNITS.length - 1]?.id ?? 'core-500'
}

/* ------------------------------------------------------------------ */
/* Lexeme construction                                                 */
/* ------------------------------------------------------------------ */

function buildSegments(w: string, bd: string): TypingSegment[] {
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

const ENTERING_TONE_LABELS: Record<string, string> = {
  '7': '7 陰入（對應粵拼 1 聲 -p/-t/-k）',
  '8': '8 中入（對應粵拼 3 聲 -p/-t/-k）',
  '9': '9 陽入（對應粵拼 6 聲 -p/-t/-k）',
}

function buildLinguisticNote(row: CantoneseRow): LinguisticNote | undefined {
  const isSingleKeyShortcut = row.sg.length === 1 && [...row.w].length === 1
  const enteringDigits = [...new Set(row.sgt.match(/[789]/g) ?? [])]

  if (isSingleKeyShortcut && enteringDigits.length > 0) {
    const toneDesc = enteringDigits.map((d) => ENTERING_TONE_LABELS[d]).join('、')
    return {
      kind: 'tone',
      badge: '單鍵簡碼 · 入聲',
      title: `${row.w} → ${row.sg.toUpperCase()}（帶調 ${row.sgt}）`,
      body: `「${row.w}」（${row.jy}）為單鍵簡碼字，無需聲母鍵，直接按 ${row.sg.toUpperCase()} 即可；帶調模式須使用入聲數字 ${toneDesc}。`,
    }
  }

  if (isSingleKeyShortcut) {
    return {
      kind: 'usage',
      badge: '單鍵簡碼',
      title: `${row.w} → ${row.sg.toUpperCase()}（帶調 ${row.sgt}）`,
      body: `「${row.w}」（${row.jy}）屬零聲母或自成音節的單鍵簡碼字，在 SGPB 雙拼中只需按單鍵 ${row.sg.toUpperCase()}。`,
    }
  }

  if (enteringDigits.length > 0) {
    const toneDesc = enteringDigits.map((d) => ENTERING_TONE_LABELS[d]).join('；')
    return {
      kind: 'tone',
      badge: `入聲 ${enteringDigits.join('/')}`,
      title: `九聲帶調：${row.sgt}`,
      body: `SGPB 九聲模式以 7／8／9 區分入聲塞音韻尾（-p／-t／-k）：${toneDesc}。`,
    }
  }

  return undefined
}

function toLexeme(row: CantoneseRow, index: number): Lexeme {
  const level = Math.floor(index / WORDS_PER_LEVEL) + 1
  const positionInLevel = (index % WORDS_PER_LEVEL) + 1
  return {
    id: `cantonese:${index}`,
    index,
    level,
    positionInLevel,
    unitId: unitIdForLevel(level),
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
    linguisticNote: buildLinguisticNote(row),
    typing: {
      canonical: row.sg,
      displayAnswer: row.sg,
      strictAnswer: row.sgt,
      breakdown: row.bd,
      segments: buildSegments(row.w, row.bd),
    },
    searchText: [row.w, row.jy, row.py, row.sg, row.sgt, row.en, row.ex ?? '', row.exjy ?? '']
      .join(' ')
      .toLowerCase(),
  }
}

const words: Lexeme[] = rows.map(toLexeme)

/* ------------------------------------------------------------------ */
/* Live evaluation & matching (toneless + 9-tone 1–9)                  */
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
  const v = input.trim().toLowerCase().replace(/\s+/g, '')
  const canonical = word.typing.canonical
  const strict = word.typing.strictAnswer ?? canonical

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

  // Toneless mode: accept canonical (sg) as primary target, and also allow exact/prefix toned sgt (1–9)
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

  // Also check if user typed toned digits mixed into a full word matching sgt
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
/* Keymap & Keyboard Profile — derived from the dataset                */
/* ------------------------------------------------------------------ */

const INITIALS: [string, string][] = [
  ['b', 'b'], ['c', 'c'], ['d', 'd'], ['f', 'f'], ['g', 'g'], ['h', 'h'],
  ['j', 'j'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['p', 'p'],
  ['r', 'gw'], ['s', 's'], ['t', 't'], ['u', 'kw'], ['v', 'ng'], ['w', 'w'], ['z', 'z'],
]

const FINAL_GROUPS: { title: string; subtitle: string; finals: [string, string][] }[] = [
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

const initialMap = new Map(INITIALS)
const finalMap = new Map<string, string>()
for (const g of FINAL_GROUPS) {
  for (const [k, s] of g.finals) finalMap.set(k, s)
}

const keyboardCaps: Record<string, KeyboardKeyCap> = {}
for (const key of 'abcdefghijklmnopqrstuvwxyz') {
  keyboardCaps[key] = {
    top: initialMap.get(key),
    bottom: finalMap.get(key),
  }
}

const keyboardProfile: KeyboardProfile = {
  kind: 'qwerty-dual',
  caps: keyboardCaps,
  referenceImageUrl: sgpbKeymapUrl,
  referenceImageAlt: 'SGPB 粵語雙拼完整鍵位圖',
  legend: '鍵帽上行＝聲母（gw→R · kw→U · ng→V）｜下行＝韻母家族',
}

const keymapGroups: KeymapGroup[] = [
  {
    title: '聲母',
    subtitle: '鍵位即聲母本身，例外：gw → R，kw → U，ng → V（零聲母與單鍵簡碼無需按聲母鍵）',
    keys: INITIALS.map(([key, sound]) => ({
      key,
      label: sound,
      sounds: [sound],
      note: '聲母',
    })),
  },
  ...FINAL_GROUPS.map((g) => ({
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

/* ------------------------------------------------------------------ */
/* Key-memory cards: initial + final + single-key shortcut examples    */
/* ------------------------------------------------------------------ */

function buildKeyCards(): KeyCard[] {
  const singleChar = rows.filter((r) => [...r.w].length === 1)
  const shortcutCount = singleChar.filter((r) => r.sg.length === 1).length

  return 'abcdefghijklmnopqrstuvwxyz'.split('').map((key) => {
    const upper = key.toUpperCase()
    const initSound = initialMap.get(key)
    const finSound = finalMap.get(key)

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

/* ------------------------------------------------------------------ */
/* Practice options & plugin export                                    */
/* ------------------------------------------------------------------ */

const options: LanguageOptionDef[] = [
  {
    id: 'toneMode',
    label: '聲調模式',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無調', description: '僅輸入聲母與韻母鍵位' },
      { value: 'toned', label: '帶調 1–9', description: '每字後補上聲調數字 1–6，入聲用 7–9' },
    ],
  },
]

export const cantoneseAdapter: LanguagePlugin = {
  id: 'cantonese',
  name: '粵語',
  nativeEmblem: '粵',
  englishName: 'Cantonese · SGPB 雙拼',
  tagline: '6,000 個常用詞 · SGPB 雙拼 · 粵拼九聲',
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
  defaultOptions: { toneMode: 'toneless' },
  evaluate: cantoneseEvaluate,
  matches: cantoneseMatches,
  keyboardProfile,
  keymapGroups,
  keyCards: buildKeyCards(),
}

export const cantonesePlugin = cantoneseAdapter
