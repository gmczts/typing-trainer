import { describe, expect, it } from 'vitest'
import { HangulAutomaton, decomposeSyllable, decomposeToKeystrokes } from '../src/core/hangul'
import { levelCountFor } from '../src/core/types'
import { koreanAdapter } from '../src/languages/korean/adapter'
import { META_BY_ID } from '../src/languages/meta'

describe('Korean plugin (KS X 5002 두벌식)', () => {
  it('loads all 10,500 unique words across 1,050 levels and matches meta.ts', () => {
    expect(koreanAdapter.isStub).toBe(false)
    expect(koreanAdapter.words).toHaveLength(10500)
    expect(levelCountFor(koreanAdapter.words.length)).toBe(1050)

    const meta = META_BY_ID.korean
    expect(meta.name).toBe(koreanAdapter.name)
    expect(meta.nativeEmblem).toBe(koreanAdapter.nativeEmblem)
    expect(meta.englishName).toBe(koreanAdapter.englishName)
    expect(meta.tagline).toBe(koreanAdapter.tagline)
    expect(meta.color).toBe(koreanAdapter.color)
    expect(meta.speechLang).toBe(koreanAdapter.speechLang)
    expect(meta.isStub).toBe(koreanAdapter.isStub)
    expect(meta.wordCount).toBe(koreanAdapter.words.length)

    const unitTotal = koreanAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(10500)

    const seen = new Set<string>()
    for (let i = 0; i < koreanAdapter.words.length; i++) {
      const w = koreanAdapter.words[i]!
      expect(w.id).toBe(`korean:${i}`)
      expect(seen.has(w.script.text)).toBe(false)
      seen.add(w.script.text)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(koreanAdapter.matches(w.script.text, w)).toBe(true)
    }
    expect(koreanAdapter.words[0].script.text).toBe('것')
    expect(koreanAdapter.words[5999].script.text).toBe('식도')
  })

  it('uses authentic 26-key KS X 5002 layout with NO comma/period/slash keys', () => {
    const caps = koreanAdapter.keyboardProfile.caps ?? {}
    const capKeys = Object.keys(caps)
    expect(capKeys).toHaveLength(26)
    expect(capKeys).not.toContain(',')
    expect(capKeys).not.toContain('.')
    expect(capKeys).not.toContain('/')

    const groupKeys = koreanAdapter.keymapGroups.flatMap((g) => g.keys.map((k) => k.key))
    expect(groupKeys).toHaveLength(26)
    expect(groupKeys).not.toContain(',')
    expect(groupKeys).not.toContain('.')
    expect(groupKeys).not.toContain('/')
    expect(koreanAdapter.keyCards).toHaveLength(26)
  })

  it('expands compound vowels and compound codas in decomposeToKeystrokes()', () => {
    expect(decomposeSyllable('것')).toEqual(['ㄱ', 'ㅓ', 'ㅅ'])

    // Compound vowel: 과 -> ㄱ ㅗ ㅏ [r, h, k]
    const gwa = decomposeToKeystrokes('과')
    expect(gwa.map((k) => k.jamo)).toEqual(['ㄱ', 'ㅗ', 'ㅏ'])
    expect(gwa.map((k) => k.key)).toEqual(['r', 'h', 'k'])

    // Compound coda: 닭 -> ㄷ ㅏ ㄹ ㄱ [e, k, f, r]
    const dak = decomposeToKeystrokes('닭')
    expect(dak.map((k) => k.jamo)).toEqual(['ㄷ', 'ㅏ', 'ㄹ', 'ㄱ'])
    expect(dak.map((k) => k.key)).toEqual(['e', 'k', 'f', 'r'])

    // Tense consonant requires shift
    const kka = decomposeToKeystrokes('까')
    expect(kka[0]).toEqual({ jamo: 'ㄲ', key: 'r', shift: true })
  })

  it('composes syllables and handles backspace cleanly in HangulAutomaton', () => {
    // r + k -> 가
    let s = HangulAutomaton.create()
    s = HangulAutomaton.feedKey(s, 'r')
    expect(HangulAutomaton.toText(s)).toBe('ㄱ')
    s = HangulAutomaton.feedKey(s, 'k')
    expect(HangulAutomaton.toText(s)).toBe('가')

    // r + h + k -> 과
    let gwa = HangulAutomaton.create()
    for (const k of ['r', 'h', 'k']) gwa = HangulAutomaton.feedKey(gwa, k)
    expect(HangulAutomaton.toText(gwa)).toBe('과')

    // Backspace from 과 -> 고 -> ㄱ -> ''
    gwa = HangulAutomaton.backspace(gwa)
    expect(HangulAutomaton.toText(gwa)).toBe('고')
    gwa = HangulAutomaton.backspace(gwa)
    expect(HangulAutomaton.toText(gwa)).toBe('ㄱ')
    gwa = HangulAutomaton.backspace(gwa)
    expect(HangulAutomaton.toText(gwa)).toBe('')

    // e + k + f + r -> 닭
    let dak = HangulAutomaton.create()
    for (const k of ['e', 'k', 'f', 'r']) dak = HangulAutomaton.feedKey(dak, k)
    expect(HangulAutomaton.toText(dak)).toBe('닭')

    // Backspace from compound coda 닭 -> 달 -> 다
    dak = HangulAutomaton.backspace(dak)
    expect(HangulAutomaton.toText(dak)).toBe('달')
    dak = HangulAutomaton.backspace(dak)
    expect(HangulAutomaton.toText(dak)).toBe('다')

    // Liaison split: 닭 + ㅣ -> 달기
    let dalgi = HangulAutomaton.create()
    for (const k of ['e', 'k', 'f', 'r', 'l']) dalgi = HangulAutomaton.feedKey(dalgi, k)
    expect(HangulAutomaton.toText(dalgi)).toBe('달기')
  })

  it('translates all 21 POS tags present in korean-words.json', () => {
    const rawToLabel = new Map<string, string>()
    for (const w of koreanAdapter.words) {
      const pos = w.glosses.pos
      expect(pos).toBeDefined()
      rawToLabel.set(pos!.raw, pos!.label)
      // Every raw POS tag must be translated (label differs from raw tag)
      expect(pos!.label).not.toBe(pos!.raw)
    }
    expect(rawToLabel.size).toBe(21)
  })
})
