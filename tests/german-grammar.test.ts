import { describe, expect, it } from 'vitest'
import { ALL_LANGUAGE_IDS, levelCountFor } from '../src/core/types'
import {
  germanGrammarAdapter,
  germanGrammarEvaluate,
  germanGrammarMatches,
} from '../src/languages/german-grammar/adapter'
import { META_BY_ID } from '../src/languages/meta'

describe('German Grammar plugin (CEFR A1–C2)', () => {
  it('loads all 240 unique CEFR A1–C2 patterns across 5 units matching META_BY_ID', () => {
    expect(ALL_LANGUAGE_IDS).toContain('german-grammar')
    expect(germanGrammarAdapter.isStub).toBe(false)
    expect(germanGrammarAdapter.words).toHaveLength(240)
    expect(levelCountFor(germanGrammarAdapter.words.length)).toBe(24)

    const meta = META_BY_ID['german-grammar']
    expect(meta.name).toBe(germanGrammarAdapter.name)
    expect(meta.nativeEmblem).toBe(germanGrammarAdapter.nativeEmblem)
    expect(meta.englishName).toBe(germanGrammarAdapter.englishName)
    expect(meta.tagline).toBe(germanGrammarAdapter.tagline)
    expect(meta.color).toBe(germanGrammarAdapter.color)
    expect(meta.speechLang).toBe(germanGrammarAdapter.speechLang)
    expect(meta.wordCount).toBe(240)

    expect(germanGrammarAdapter.units.map((u) => u.id)).toEqual([
      'a1',
      'a2',
      'b1',
      'b2',
      'c1-c2',
    ])
    const unitTotal = germanGrammarAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(240)

    const seenForms = new Set<string>()
    for (let i = 0; i < germanGrammarAdapter.words.length; i++) {
      const w = germanGrammarAdapter.words[i]!
      expect(w.id).toBe(`german-grammar:${i}`)
      expect(seenForms.has(w.script.text)).toBe(false)
      seenForms.add(w.script.text)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(w.phonetics.primary?.length).toBeGreaterThan(0)
      expect(w.example?.text?.length).toBeGreaterThan(0)
      expect(w.example?.translation?.length).toBeGreaterThan(0)
      expect(w.linguisticNote?.kind).toBe('contrastive')
      expect(germanGrammarMatches(w.typing.canonical, w, { umlautMode: 'strict' })).toBe(true)
    }
  })

  it('supports relaxed (ae/oe/ue/ss + plain) and strict umlaut/ß evaluation with anchor patterns', () => {
    const weil = germanGrammarAdapter.words[80]!
    expect(weil.script.text).toBe('weil + ... + Verb（句尾）')
    expect(germanGrammarMatches('weil', weil)).toBe(true)
    expect(germanGrammarEvaluate('we', weil).status).toBe('prefix')
    expect(germanGrammarEvaluate('we', weil).expectedKeys?.[0]?.key).toBe('i')

    const umZu = germanGrammarAdapter.words[88]!
    expect(umZu.script.text).toBe('um ... zu + Infinitiv')
    expect(germanGrammarMatches('um zu', umZu)).toBe(true)

    const wuerde = germanGrammarAdapter.words[110]!
    expect(wuerde.script.text).toBe('würde + Infinitiv（Konjunktiv II）')
    const relaxedDigraph = germanGrammarEvaluate('wuerde', wuerde, { umlautMode: 'relaxed' })
    expect(relaxedDigraph.status).toBe('match')
    expect(relaxedDigraph.softNotice).toContain('würde')
    expect(germanGrammarMatches('wurde', wuerde, { umlautMode: 'relaxed' })).toBe(true)
    expect(germanGrammarMatches('wuerde', wuerde, { umlautMode: 'strict' })).toBe(false)
    expect(germanGrammarMatches('würde', wuerde, { umlautMode: 'strict' })).toBe(true)

    const trotz = germanGrammarAdapter.words[122]!
    expect(trotz.script.text).toBe('trotz + Genitiv')
    expect(germanGrammarMatches('trotz', trotz)).toBe(true)
  })

  it('provides grammar keymap groups, accent guide, and keyCards', () => {
    expect(germanGrammarAdapter.keyboardProfile.kind).toBe('accent-bar')
    expect(germanGrammarAdapter.accentGuide).toHaveLength(4)
    expect(germanGrammarAdapter.keymapGroups).toHaveLength(2)
    expect(germanGrammarAdapter.keyCards).toHaveLength(6)
  })
})
