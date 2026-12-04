import { describe, expect, it } from 'vitest'
import { levelCountFor } from '../src/core/types'
import { chineseAdapter, toNumberedPinyin } from '../src/languages/chinese/adapter'
import { META_BY_ID } from '../src/languages/meta'

describe('Chinese plugin (HSK 1–7 Pinyin)', () => {
  it('loads all 6,000 words across 600 levels and matches meta.ts', () => {
    expect(chineseAdapter.isStub).toBe(false)
    expect(chineseAdapter.words).toHaveLength(6000)
    expect(levelCountFor(chineseAdapter.words.length)).toBe(600)

    const meta = META_BY_ID.chinese
    expect(meta.name).toBe(chineseAdapter.name)
    expect(meta.nativeEmblem).toBe(chineseAdapter.nativeEmblem)
    expect(meta.englishName).toBe(chineseAdapter.englishName)
    expect(meta.tagline).toBe(chineseAdapter.tagline)
    expect(meta.color).toBe(chineseAdapter.color)
    expect(meta.speechLang).toBe(chineseAdapter.speechLang)
    expect(meta.isStub).toBe(chineseAdapter.isStub)
    expect(meta.wordCount).toBe(chineseAdapter.words.length)
  })

  it('has HSK 1–7 curriculum units summing to 6,000 words', () => {
    expect(chineseAdapter.units.map((u) => u.id)).toEqual([
      'hsk-1',
      'hsk-2',
      'hsk-3',
      'hsk-4',
      'hsk-5',
      'hsk-6',
      'hsk-7',
    ])
    const total = chineseAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(total).toBe(6000)
  })

  it('accepts nv/nǚ and rejects wrong tones in toneless mode', () => {
    const nvWord = chineseAdapter.words.find((w) => w.typing.canonical === 'nv')
    expect(nvWord).toBeDefined()
    expect(chineseAdapter.matches('nv', nvWord!, { toneMode: 'toneless' })).toBe(true)
    expect(chineseAdapter.matches('nǚ', nvWord!, { toneMode: 'toneless' })).toBe(true)
    expect(chineseAdapter.matches('nv3', nvWord!, { toneMode: 'toneless' })).toBe(true)
    // Wrong tone digits or wrong tone marks are rejected even in toneless mode
    expect(chineseAdapter.matches('nv1', nvWord!, { toneMode: 'toneless' })).toBe(false)
    expect(chineseAdapter.matches('nǖ', nvWord!, { toneMode: 'toneless' })).toBe(false)
  })

  it('strictly validates numbered tones (1–4) in numbered mode', () => {
    const ai = chineseAdapter.words.find((w) => w.script.text === '爱')
    expect(ai).toBeDefined()
    expect(ai!.typing.strictAnswer).toBe('ai4')
    expect(chineseAdapter.matches('ai4', ai!, { toneMode: 'numbered' })).toBe(true)
    expect(chineseAdapter.matches('ài', ai!, { toneMode: 'numbered' })).toBe(true)
    expect(chineseAdapter.matches('ai1', ai!, { toneMode: 'numbered' })).toBe(false)
    expect(chineseAdapter.matches('ai', ai!, { toneMode: 'numbered' })).toBe(false)

    const nver = chineseAdapter.words.find((w) => w.script.text === '女儿')
    expect(nver).toBeDefined()
    expect(nver!.typing.strictAnswer).toBe('nv3er2')
    expect(chineseAdapter.matches('nv3er2', nver!, { toneMode: 'numbered' })).toBe(true)
    expect(chineseAdapter.matches("nǚ'ér", nver!, { toneMode: 'numbered' })).toBe(true)
    expect(chineseAdapter.matches('nv3er1', nver!, { toneMode: 'numbered' })).toBe(false)

    expect(toNumberedPinyin("nǚ'ér")).toBe('nv3er2')
    expect(toNumberedPinyin('ài')).toBe('ai4')
  })

  it('provides non-empty phonology keyCards', () => {
    expect(chineseAdapter.keyCards.length).toBeGreaterThan(0)
    for (const card of chineseAdapter.keyCards) {
      expect(card.examples.length).toBeGreaterThan(0)
    }
  })
})
