/**
 * LichenIME Zero-Conflict Cantonese Double Jyutping (粵語雙拼) encoder,
 * keyboard profile, keymap reference groups, and 26-key memory flashcards.
 *
 * Strictly mirrors `lichen-ime/schemas/dist/yue_double_jyutping.schema.yaml`:
 * - Every syllable takes exactly 2 keys: 1 initial key + 1 final key (+ optional tone 1-6).
 * - Multi-char / zero initials: gw → Q, kw → R, ng → V, zero-initial → O.
 * - Standalone syllabic nasals: m → OM, ng → OV.
 */
import type {
  KeyCard,
  KeyboardKeyCap,
  KeyboardProfile,
  KeymapGroup,
  Lexeme,
  TypingSegment,
} from '../../core/types'

export type CantoneseInputScheme = 'lichen' | 'sgpb'

export interface LichenCantoneseExampleSource {
  w: string
  jy: string
  code: string
  breakdown: string
}

const LICHEN_INITIALS: [string, string][] = [
  ['b', 'b'], ['c', 'c'], ['d', 'd'], ['f', 'f'], ['g', 'g'], ['h', 'h'],
  ['j', 'j'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['o', '零'],
  ['p', 'p'], ['q', 'gw'], ['r', 'kw'], ['s', 's'], ['t', 't'],
  ['v', 'ng'], ['w', 'w'], ['z', 'z'],
]

const LICHEN_FINAL_GROUPS: { title: string; subtitle: string; finals: [string, string][] }[] = [
  {
    title: '韻母 · a 韻',
    subtitle: 'a / aa / ai / aai / an / aan / at / aat / au / aau / am / ap / ang / ak',
    finals: [
      ['a', 'a · aa'],
      ['w', 'ai · aai'],
      ['r', 'an · aan'],
      ['t', 'at · aat'],
      ['p', 'au · aau'],
      ['d', 'ang · aang'],
      ['f', 'am · ap · aam · aap'],
      ['x', 'ak · aak'],
    ],
  },
  {
    title: '韻母 · e / i 韻',
    subtitle: 'e / ei / ek / i / ip / iu / ik / in / im / it / ing / eng',
    finals: [
      ['e', 'e · ei'],
      ['z', 'ek'],
      ['i', 'i · ip'],
      ['q', 'iu · ik'],
      ['j', 'in · im · it'],
      ['y', 'ing · eng'],
    ],
  },
  {
    title: '韻母 · o / oe 韻',
    subtitle: 'o / oi / oe / oeng / oek / on / ot / ong / ok / eoi / eon / eot',
    finals: [
      ['o', 'o'],
      ['l', 'oi · oe · oeng · oek'],
      ['h', 'on · ot'],
      ['s', 'ong · ok'],
      ['k', 'eoi · eon · eot'],
    ],
  },
  {
    title: '韻母 · u / yu 韻',
    subtitle: 'u / ui / un / ut / ung / uk / ou / yu / yun / yut',
    finals: [
      ['u', 'u · ui'],
      ['c', 'un · ut'],
      ['g', 'ung · uk'],
      ['b', 'ou'],
      ['v', 'yu · yun · yut'],
    ],
  },
  {
    title: '韻母 · 鼻音韻',
    subtitle: '獨立成音節鼻音（唔 om · 五 ov）',
    finals: [
      ['n', 'n'],
      ['m', 'm'],
    ],
  },
]

const LICHEN_FINAL_KEY_MAP: Record<string, string> = {
  oeng: 'l', oek: 'l',
  eoi: 'k', eon: 'k', eot: 'k',
  aang: 'd', aai: 'w', aan: 'r', aat: 't', aau: 'p', aam: 'f', aap: 'f', aak: 'x',
  ing: 'y', eng: 'y', ong: 's', ung: 'g', ang: 'd',
  yun: 'v', yut: 'v', yu: 'v',
  iu: 'q', ik: 'q', ai: 'w', an: 'r', at: 't', au: 'p', am: 'f', ap: 'f', ak: 'x',
  uk: 'g', ok: 's', on: 'h', ot: 'h',
  in: 'j', it: 'j', im: 'j', ip: 'i',
  oi: 'l', oe: 'l', ei: 'e', ek: 'z', ou: 'b', ui: 'u', un: 'c', ut: 'c', aa: 'a',
  a: 'a', e: 'e', i: 'i', o: 'o', u: 'u',
}

/** Compact bottom-cap labels for the interactive QWERTY keyboard. */
const LICHEN_KEY_CAP_FINALS: Record<string, string> = {
  q: 'iu · ik',
  w: 'ai · aai',
  e: 'e · ei',
  r: 'an · aan',
  t: 'at · aat',
  y: 'ing · eng',
  u: 'u · ui',
  i: 'i · ip',
  o: 'o',
  p: 'au · aau',
  a: 'a · aa',
  s: 'ong · ok',
  d: 'ang · aang',
  f: 'am · ap',
  g: 'ung · uk',
  h: 'on · ot',
  j: 'in · im · it',
  k: 'eoi · eon',
  l: 'oi · oeng',
  z: 'ek',
  x: 'ak · aak',
  c: 'un · ut',
  v: 'yu · yun',
  b: 'ou',
  n: 'n',
  m: 'm',
}

const initialMap = new Map(LICHEN_INITIALS)
const finalDetailMap = new Map<string, string>()
for (const g of LICHEN_FINAL_GROUPS) {
  for (const [k, s] of g.finals) finalDetailMap.set(k, s)
}

/** Encode a single Jyutping syllable (e.g. "ngo5", "gwong2", "m4", "hoeng1") into LichenIME 2-key code + tone. */
export function encodeLichenCantoneseSyllable(raw: string): { code: string; tone: string } {
  const s = raw.trim().toLowerCase()
  const m = s.match(/^([a-z]+)([1-6]?)$/)
  if (!m) return { code: s.replace(/[^a-z]/g, ''), tone: '' }

  const body = m[1]
  const tone = m[2] ?? ''

  // Standalone syllabic nasals
  if (body === 'm') return { code: 'om', tone }
  if (body === 'ng') return { code: 'ov', tone }

  let initKey: string
  let fin: string
  if (/^[aeiouy]/.test(body)) {
    initKey = 'o'
    fin = body
  } else if (body.startsWith('ng')) {
    initKey = 'v'
    fin = body.slice(2)
  } else if (body.startsWith('gw')) {
    initKey = 'q'
    fin = body.slice(2)
  } else if (body.startsWith('kw')) {
    initKey = 'r'
    fin = body.slice(2)
  } else {
    initKey = body[0]
    fin = body.slice(1)
  }

  const finKey = LICHEN_FINAL_KEY_MAP[fin]
  if (!finKey) {
    return { code: `${initKey}${fin[0] ?? ''}`, tone }
  }
  return { code: `${initKey}${finKey}`, tone }
}

/** Encode a full Cantonese word + Jyutping reading into Lexeme['typing'] for LichenIME Double Jyutping. */
export function encodeWordLichenCantonese(wordText: string, jyutping: string): Lexeme['typing'] {
  const chars = [...wordText]
  const syllables = jyutping.trim().split(/\s+/).filter(Boolean)
  const segments: TypingSegment[] = []
  const tonelessParts: string[] = []
  const tonedParts: string[] = []
  const breakdownParts: string[] = []

  syllables.forEach((syl, idx) => {
    const { code, tone } = encodeLichenCantoneseSyllable(syl)
    const keys = [...code]
    tonelessParts.push(code)
    tonedParts.push(`${code}${tone}`)
    breakdownParts.push(keys.map((k) => k.toUpperCase()).join('+'))
    segments.push({
      label: chars[idx] ?? syl,
      code,
      keys,
    })
  })

  const canonical = tonelessParts.join('')
  return {
    canonical,
    displayAnswer: canonical,
    strictAnswer: tonedParts.join(''),
    breakdown: breakdownParts.join(' '),
    segments,
  }
}

export function buildLichenCantoneseKeyboardProfile(): KeyboardProfile {
  const caps: Record<string, KeyboardKeyCap> = {}
  for (const key of 'abcdefghijklmnopqrstuvwxyz') {
    caps[key] = {
      top: initialMap.get(key),
      bottom: LICHEN_KEY_CAP_FINALS[key],
    }
  }
  return {
    kind: 'qwerty-dual',
    caps,
    legend: 'LichenIME 粵語雙拼 · 上行聲母（gw→Q · kw→R · ng→V · 零聲母→O）｜下行韻母｜每字兩鍵零衝突',
  }
}

export function buildLichenCantoneseKeymapGroups(): KeymapGroup[] {
  return [
    {
      title: '聲母（LichenIME 粵雙）',
      subtitle: '大多與粵拼字母相同，僅 4 鍵特例：gw→Q · kw→R · ng→V · 零聲母→O（唔 om · 五 ov）；j 聲母按 J',
      keys: LICHEN_INITIALS.map(([key, sound]) => ({
        key,
        label: sound,
        sounds: [sound],
        note: key === 'o' ? '零聲母引導' : '聲母',
      })),
    },
    ...LICHEN_FINAL_GROUPS.map((g) => ({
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
}

export function buildLichenCantoneseKeyCards(
  singleCharExamples: LichenCantoneseExampleSource[],
): KeyCard[] {
  return 'abcdefghijklmnopqrstuvwxyz'.split('').map((key) => {
    const upper = key.toUpperCase()
    const initSound = initialMap.get(key)
    const finSound = finalDetailMap.get(key)

    const roles: string[] = []
    if (initSound) roles.push(key === 'o' ? '零聲母引導 O' : `聲母 ${initSound}`)
    if (finSound) roles.push(`韻母 ${finSound}`)

    const initTag = key === 'o' ? '（零聲母）' : '（聲）'
    const initEx = singleCharExamples
      .filter((r) => r.breakdown.startsWith(`${upper}+`))
      .slice(0, 2)
      .map((r) => ({ word: `${r.w} ${r.jy}${initTag}`, code: r.code }))

    const finEx = singleCharExamples
      .filter((r) => r.breakdown.endsWith(`+${upper}`))
      .slice(0, 2)
      .map((r) => ({ word: `${r.w} ${r.jy}（韻）`, code: r.code }))

    const bodyParts: string[] = []
    if (key === 'o') {
      bodyParts.push(
        '「O」鍵在首鍵擔任零聲母引導（如愛 ol、安 oh、唔 om、五 ov），在次鍵代表單元音韻母 o（如我 vo、多 do）。',
      )
    } else if (initSound && finSound) {
      bodyParts.push(
        `「${upper}」鍵同時擔任聲母 ${initSound} 與韻母 ${finSound}。首鍵按出聲母、次鍵按出韻母，每字固定兩鍵零衝突。`,
      )
    } else if (initSound) {
      bodyParts.push(`「${upper}」鍵代表聲母 ${initSound}。`)
    } else if (finSound) {
      bodyParts.push(`「${upper}」鍵專職韻母 ${finSound}（無對應聲母；注意粵拼 j 聲母請按 J 鍵）。`)
    }

    return {
      key: upper,
      title: roles.join(' · ') || upper,
      body: bodyParts.join(' '),
      examples: [...initEx, ...finEx],
    }
  })
}
