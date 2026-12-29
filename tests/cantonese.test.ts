import { describe, expect, it } from 'vitest'
import { extractDrillTargets } from '../src/components/KeymapDrill'
import { levelCountFor } from '../src/core/types'
import { cantoneseAdapter, resolveCantoneseTyping } from '../src/languages/cantonese/adapter'
import {
  encodeLichenCantoneseSyllable,
  LICHEN_CANTONESE_SCHEME_IDS,
} from '../src/languages/cantonese/lichenDouble'
import { META_BY_ID } from '../src/languages/meta'

describe('Cantonese plugin (LichenIME 粵雙 v1/v2, Jyutping & SGPB)', () => {
  it('loads all 10,500 unique words across 1,050 levels and matches meta.ts', () => {
    expect(cantoneseAdapter.isStub).toBe(false)
    expect(cantoneseAdapter.words).toHaveLength(10500)
    expect(levelCountFor(cantoneseAdapter.words.length)).toBe(1050)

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
    expect(cantoneseAdapter.words[5999].script.text).toBe('家政')
    expect(cantoneseAdapter.words[10499].level).toBe(1050)
    expect(cantoneseAdapter.words[10499].positionInLevel).toBe(10)

    const seen = new Set<string>()
    for (let i = 0; i < cantoneseAdapter.words.length; i++) {
      const w = cantoneseAdapter.words[i]!
      expect(w.id).toBe(`cantonese:${i}`)
      expect(seen.has(w.script.text)).toBe(false)
      seen.add(w.script.text)
      expect(w.typing.canonical).toMatch(/^[a-z]+$/)
      expect(w.typing.strictAnswer).toMatch(/^[a-z1-9]+$/)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(cantoneseAdapter.matches(w.typing.canonical, w)).toBe(true)
    }
  })

  it('has frequency curriculum units summing to 10,500 words', () => {
    const total = cantoneseAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(total).toBe(10500)
    expect(cantoneseAdapter.units[0].levelStart).toBe(1)
    expect(cantoneseAdapter.units[cantoneseAdapter.units.length - 1].levelEnd).toBe(1050)
  })

  it('encodes all 10,500 Cantonese words cleanly in all 4 LichenIME Double Jyutping schemes (2 keys/char)', () => {
    for (const scheme of LICHEN_CANTONESE_SCHEME_IDS) {
      for (const word of cantoneseAdapter.words) {
        const typing = resolveCantoneseTyping(word, { inputScheme: scheme })
        expect(typing.canonical.length).toBeGreaterThanOrEqual(2)
        expect(typing.canonical.length % 2).toBe(0)
        expect(/^[a-z]+$/.test(typing.canonical)).toBe(true)
        expect(typing.strictAnswer).toMatch(/^[a-z1-6]+$/)
        expect(typing.segments?.length).toBe(typing.canonical.length / 2)
        expect(typing.breakdown).toBeTruthy()
      }
    }
  })

  it('matches all 3 LichenIME v2 ergonomic Cantonese Double Jyutping Rime schemas exactly', () => {
    // v2-int (yue_double_v2_int): A/E/I/O/U anchored, gw=Q kw=R ng=V 零=O, m=OF, ng=OB
    expect(encodeLichenCantoneseSyllable('ngo5', 'lichen-v2-int')).toEqual({ code: 'vo', tone: '5' })
    expect(encodeLichenCantoneseSyllable('m4', 'lichen-v2-int')).toEqual({ code: 'of', tone: '4' })
    expect(encodeLichenCantoneseSyllable('ng5', 'lichen-v2-int')).toEqual({ code: 'ob', tone: '5' })
    expect(encodeLichenCantoneseSyllable('hoeng1', 'lichen-v2-int')).toEqual({ code: 'hr', tone: '1' })
    expect(encodeLichenCantoneseSyllable('gong2', 'lichen-v2-int')).toEqual({ code: 'gy', tone: '2' })
    expect(encodeLichenCantoneseSyllable('sik6', 'lichen-v2-int')).toEqual({ code: 'sv', tone: '6' })
    expect(encodeLichenCantoneseSyllable('ge3', 'lichen-v2-int')).toEqual({ code: 'gp', tone: '3' })
    expect(encodeLichenCantoneseSyllable('nei5', 'lichen-v2-int')).toEqual({ code: 'ne', tone: '5' })

    // v2-low (yue_double_v2_low): A/E/I/O anchored, complementary pairs, m=OG, ng=OC
    expect(encodeLichenCantoneseSyllable('ngo5', 'lichen-v2-low')).toEqual({ code: 'vo', tone: '5' })
    expect(encodeLichenCantoneseSyllable('m4', 'lichen-v2-low')).toEqual({ code: 'og', tone: '4' })
    expect(encodeLichenCantoneseSyllable('ng5', 'lichen-v2-low')).toEqual({ code: 'oc', tone: '5' })
    expect(encodeLichenCantoneseSyllable('hoeng1', 'lichen-v2-low')).toEqual({ code: 'hv', tone: '1' })
    expect(encodeLichenCantoneseSyllable('gong2', 'lichen-v2-low')).toEqual({ code: 'gm', tone: '2' })
    expect(encodeLichenCantoneseSyllable('hai6', 'lichen-v2-low')).toEqual({ code: 'hf', tone: '6' })
    expect(encodeLichenCantoneseSyllable('daai6', 'lichen-v2-low')).toEqual({ code: 'dz', tone: '6' })
    expect(encodeLichenCantoneseSyllable('sik6', 'lichen-v2-low')).toEqual({ code: 'sb', tone: '6' })

    // v2-erg (yue_double_v2_erg): ng moved to I, home-row vowels (o->J, ou->K, i->L, ei->S), m=OF, ng=OC
    expect(encodeLichenCantoneseSyllable('ngo5', 'lichen-v2-erg')).toEqual({ code: 'ij', tone: '5' })
    expect(encodeLichenCantoneseSyllable('m4', 'lichen-v2-erg')).toEqual({ code: 'of', tone: '4' })
    expect(encodeLichenCantoneseSyllable('ng5', 'lichen-v2-erg')).toEqual({ code: 'oc', tone: '5' })
    expect(encodeLichenCantoneseSyllable('hoeng1', 'lichen-v2-erg')).toEqual({ code: 'hr', tone: '1' })
    expect(encodeLichenCantoneseSyllable('gong2', 'lichen-v2-erg')).toEqual({ code: 'gm', tone: '2' })
    expect(encodeLichenCantoneseSyllable('nei5', 'lichen-v2-erg')).toEqual({ code: 'ns', tone: '5' })
    expect(encodeLichenCantoneseSyllable('hai6', 'lichen-v2-erg')).toEqual({ code: 'hi', tone: '6' })
    expect(encodeLichenCantoneseSyllable('sik6', 'lichen-v2-erg')).toEqual({ code: 'sb', tone: '6' })

    // End-to-end word matching for 我 (ngo5) and 唔 (m4) across v2 schemes
    const wo = cantoneseAdapter.words.find((w) => w.script.text === '我')!
    expect(cantoneseAdapter.matches('ij', wo, { inputScheme: 'lichen-v2-erg', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('ij5', wo, { inputScheme: 'lichen-v2-erg', toneMode: 'toned' })).toBe(true)
    expect(cantoneseAdapter.matches('vo', wo, { inputScheme: 'lichen-v2-erg', toneMode: 'toneless' })).toBe(false)

    const mWord = cantoneseAdapter.words.find((w) => w.script.text === '唔')!
    expect(cantoneseAdapter.matches('of', mWord, { inputScheme: 'lichen-v2-int', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('og', mWord, { inputScheme: 'lichen-v2-low', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('of4', mWord, { inputScheme: 'lichen-v2-erg', toneMode: 'toned' })).toBe(true)
  })

  it('accepts LichenIME Rime derive aliases (y->j, mm, vv/ii, vowel double-tap) and direct Hanzi commits in toneless mode', () => {
    // 一次 (jat1 ci3): gloss fixed & supports both jwcl and ywcl (Y=j alias) + direct Hanzi commit in v2-erg
    const once = cantoneseAdapter.words.find((w) => w.script.text === '一次')!
    expect(once.glosses.primary).toBe('once; one time')
    const ergOpts = { inputScheme: 'lichen-v2-erg', toneMode: 'toneless' }
    const ergToned = { inputScheme: 'lichen-v2-erg', toneMode: 'toned' }

    expect(cantoneseAdapter.matches('jwcl', once, ergOpts)).toBe(true)
    expect(cantoneseAdapter.matches('ywcl', once, ergOpts)).toBe(true)
    expect(cantoneseAdapter.matches('yw1cl3', once, ergToned)).toBe(true)
    expect(cantoneseAdapter.matches('yw1cl2', once, ergToned)).toBe(false)

    // Typing 'y' guides the next key 'w' smoothly
    const yPrefix = cantoneseAdapter.evaluate('y', once, ergOpts)
    expect(yPrefix.status).toBe('prefix')
    expect(yPrefix.matchedLength).toBe(1)
    expect(yPrefix.expectedKeys?.[0]?.key).toBe('w')

    // Mobile OS IME (e.g. LichenIME 粵雙3 in Chinese mode) committing Hanzi directly
    const hanziPrefix = cantoneseAdapter.evaluate('一', once, ergOpts)
    expect(hanziPrefix.status).toBe('prefix')
    expect(hanziPrefix.matchedLength).toBe(1)
    expect(hanziPrefix.targetLength).toBe(2)
    expect(cantoneseAdapter.matches('一次', once, ergOpts)).toBe(true)
    expect(cantoneseAdapter.matches('一次', once, ergToned)).toBe(false)

    // Syllabic nasal double-tap aliases: 唔 -> mm, 五 -> vv (v1/v2-int/v2-low) or ii (v2-erg)
    const mWord = cantoneseAdapter.words.find((w) => w.script.text === '唔')!
    for (const scheme of LICHEN_CANTONESE_SCHEME_IDS) {
      expect(cantoneseAdapter.matches('mm', mWord, { inputScheme: scheme, toneMode: 'toneless' })).toBe(true)
      expect(cantoneseAdapter.matches('mm4', mWord, { inputScheme: scheme, toneMode: 'toned' })).toBe(true)
    }

    const five = cantoneseAdapter.words.find((w) => w.script.text === '五')!
    expect(cantoneseAdapter.matches('vv', five, { inputScheme: 'lichen', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('vv', five, { inputScheme: 'lichen-v2-int', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('vv', five, { inputScheme: 'lichen-v2-low', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('ii', five, { inputScheme: 'lichen-v2-erg', toneMode: 'toneless' })).toBe(true)
    expect(cantoneseAdapter.matches('ii5', five, { inputScheme: 'lichen-v2-erg', toneMode: 'toned' })).toBe(true)
    expect(cantoneseAdapter.matches('vv', five, { inputScheme: 'lichen-v2-erg', toneMode: 'toneless' })).toBe(false)

    // Zero-initial vowel double-tap (aa=oa)
    const aaWord = cantoneseAdapter.words.find((w) => w.phonetics.primary === 'aa3')
    if (aaWord) {
      for (const scheme of LICHEN_CANTONESE_SCHEME_IDS) {
        expect(cantoneseAdapter.matches('oa', aaWord, { inputScheme: scheme, toneMode: 'toneless' })).toBe(true)
        expect(cantoneseAdapter.matches('aa', aaWord, { inputScheme: scheme, toneMode: 'toneless' })).toBe(true)
      }
    }
  })

  it('supports full LSHK Jyutping scheme (toneless and 1-6 tones) with reference tables', () => {
    const jyToneless = { inputScheme: 'jyutping', toneMode: 'toneless' }
    const jyToned = { inputScheme: 'jyutping', toneMode: 'toned' }
    const gazb = cantoneseAdapter.words.find((w) => w.script.text === '家政')!

    const typing = resolveCantoneseTyping(gazb, jyToneless)
    expect(typing.canonical).toBe('gaazing')
    expect(typing.strictAnswer).toBe('gaa1zing3')
    expect(cantoneseAdapter.matches('gaazing', gazb, jyToneless)).toBe(true)
    expect(cantoneseAdapter.matches('gaa1zing3', gazb, jyToneless)).toBe(true)
    expect(cantoneseAdapter.matches('gaa1zing3', gazb, jyToned)).toBe(true)
    expect(cantoneseAdapter.matches('gaazing', gazb, jyToned)).toBe(false)

    expect(cantoneseAdapter.resolveKeyboardProfile!(jyToneless).kind).toBe('none')
    expect(cantoneseAdapter.resolveKeymapGroups!(jyToneless).length).toBeGreaterThanOrEqual(3)
    expect(cantoneseAdapter.resolveKeyCards!(jyToneless).length).toBeGreaterThanOrEqual(4)
  })

  it('matches LichenIME yue_double_jyutping.schema.yaml canonical examples and 1-6 tones', () => {
    // Core syllable algebra checks
    expect(encodeLichenCantoneseSyllable('ngo5')).toEqual({ code: 'vo', tone: '5' })
    expect(encodeLichenCantoneseSyllable('gwong2')).toEqual({ code: 'qs', tone: '2' })
    expect(encodeLichenCantoneseSyllable('kwan4')).toEqual({ code: 'rr', tone: '4' })
    expect(encodeLichenCantoneseSyllable('m4')).toEqual({ code: 'om', tone: '4' })
    expect(encodeLichenCantoneseSyllable('ng5')).toEqual({ code: 'ov', tone: '5' })
    expect(encodeLichenCantoneseSyllable('hoeng1')).toEqual({ code: 'hl', tone: '1' })
    expect(encodeLichenCantoneseSyllable('sek6')).toEqual({ code: 'sz', tone: '6' })

    const byWord = (text: string) => {
      const found = cantoneseAdapter.words.find((w) => w.script.text === text)
      expect(found, `word ${text} should exist`).toBeDefined()
      return found!
    }

    // Default scheme is LichenIME 粵語雙拼
    const wo = byWord('我') // ngo5 -> vo / vo5
    expect(wo.typing.canonical).toBe('vo')
    expect(wo.typing.strictAnswer).toBe('vo5')
    expect(cantoneseAdapter.matches('vo', wo)).toBe(true)
    expect(cantoneseAdapter.matches('VO', wo)).toBe(true)
    expect(cantoneseAdapter.matches('vo5', wo, { inputScheme: 'lichen', toneMode: 'toned' })).toBe(true)
    expect(cantoneseAdapter.matches('vo', wo, { inputScheme: 'lichen', toneMode: 'toned' })).toBe(false)

    // Zero-initial nasal: 唔 (m4) -> om / om4
    const ng = byWord('唔')
    expect(ng.typing.canonical).toBe('om')
    expect(ng.typing.strictAnswer).toBe('om4')
    expect(cantoneseAdapter.matches('om', ng)).toBe(true)
    expect(cantoneseAdapter.matches('om4', ng, { toneMode: 'toned' })).toBe(true)

    // 你 (nei5) -> ne, 係 (hai6) -> hw, 佢 (keoi5) -> kk, 食 (sik6) -> sq
    expect(byWord('你').typing.canonical).toBe('ne')
    expect(byWord('係').typing.canonical).toBe('hw')
    expect(byWord('佢').typing.canonical).toBe('kk')
    expect(byWord('食').typing.canonical).toBe('sq')
    expect(byWord('食').typing.strictAnswer).toBe('sq6')

    // Multi-char: 家政 (gaa1 zing3) -> gazy / ga1zy3
    const gazb = byWord('家政')
    expect(gazb.typing.canonical).toBe('gazy')
    expect(gazb.typing.strictAnswer).toBe('ga1zy3')
    expect(cantoneseAdapter.matches('gazy', gazb)).toBe(true)
    expect(cantoneseAdapter.matches('ga1zy3', gazb, { toneMode: 'toned' })).toBe(true)
    expect(cantoneseAdapter.matches('ga1zy2', gazb, { toneMode: 'toned' })).toBe(false)
  })

  it('preserves full SGPB double-pinyin compatibility including 9-tone entering tones (7/8/9)', () => {
    const sgpbToneless = { inputScheme: 'sgpb', toneMode: 'toneless' }
    const sgpbToned = { inputScheme: 'sgpb', toneMode: 'toned' }

    const sik = cantoneseAdapter.words.find((w) => w.script.text === '食')!
    const sikSgpb = resolveCantoneseTyping(sik, sgpbToneless)
    expect(sikSgpb.canonical).toBe('sb')
    expect(sikSgpb.strictAnswer).toBe('sb9')
    expect(cantoneseAdapter.matches('sb', sik, sgpbToneless)).toBe(true)
    expect(cantoneseAdapter.matches('sb9', sik, sgpbToneless)).toBe(true)
    expect(cantoneseAdapter.matches('sb9', sik, sgpbToned)).toBe(true)
    expect(cantoneseAdapter.matches('sb', sik, sgpbToned)).toBe(false)
    expect(cantoneseAdapter.matches('sb6', sik, sgpbToned)).toBe(false)

    const gazb = cantoneseAdapter.words.find((w) => w.script.text === '家政')!
    expect(resolveCantoneseTyping(gazb, sgpbToneless).canonical).toBe('gazb')
    expect(resolveCantoneseTyping(gazb, sgpbToneless).strictAnswer).toBe('ga1zb3')
    expect(cantoneseAdapter.matches('gazb', gazb, sgpbToneless)).toBe(true)
    expect(cantoneseAdapter.matches('ga1zb3', gazb, sgpbToned)).toBe(true)
    expect(cantoneseAdapter.matches('ga1zb2', gazb, sgpbToned)).toBe(false)
  })

  it('returns accurate live evaluate() prefix and expectedKeys for both schemes', () => {
    const gazb = cantoneseAdapter.words.find((w) => w.script.text === '家政')!

    // LichenIME: gazy / ga1zy3
    const empty = cantoneseAdapter.evaluate('', gazb, { inputScheme: 'lichen', toneMode: 'toneless' })
    expect(empty.status).toBe('prefix')
    expect(empty.expectedKeys?.[0]?.key).toBe('g')

    const partial = cantoneseAdapter.evaluate('ga', gazb, { inputScheme: 'lichen', toneMode: 'toneless' })
    expect(partial.status).toBe('prefix')
    expect(partial.expectedKeys?.[0]?.key).toBe('z')

    const step3 = cantoneseAdapter.evaluate('gaz', gazb, { inputScheme: 'lichen', toneMode: 'toneless' })
    expect(step3.status).toBe('prefix')
    expect(step3.expectedKeys?.[0]?.key).toBe('y')

    const tonedPartial = cantoneseAdapter.evaluate('ga', gazb, { inputScheme: 'lichen', toneMode: 'toned' })
    expect(tonedPartial.status).toBe('prefix')
    expect(tonedPartial.expectedKeys?.[0]?.key).toBe('1')

    // SGPB: gazb
    const sgpbStep3 = cantoneseAdapter.evaluate('gaz', gazb, { inputScheme: 'sgpb', toneMode: 'toneless' })
    expect(sgpbStep3.status).toBe('prefix')
    expect(sgpbStep3.expectedKeys?.[0]?.key).toBe('b')
  })

  it('dynamically resolves keyboardProfile, keymapGroups, 26 keyCards, and drill targets per double scheme', () => {
    for (const scheme of ['lichen', 'lichen-v2-int', 'lichen-v2-low', 'lichen-v2-erg', 'sgpb'] as const) {
      const opts = { inputScheme: scheme }
      const profile = cantoneseAdapter.resolveKeyboardProfile!(opts)
      const groups = cantoneseAdapter.resolveKeymapGroups!(opts)
      const cards = cantoneseAdapter.resolveKeyCards!(opts)

      expect(profile.kind).toBe('qwerty-dual')
      expect(Object.keys(profile.caps ?? {})).toHaveLength(26)
      expect(groups.length).toBeGreaterThanOrEqual(5)
      expect(cards).toHaveLength(26)

      const drillTargets = extractDrillTargets(profile, groups)
      expect(drillTargets.length).toBeGreaterThanOrEqual(40)

      if (scheme === 'lichen') {
        expect(profile.caps?.q?.top).toBe('gw')
        expect(profile.caps?.r?.top).toBe('kw')
        expect(profile.caps?.v?.top).toBe('ng')
        expect(profile.caps?.o?.top).toBe('零')
        expect(profile.caps?.y?.top).toBeUndefined()
        expect(profile.caps?.z?.bottom).toBe('ek')
      } else if (scheme === 'lichen-v2-int') {
        expect(profile.caps?.v?.top).toBe('ng')
        expect(profile.caps?.f?.bottom).toContain('m')
        expect(profile.caps?.b?.bottom).toContain('ng')
      } else if (scheme === 'lichen-v2-low') {
        expect(profile.caps?.v?.top).toBe('ng')
        expect(profile.caps?.g?.bottom).toContain('eoi')
        expect(profile.caps?.c?.bottom).toContain('ng')
      } else if (scheme === 'lichen-v2-erg') {
        expect(profile.caps?.i?.top).toBe('ng')
        expect(profile.caps?.v?.top).toBeUndefined()
        expect(profile.caps?.j?.bottom).toBe('o')
        expect(profile.caps?.k?.bottom).toBe('ou')
      } else {
        expect(profile.caps?.r?.top).toBe('gw')
        expect(profile.caps?.u?.top).toBe('kw')
      }
    }
  })
})
