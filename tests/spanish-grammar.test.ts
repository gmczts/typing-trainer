import { describe, expect, it } from 'vitest'
import { ALL_LANGUAGE_IDS, levelCountFor } from '../src/core/types'
import { META_BY_ID } from '../src/languages/meta'
import {
  spanishGrammarAdapter,
  spanishGrammarEvaluate,
  spanishGrammarMatches,
} from '../src/languages/spanish-grammar/adapter'

describe('Spanish Grammar plugin (CEFR A1–C2 / DELE)', () => {
  it('loads all 240 unique CEFR A1–C2 patterns across 5 units matching META_BY_ID', () => {
    expect(ALL_LANGUAGE_IDS).toContain('spanish-grammar')
    expect(spanishGrammarAdapter.isStub).toBe(false)
    expect(spanishGrammarAdapter.words).toHaveLength(240)
    expect(levelCountFor(spanishGrammarAdapter.words.length)).toBe(24)

    const meta = META_BY_ID['spanish-grammar']
    expect(meta.name).toBe(spanishGrammarAdapter.name)
    expect(meta.nativeEmblem).toBe(spanishGrammarAdapter.nativeEmblem)
    expect(meta.englishName).toBe(spanishGrammarAdapter.englishName)
    expect(meta.tagline).toBe(spanishGrammarAdapter.tagline)
    expect(meta.color).toBe(spanishGrammarAdapter.color)
    expect(meta.speechLang).toBe(spanishGrammarAdapter.speechLang)
    expect(meta.wordCount).toBe(240)

    expect(spanishGrammarAdapter.units.map((u) => u.id)).toEqual([
      'a1',
      'a2',
      'b1',
      'b2',
      'c1-c2',
    ])
    const unitTotal = spanishGrammarAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(240)

    const seenForms = new Set<string>()
    for (let i = 0; i < spanishGrammarAdapter.words.length; i++) {
      const w = spanishGrammarAdapter.words[i]!
      expect(w.id).toBe(`spanish-grammar:${i}`)
      expect(seenForms.has(w.script.text)).toBe(false)
      seenForms.add(w.script.text)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(w.phonetics.primary?.length).toBeGreaterThan(0)
      expect(w.example?.text?.length).toBeGreaterThan(0)
      expect(w.example?.translation?.length).toBeGreaterThan(0)
      expect(w.linguisticNote?.kind).toBe('contrastive')
      expect(spanishGrammarMatches(w.typing.canonical, w, { accentMode: 'strict' })).toBe(true)
    }
  })

  it('supports multi-variant, relaxed accent softNotice, and strict accent evaluation', () => {
    const serEstar = spanishGrammarAdapter.words[0]!
    expect(serEstar.script.text).toBe('ser vs. estar（本質 vs. 狀態）')
    expect(spanishGrammarMatches('ser estar', serEstar)).toBe(true)
    expect(spanishGrammarMatches('ser', serEstar)).toBe(true)
    expect(spanishGrammarMatches('estar', serEstar)).toBe(true)

    const acabarDe = spanishGrammarAdapter.words[56]!
    expect(acabarDe.script.text).toBe('acabar de + Infinitivo')
    expect(spanishGrammarMatches('acabar de', acabarDe)).toBe(true)
    expect(spanishGrammarEvaluate('acabar', acabarDe).status).toBe('prefix')
    expect(spanishGrammarEvaluate('acabar', acabarDe).expectedKeys?.[0]?.key).toBe(' ')

    const ojala = spanishGrammarAdapter.words[107]!
    expect(ojala.script.text).toBe('ojalá (que) + Subjuntivo')
    const relaxed = spanishGrammarEvaluate('ojala', ojala, { accentMode: 'relaxed' })
    expect(relaxed.status).toBe('match')
    expect(relaxed.softNotice).toContain('ojalá')
    expect(spanishGrammarMatches('ojala que', ojala, { accentMode: 'relaxed' })).toBe(true)
    expect(spanishGrammarMatches('ojala', ojala, { accentMode: 'strict' })).toBe(false)
    expect(spanishGrammarMatches('ojalá', ojala, { accentMode: 'strict' })).toBe(true)
    expect(spanishGrammarMatches('ojalá que', ojala, { accentMode: 'strict' })).toBe(true)

    const porPara = spanishGrammarAdapter.words[120]!
    expect(porPara.script.text).toBe('por vs. para（原因 vs. 目的）')
    expect(spanishGrammarMatches('por para', porPara)).toBe(true)
    expect(spanishGrammarMatches('por', porPara)).toBe(true)
    expect(spanishGrammarMatches('para', porPara)).toBe(true)
  })

  it('provides grammar keymap groups, accent guide, and keyCards', () => {
    expect(spanishGrammarAdapter.keyboardProfile.kind).toBe('accent-bar')
    expect(spanishGrammarAdapter.accentGuide).toHaveLength(6)
    expect(spanishGrammarAdapter.keymapGroups).toHaveLength(2)
    expect(spanishGrammarAdapter.keyCards).toHaveLength(6)
  })
})
