import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import {
  expandGermanDigraphs,
  germanAdapter,
  normalizeGermanPlain,
} from '../src/languages/german/adapter'
import { META_BY_ID } from '../src/languages/meta'

describe('German plugin (Umlaute, ß & Genus)', () => {
  it('loads all 10,500 unique words across 1,050 levels and matches meta.ts', () => {
    expect(germanAdapter.isStub).toBe(false)
    expect(germanAdapter.words).toHaveLength(10500)
    expect(levelCountFor(germanAdapter.words.length)).toBe(1050)

    const meta = META_BY_ID.german
    expect(meta.name).toBe(germanAdapter.name)
    expect(meta.nativeEmblem).toBe(germanAdapter.nativeEmblem)
    expect(meta.englishName).toBe(germanAdapter.englishName)
    expect(meta.tagline).toBe(germanAdapter.tagline)
    expect(meta.color).toBe(germanAdapter.color)
    expect(meta.speechLang).toBe(germanAdapter.speechLang)
    expect(meta.isStub).toBe(germanAdapter.isStub)
    expect(meta.wordCount).toBe(germanAdapter.words.length)

    const unitTotal = germanAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(10500)
    expect(germanAdapter.units[0]?.levelStart).toBe(1)
    expect(germanAdapter.units[germanAdapter.units.length - 1]?.levelEnd).toBe(1050)

    const seen = new Set<string>()
    const dirtyTagRe = /\[[^\]]+\]|<[^>]+>/
    let genderedNouns = 0

    for (let i = 0; i < germanAdapter.words.length; i++) {
      const w = germanAdapter.words[i]!
      expect(w.id).toBe(`german:${i}`)
      const low = w.script.text.toLowerCase()
      expect(seen.has(low)).toBe(false)
      seen.add(low)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(dirtyTagRe.test(w.glosses.primary ?? '')).toBe(false)
      if (w.phonetics.primary?.includes('der') || w.phonetics.primary?.includes('die') || w.phonetics.primary?.includes('das')) {
        genderedNouns++
      }
      expect(germanAdapter.matches(w.script.text, w, { umlautMode: 'strict' })).toBe(true)
    }

    expect(genderedNouns).toBeGreaterThan(5000)
  })

  it('supports relaxed (case-insensitive + ae/oe/ue/ss + plain) and strict (exact umlaut/ß/noun case) modes', () => {
    const strasse = germanAdapter.words.find((w) => w.script.text === 'Straße')!
    expect(strasse).toBeDefined()
    expect(strasse.phonetics.primary).toBe('die（陰性）')

    // Relaxed mode accepts exact, DIN digraph (ss), and lowercase with softNotice
    expect(germanAdapter.evaluate('Straße', strasse, { umlautMode: 'relaxed' }).status).toBe('match')
    expect(germanAdapter.evaluate('Straße', strasse, { umlautMode: 'relaxed' }).softNotice).toBeUndefined()

    const relaxedSs = germanAdapter.evaluate('strasse', strasse, { umlautMode: 'relaxed' })
    expect(relaxedSs.status).toBe('match')
    expect(relaxedSs.softNotice).toContain('Straße')

    const relaxedLowerExact = germanAdapter.evaluate('straße', strasse, { umlautMode: 'relaxed' })
    expect(relaxedLowerExact.status).toBe('match')
    expect(relaxedLowerExact.softNotice).toContain('Straße')

    // Strict mode enforces both ß and noun capitalization
    expect(germanAdapter.matches('Straße', strasse, { umlautMode: 'strict' })).toBe(true)
    expect(germanAdapter.matches('straße', strasse, { umlautMode: 'strict' })).toBe(false)
    expect(germanAdapter.matches('Strasse', strasse, { umlautMode: 'strict' })).toBe(false)

    // Umlaut DIN digraphs: schön -> schoen / schon in relaxed; only schön in strict
    const schoen = germanAdapter.words.find((w) => w.script.text === 'schön')!
    expect(schoen).toBeDefined()
    expect(germanAdapter.matches('schoen', schoen, { umlautMode: 'relaxed' })).toBe(true)
    expect(germanAdapter.matches('schon', schoen, { umlautMode: 'relaxed' })).toBe(true)
    expect(germanAdapter.matches('schoen', schoen, { umlautMode: 'strict' })).toBe(false)
    expect(germanAdapter.matches('schön', schoen, { umlautMode: 'strict' })).toBe(true)

    expect(expandGermanDigraphs('Straße')).toBe('strasse')
    expect(expandGermanDigraphs('schön')).toBe('schoen')
    expect(normalizeGermanPlain('müssen')).toBe('mussen')
  })

  it('auto-detects umlaut/ß minimal-pair groups and builds accentGuide & keyCards', () => {
    const noted = germanAdapter.words.filter((w) => w.linguisticNote?.kind === 'minimal-pair')
    const groups = new Set(noted.map((w) => normalizeGermanPlain(w.script.text)))
    expect(groups.size).toBeGreaterThanOrEqual(20)
    expect(germanAdapter.accentGuide).toHaveLength(4)
    expect(germanAdapter.keyCards).toHaveLength(4)
    for (const card of germanAdapter.keyCards) {
      expect(card.examples.length).toBeGreaterThan(0)
    }
  })
})
