import { describe, expect, it } from 'vitest'
import {
  CANTONESE_FINAL_TIERS,
  MANDARIN_FINAL_TIERS,
  resolveKeycapFinalLines,
  tokenizeFinalLine,
} from '../src/core/doublePinyinColors'
import { cantoneseAdapter } from '../src/languages/cantonese/adapter'
import {
  buildLichenCantoneseKeyboardProfile,
  LICHEN_CANTONESE_SCHEME_IDS,
} from '../src/languages/cantonese/lichenDouble'
import { buildShuangpinKeyboardProfile, type ShuangpinSchemeId } from '../src/languages/chinese/shuangpin'

describe('Double-Pinyin 4-tier usage frequency coloring & adjacent anti-collision', () => {
  it('guarantees zero adjacent color collisions across all Cantonese double-pinyin schemes (v1, v2×3, SGPB)', () => {
    const profiles = [
      ...LICHEN_CANTONESE_SCHEME_IDS.map((id) => ({
        name: id,
        profile: buildLichenCantoneseKeyboardProfile(id),
      })),
      { name: 'sgpb', profile: cantoneseAdapter.resolveKeyboardProfile!({ inputScheme: 'sgpb' }) },
    ]

    for (const { name, profile } of profiles) {
      expect(profile.finalColorFamily, `${name} should declare cantonese family`).toBe('cantonese')
      for (const [key, cap] of Object.entries(profile.caps ?? {})) {
        const lines = cap.bottomLines ?? (cap.bottom ? [cap.bottom] : [])
        const resolved = resolveKeycapFinalLines(lines, 'cantonese')
        const flat = resolved.flat()

        // Every final token must exist explicitly in CANTONESE_FINAL_TIERS
        for (const tok of flat) {
          expect(
            CANTONESE_FINAL_TIERS[tok.text.toLowerCase()],
            `Cantonese final "${tok.text}" on ${name}:${key} must have explicit tier`,
          ).toBeDefined()
        }

        // Zero adjacent color collisions across all tokens on the keycap
        for (let i = 1; i < flat.length; i++) {
          expect(
            flat[i]!.tier,
            `Adjacent finals "${flat[i - 1]!.text}" and "${flat[i]!.text}" on ${name}:${key} must differ in color`,
          ).not.toBe(flat[i - 1]!.tier)
        }
      }
    }
  })

  it('guarantees zero adjacent color collisions across all 4 Mandarin Shuangpin schemes', () => {
    const schemes: ShuangpinSchemeId[] = ['flypy', 'zrm', 'mspy', 'sogou']
    for (const scheme of schemes) {
      const profile = buildShuangpinKeyboardProfile(scheme)
      expect(profile.finalColorFamily).toBe('mandarin')
      for (const [key, cap] of Object.entries(profile.caps ?? {})) {
        const lines = cap.bottomLines ?? (cap.bottom ? [cap.bottom] : [])
        const resolved = resolveKeycapFinalLines(lines, 'mandarin')
        const flat = resolved.flat()

        for (const tok of flat) {
          expect(
            MANDARIN_FINAL_TIERS[tok.text.toLowerCase()],
            `Mandarin final "${tok.text}" on ${scheme}:${key} must have explicit tier`,
          ).toBeDefined()
        }

        for (let i = 1; i < flat.length; i++) {
          expect(
            flat[i]!.tier,
            `Adjacent finals "${flat[i - 1]!.text}" and "${flat[i]!.text}" on ${scheme}:${key} must differ in color`,
          ).not.toBe(flat[i - 1]!.tier)
        }
      }
    }
  })

  it('never wraps low-frequency T4 finals up to hot T1 during anti-collision stepping', () => {
    // R key in v2-erg: oeng (T2) / oek (T4) oe (T4) -> oe must step to T3 (2), never T1 (0)
    const rKey = resolveKeycapFinalLines(['oeng', 'oek oe'], 'cantonese').flat()
    expect(rKey.map((t) => t.tier)).toEqual([1, 3, 2])

    // Y key in v2-erg: aan (T2) / on (T4) ot (T4) -> ot must step to T3 (2), never T1 (0)
    const yKey = resolveKeycapFinalLines(['aan', 'on ot'], 'cantonese').flat()
    expect(yKey.map((t) => t.tier)).toEqual([1, 3, 2])

    // G key in v2-erg: yun (T2) un (T3) / yut (T4) ut (T4) -> ut must step to T3 (2), never T1 (0)
    const gKey = resolveKeycapFinalLines(['yun un', 'yut ut'], 'cantonese').flat()
    expect(gKey.map((t) => t.tier)).toEqual([1, 2, 3, 2])
  })

  it('ignores placeholder dashes when tokenizing empty keycaps', () => {
    expect(tokenizeFinalLine('—')).toEqual([])
    expect(resolveKeycapFinalLines(['—'], 'cantonese')).toEqual([])
  })
})
