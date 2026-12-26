import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import { META_BY_ID } from '../src/languages/meta'
import { stripWuEnteringQ, wuAdapter } from '../src/languages/wu/adapter'

describe('Wu Chinese plugin (Wugniu Zaonhe 上海話吳語學堂拼音)', () => {
  it('loads all 10,500 unique words across 1,050 levels and matches meta.ts', () => {
    expect(wuAdapter.isStub).toBe(false)
    expect(wuAdapter.words).toHaveLength(10500)
    expect(levelCountFor(wuAdapter.words.length)).toBe(1050)

    const meta = META_BY_ID.wu
    expect(meta.name).toBe(wuAdapter.name)
    expect(meta.nativeEmblem).toBe(wuAdapter.nativeEmblem)
    expect(meta.englishName).toBe(wuAdapter.englishName)
    expect(meta.tagline).toBe(wuAdapter.tagline)
    expect(meta.color).toBe(wuAdapter.color)
    expect(meta.speechLang).toBe(wuAdapter.speechLang)
    expect(meta.isStub).toBe(wuAdapter.isStub)
    expect(meta.wordCount).toBe(wuAdapter.words.length)

    const unitTotal = wuAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(10500)
    expect(wuAdapter.units[0]?.levelStart).toBe(1)
    expect(wuAdapter.units[wuAdapter.units.length - 1]?.levelEnd).toBe(1050)

    const seen = new Set<string>()
    let enteringCount = 0
    let voicedNoteCount = 0

    for (let i = 0; i < wuAdapter.words.length; i++) {
      const w = wuAdapter.words[i]!
      expect(w.id).toBe(`wu:${i}`)
      expect(seen.has(w.script.text)).toBe(false)
      seen.add(w.script.text)
      expect(w.typing.canonical).toMatch(/^[a-z]+$/)
      expect(w.phonetics.primary?.length).toBeGreaterThan(0)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(wuAdapter.matches(w.typing.canonical, w)).toBe(true)
      if (w.linguisticNote?.badge.includes('入聲')) enteringCount++
      if (w.linguisticNote?.badge.includes('全濁')) voicedNoteCount++
    }

    expect(enteringCount).toBeGreaterThan(2500)
    expect(voicedNoteCount).toBeGreaterThan(2500)
  })

  it('validates canonical Shanghai Wu readings, voiced initials, and strict/relaxed -q entering modes', () => {
    const baqsian = wuAdapter.words.find((w) => w.script.text === '白相')!
    expect(baqsian).toBeDefined()
    expect(baqsian.phonetics.primary).toBe('baq sian')
    expect(baqsian.typing.canonical).toBe('baqsian')
    expect(baqsian.linguisticNote?.badge).toBe('全濁 · 入聲 -q')

    // Standard strict-q mode: accepts spaced or spaceless with -q, rejects omitted -q
    expect(wuAdapter.matches('baqsian', baqsian, { enteringMode: 'strict-q' })).toBe(true)
    expect(wuAdapter.matches('baq sian', baqsian, { enteringMode: 'strict-q' })).toBe(true)
    expect(wuAdapter.matches('basian', baqsian, { enteringMode: 'strict-q' })).toBe(false)

    // Relaxed-q mode: accepts omitted -q with softNotice reminding authentic spelling
    const relaxed = wuAdapter.evaluate('basian', baqsian, { enteringMode: 'relaxed-q' })
    expect(relaxed.status).toBe('match')
    expect(relaxed.softNotice).toContain('baq sian')

    // Prefix & mismatch hints
    const partial = wuAdapter.evaluate('baq', baqsian)
    expect(partial.status).toBe('prefix')
    expect(partial.expectedKeys?.[0]?.key).toBe('s')

    const miss = wuAdapter.evaluate('pax', baqsian)
    expect(miss.status).toBe('mismatch')
    expect(miss.matchedLength).toBe(0)
    expect(miss.expectedKeys?.[0]?.key).toBe('b')

    expect(stripWuEnteringQ('baq sian')).toBe('basian')
    expect(stripWuEnteringQ('veq')).toBe('ve')
  })

  it('builds phonology keymapGroups and keyCards with real corpus examples', () => {
    expect(wuAdapter.keymapGroups).toHaveLength(2)
    expect(wuAdapter.keyCards.length).toBeGreaterThanOrEqual(5)
    for (const card of wuAdapter.keyCards) {
      expect(card.examples.length).toBeGreaterThan(0)
    }
  })
})
