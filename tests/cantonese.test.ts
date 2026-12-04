import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import { cantoneseAdapter } from '../src/languages/cantonese/adapter'
import { META_BY_ID } from '../src/languages/meta'

describe('Cantonese plugin (SGPB 雙拼)', () => {
  it('loads all 6,000 words across 600 levels and matches meta.ts', () => {
    expect(cantoneseAdapter.isStub).toBe(false)
    expect(cantoneseAdapter.words).toHaveLength(6000)
    expect(levelCountFor(cantoneseAdapter.words.length)).toBe(600)

    const meta = META_BY_ID.cantonese
    expect(meta.name).toBe(cantoneseAdapter.name)
    expect(meta.nativeEmblem).toBe(cantoneseAdapter.nativeEmblem)
    expect(meta.englishName).toBe(cantoneseAdapter.englishName)
    expect(meta.tagline).toBe(cantoneseAdapter.tagline)
    expect(meta.color).toBe(cantoneseAdapter.color)
    expect(meta.speechLang).toBe(cantoneseAdapter.speechLang)
    expect(meta.isStub).toBe(cantoneseAdapter.isStub)
    expect(meta.wordCount).toBe(cantoneseAdapter.words.length)

    expect(cantoneseAdapter.words[0].level).toBe(1)
    expect(cantoneseAdapter.words[0].positionInLevel).toBe(1)
    expect(cantoneseAdapter.words[5999].level).toBe(600)
    expect(cantoneseAdapter.words[5999].positionInLevel).toBe(10)
  })

  it('has frequency curriculum units summing to 6,000 words', () => {
    const total = cantoneseAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(total).toBe(6000)
    expect(cantoneseAdapter.units[0].levelStart).toBe(1)
    expect(cantoneseAdapter.units[cantoneseAdapter.units.length - 1].levelEnd).toBe(600)
  })

  it('supports toneless and 9-tone (1-9, including entering tones 7/8/9) matching', () => {
    const wo = cantoneseAdapter.words[0] // 我 ngo5 vo
    expect(wo.script.text).toBe('我')
    expect(wo.typing.canonical).toBe('vo')
    expect(cantoneseAdapter.matches('vo', wo)).toBe(true)
    expect(cantoneseAdapter.matches('VO', wo)).toBe(true)
    expect(cantoneseAdapter.matches('vf', wo)).toBe(false)
    expect(cantoneseAdapter.matches('', wo)).toBe(false)

    // Entering tone 9: 食 -> sb9
    const sik = cantoneseAdapter.words.find((w) => w.script.text === '食')
    expect(sik).toBeDefined()
    expect(sik!.typing.canonical).toBe('sb')
    expect(sik!.typing.strictAnswer).toBe('sb9')
    expect(sik!.linguisticNote?.kind).toBe('tone')
    expect(cantoneseAdapter.matches('sb', sik!, { toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('sb9', sik!, { toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('sb9', sik!, { toneMode: 'toned' })).toBe(true)
    expect(cantoneseAdapter.matches('sb', sik!, { toneMode: 'toned' })).toBe(false)
    expect(cantoneseAdapter.matches('sb6', sik!, { toneMode: 'toned' })).toBe(false)

    // Multi-char toned code: 家政 -> ga1zb3
    const gazb = cantoneseAdapter.words.find((w) => w.script.text === '家政')
    expect(gazb).toBeDefined()
    expect(gazb!.typing.canonical).toBe('gazb')
    expect(gazb!.typing.strictAnswer).toBe('ga1zb3')
    expect(cantoneseAdapter.matches('gazb', gazb!, { toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('ga1zb3', gazb!, { toneMode: 'toned' })).toBe(true)
    expect(cantoneseAdapter.matches('ga1zb2', gazb!, { toneMode: 'toned' })).toBe(false)

    // Verify entering tones 7, 8, and 9 are all present across the corpus
    expect(cantoneseAdapter.words.some((w) => w.typing.strictAnswer?.includes('7'))).toBe(true)
    expect(cantoneseAdapter.words.some((w) => w.typing.strictAnswer?.includes('8'))).toBe(true)
    expect(cantoneseAdapter.words.some((w) => w.typing.strictAnswer?.includes('9'))).toBe(true)
  })

  it('returns accurate live evaluate() prefix and expectedKeys', () => {
    const gazb = cantoneseAdapter.words.find((w) => w.script.text === '家政')!

    const empty = cantoneseAdapter.evaluate('', gazb, { toneMode: 'toneless' })
    expect(empty.status).toBe('prefix')
    expect(empty.matchedLength).toBe(0)
    expect(empty.expectedKeys?.[0]?.key).toBe('g')

    const partial = cantoneseAdapter.evaluate('ga', gazb, { toneMode: 'toneless' })
    expect(partial.status).toBe('prefix')
    expect(partial.matchedLength).toBe(2)
    expect(partial.expectedKeys?.[0]?.key).toBe('z')

    const mismatch = cantoneseAdapter.evaluate('gx', gazb, { toneMode: 'toneless' })
    expect(mismatch.status).toBe('mismatch')
    expect(mismatch.matchedLength).toBe(1)
    expect(mismatch.expectedKeys?.[0]?.key).toBe('a')

    const tonedPartial = cantoneseAdapter.evaluate('ga', gazb, { toneMode: 'toned' })
    expect(tonedPartial.status).toBe('prefix')
    expect(tonedPartial.expectedKeys?.[0]?.key).toBe('1')
  })

  it('builds 26 keyCards with examples for both initial and final roles', () => {
    expect(cantoneseAdapter.keyCards).toHaveLength(26)
    expect(cantoneseAdapter.keymapGroups).toHaveLength(6)

    // Dual-role keys (e.g. G = initial g + final oek/oeng, S = initial s + final an/at)
    for (const key of ['B', 'G', 'S', 'Z']) {
      const card = cantoneseAdapter.keyCards.find((c) => c.key === key)
      expect(card).toBeDefined()
      expect(card!.examples.some((e) => e.word.includes('（聲）'))).toBe(true)
      expect(card!.examples.some((e) => e.word.includes('（韻）'))).toBe(true)
    }
  })
})
