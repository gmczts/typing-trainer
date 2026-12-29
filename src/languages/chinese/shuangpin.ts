/**
 * Mandarin Shuangpin (雙拼) phonological encoder, keyboard profiles,
 * keymap tables, and 26-key memory flashcards.
 *
 * Supports 4 mainstream schemes:
 * - flypy (小鶴雙拼)
 * - zrm   (自然碼)
 * - mspy  (微軟雙拼)
 * - sogou (搜狗雙拼)
 */
import type {
  KeyCard,
  KeyboardKeyCap,
  KeyboardProfile,
  KeymapGroup,
  Lexeme,
  TypingSegment,
} from '../../core/types'

export type ShuangpinSchemeId = 'flypy' | 'zrm' | 'mspy' | 'sogou'
export type ChineseInputScheme = 'quanpin' | ShuangpinSchemeId

export interface ParsedSyllable {
  /** Plain lowercase syllable (ü → v), possibly with trailing erhua 'r' (e.g. "nar"). */
  plain: string
  /** 1..4 for toned syllables, 0 for neutral tone. */
  tone: number
}

interface ShuangpinSchemeSpec {
  id: ShuangpinSchemeId
  name: string
  shortName: string
  /** Zero-initial rule: 'double-or-first' (Flypy/ZRM) vs 'o-prefix' (MSPY/Sogou). */
  zeroInitialMode: 'double-or-first' | 'o-prefix'
  /** Special digraph initials (zh, ch, sh) → key. */
  digraphInitials: Record<'zh' | 'ch' | 'sh', string>
  /** Final (plain, ü→v) → key. */
  finals: Record<string, string>
  /** Human-readable display labels per key for the keyboard & keymap tables. */
  keyFinalsDisplay: Record<string, string[]>
  legend: string
}

const DIGRAPH_INITIALS: Record<'zh' | 'ch' | 'sh', string> = {
  zh: 'v',
  ch: 'i',
  sh: 'u',
}

const SINGLE_INITIALS = new Set([
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
])

const ZERO_INITIAL_SYLLABLES = new Set([
  'a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'er',
])

export const SHUANGPIN_SCHEMES: Record<ShuangpinSchemeId, ShuangpinSchemeSpec> = {
  flypy: {
    id: 'flypy',
    name: '小鶴雙拼',
    shortName: '小鶴',
    zeroInitialMode: 'double-or-first',
    digraphInitials: DIGRAPH_INITIALS,
    finals: {
      a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', v: 'v',
      iu: 'q', ei: 'w', uan: 'r', er: 'r', ue: 't', ve: 't', un: 'y',
      uo: 'o', ie: 'p', ong: 's', iong: 's', ai: 'd', en: 'f', eng: 'g',
      ang: 'h', an: 'j', ing: 'k', uai: 'k', iang: 'l', uang: 'l',
      ou: 'z', ia: 'x', ua: 'x', ao: 'c', ui: 'v', in: 'b', iao: 'n', ian: 'm',
    },
    keyFinalsDisplay: {
      q: ['iu'], w: ['ei'], e: ['e'], r: ['uan'], t: ['ue', 'üe'], y: ['un'],
      u: ['u'], i: ['i'], o: ['o', 'uo'], p: ['ie'],
      a: ['a'], s: ['ong', 'iong'], d: ['ai'], f: ['en'], g: ['eng'],
      h: ['ang'], j: ['an'], k: ['ing', 'uai'], l: ['iang', 'uang'],
      z: ['ou'], x: ['ia', 'ua'], c: ['ao'], v: ['ui', 'ü'], b: ['in'],
      n: ['iao'], m: ['ian'],
    },
    legend: '小鶴雙拼 · 上行聲母（zh→V · ch→I · sh→U）｜下行韻母｜零聲母：單字雙寫、雙字照寫、三字首碼＋韻母',
  },

  zrm: {
    id: 'zrm',
    name: '自然碼雙拼',
    shortName: '自然碼',
    zeroInitialMode: 'double-or-first',
    digraphInitials: DIGRAPH_INITIALS,
    finals: {
      a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', v: 'v',
      iu: 'q', ia: 'w', ua: 'w', uan: 'r', er: 'r', ue: 't', ve: 't',
      uai: 'y', ing: 'y', uo: 'o', un: 'p', ong: 's', iong: 's',
      iang: 'd', uang: 'd', en: 'f', eng: 'g', ang: 'h', an: 'j',
      ao: 'k', ai: 'l', ei: 'z', ie: 'x', iao: 'c', ui: 'v',
      ou: 'b', in: 'n', ian: 'm',
    },
    keyFinalsDisplay: {
      q: ['iu'], w: ['ia', 'ua'], e: ['e'], r: ['uan'], t: ['ue', 'üe'], y: ['uai', 'ing'],
      u: ['u'], i: ['i'], o: ['o', 'uo'], p: ['un'],
      a: ['a'], s: ['ong', 'iong'], d: ['iang', 'uang'], f: ['en'], g: ['eng'],
      h: ['ang'], j: ['an'], k: ['ao'], l: ['ai'],
      z: ['ei'], x: ['ie'], c: ['iao'], v: ['ui', 'ü'], b: ['ou'],
      n: ['in'], m: ['ian'],
    },
    legend: '自然碼雙拼 · 上行聲母（zh→V · ch→I · sh→U）｜下行韻母｜零聲母：單字雙寫、雙字照寫、三字首碼＋韻母',
  },

  mspy: {
    id: 'mspy',
    name: '微軟雙拼',
    shortName: '微軟',
    zeroInitialMode: 'o-prefix',
    digraphInitials: DIGRAPH_INITIALS,
    finals: {
      a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', v: 'y',
      iu: 'q', ia: 'w', ua: 'w', uan: 'r', er: 'r', ue: 't',
      uai: 'y', uo: 'o', un: 'p', ong: 's', iong: 's',
      iang: 'd', uang: 'd', en: 'f', eng: 'g', ang: 'h', an: 'j',
      ao: 'k', ai: 'l', ing: ';', ei: 'z', ie: 'x', iao: 'c',
      ui: 'v', ve: 'v', ou: 'b', in: 'n', ian: 'm',
    },
    keyFinalsDisplay: {
      q: ['iu'], w: ['ia', 'ua'], e: ['e'], r: ['uan', 'er'], t: ['ue'], y: ['uai', 'ü'],
      u: ['u'], i: ['i'], o: ['o', 'uo'], p: ['un'],
      a: ['a'], s: ['ong', 'iong'], d: ['iang', 'uang'], f: ['en'], g: ['eng'],
      h: ['ang'], j: ['an'], k: ['ao'], l: ['ai'], ';': ['ing'],
      z: ['ei'], x: ['ie'], c: ['iao'], v: ['ui', 'üe'], b: ['ou'],
      n: ['in'], m: ['ian'],
    },
    legend: '微軟雙拼 · 上行聲母（zh→V · ch→I · sh→U）｜下行韻母（; 鍵＝ing）｜零聲母統一以 O 引導',
  },

  sogou: {
    id: 'sogou',
    name: '搜狗雙拼',
    shortName: '搜狗',
    zeroInitialMode: 'o-prefix',
    digraphInitials: DIGRAPH_INITIALS,
    finals: {
      a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', v: 'v',
      iu: 'q', ia: 'w', ua: 'w', uan: 'r', er: 'r', ue: 't', ve: 't',
      uai: 'y', ing: 'y', uo: 'o', un: 'p', ong: 's', iong: 's',
      iang: 'd', uang: 'd', en: 'f', eng: 'g', ang: 'h', an: 'j',
      ao: 'k', ai: 'l', ei: 'z', ie: 'x', iao: 'c', ui: 'v',
      ou: 'b', in: 'n', ian: 'm',
    },
    keyFinalsDisplay: {
      q: ['iu'], w: ['ia', 'ua'], e: ['e'], r: ['uan', 'er'], t: ['ue', 'üe'], y: ['uai', 'ing'],
      u: ['u'], i: ['i'], o: ['o', 'uo'], p: ['un'],
      a: ['a'], s: ['ong', 'iong'], d: ['iang', 'uang'], f: ['en'], g: ['eng'],
      h: ['ang'], j: ['an'], k: ['ao'], l: ['ai'],
      z: ['ei'], x: ['ie'], c: ['iao'], v: ['ui', 'ü'], b: ['ou'],
      n: ['in'], m: ['ian'],
    },
    legend: '搜狗雙拼 · 上行聲母（zh→V · ch→I · sh→U）｜下行韻母｜零聲母統一以 O 引導',
  },
}

export function isShuangpinScheme(value: string | undefined): value is ShuangpinSchemeId {
  return value === 'flypy' || value === 'zrm' || value === 'mspy' || value === 'sogou'
}

/**
 * Encode one standard Mandarin syllable (without erhua -r) into its 2-key Shuangpin code.
 */
function encodeSingleSyllable(syl: string, spec: ShuangpinSchemeSpec): string {
  // Zero-initial syllables: a, o, e, ai, ei, ao, ou, an, en, ang, eng, er
  if (ZERO_INITIAL_SYLLABLES.has(syl)) {
    if (spec.zeroInitialMode === 'o-prefix') {
      const fKey = spec.finals[syl] ?? syl[0]
      return `o${fKey}`
    }
    // Flypy / ZRM zero-initial rules:
    // 1-letter: double (a→aa, o→oo, e→ee)
    // 2-letter: as-is (ai→ai, an→an, er→er...)
    // 3-letter: first letter + final key (ang→ah, eng→eg)
    if (syl.length === 1) return `${syl}${syl}`
    if (syl.length === 2) return syl
    const fKey = spec.finals[syl] ?? syl[syl.length - 1]
    return `${syl[0]}${fKey}`
  }

  // Digraph initials: zh, ch, sh
  let initialKey = ''
  let rest = syl
  if (syl.startsWith('zh') || syl.startsWith('ch') || syl.startsWith('sh')) {
    const dig = syl.slice(0, 2) as 'zh' | 'ch' | 'sh'
    initialKey = spec.digraphInitials[dig]
    rest = syl.slice(2)
  } else if (syl.length >= 2 && SINGLE_INITIALS.has(syl[0])) {
    initialKey = syl[0]
    rest = syl.slice(1)
  } else {
    // Rare interjections (m, n, ng, hm, hng)
    return syl.length === 1 ? `${syl}${syl}` : syl.slice(0, 2)
  }

  // Orthographic normalization:
  // - j/q/x/y + ue uses 'ue'; n/l + ue/ve uses 've' (üe)
  let finalLookup = rest
  if ((initialKey === 'n' || initialKey === 'l') && rest === 'ue') {
    finalLookup = 've'
  }
  const finalKey = spec.finals[finalLookup] ?? spec.finals[rest] ?? rest[0] ?? initialKey
  return `${initialKey}${finalKey}`
}

/**
 * Encode a syllable (expanding trailing erhua -r like "nar" → ["na", "er"])
 * into one or two 2-key Shuangpin codes.
 */
export function encodeSyllableShuangpin(
  plainSyllable: string,
  schemeId: ShuangpinSchemeId,
): string[] {
  const spec = SHUANGPIN_SCHEMES[schemeId]
  const s = plainSyllable.toLowerCase()
  if (s !== 'er' && s.length >= 2 && s.endsWith('r')) {
    const base = s.slice(0, -1)
    return [encodeSingleSyllable(base, spec), encodeSingleSyllable('er', spec)]
  }
  return [encodeSingleSyllable(s, spec)]
}

/**
 * Encode a full Chinese word (parsed syllables + hanzi) into Shuangpin typing metadata,
 * including per-character segments for PhonemeRibbon and live keyboard alignment.
 */
export function encodeWordShuangpin(
  syllables: ParsedSyllable[],
  hanzi: string,
  schemeId: ShuangpinSchemeId,
  numbered: boolean,
): Lexeme['typing'] {
  const chars = [...hanzi]
  const rawCodes: string[] = []
  const strictParts: string[] = []
  const breakdownParts: string[] = []
  const segments: TypingSegment[] = []

  let charCursor = 0

  for (const syl of syllables) {
    const codes = encodeSyllableShuangpin(syl.plain, schemeId)
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i]
      // For erhua expansion (e.g. nar → na + er), tone attaches to the base syllable
      const tone = i === 0 ? syl.tone : 0
      const activeCode = numbered && tone > 0 ? `${code}${tone}` : code
      const label = chars[charCursor] ?? (i === 1 ? '儿' : syl.plain)
      charCursor++

      rawCodes.push(code)
      strictParts.push(tone > 0 ? `${code}${tone}` : code)
      breakdownParts.push(code.toUpperCase().split('').join('+'))
      segments.push({
        label,
        code: activeCode,
        keys: [...activeCode],
      })
    }
  }

  const canonical = rawCodes.join('')
  const strictAnswer = strictParts.join('')
  const displayAnswer = numbered
    ? strictParts.join(' ')
    : rawCodes.join(' ')

  return {
    canonical,
    displayAnswer,
    strictAnswer,
    breakdown: breakdownParts.join(' '),
    segments,
  }
}

/* ------------------------------------------------------------------ */
/* KeyboardProfile, KeymapGroups, and 26 KeyCards per Shuangpin scheme */
/* ------------------------------------------------------------------ */

const INITIAL_BY_KEY: Record<string, string> = {
  b: 'b', p: 'p', m: 'm', f: 'f', d: 'd', t: 't', n: 'n', l: 'l',
  g: 'g', k: 'k', h: 'h', j: 'j', q: 'q', x: 'x', r: 'r',
  z: 'z', c: 'c', s: 's', y: 'y', w: 'w',
  v: 'zh', i: 'ch', u: 'sh',
}

export function buildShuangpinKeyboardProfile(schemeId: ShuangpinSchemeId): KeyboardProfile {
  const spec = SHUANGPIN_SCHEMES[schemeId]
  const caps: Record<string, KeyboardKeyCap> = {}
  const keys = Object.keys(spec.keyFinalsDisplay)

  for (const k of keys) {
    const ini = INITIAL_BY_KEY[k]
    const fins = spec.keyFinalsDisplay[k] ?? []
    caps[k] = {
      top: ini ?? '—',
      bottom: fins.join(' · '),
      bottomLines: fins.length > 0 ? [fins.join(' ')] : undefined,
    }
  }

  return {
    kind: 'qwerty-dual',
    caps,
    finalColorFamily: 'mandarin',
    legend: spec.legend,
  }
}

export function buildShuangpinKeymapGroups(schemeId: ShuangpinSchemeId): KeymapGroup[] {
  const spec = SHUANGPIN_SCHEMES[schemeId]
  const initialKeys = [
    'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
    'g', 'k', 'h', 'j', 'q', 'x',
    'v', 'i', 'u', 'r', 'z', 'c', 's', 'y', 'w',
  ]

  const finalKeys = Object.keys(spec.keyFinalsDisplay)

  return [
    {
      title: `${spec.name} · 聲母鍵位`,
      subtitle: '大多數聲母即字母本身，翹舌音例外：zh → V、ch → I、sh → U',
      keys: initialKeys.map((k) => {
        const sound = INITIAL_BY_KEY[k] ?? k
        return {
          key: k,
          label: sound,
          sounds: [sound],
          note: k === 'v' || k === 'i' || k === 'u' ? '翹舌聲母' : '聲母',
        }
      }),
    },
    {
      title: `${spec.name} · 韻母鍵位`,
      subtitle:
        spec.zeroInitialMode === 'o-prefix'
          ? '零聲母音節統一以 O 鍵作首碼（如 an → OJ、ang → OH、er → OR）'
          : '零聲母規則：單字母雙寫（a→AA）、雙字母照寫（ai→AI）、三字母首字母＋韻母鍵（ang→AH）',
      keys: finalKeys.map((k) => {
        const sounds = spec.keyFinalsDisplay[k] ?? []
        return {
          key: k,
          label: sounds.join(' / '),
          sounds,
          note: '韻母',
        }
      }),
    },
  ]
}

export interface ShuangpinExampleSource {
  w: string
  py: string
  syllables: ParsedSyllable[]
}

export function buildShuangpinKeyCards(
  schemeId: ShuangpinSchemeId,
  sources: ShuangpinExampleSource[],
): KeyCard[] {
  const spec = SHUANGPIN_SCHEMES[schemeId]
  const keys = Object.keys(spec.keyFinalsDisplay)

  // Pre-index single-character words for crisp examples
  const singleCharEntries = sources
    .filter((s) => [...s.w].length === 1 && s.syllables.length === 1)
    .map((s) => {
      const code = encodeSyllableShuangpin(s.syllables[0].plain, schemeId)[0] ?? ''
      return { w: s.w, py: s.py, code }
    })

  return keys.map((k) => {
    const ini = INITIAL_BY_KEY[k]
    const fins = spec.keyFinalsDisplay[k] ?? []
    const roles: string[] = []
    if (ini) roles.push(`聲母 ${ini}`)
    if (fins.length > 0) roles.push(`韻母 ${fins.join(' / ')}`)

    const examples: { word: string; code: string }[] = []
    const seen = new Set<string>()
    const addExample = (e: { w: string; py: string; code: string } | undefined) => {
      if (!e || seen.has(e.w)) return
      seen.add(e.w)
      examples.push({ word: `${e.w} ${e.py}`, code: e.code })
    }

    if (ini) {
      for (const e of singleCharEntries) {
        if (e.code.startsWith(k)) {
          addExample(e)
          if (examples.length >= 2) break
        }
      }
    }
    if (fins.length > 0) {
      for (const e of singleCharEntries) {
        if (e.code.length === 2 && e.code[1] === k) {
          addExample(e)
          if (examples.length >= 4) break
        }
      }
    }

    const displayKey = k === ';' ? ';' : k.toUpperCase()
    const body =
      roles.length > 1
        ? `在${spec.name}中，「${displayKey}」鍵兼具雙重角色：${roles.join('；')}。首鍵表聲母，次鍵表韻母。`
        : `在${spec.name}中，「${displayKey}」鍵代表${roles[0] ?? displayKey}。`

    return {
      key: displayKey,
      title: roles.join(' · ') || displayKey,
      body,
      examples,
    }
  })
}
