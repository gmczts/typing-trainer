import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import { META_BY_ID } from '../src/languages/meta'
import { normalizeSpanish, spanishAdapter } from '../src/languages/spanish/adapter'

describe('Spanish plugin (Acentos & Minimal Pairs)', () => {
  it('loads all 6,000 words across 600 levels and matches meta.ts', () => {
    expect(spanishAdapter.isStub).toBe(false)
    expect(spanishAdapter.words).toHaveLength(6000)
    expect(levelCountFor(spanishAdapter.words.length)).toBe(600)

    const meta = META_BY_ID.spanish
    expect(meta.name).toBe(spanishAdapter.name)
    expect(meta.nativeEmblem).toBe(spanishAdapter.nativeEmblem)
    expect(meta.englishName).toBe(spanishAdapter.englishName)
    expect(meta.tagline).toBe(spanishAdapter.tagline)
    expect(meta.color).toBe(spanishAdapter.color)
    expect(meta.speechLang).toBe(spanishAdapter.speechLang)
    expect(meta.isStub).toBe(spanishAdapter.isStub)
    expect(meta.wordCount).toBe(spanishAdapter.words.length)

    const unitTotal = spanishAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(6000)
  })

  it('has accurate accentGuide for u using real ú/ü examples (NOT fácil)', () => {
    expect(spanishAdapter.accentGuide).toHaveLength(6)
    const uEntry = spanishAdapter.accentGuide?.find((g) => g.plain === 'u')
    expect(uEntry).toBeDefined()
    expect(uEntry!.accented).toEqual(['ú', 'ü'])
    expect(uEntry!.note).not.toContain('fácil')
    expect(uEntry!.note).toMatch(/ú/)
    expect(uEntry!.note).toMatch(/ü/)
  })

  it('auto-detects all 37 minimal-pair groups with linguisticNote', () => {
    const notedWords = spanishAdapter.words.filter((w) => w.linguisticNote?.kind === 'minimal-pair')
    const distinctNormGroups = new Set(notedWords.map((w) => normalizeSpanish(w.script.text)))
    expect(distinctNormGroups.size).toBe(37)

    for (const pair of [
      ['tú', 'tu'],
      ['sí', 'si'],
      ['el', 'él'],
      ['una', 'uña'],
    ]) {
      for (const form of pair) {
        const lex = spanishAdapter.words.find((w) => w.script.text === form)
        expect(lex, `expected ${form} in corpus`).toBeDefined()
        expect(lex!.linguisticNote?.kind).toBe('minimal-pair')
        expect(lex!.linguisticNote?.badge).toBe('重音最小對立對')
      }
    }
  })

  it('handles relaxed mode softNotice and strict mode rejection accurately', () => {
    const arbol = spanishAdapter.words.find((w) => w.script.text === 'árbol')!
    expect(arbol).toBeDefined()

    // Relaxed mode: omitted accent passes with softNotice
    const relaxedOmitted = spanishAdapter.evaluate('arbol', arbol, { accentMode: 'relaxed' })
    expect(relaxedOmitted.status).toBe('match')
    expect(relaxedOmitted.softNotice).toContain('árbol')

    // Relaxed mode: exact accent passes without softNotice
    const relaxedExact = spanishAdapter.evaluate('árbol', arbol, { accentMode: 'relaxed' })
    expect(relaxedExact.status).toBe('match')
    expect(relaxedExact.softNotice).toBeUndefined()

    // Strict mode: unaccented input is rejected
    const strictOmitted = spanishAdapter.evaluate('arbol', arbol, { accentMode: 'strict' })
    expect(strictOmitted.status).toBe('mismatch')
    expect(spanishAdapter.matches('arbol', arbol, { accentMode: 'strict' })).toBe(false)

    // Strict mode: accented input matches
    expect(spanishAdapter.matches('árbol', arbol, { accentMode: 'strict' })).toBe(true)
    expect(spanishAdapter.matches('ÁRBOL', arbol, { accentMode: 'strict' })).toBe(true)

    expect(normalizeSpanish('mañana')).toBe('manana')
    expect(normalizeSpanish('pingüino')).toBe('pinguino')
  })
})
