import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import rawVocab from '../src/data/japanese-vocab.json'
import {
  japaneseVocabAdapter,
  japaneseVocabEvaluate,
  japaneseVocabMatches,
} from '../src/languages/japanese-vocab/adapter'
import { META_BY_ID } from '../src/languages/meta'

interface VocabPayload {
  units: { id: string; title: string; subtitle: string; from: number; count: number }[]
  keys: string[]
  items: string[][]
}

const payload = rawVocab as unknown as VocabPayload
const K = payload.keys
const col = (name: string) => K.indexOf(name)

describe('Japanese vocabulary plugin (JLPT N5–N1 + 補充)', () => {
  it('loads all 10,311 source rows and matches meta.ts', () => {
    expect(japaneseVocabAdapter.isStub).toBe(false)
    expect(japaneseVocabAdapter.words).toHaveLength(10311)
    expect(payload.items).toHaveLength(10311)
    expect(levelCountFor(japaneseVocabAdapter.words.length)).toBe(1032)

    const meta = META_BY_ID['japanese-vocab']
    expect(meta.name).toBe(japaneseVocabAdapter.name)
    expect(meta.nativeEmblem).toBe(japaneseVocabAdapter.nativeEmblem)
    expect(meta.englishName).toBe(japaneseVocabAdapter.englishName)
    expect(meta.tagline).toBe(japaneseVocabAdapter.tagline)
    expect(meta.color).toBe(japaneseVocabAdapter.color)
    expect(meta.speechLang).toBe(japaneseVocabAdapter.speechLang)
    expect(meta.wordCount).toBe(japaneseVocabAdapter.words.length)
  })

  it('keeps the six JLPT tiers in order with the workbook row counts', () => {
    expect(japaneseVocabAdapter.units.map((u) => u.id)).toEqual([
      'n5',
      'n4',
      'n3',
      'n2',
      'n1',
      'extra',
    ])
    const counts = japaneseVocabAdapter.units.map((u) => u.count)
    expect(counts).toEqual([674, 630, 1659, 1778, 3070, 2500])
    expect(counts.reduce((a, b) => a + b, 0)).toBe(10311)
  })

  it('assigns every word to the unit its source row belongs to', () => {
    for (const unit of payload.units) {
      const first = japaneseVocabAdapter.words[unit.from]
      const last = japaneseVocabAdapter.words[unit.from + unit.count - 1]
      expect(first.unitId, `first word of ${unit.id}`).toBe(unit.id)
      expect(last.unitId, `last word of ${unit.id}`).toBe(unit.id)
    }
    // No word may sit outside its declared range
    const byUnit = new Map<string, number>()
    for (const w of japaneseVocabAdapter.words) {
      byUnit.set(w.unitId, (byUnit.get(w.unitId) ?? 0) + 1)
    }
    for (const unit of payload.units) {
      expect(byUnit.get(unit.id), `count of ${unit.id}`).toBe(unit.count)
    }
  })

  it('carries kana, romaji, gloss and example for every word', () => {
    for (const [i, row] of payload.items.entries()) {
      expect(row[col('k')], `kana of row ${i}`).not.toBe('')
      expect(row[col('r')], `romaji of row ${i}`).not.toBe('')
      expect(row[col('m')], `gloss of row ${i}`).not.toBe('')
      const w = japaneseVocabAdapter.words[i]
      expect(w.script.text).toBe(row[col('w')])
      expect(w.phonetics.primary).toBe(row[col('k')])
      expect(w.typing.canonical).toBe(row[col('r')])
      expect(w.example?.text).toBe(row[col('e')])
    }
  })

  it('maps the romaji to pure ASCII lowercase letters', () => {
    for (const w of japaneseVocabAdapter.words) {
      expect(w.typing.canonical).toMatch(/^[a-z]+$/)
    }
  })

  it('types real corpus words: sokuon, long vowel, syllabic nasal', () => {
    const find = (kana: string) => {
      const w = japaneseVocabAdapter.words.find((x) => x.phonetics.primary === kana)
      expect(w, `missing kana ${kana}`).toBeDefined()
      return w!
    }

    // 促音 — geminate consonant
    const gakkou = find('がっこう')
    expect(gakkou.typing.canonical).toBe('gakkou')
    expect(japaneseVocabMatches('gakkou', gakkou)).toBe(true)

    // 長音符 in katakana loanword — repeats the vowel
    const apaato = find('アパート')
    expect(apaato.typing.canonical).toBe('apaato')
    expect(japaneseVocabMatches('apaato', apaato)).toBe(true)

    // 撥音 before a consonant -> single n
    const shinbun = find('しんぶん')
    expect(shinbun.typing.canonical).toBe('shinbun')
    expect(japaneseVocabMatches('shinbun', shinbun)).toBe(true)

    // 撥音 before や/ゆ/よ — canonical keeps a single n; nn / n' also accepted
    const konya = find('こんや')
    expect(konya.typing.canonical).toBe('konya')
    expect(japaneseVocabMatches('konya', konya)).toBe(true)
    expect(japaneseVocabMatches('konnya', konya)).toBe(true)
    expect(japaneseVocabMatches("kon'ya", konya)).toBe(true)
    // ...but こんな is a different word (こんな), so it must not pass
    expect(japaneseVocabMatches('konna', konya)).toBe(false)

    // 撥音 before a vowel -> nn (みんな → minna)
    const minna = find('みんな')
    expect(minna.typing.canonical).toBe('minna')
    expect(japaneseVocabMatches('minna', minna)).toBe(true)
  })

  it('accepts Kunrei/IME spellings and direct kana input', () => {
    const w = japaneseVocabAdapter.words.find((x) => x.phonetics.primary === 'しゃしん')!
    expect(w.typing.canonical).toBe('shashin')
    expect(japaneseVocabMatches('shashin', w)).toBe(true)
    expect(japaneseVocabMatches('syasin', w)).toBe(true)
    // Direct kana typing
    expect(japaneseVocabMatches('しゃしん', w)).toBe(true)

    const chi = japaneseVocabAdapter.words.find((x) => x.phonetics.primary === 'ちかい')!
    expect(japaneseVocabMatches(chi.typing.canonical, chi)).toBe(true)
    expect(japaneseVocabMatches(chi.typing.canonical.replace('chi', 'ti'), chi)).toBe(true)
  })

  it('reports prefix and mismatch states for partial input', () => {
    const w = japaneseVocabAdapter.words.find((x) => x.phonetics.primary === 'がっこう')!
    expect(japaneseVocabEvaluate('', w).status).toBe('prefix')
    expect(japaneseVocabEvaluate('ga', w).status).toBe('prefix')
    expect(japaneseVocabEvaluate('gak', w).status).toBe('prefix')
    expect(japaneseVocabEvaluate('zzz', w).status).toBe('mismatch')
    expect(japaneseVocabEvaluate('gakkou', w).status).toBe('match')
  })

  it('segments the romaji into mora-sized ribbon chunks', () => {
    const w = japaneseVocabAdapter.words.find((x) => x.phonetics.primary === 'がっこう')!
    expect(w.typing.segments).toBeDefined()
    expect(w.typing.segments!.map((s) => s.code).join('')).toBe(w.typing.canonical)
    expect(w.typing.segments!.length).toBeGreaterThan(1)
    expect(w.typing.breakdown).toBe('がっこう')
  })

  it('exposes pos labels in Traditional Chinese, not raw JMdict codes', () => {
    const noun = japaneseVocabAdapter.words.find((x) => x.glosses.pos?.raw === 'n')
    expect(noun?.glosses.pos?.label).toBe('名詞')

    const verb = japaneseVocabAdapter.words.find((x) => x.glosses.pos?.raw?.includes('v5'))
    expect(verb?.glosses.pos?.label).toContain('五段動詞')

    // Every labelled pos must be free of leftover ASCII codes
    for (const w of japaneseVocabAdapter.words) {
      const label = w.glosses.pos?.label
      if (label) expect(label).not.toMatch(/^[a-z0-9;,\-\s]+$/)
    }
  })

  it('builds searchable text covering headword, kana, romaji and gloss', () => {
    const w = japaneseVocabAdapter.words.find((x) => x.script.text === '会う')!
    expect(w.searchText).toContain('会う')
    expect(w.searchText).toContain('あう')
    expect(w.searchText).toContain('au')
  })

  it('provides kana keymap groups and key cards with real examples', () => {
    expect(japaneseVocabAdapter.keymapGroups.length).toBeGreaterThan(20)
    const special = japaneseVocabAdapter.keymapGroups.at(-1)!
    expect(special.keys.map((k) => k.key)).toContain('ー')

    expect(japaneseVocabAdapter.keyCards.length).toBeGreaterThan(20)
    for (const card of japaneseVocabAdapter.keyCards) {
      expect(card.examples.length).toBeGreaterThan(0)
      for (const ex of card.examples) expect(ex.code).toMatch(/^[a-z]+$/)
    }
  })
})
