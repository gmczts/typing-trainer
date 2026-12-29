/**
 * Shared 4-tier usage-frequency color engine with non-wrapping adjacent anti-collision
 * for double-pinyin keycap finals (Cantonese + Mandarin).
 *
 * Strictly mirrors LichenIME Android (`DoublePinyinFinalColors` in `KeyboardVisualTokens.kt`)
 * and macOS (`DoublePinyinFinalColors` in `RetroRpgChrome.swift`):
 * - Every final is assigned to one of 4 vivid WCAG AA+ tiers based on corpus frequency:
 *   - Tier 0 (T1 極高頻): >= 3.5%
 *   - Tier 1 (T2 高頻):   1.5–3.5% (Cantonese) / 2.0–3.5% (Mandarin)
 *   - Tier 2 (T3 中頻):   0.7–1.5% (Cantonese) / 1.0–2.0% (Mandarin)
 *   - Tier 3 (T4 低頻):   < 0.7%  (Cantonese) / < 1.0%   (Mandarin)
 * - Within a single keycap (reading left-to-right, top-to-bottom), adjacent finals are
 *   guaranteed never to share the same color via a non-wrapping fallback table
 *   (so low-frequency T4 finals step to T3/T2 instead of wrapping to hot T1).
 */

export type FinalUsageTier = 0 | 1 | 2 | 3
export type FinalColorFamily = 'cantonese' | 'mandarin'

export interface ColoredFinalToken {
  text: string
  tier: FinalUsageTier
}

export const FINAL_TIER_CSS_VARS: readonly [string, string, string, string] = [
  'var(--final-t1)',
  'var(--final-t2)',
  'var(--final-t3)',
  'var(--final-t4)',
] as const

export const FINAL_TIER_LEGEND: readonly { tier: FinalUsageTier; label: string; cssVar: string }[] = [
  { tier: 0, label: '極高頻', cssVar: FINAL_TIER_CSS_VARS[0] },
  { tier: 1, label: '高頻', cssVar: FINAL_TIER_CSS_VARS[1] },
  { tier: 2, label: '中頻', cssVar: FINAL_TIER_CSS_VARS[2] },
  { tier: 3, label: '低頻', cssVar: FINAL_TIER_CSS_VARS[3] },
] as const

/** Cantonese 56 finals + syllabic nasals -> 4 usage tiers. */
export const CANTONESE_FINAL_TIERS: Readonly<Record<string, FinalUsageTier>> = {
  // T1 (>= 3.5%)
  i: 0, ou: 0, au: 0, ai: 0, ing: 0, aa: 0, ei: 0, an: 0, ung: 0, in: 0, o: 0, a: 0,
  // T2 (1.5% - 3.5%)
  oeng: 1, at: 1, aan: 1, eoi: 1, ong: 1, aai: 1, oi: 1, ik: 1, am: 1, yun: 1, iu: 1, yu: 1, e: 1, ok: 1, uk: 1,
  // T3 (0.7% - 1.5%)
  ang: 2, aau: 2, un: 2, u: 2, ui: 2, im: 2, aam: 2, ak: 2, aat: 2, aak: 2, ap: 2, eon: 2, m: 2,
  // T4 (< 0.7%)
  it: 3, eng: 3, eot: 3, yut: 3, aap: 3, ip: 3, aang: 3, on: 3, oek: 3, ek: 3, ut: 3, ng: 3, ot: 3, oe: 3, eu: 3, et: 3, em: 3, n: 3,
}

/** Mandarin 35 finals (including keycap aliases v/ü/ve/üe/vn/van) -> 4 usage tiers. */
export const MANDARIN_FINAL_TIERS: Readonly<Record<string, FinalUsageTier>> = {
  // T1 (>= 3.5%)
  i: 0, u: 0, ian: 0, an: 0, ao: 0, ing: 0, e: 0, ai: 0, a: 0,
  // T2 (2.0% - 3.5%)
  ong: 1, ang: 1, ou: 1, uan: 1, eng: 1, en: 1, uo: 1, iao: 1, in: 1, ue: 1, ie: 1, ui: 1,
  // T3 (1.0% - 2.0%)
  v: 2, ü: 2, ei: 2, iang: 2, ia: 2, iu: 2, un: 2, uang: 2, ve: 2, üe: 2, vn: 2, van: 2,
  // T4 (< 1.0%)
  ua: 3, uai: 3, o: 3, er: 3, iong: 3,
}

/**
 * Non-wrapping adjacent anti-collision fallback preference per base tier.
 * Low-frequency T4 (3) steps to T3 (2) or T2 (1), never wrapping up to hot T1 (0).
 */
const FALLBACK_ORDER: Record<FinalUsageTier, readonly FinalUsageTier[]> = {
  0: [1, 2, 3],
  1: [2, 0, 3],
  2: [3, 1, 0],
  3: [2, 1, 0],
}

export function getFinalUsageTier(token: string, family: FinalColorFamily): FinalUsageTier {
  const norm = token.trim().toLowerCase()
  const table = family === 'cantonese' ? CANTONESE_FINAL_TIERS : MANDARIN_FINAL_TIERS
  return table[norm] ?? 2
}

/** Parse one line string (e.g. "yun un" or "ai · aai") into clean final tokens. */
export function tokenizeFinalLine(line: string): string[] {
  return line
    .split(/[\s·/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '—' && s !== '-')
}

/**
 * Resolve every final token across a keycap's lines into its display color tier,
 * guaranteeing that no two adjacent finals on the same keycap share a color.
 */
export function resolveKeycapFinalLines(
  lines: readonly string[],
  family: FinalColorFamily,
): ColoredFinalToken[][] {
  const parsedLines = lines.map(tokenizeFinalLine).filter((toks) => toks.length > 0)
  const flatTokens = parsedLines.flat()
  if (flatTokens.length === 0) return []

  const baseTiers: FinalUsageTier[] = flatTokens.map((tok) => getFinalUsageTier(tok, family))
  const assigned: FinalUsageTier[] = []

  for (let i = 0; i < baseTiers.length; i++) {
    const t = baseTiers[i]!
    if (i === 0 || t !== assigned[i - 1]) {
      assigned.push(t)
    } else {
      const prev = assigned[i - 1]!
      const nextBase = i + 1 < baseTiers.length ? baseTiers[i + 1] : undefined
      const candidates = FALLBACK_ORDER[t]
      const chosen =
        candidates.find((c) => c !== prev && c !== nextBase) ??
        candidates.find((c) => c !== prev) ??
        candidates[0]!
      assigned.push(chosen)
    }
  }

  let cursor = 0
  return parsedLines.map((lineTokens) =>
    lineTokens.map((text) => ({
      text,
      tier: assigned[cursor++]!,
    })),
  )
}
