/**
 * LichenIME Zero-Conflict Cantonese Double Jyutping (粵語雙拼) multi-scheme encoder,
 * keyboard profiles, keymap reference groups, and 26-key memory flashcards.
 *
 * Strictly mirrors the 4 Rime schemas in `lichen-ime/schemas/dist/`:
 * - `lichen`        (`yue_double_jyutping`): 經典 v1（gw→Q · kw→R · ng→V · 零→O；唔 om · 五 ov）
 * - `lichen-v2-int` (`yue_double_v2_int`):   v2 方案 1・穩健升級（保留 A/E/I/O/U，交替 59.0%，唔 of · 五 ob）
 * - `lichen-v2-low` (`yue_double_v2_low`):   v2 方案 2・極低重碼（保留 A/E/I/O，三組互補，重碼 8.44%，唔 og · 五 oc）
 * - `lichen-v2-erg` (`yue_double_v2_erg`):   v2 方案 3・極致工學（ng 右移至 I，中排 53.4%，SFB 7.57%，唔 of · 五 oc）
 */
import type {
  KeyCard,
  KeyboardKeyCap,
  KeyboardProfile,
  KeymapGroup,
  Lexeme,
  TypingSegment,
} from '../../core/types'

export type LichenCantoneseSchemeId =
  | 'lichen'
  | 'lichen-v2-int'
  | 'lichen-v2-low'
  | 'lichen-v2-erg'

export type CantoneseInputScheme = LichenCantoneseSchemeId | 'jyutping' | 'sgpb'

export const LICHEN_CANTONESE_SCHEME_IDS: readonly LichenCantoneseSchemeId[] = [
  'lichen',
  'lichen-v2-int',
  'lichen-v2-low',
  'lichen-v2-erg',
] as const

export function isLichenCantoneseScheme(
  scheme: string | undefined,
): scheme is LichenCantoneseSchemeId {
  return (
    scheme === 'lichen' ||
    scheme === 'lichen-v2-int' ||
    scheme === 'lichen-v2-low' ||
    scheme === 'lichen-v2-erg'
  )
}

export interface LichenCantoneseExampleSource {
  w: string
  jy: string
  code: string
  breakdown: string
}

interface FinalGroupDef {
  title: string
  subtitle: string
  finals: [string, string][]
}

export interface LichenCantoneseSchemeSpec {
  id: LichenCantoneseSchemeId
  schemaId: string
  name: string
  shortLabel: string
  description: string
  /** Physical key for initial `ng` ('v' in v1 / v2-int / v2-low, 'i' in v2-erg). */
  ngInitialKey: 'v' | 'i'
  /** Canonical 2-key code for standalone syllabic `m` (e.g. 唔). */
  syllabicM: string
  /** Alias 2-key code for standalone syllabic `m` (Rime derive, e.g. 'mm'). */
  syllabicMAlias: string
  /** Canonical 2-key code for standalone syllabic `ng` (e.g. 五). */
  syllabicNg: string
  /** Alias 2-key code for standalone syllabic `ng` (Rime derive, e.g. 'vv' or 'ii'). */
  syllabicNgAlias: string
  /** Zero-initial leading vowels that allow double-tap / vowel-prefix alias in Rime. */
  zeroInitialAliasVowels: readonly string[]
  /** Final body (toneless lowercase Jyutping) -> single physical key. */
  finals: Record<string, string>
  /** Compact bottom-cap labels for the interactive 26-key QWERTY keyboard (legacy single-string summary). */
  keyCapFinals: Record<string, string>
  /** Complete 1–2 line final layout per keycap (mirrors LichenIME v21.5.1 full-finals display). */
  keyCapFinalLines: Record<string, string[]>
  /** Grouped reference tables for KeymapLabView & KeymapDrill. */
  finalGroups: FinalGroupDef[]
  /** Keyboard legend line. */
  legend: string
  /** Initial group title & subtitle. */
  initialGroupTitle: string
  initialGroupSubtitle: string
  /** O-key zero-initial flashcard hint. */
  zeroInitialHint: string
}

function buildInitialList(ngInitialKey: 'v' | 'i'): [string, string][] {
  const list: [string, string][] = [
    ['b', 'b'], ['c', 'c'], ['d', 'd'], ['f', 'f'], ['g', 'g'], ['h', 'h'],
    ['j', 'j'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['o', '零'],
    ['p', 'p'], ['q', 'gw'], ['r', 'kw'], ['s', 's'], ['t', 't'],
    [ngInitialKey, 'ng'], ['w', 'w'], ['z', 'z'],
  ]
  return list.sort((a, b) => a[0].localeCompare(b[0]))
}

export const LICHEN_CANTONESE_SCHEMES: Record<LichenCantoneseSchemeId, LichenCantoneseSchemeSpec> = {
  lichen: {
    id: 'lichen',
    schemaId: 'yue_double_jyutping',
    name: 'LichenIME 粵語雙拼（經典 v1）',
    shortLabel: '粵雙經典',
    description: '經典 v1 佈局（A/E/I/O/U · gw→Q · kw→R · ng→V · 零→O）',
    ngInitialKey: 'v',
    syllabicM: 'om',
    syllabicMAlias: 'mm',
    syllabicNg: 'ov',
    syllabicNgAlias: 'vv',
    zeroInitialAliasVowels: ['a', 'e', 'i'],
    finals: {
      oeng: 'l', oek: 'l',
      eoi: 'k', eon: 'k', eot: 'k',
      aang: 'd', aai: 'w', aan: 'r', aat: 't', aau: 'p', aam: 'f', aap: 'f', aak: 'x',
      ing: 'y', eng: 'y', ong: 's', ung: 'g', ang: 'd',
      yun: 'v', yut: 'v', yu: 'v',
      iu: 'q', ik: 'q', ai: 'w', an: 'r', at: 't', au: 'p', am: 'f', ap: 'f', ak: 'x',
      uk: 'g', ok: 's', on: 'h', ot: 'h',
      in: 'j', it: 'j', im: 'j', ip: 'i',
      oi: 'l', oe: 'l', ei: 'e', eu: 'e', et: 'e', em: 'e', ek: 'z',
      ou: 'b', ui: 'u', un: 'c', ut: 'c', aa: 'a',
      a: 'a', e: 'e', i: 'i', o: 'o', u: 'u',
    },
    keyCapFinals: {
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
    },
    keyCapFinalLines: {
      q: ['iu ik'], w: ['ai aai'], e: ['e ei'], r: ['an aan'], t: ['at aat'],
      y: ['ing eng'], u: ['u ui'], i: ['i ip'], o: ['o'], p: ['au aau'],
      a: ['a aa'], s: ['ong ok'], d: ['ang aang'], f: ['am aam', 'ap aap'], g: ['ung uk'],
      h: ['on ot'], j: ['in it', 'im'], k: ['eoi', 'eon eot'], l: ['oeng oi', 'oek oe'],
      z: ['ek'], x: ['ak aak'], c: ['un ut'], v: ['yun yu', 'yut ng'], b: ['ou'],
      n: ['—'], m: ['m'],
    },
    finalGroups: [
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
    ],
    legend: 'LichenIME 粵雙經典 v1 · 上行聲母（gw→Q · kw→R · ng→V · 零聲母→O）｜下行韻母｜每字兩鍵零衝突',
    initialGroupTitle: '聲母（LichenIME 粵雙經典 v1）',
    initialGroupSubtitle:
      '大多與粵拼字母相同，僅 4 鍵特例：gw→Q · kw→R · ng→V · 零聲母→O（唔 om · 五 ov）；j 聲母按 J',
    zeroInitialHint:
      '「O」鍵在首鍵擔任零聲母引導（如愛 ol、安 oh、唔 om、五 ov），在次鍵代表單元音韻母 o（如我 vo、多 do）。',
  },

  'lichen-v2-int': {
    id: 'lichen-v2-int',
    schemaId: 'yue_double_v2_int',
    name: 'LichenIME 粵雙 v2・穩健升級',
    shortLabel: '粵雙1・穩健',
    description: 'v2 方案 1（保留 A/E/I/O/U · 交替 59.0% · SFB 7.88% · 弱指 9.5%）',
    ngInitialKey: 'v',
    syllabicM: 'of',
    syllabicMAlias: 'mm',
    syllabicNg: 'ob',
    syllabicNgAlias: 'vv',
    zeroInitialAliasVowels: ['a', 'e', 'i'],
    finals: {
      oeng: 'r', oek: 'r', oe: 'r',
      eoi: 'f', eon: 'f', eot: 'f',
      aang: 'q', ang: 'q',
      aai: 'k', ai: 'k',
      aan: 'l', an: 'l',
      aat: 'c', at: 'c',
      aau: 'd', au: 'd',
      aam: 'n', aap: 'n', am: 'n', ap: 'n',
      aak: 'x', ak: 'x',
      ing: 'h', eng: 'h',
      ong: 'y', ok: 'y',
      ung: 'j', uk: 'j',
      yun: 'g', yut: 'g', un: 'g', ut: 'g',
      yu: 'b',
      iu: 't',
      ik: 'v',
      on: 'w', oi: 'w',
      ot: 'o', o: 'o',
      in: 'm', it: 'm',
      im: 'z',
      ip: 'i', i: 'i',
      ei: 'e', eu: 'e', et: 'e', em: 'e',
      ek: 'p', e: 'p',
      ou: 's',
      ui: 'u', u: 'u',
      aa: 'a', a: 'a',
    },
    keyCapFinals: {
      q: 'ang · aang',
      w: 'oi · on',
      e: 'ei',
      r: 'oe · oeng · oek',
      t: 'iu',
      y: 'ong · ok',
      u: 'u · ui',
      i: 'i · ip',
      o: 'o · ot',
      p: 'e · ek',
      a: 'a · aa',
      s: 'ou',
      d: 'au · aau',
      f: 'eoi · eon · m',
      g: 'un · yun',
      h: 'ing · eng',
      j: 'ung · uk',
      k: 'ai · aai',
      l: 'an · aan',
      z: 'im',
      x: 'ak · aak',
      c: 'at · aat',
      v: 'ik',
      b: 'yu · ng',
      n: 'am · ap',
      m: 'in · it',
    },
    keyCapFinalLines: {
      q: ['ang aang'], w: ['oi on'], e: ['ei'], r: ['oeng', 'oek oe'], t: ['iu'],
      y: ['ong ok'], u: ['ui u'], i: ['i ip'], o: ['o ot'], p: ['e ek'],
      a: ['aa a'], s: ['ou'], d: ['au aau'], f: ['eoi m', 'eon eot'], g: ['yun un', 'yut ut'],
      h: ['ing eng'], j: ['ung uk'], k: ['ai aai'], l: ['an aan'],
      z: ['im'], x: ['ak aak'], c: ['at aat'], v: ['ik'], b: ['yu ng'],
      n: ['am aam', 'ap aap'], m: ['in it'],
    },
    finalGroups: [
      {
        title: '韻母 · a 韻',
        subtitle: 'a / aa / ai / aai / an / aan / at / aat / au / aau / am / ap / ang / ak',
        finals: [
          ['a', 'a · aa'],
          ['k', 'ai · aai'],
          ['l', 'an · aan'],
          ['c', 'at · aat'],
          ['d', 'au · aau'],
          ['q', 'ang · aang'],
          ['n', 'am · ap · aam · aap'],
          ['x', 'ak · aak'],
        ],
      },
      {
        title: '韻母 · e / i 韻',
        subtitle: 'ei / e / ek / i / ip / iu / ik / in / it / im / ing / eng',
        finals: [
          ['e', 'ei · eu · et'],
          ['p', 'e · ek'],
          ['i', 'i · ip'],
          ['t', 'iu'],
          ['v', 'ik'],
          ['m', 'in · it'],
          ['z', 'im'],
          ['h', 'ing · eng'],
        ],
      },
      {
        title: '韻母 · o / oe 韻',
        subtitle: 'o / ot / oi / on / oe / oeng / oek / ong / ok / eoi / eon / eot（含獨立鼻音 m）',
        finals: [
          ['o', 'o · ot'],
          ['w', 'oi · on'],
          ['r', 'oe · oeng · oek'],
          ['y', 'ong · ok'],
          ['f', 'eoi · eon · eot · m'],
        ],
      },
      {
        title: '韻母 · u / yu 韻',
        subtitle: 'u / ui / un / ut / yun / yut / ung / uk / ou / yu（含獨立鼻音 ng）',
        finals: [
          ['u', 'u · ui'],
          ['g', 'un · ut · yun · yut'],
          ['j', 'ung · uk'],
          ['s', 'ou'],
          ['b', 'yu · ng'],
        ],
      },
    ],
    legend:
      '粵雙 v2・穩健升級 · 保留 A/E/I/O/U 與 gw→Q kw→R ng→V 零→O｜中排 52.8% · 交替 59.0% · 唔 of · 五 ob',
    initialGroupTitle: '聲母（粵雙 v2・穩健升級）',
    initialGroupSubtitle:
      '沿用經典聲母習慣：gw→Q · kw→R · ng→V · 零聲母→O（唔 of · 五 ob）；26 鍵零空鍵，字內左右交替率 59.0%',
    zeroInitialHint:
      '「O」鍵在首鍵擔任零聲母引導（如愛 ow、安 ow、唔 of、五 ob），在次鍵代表韻母 o · ot（如我 vo、多 do）。',
  },

  'lichen-v2-low': {
    id: 'lichen-v2-low',
    schemaId: 'yue_double_v2_low',
    name: 'LichenIME 粵雙 v2・極低重碼',
    shortLabel: '粵雙2・低重碼',
    description: 'v2 方案 2（保留 A/E/I/O · 三組互補配對 · 總重碼腰斬至 8.44%）',
    ngInitialKey: 'v',
    syllabicM: 'og',
    syllabicMAlias: 'mm',
    syllabicNg: 'oc',
    syllabicNgAlias: 'vv',
    zeroInitialAliasVowels: ['a', 'e', 'i'],
    finals: {
      oeng: 'v', oek: 'v', oe: 'v',
      eoi: 'g', ui: 'g',
      eon: 't', eot: 't', im: 't',
      aang: 'w', aak: 'w', ang: 'w', ak: 'w',
      aai: 'z',
      ai: 'f',
      aan: 'y', on: 'y', ot: 'y',
      an: 'd',
      aat: 's', at: 's',
      aau: 'l', au: 'l',
      aam: 'u', aap: 'u', am: 'u', ap: 'u',
      ing: 'h', eng: 'h',
      ong: 'm', ok: 'm',
      ung: 'j', uk: 'j',
      yun: 'r', yut: 'r', un: 'r', ut: 'r',
      yu: 'c', u: 'c',
      iu: 'q',
      ik: 'b',
      in: 'n', it: 'n',
      ip: 'i', i: 'i',
      oi: 'x',
      ei: 'e',
      ek: 'p', eu: 'p', et: 'p', e: 'p', em: 'p',
      ou: 'k',
      aa: 'a', a: 'a', o: 'o',
    },
    keyCapFinals: {
      q: 'iu',
      w: 'ang · ak',
      e: 'ei',
      r: 'un · yun',
      t: 'eon · im',
      y: 'aan · on',
      u: 'am · ap',
      i: 'i · ip',
      o: 'o',
      p: 'e · ek',
      a: 'a · aa',
      s: 'at · aat',
      d: 'an',
      f: 'ai',
      g: 'eoi · ui · m',
      h: 'ing · eng',
      j: 'ung · uk',
      k: 'ou',
      l: 'au · aau',
      z: 'aai',
      x: 'oi',
      c: 'yu · u · ng',
      v: 'oe · oeng · oek',
      b: 'ik',
      n: 'in · it',
      m: 'ong · ok',
    },
    keyCapFinalLines: {
      q: ['iu'], w: ['ak aak', 'ang aang'], e: ['ei'], r: ['yun un', 'yut ut'], t: ['im', 'eon eot'],
      y: ['aan', 'on ot'], u: ['am aam', 'ap aap'], i: ['i ip'], o: ['o'], p: ['e ek'],
      a: ['aa a'], s: ['at aat'], d: ['an'], f: ['ai'], g: ['eoi', 'ui m'],
      h: ['ing eng'], j: ['ung uk'], k: ['ou'], l: ['au aau'],
      z: ['aai'], x: ['oi'], c: ['yu u', 'ng'], v: ['oeng', 'oek oe'], b: ['ik'],
      n: ['in it'], m: ['ong ok'],
    },
    finalGroups: [
      {
        title: '韻母 · a 韻（長短分離）',
        subtitle: 'ai/aai、an/aan 徹底獨立，大幅壓低重碼',
        finals: [
          ['a', 'a · aa'],
          ['f', 'ai'],
          ['z', 'aai'],
          ['d', 'an'],
          ['y', 'aan · on · ot'],
          ['s', 'at · aat'],
          ['l', 'au · aau'],
          ['u', 'am · ap · aam · aap'],
          ['w', 'ang · aang · ak · aak'],
        ],
      },
      {
        title: '韻母 · e / i 韻',
        subtitle: 'ei / e / ek / i / ip / iu / ik / in / it / im / ing / eng',
        finals: [
          ['e', 'ei'],
          ['p', 'e · ek · eu · et'],
          ['i', 'i · ip'],
          ['q', 'iu'],
          ['b', 'ik'],
          ['n', 'in · it'],
          ['h', 'ing · eng'],
        ],
      },
      {
        title: '韻母 · o / oe / 互補對',
        subtitle: 'eoi+ui+m、eon+im、oeng+oek+oe 互補零衝突',
        finals: [
          ['o', 'o'],
          ['x', 'oi'],
          ['v', 'oe · oeng · oek'],
          ['m', 'ong · ok'],
          ['g', 'eoi · ui · m'],
          ['t', 'eon · eot · im'],
        ],
      },
      {
        title: '韻母 · u / yu 互補對',
        subtitle: 'un+yun、yu+u+ng 天然互補，總重碼僅 8.44%',
        finals: [
          ['c', 'yu · u · ng'],
          ['r', 'un · ut · yun · yut'],
          ['j', 'ung · uk'],
          ['k', 'ou'],
        ],
      },
    ],
    legend:
      '粵雙 v2・極低重碼 · 保留 A/E/I/O 與 gw→Q kw→R ng→V 零→O｜三組互補對 · 重碼 8.44% · 唔 og · 五 oc',
    initialGroupTitle: '聲母（粵雙 v2・極低重碼）',
    initialGroupSubtitle:
      '沿用經典聲母習慣：gw→Q · kw→R · ng→V · 零聲母→O（唔 og · 五 oc）；長短韻獨立＋三組互補對，重碼腰斬至 8.44%',
    zeroInitialHint:
      '「O」鍵在首鍵擔任零聲母引導（如愛 ox、安 oy、唔 og、五 oc），在次鍵代表純單元音韻母 o（如我 vo、多 do）。',
  },

  'lichen-v2-erg': {
    id: 'lichen-v2-erg',
    schemaId: 'yue_double_v2_erg',
    name: 'LichenIME 粵雙 v2・極致工學',
    shortLabel: '粵雙3・工學',
    description: 'v2 方案 3（ng 右移至 I · 中排 53.4% · SFB 7.57% · 左右 54/46 · 重碼 8.44%）',
    ngInitialKey: 'i',
    syllabicM: 'of',
    syllabicMAlias: 'mm',
    syllabicNg: 'oc',
    syllabicNgAlias: 'ii',
    zeroInitialAliasVowels: ['a', 'e'],
    finals: {
      oeng: 'r', oek: 'r', oe: 'r',
      eoi: 'f', ui: 'f',
      eon: 't', eot: 't', im: 't',
      aang: 'v', aak: 'v', ang: 'v', ak: 'v',
      aai: 'z',
      ai: 'i',
      aan: 'y', on: 'y', ot: 'y',
      an: 'e',
      aat: 'w', at: 'w',
      aau: 'd', au: 'd',
      aam: 'n', aap: 'n', am: 'n', ap: 'n',
      ing: 'u', eng: 'u',
      ong: 'm', ok: 'm',
      ung: 'h', uk: 'h',
      yun: 'g', yut: 'g', un: 'g', ut: 'g',
      yu: 'c', u: 'c',
      iu: 'q',
      ik: 'b',
      in: 'o', it: 'o',
      ip: 'l', i: 'l',
      oi: 'x',
      ei: 's',
      ek: 'p', eu: 'p', et: 'p', e: 'p', em: 'p',
      ou: 'k',
      o: 'j',
      aa: 'a', a: 'a',
    },
    keyCapFinals: {
      q: 'iu',
      w: 'at · aat',
      e: 'an',
      r: 'oe · oeng · oek',
      t: 'eon · im',
      y: 'aan · on',
      u: 'ing · eng',
      i: 'ai',
      o: 'in · it',
      p: 'e · ek',
      a: 'a · aa',
      s: 'ei',
      d: 'au · aau',
      f: 'eoi · ui · m',
      g: 'un · yun',
      h: 'ung · uk',
      j: 'o',
      k: 'ou',
      l: 'i · ip',
      z: 'aai',
      x: 'oi',
      c: 'yu · u · ng',
      v: 'ang · ak',
      b: 'ik',
      n: 'am · ap',
      m: 'ong · ok',
    },
    keyCapFinalLines: {
      q: ['iu'], w: ['at aat'], e: ['an'], r: ['oeng', 'oek oe'], t: ['im', 'eon eot'],
      y: ['aan', 'on ot'], u: ['ing eng'], i: ['ai'], o: ['in it'], p: ['e ek'],
      a: ['aa a'], s: ['ei'], d: ['au aau'], f: ['eoi', 'ui m'], g: ['yun un', 'yut ut'],
      h: ['ung uk'], j: ['o'], k: ['ou'], l: ['i ip'],
      z: ['aai'], x: ['oi'], c: ['yu u', 'ng'], v: ['ak aak', 'ang aang'], b: ['ik'],
      n: ['am aam', 'ap aap'], m: ['ong ok'],
    },
    finalGroups: [
      {
        title: '韻母 · a 韻（長短分離）',
        subtitle: 'aa/au 坐鎮中排，ai/aai、an/aan 徹底獨立',
        finals: [
          ['a', 'a · aa'],
          ['i', 'ai'],
          ['z', 'aai'],
          ['e', 'an'],
          ['y', 'aan · on · ot'],
          ['w', 'at · aat'],
          ['d', 'au · aau'],
          ['n', 'am · ap · aam · aap'],
          ['v', 'ang · aang · ak · aak'],
        ],
      },
      {
        title: '韻母 · e / i 韻（中排主鍵化）',
        subtitle: '高頻 ei→S、i/ip→L 進駐中排，SFB 低至 7.57%',
        finals: [
          ['s', 'ei'],
          ['p', 'e · ek · eu · et'],
          ['l', 'i · ip'],
          ['q', 'iu'],
          ['b', 'ik'],
          ['o', 'in · it'],
          ['u', 'ing · eng'],
        ],
      },
      {
        title: '韻母 · o / oe / 互補對',
        subtitle: '最高頻 o→J 交給右手食指中排，eoi+ui+m→F',
        finals: [
          ['j', 'o'],
          ['x', 'oi'],
          ['r', 'oe · oeng · oek'],
          ['m', 'ong · ok'],
          ['f', 'eoi · ui · m'],
          ['t', 'eon · eot · im'],
        ],
      },
      {
        title: '韻母 · u / yu 互補對',
        subtitle: 'ou→K、ung/uk→H、un/yun→G 全數坐鎮中排主鍵',
        finals: [
          ['c', 'yu · u · ng'],
          ['g', 'un · ut · yun · yut'],
          ['h', 'ung · uk'],
          ['k', 'ou'],
        ],
      },
    ],
    legend:
      '粵雙 v2・極致工學 · 注意聲母 ng→I（gw→Q kw→R 零→O）｜中排 53.4% · SFB 7.57% · 唔 of · 五 oc',
    initialGroupTitle: '聲母（粵雙 v2・極致工學）',
    initialGroupSubtitle:
      '聲母 ng 右移至 I 鍵平衡雙手（54/46）：gw→Q · kw→R · ng→I · 零聲母→O（唔 of · 五 oc）；V 鍵專職韻母',
    zeroInitialHint:
      '「O」鍵在首鍵擔任零聲母引導（如愛 ox、安 oy、唔 of、五 oc），在次鍵代表韻母 in · it（如面 mo、熱 jo）。',
  },
}

const initialMapByScheme = new Map<LichenCantoneseSchemeId, Map<string, string>>()
const finalDetailMapByScheme = new Map<LichenCantoneseSchemeId, Map<string, string>>()

for (const id of LICHEN_CANTONESE_SCHEME_IDS) {
  const spec = LICHEN_CANTONESE_SCHEMES[id]
  initialMapByScheme.set(id, new Map(buildInitialList(spec.ngInitialKey)))
  const fMap = new Map<string, string>()
  for (const g of spec.finalGroups) {
    for (const [k, s] of g.finals) fMap.set(k, s)
  }
  finalDetailMapByScheme.set(id, fMap)
}

/**
 * Encode a single Jyutping syllable (e.g. "ngo5", "gwong2", "m4", "hoeng1")
 * into a 2-key LichenIME Cantonese Double Jyutping code + optional tone (1-6).
 */
export function encodeLichenCantoneseSyllable(
  raw: string,
  scheme: LichenCantoneseSchemeId = 'lichen',
): { code: string; tone: string } {
  const spec = LICHEN_CANTONESE_SCHEMES[scheme]
  const s = raw.trim().toLowerCase()
  const m = s.match(/^([a-z]+)([1-6]?)$/)
  if (!m) return { code: s.replace(/[^a-z]/g, ''), tone: '' }

  const body = m[1]!
  const tone = m[2] ?? ''

  // Standalone syllabic nasals
  if (body === 'm') return { code: spec.syllabicM, tone }
  if (body === 'ng') return { code: spec.syllabicNg, tone }

  let initKey: string
  let fin: string
  if (/^[aeiouy]/.test(body)) {
    initKey = 'o'
    fin = body
  } else if (body.startsWith('ng')) {
    initKey = spec.ngInitialKey
    fin = body.slice(2)
  } else if (body.startsWith('gw')) {
    initKey = 'q'
    fin = body.slice(2)
  } else if (body.startsWith('kw')) {
    initKey = 'r'
    fin = body.slice(2)
  } else {
    initKey = body[0]!
    fin = body.slice(1)
  }

  const finKey = spec.finals[fin]
  if (!finKey) {
    return { code: `${initKey}${fin[0] ?? ''}`, tone }
  }
  return { code: `${initKey}${finKey}`, tone }
}

/**
 * Return all Rime-accepted 2-key codes for a single Jyutping syllable in a LichenIME scheme.
 * Index 0 is always the canonical code; subsequent entries mirror Rime `derive` aliases:
 * - `y` as zero-conflict alias for initial `j` (`derive/^j([a-z][1-6]?)$/y$1/`)
 * - `mm` for syllabic `m`, `vv`/`ii` for syllabic `ng`
 * - vowel-prefix aliases (`aa`/`ee`/`ii` for zero-initial syllables where supported)
 */
export function getLichenCantoneseSyllableVariants(
  raw: string,
  scheme: LichenCantoneseSchemeId = 'lichen',
): { codes: string[]; tone: string } {
  const spec = LICHEN_CANTONESE_SCHEMES[scheme]
  const { code, tone } = encodeLichenCantoneseSyllable(raw, scheme)
  const codes: string[] = [code]

  const s = raw.trim().toLowerCase()
  const m = s.match(/^([a-z]+)([1-6]?)$/)
  if (!m) return { codes, tone }
  const body = m[1]!

  if (body === 'm') {
    if (!codes.includes(spec.syllabicMAlias)) codes.push(spec.syllabicMAlias)
  } else if (body === 'ng') {
    if (!codes.includes(spec.syllabicNgAlias)) codes.push(spec.syllabicNgAlias)
  } else if (/^[aeiouy]/.test(body)) {
    const lead = body[0]!
    if (spec.zeroInitialAliasVowels.includes(lead) && code.length === 2) {
      const alias = `${lead}${code[1]!}`
      if (!codes.includes(alias)) codes.push(alias)
    }
  } else if (body.startsWith('j') && code.startsWith('j') && code.length === 2) {
    const alias = `y${code[1]!}`
    if (!codes.includes(alias)) codes.push(alias)
  }

  return { codes, tone }
}

/**
 * Linear-time syllable-by-syllable evaluator that accepts both canonical codes
 * and all LichenIME Rime `derive` aliases (`y` for `j`, `mm`, `vv`/`ii`, vowel double-tap).
 */
export function evaluateLichenCantoneseInput(
  rawInput: string,
  jyutping: string,
  scheme: LichenCantoneseSchemeId,
  requireTone: boolean,
): {
  status: 'match' | 'prefix' | 'mismatch'
  matchedLength: number
  targetLength: number
  expectedKey?: string
} {
  const v = rawInput.trim().toLowerCase().replace(/\s+/g, '')
  const syllables = jyutping
    .trim()
    .toLowerCase()
    .split(/[\s,，、;；?!？！·]+/)
    .filter(Boolean)

  const variantsPerSyl = syllables.map((syl) => {
    const { codes, tone } = getLichenCantoneseSyllableVariants(syl, scheme)
    return {
      toneless: codes,
      toned: codes.map((c) => `${c}${tone}`),
    }
  })

  const evalAgainstMode = (useToned: boolean) => {
    const lists = variantsPerSyl.map((item) => (useToned ? item.toned : item.toneless))
    const targetLength = lists.reduce((sum, list) => sum + (list[0]?.length ?? 0), 0)

    if (v.length === 0) {
      return {
        status: 'prefix' as const,
        matchedLength: 0,
        targetLength,
        expectedKey: lists[0]?.[0]?.[0],
      }
    }

    let cursor = 0
    for (let i = 0; i < lists.length; i++) {
      const cands = lists[i]!
      const sylLen = cands[0]?.length ?? 0
      const remaining = v.slice(cursor)

      if (remaining.length === 0) {
        return {
          status: 'prefix' as const,
          matchedLength: cursor,
          targetLength,
          expectedKey: cands[0]?.[0],
        }
      }

      if (remaining.length >= sylLen) {
        const chunk = remaining.slice(0, sylLen)
        if (cands.includes(chunk)) {
          cursor += sylLen
          continue
        }
        // Compute best LCP within this syllable
        let bestLcp = 0
        let expected: string | undefined = cands[0]?.[0]
        for (const cand of cands) {
          let k = 0
          while (k < sylLen && chunk[k] === cand[k]) k++
          if (k > bestLcp) {
            bestLcp = k
            expected = cand[k]
          }
        }
        return {
          status: 'mismatch' as const,
          matchedLength: cursor + bestLcp,
          targetLength,
          expectedKey: expected,
        }
      }

      // Partial syllable at the tail of user input
      const matchingCand = cands.find((c) => c.startsWith(remaining))
      if (matchingCand) {
        return {
          status: 'prefix' as const,
          matchedLength: cursor + remaining.length,
          targetLength,
          expectedKey: matchingCand[remaining.length],
        }
      }

      let bestLcp = 0
      let expected: string | undefined = cands[0]?.[0]
      for (const cand of cands) {
        let k = 0
        while (k < remaining.length && k < cand.length && remaining[k] === cand[k]) k++
        if (k > bestLcp) {
          bestLcp = k
          expected = cand[k]
        }
      }
      return {
        status: 'mismatch' as const,
        matchedLength: cursor + bestLcp,
        targetLength,
        expectedKey: expected,
      }
    }

    if (cursor === v.length) {
      return {
        status: 'match' as const,
        matchedLength: targetLength,
        targetLength,
      }
    }
    return {
      status: 'mismatch' as const,
      matchedLength: targetLength,
      targetLength,
      expectedKey: undefined,
    }
  }

  if (requireTone) {
    return evalAgainstMode(true)
  }

  const tonelessRes = evalAgainstMode(false)
  if (tonelessRes.status !== 'mismatch') return tonelessRes

  // In toneless mode, also accept toned input (1-6) if user types tones
  if (/[1-6]/.test(v)) {
    const tonedRes = evalAgainstMode(true)
    if (tonedRes.status !== 'mismatch') return tonedRes
  }
  return tonelessRes
}

/** Encode a full Cantonese word + Jyutping reading into Lexeme['typing'] for a LichenIME scheme. */
export function encodeWordLichenCantonese(
  wordText: string,
  jyutping: string,
  scheme: LichenCantoneseSchemeId = 'lichen',
): Lexeme['typing'] {
  const chars = [...wordText]
  const syllables = jyutping.trim().split(/\s+/).filter(Boolean)
  const segments: TypingSegment[] = []
  const tonelessParts: string[] = []
  const tonedParts: string[] = []
  const breakdownParts: string[] = []

  syllables.forEach((syl, idx) => {
    const { code, tone } = encodeLichenCantoneseSyllable(syl, scheme)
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

export function buildLichenCantoneseKeyboardProfile(
  scheme: LichenCantoneseSchemeId = 'lichen',
): KeyboardProfile {
  const spec = LICHEN_CANTONESE_SCHEMES[scheme]
  const initMap = initialMapByScheme.get(scheme)!
  const caps: Record<string, KeyboardKeyCap> = {}
  for (const key of 'abcdefghijklmnopqrstuvwxyz') {
    caps[key] = {
      top: initMap.get(key),
      bottom: spec.keyCapFinals[key],
      bottomLines: spec.keyCapFinalLines[key],
    }
  }
  return {
    kind: 'qwerty-dual',
    caps,
    finalColorFamily: 'cantonese',
    legend: spec.legend,
  }
}

export function buildLichenCantoneseKeymapGroups(
  scheme: LichenCantoneseSchemeId = 'lichen',
): KeymapGroup[] {
  const spec = LICHEN_CANTONESE_SCHEMES[scheme]
  const initials = buildInitialList(spec.ngInitialKey)
  return [
    {
      title: spec.initialGroupTitle,
      subtitle: spec.initialGroupSubtitle,
      keys: initials.map(([key, sound]) => ({
        key,
        label: sound,
        sounds: [sound],
        note: key === 'o' ? '零聲母引導' : '聲母',
      })),
    },
    ...spec.finalGroups.map((g) => ({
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
  scheme: LichenCantoneseSchemeId = 'lichen',
): KeyCard[] {
  const spec = LICHEN_CANTONESE_SCHEMES[scheme]
  const initMap = initialMapByScheme.get(scheme)!
  const finalMap = finalDetailMapByScheme.get(scheme)!

  return 'abcdefghijklmnopqrstuvwxyz'.split('').map((key) => {
    const upper = key.toUpperCase()
    const initSound = initMap.get(key)
    const finSound = finalMap.get(key)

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
      bodyParts.push(spec.zeroInitialHint)
    } else if (initSound && finSound) {
      bodyParts.push(
        `「${upper}」鍵在${spec.shortLabel}中同時擔任聲母 ${initSound} 與韻母 ${finSound}。首鍵按出聲母、次鍵按出韻母，每字固定兩鍵零衝突。`,
      )
    } else if (initSound) {
      bodyParts.push(`「${upper}」鍵在${spec.shortLabel}中代表聲母 ${initSound}。`)
    } else if (finSound) {
      bodyParts.push(
        `「${upper}」鍵在${spec.shortLabel}中專職韻母 ${finSound}（無對應聲母；注意粵拼 j 聲母請按 J 鍵）。`,
      )
    }

    return {
      key: upper,
      title: roles.join(' · ') || upper,
      body: bodyParts.join(' '),
      examples: [...initEx, ...finEx],
    }
  })
}
