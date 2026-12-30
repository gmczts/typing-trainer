/**
 * Shared Scheme D (5-Vowel-Family Constellation × Primary/Secondary Dual-Tone)
 * color engine for double-pinyin keycap finals (Cantonese + Mandarin).
 *
 * Strictly mirrors LichenIME Android (`DoublePinyinFinalColors` in `KeyboardVisualTokens.kt`)
 * and macOS (`DoublePinyinFinalColors` in `RetroRpgChrome.swift`):
 * - Every final keeps its true vowel-nucleus family hue (zero anti-collision semantic drift):
 *   - 0: a / aa family       (Coral Terracotta / Cinnabar)
 *   - 1: e / oe / eo / er    (Warm Amber Gold / Caramel Ochre)
 *   - 2: i family            (Cerulean Sky / Indigo Cobalt)
 *   - 3: o family            (Jade Emerald / Pine Malachite)
 *   - 4: u / yu / ü family   (Wisteria Violet / Plum Violet)
 *   - 5: syllabic nasal      (Mica Mist / Slate Ink: m, ng, n)
 * - Within a single keycap (reading left-to-right, top-to-bottom), the first occurrence of
 *   each vowel family renders as primary (`isSecondary: false`, vivid color + ExtraBold),
 *   highlighting both the key's lead final and any cross-family complementary finals.
 *   Subsequent same-family companions render as secondary (`isSecondary: true`, softened
 *   same-hue tint + Medium).
 */

export type FinalUsageTier = 0 | 1 | 2 | 3 | 4 | 5
export type VowelFamilyIndex = FinalUsageTier
export type FinalColorFamily = 'cantonese' | 'mandarin'

export interface ColoredFinalToken {
  text: string
  tier: FinalUsageTier
  isSecondary: boolean
}

export const FINAL_TIER_CSS_VARS: readonly [string, string, string, string, string, string] = [
  'var(--final-f0)',
  'var(--final-f1)',
  'var(--final-f2)',
  'var(--final-f3)',
  'var(--final-f4)',
  'var(--final-f5)',
] as const

export const FINAL_SECONDARY_CSS_VARS: readonly [string, string, string, string, string, string] = [
  'var(--final-f0-soft)',
  'var(--final-f1-soft)',
  'var(--final-f2-soft)',
  'var(--final-f3-soft)',
  'var(--final-f4-soft)',
  'var(--final-f5-soft)',
] as const

export interface FinalLegendItem {
  tier: FinalUsageTier
  label: string
  cssVar: string
}

export const CANTONESE_FINAL_LEGEND: readonly FinalLegendItem[] = [
  { tier: 0, label: 'a', cssVar: FINAL_TIER_CSS_VARS[0] },
  { tier: 1, label: 'e·oe', cssVar: FINAL_TIER_CSS_VARS[1] },
  { tier: 2, label: 'i', cssVar: FINAL_TIER_CSS_VARS[2] },
  { tier: 3, label: 'o', cssVar: FINAL_TIER_CSS_VARS[3] },
  { tier: 4, label: 'u·yu', cssVar: FINAL_TIER_CSS_VARS[4] },
  { tier: 5, label: '鼻音', cssVar: FINAL_TIER_CSS_VARS[5] },
] as const

export const MANDARIN_FINAL_LEGEND: readonly FinalLegendItem[] = [
  { tier: 0, label: 'a', cssVar: FINAL_TIER_CSS_VARS[0] },
  { tier: 1, label: 'e·er', cssVar: FINAL_TIER_CSS_VARS[1] },
  { tier: 2, label: 'i', cssVar: FINAL_TIER_CSS_VARS[2] },
  { tier: 3, label: 'o', cssVar: FINAL_TIER_CSS_VARS[3] },
  { tier: 4, label: 'u·ü', cssVar: FINAL_TIER_CSS_VARS[4] },
] as const

export const FINAL_TIER_LEGEND: readonly FinalLegendItem[] = CANTONESE_FINAL_LEGEND

export function getFinalLegend(family: FinalColorFamily): readonly FinalLegendItem[] {
  return family === 'cantonese' ? CANTONESE_FINAL_LEGEND : MANDARIN_FINAL_LEGEND
}

/** Cantonese 56 finals + syllabic nasals -> 6 phonological vowel families. */
export const CANTONESE_FINAL_TIERS: Readonly<Record<string, FinalUsageTier>> = {
  // 0: a / aa family
  a: 0, aa: 0, ai: 0, aai: 0, an: 0, aan: 0, at: 0, aat: 0,
  au: 0, aau: 0, am: 0, aam: 0, ap: 0, aap: 0, ang: 0, aang: 0, ak: 0, aak: 0,
  // 1: e / oe / eo family
  e: 1, ei: 1, ek: 1, eng: 1, eu: 1, et: 1, em: 1,
  oe: 1, oeng: 1, oek: 1, eoi: 1, eon: 1, eot: 1,
  // 2: i family
  i: 2, iu: 2, im: 2, in: 2, ing: 2, ip: 2, it: 2, ik: 2,
  // 3: o family
  o: 3, oi: 3, ou: 3, on: 3, ot: 3, ong: 3, ok: 3,
  // 4: u / yu family
  u: 4, ui: 4, un: 4, ut: 4, ung: 4, uk: 4, yu: 4, yun: 4, yut: 4,
  // 5: syllabic nasals
  m: 5, ng: 5, n: 5,
}

/** Mandarin 35 finals (including keycap aliases v/ü/ve/üe/vn/van) -> 5 vowel-nucleus families. */
export const MANDARIN_FINAL_TIERS: Readonly<Record<string, FinalUsageTier>> = {
  // 0: a-nucleus
  a: 0, ai: 0, an: 0, ang: 0, ao: 0,
  ia: 0, ian: 0, iang: 0, iao: 0,
  ua: 0, uai: 0, uan: 0, uang: 0, van: 0, üan: 0,
  // 1: e/er-nucleus
  e: 1, ei: 1, en: 1, eng: 1, er: 1,
  ie: 1, ue: 1, ve: 1, üe: 1,
  // 2: i-nucleus
  i: 2, in: 2, ing: 2, iu: 2,
  // 3: o-nucleus
  o: 3, ou: 3, ong: 3, uo: 3, iong: 3,
  // 4: u/ü-nucleus
  u: 4, ui: 4, un: 4, v: 4, ü: 4, vn: 4, ün: 4,
}

export function getFinalUsageTier(token: string, family: FinalColorFamily): FinalUsageTier {
  const norm = token.trim().toLowerCase()
  const table = family === 'cantonese' ? CANTONESE_FINAL_TIERS : MANDARIN_FINAL_TIERS
  const mapped = table[norm]
  if (mapped !== undefined) return mapped
  if (norm === 'm' || norm === 'ng' || norm === 'n') return 5
  if (norm.startsWith('oe') || norm.startsWith('eo') || norm.startsWith('e')) return 1
  if (norm.startsWith('a')) return 0
  if (norm.startsWith('i')) return 2
  if (norm.startsWith('o')) return 3
  if (norm.startsWith('yu') || norm.startsWith('u') || norm.startsWith('v') || norm.startsWith('ü')) return 4
  return 5
}

/** Parse one line string (e.g. "yun un" or "ai · aai") into clean final tokens. */
export function tokenizeFinalLine(line: string): string[] {
  return line
    .split(/[\s·/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '—' && s !== '-')
}

/**
 * Resolve every final token across a keycap's lines into its Scheme D vowel-family
 * color index and primary/secondary visual role.
 */
export function resolveKeycapFinalLines(
  lines: readonly string[],
  family: FinalColorFamily,
): ColoredFinalToken[][] {
  const parsedLines = lines.map(tokenizeFinalLine).filter((toks) => toks.length > 0)
  if (parsedLines.length === 0) return []

  const seen = new Set<FinalUsageTier>()
  return parsedLines.map((lineTokens) =>
    lineTokens.map((text) => {
      const tier = getFinalUsageTier(text, family)
      const isSecondary = seen.has(tier)
      if (!isSecondary) seen.add(tier)
      return { text, tier, isSecondary }
    }),
  )
}
