import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import rawJapanese from '../src/data/japanese-words.json'
import { japaneseAdapter, type JapaneseRow } from '../src/languages/japanese/adapter'
import { evaluateJapaneseInput, tokenizeRomaji } from '../src/languages/japanese/romaji'
import { META_BY_ID } from '../src/languages/meta'

const rawRows = (rawJapanese as unknown as { items: JapaneseRow[] }).items

describe('Japanese plugin (JLPT N5–N1 Grammar)', () => {
  it('loads all 544 items across 55 levels and matches meta.ts', () => {
    expect(japaneseAdapter.isStub).toBe(false)
    expect(japaneseAdapter.words).toHaveLength(544)
    expect(levelCountFor(japaneseAdapter.words.length)).toBe(55)

    const meta = META_BY_ID.japanese
    expect(meta.name).toBe(japaneseAdapter.name)
    expect(meta.nativeEmblem).toBe(japaneseAdapter.nativeEmblem)
    expect(meta.englishName).toBe(japaneseAdapter.englishName)
    expect(meta.tagline).toBe(japaneseAdapter.tagline)
    expect(meta.color).toBe(japaneseAdapter.color)
    expect(meta.speechLang).toBe(japaneseAdapter.speechLang)
    expect(meta.isStub).toBe(japaneseAdapter.isStub)
    expect(meta.wordCount).toBe(japaneseAdapter.words.length)
  })

  it('has JLPT N5–N1 units summing to 544 items', () => {
    expect(japaneseAdapter.units.map((u) => u.id)).toEqual(['n5', 'n4', 'n3', 'n2', 'n1'])
    const total = japaneseAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(total).toBe(544)
  })

  it('supports Hepburn, Kunrei/IME, sokuon, syllabic nasal, particle wo/o, and direct Hiragana', () => {
    // Hepburn & Kunrei equivalence via evaluateJapaneseInput
    const checkBoth = (canonical: string, variants: string[], formClean?: string) => {
      const tokens = tokenizeRomaji(canonical, formClean)
      for (const v of variants) {
        expect(
          evaluateJapaneseInput(v, canonical, tokens, formClean).status,
          `expected "${v}" to match "${canonical}"`,
        ).toBe('match')
      }
    }

    checkBoth('shi', ['shi', 'si'])
    checkBoth('chi', ['chi', 'ti'])
    checkBoth('tsu', ['tsu', 'tu'])
    checkBoth('fu', ['fu', 'hu'])
    checkBoth('ji', ['ji', 'zi', 'di'])
    checkBoth('zu', ['zu', 'du'])
    checkBoth('n', ['n', 'nn', "n'"])
    checkBoth('wo', ['wo', 'o'])

    // Sokuon: datta / daxtut...
    const dattaWord = japaneseAdapter.words.find((w) => w.typing.canonical === 'datta')
    expect(dattaWord).toBeDefined()
    expect(japaneseAdapter.matches('datta', dattaWord!)).toBe(true)
    expect(japaneseAdapter.matches('daxtuta', dattaWord!)).toBe(true)
    expect(japaneseAdapter.matches('daltuta', dattaWord!)).toBe(true)
    expect(japaneseAdapter.matches('daxtsuta', dattaWord!)).toBe(true)
    expect(japaneseAdapter.evaluate('daxtut', dattaWord!).status).toBe('prefix')

    // Direct Hiragana input: ている
    const teiru = japaneseAdapter.words.find((w) => w.script.text === 'ている')
    expect(teiru).toBeDefined()
    expect(japaneseAdapter.matches('teiru', teiru!)).toBe(true)
    expect(japaneseAdapter.matches('ている', teiru!)).toBe(true)
    expect(japaneseAdapter.evaluate('てい', teiru!).status).toBe('prefix')
    expect(japaneseAdapter.evaluate('てた', teiru!).status).toBe('mismatch')
  })

  it('disambiguates all 17 duplicate formClean entries with senseTag', () => {
    const counts = new Map<string, number>()
    for (const w of japaneseAdapter.words) {
      counts.set(w.script.text, (counts.get(w.script.text) ?? 0) + 1)
    }
    const duplicateForms = [...counts.entries()].filter(([, c]) => c > 1)
    expect(duplicateForms.length).toBe(17)

    for (const [form] of duplicateForms) {
      const entries = japaneseAdapter.words.filter((w) => w.script.text === form)
      for (const entry of entries) {
        expect(entry.script.senseTag, `duplicate form "${form}" missing senseTag`).toBeTruthy()
      }
    }
  })

  it('surfaces all 500 koNote and 132 note annotations in linguisticNote', () => {
    const rawKoNoteCount = rawRows.filter((r) => Boolean(r.koNote)).length
    const rawNoteCount = rawRows.filter((r) => Boolean(r.note)).length
    expect(rawKoNoteCount).toBe(500)
    expect(rawNoteCount).toBe(132)

    rawRows.forEach((row, idx) => {
      const lex = japaneseAdapter.words[idx]
      if (row.koNote) {
        expect(lex.linguisticNote).toBeDefined()
        expect(lex.linguisticNote!.body).toContain(row.koNote)
      }
      if (row.note) {
        expect(lex.linguisticNote).toBeDefined()
        expect(lex.linguisticNote!.body).toContain(row.note)
      }
    })
  })

  it('lists di and du in the だ行 keymap group', () => {
    const daRow = japaneseAdapter.keymapGroups.find((g) => g.title.startsWith('だ行'))
    expect(daRow).toBeDefined()
    const keys = daRow!.keys.map((k) => k.key)
    expect(keys).toEqual(['da', 'di', 'du', 'de', 'do'])
  })
})
