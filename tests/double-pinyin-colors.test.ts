import { describe, expect, it } from 'vitest'
import {
  CANTONESE_FINAL_TIERS,
  getFinalLegend,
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

describe('Double-Pinyin Scheme D: 5-Vowel-Family Constellation × Primary/Secondary Dual-Tone', () => {
  it('assigns every Cantonese double-pinyin final (v1, v2×3, SGPB) its true vowel family and primary/secondary role', () => {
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

        const seen = new Set<number>()
        for (const tok of flat) {
          const expectedFamily = CANTONESE_FINAL_TIERS[tok.text.toLowerCase()]
          expect(
            expectedFamily,
            `Cantonese final "${tok.text}" on ${name}:${key} must have explicit vowel family`,
          ).toBeDefined()
          expect(tok.tier).toBe(expectedFamily)
          expect(tok.isSecondary).toBe(seen.has(tok.tier))
          seen.add(tok.tier)
        }
      }
    }
  })

  it('assigns every Mandarin Shuangpin final (4 schemes) its true vowel nucleus and primary/secondary role', () => {
    const schemes: ShuangpinSchemeId[] = ['flypy', 'zrm', 'mspy', 'sogou']
    for (const scheme of schemes) {
      const profile = buildShuangpinKeyboardProfile(scheme)
      expect(profile.finalColorFamily).toBe('mandarin')
      for (const [key, cap] of Object.entries(profile.caps ?? {})) {
        const lines = cap.bottomLines ?? (cap.bottom ? [cap.bottom] : [])
        const resolved = resolveKeycapFinalLines(lines, 'mandarin')
        const flat = resolved.flat()

        const seen = new Set<number>()
        for (const tok of flat) {
          const expectedFamily = MANDARIN_FINAL_TIERS[tok.text.toLowerCase()]
          expect(
            expectedFamily,
            `Mandarin final "${tok.text}" on ${scheme}:${key} must have explicit vowel family`,
          ).toBeDefined()
          expect(tok.tier).toBe(expectedFamily)
          expect(tok.tier).toBeLessThanOrEqual(4)
          expect(tok.isSecondary).toBe(seen.has(tok.tier))
          seen.add(tok.tier)
        }
      }
    }
  })

  it('highlights cross-family complementary finals at primary weight and softens same-family companions', () => {
    // Cantonese Scheme 3 cross-family keys: F (eoi/ui/m), T (im/eon eot), Y (aan/on ot)
    const fKey = resolveKeycapFinalLines(['eoi', 'ui m'], 'cantonese').flat()
    expect(fKey.map((t) => t.tier)).toEqual([1, 4, 5])
    expect(fKey.map((t) => t.isSecondary)).toEqual([false, false, false])

    const tKey = resolveKeycapFinalLines(['im', 'eon eot'], 'cantonese').flat()
    expect(tKey.map((t) => t.tier)).toEqual([2, 1, 1])
    expect(tKey.map((t) => t.isSecondary)).toEqual([false, false, true])

    const yKey = resolveKeycapFinalLines(['aan', 'on ot'], 'cantonese').flat()
    expect(yKey.map((t) => t.tier)).toEqual([0, 3, 3])
    expect(yKey.map((t) => t.isSecondary)).toEqual([false, false, true])

    // Cantonese Scheme 3 same-family keys: R (oeng/oek oe), G (yun un/yut ut)
    const rKey = resolveKeycapFinalLines(['oeng', 'oek oe'], 'cantonese').flat()
    expect(rKey.map((t) => t.tier)).toEqual([1, 1, 1])
    expect(rKey.map((t) => t.isSecondary)).toEqual([false, true, true])

    const gKey = resolveKeycapFinalLines(['yun un', 'yut ut'], 'cantonese').flat()
    expect(gKey.map((t) => t.tier)).toEqual([4, 4, 4, 4])
    expect(gKey.map((t) => t.isSecondary)).toEqual([false, true, true, true])

    // Mandarin cross-family (Flypy K: ing uai) vs same-family (Flypy X: ia ua)
    const flypyK = resolveKeycapFinalLines(['ing uai'], 'mandarin').flat()
    expect(flypyK.map((t) => t.tier)).toEqual([2, 0])
    expect(flypyK.map((t) => t.isSecondary)).toEqual([false, false])

    const flypyX = resolveKeycapFinalLines(['ia ua'], 'mandarin').flat()
    expect(flypyX.map((t) => t.tier)).toEqual([0, 0])
    expect(flypyX.map((t) => t.isSecondary)).toEqual([false, true])

    expect(getFinalLegend('cantonese')).toHaveLength(6)
    expect(getFinalLegend('mandarin')).toHaveLength(5)
  })

  it('ignores placeholder dashes when tokenizing empty keycaps', () => {
    expect(tokenizeFinalLine('—')).toEqual([])
    expect(resolveKeycapFinalLines(['—'], 'cantonese')).toEqual([])
  })
})
