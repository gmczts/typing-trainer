import { describe, expect, it } from 'vitest'
import { chineseAdapter, resolveChineseTyping } from '../src/languages/chinese/adapter'
import {
  encodeSyllableShuangpin,
  SHUANGPIN_SCHEMES,
  type ShuangpinSchemeId,
} from '../src/languages/chinese/shuangpin'

const SCHEMES: ShuangpinSchemeId[] = ['flypy', 'zrm', 'mspy', 'sogou']

describe('Chinese Shuangpin (雙拼) 4-scheme engine', () => {
  it('encodes all 10,500 HSK words cleanly across all 4 schemes (42,000 encodings)', () => {
    for (const scheme of SCHEMES) {
      const validChars = scheme === 'mspy' ? /^[a-z;]+$/ : /^[a-z]+$/
      for (const word of chineseAdapter.words) {
        const typing = resolveChineseTyping(word, { inputScheme: scheme, toneMode: 'toneless' })
        expect(typing.canonical.length).toBeGreaterThanOrEqual(2)
        expect(typing.canonical.length % 2).toBe(0)
        expect(validChars.test(typing.canonical)).toBe(true)
        expect(typing.segments?.length).toBe(typing.canonical.length / 2)
        expect(typing.breakdown).toBeTruthy()
      }
    }
  })

  it('encodes canonical edge cases accurately (zero-initial, ü/v, ue, erhua, digraphs)', () => {
    const byWord = (w: string) => {
      const found = chineseAdapter.words.find((item) => item.script.text === w)
      expect(found, `word ${w} should exist`).toBeDefined()
      return found!
    }

    // 小鶴雙拼 (Flypy)
    expect(resolveChineseTyping(byWord('爱'), { inputScheme: 'flypy' }).canonical).toBe('ai')
    expect(resolveChineseTyping(byWord('公事'), { inputScheme: 'flypy' }).canonical).toBe('gsui')
    expect(resolveChineseTyping(byWord('女'), { inputScheme: 'flypy' }).canonical).toBe('nv')
    expect(resolveChineseTyping(byWord('女儿'), { inputScheme: 'flypy' }).canonical).toBe('nver')
    expect(resolveChineseTyping(byWord('旅游'), { inputScheme: 'flypy' }).canonical).toBe('lvyz')
    expect(resolveChineseTyping(byWord('哪儿'), { inputScheme: 'flypy' }).canonical).toBe('naer')
    expect(resolveChineseTyping(byWord('一会儿'), { inputScheme: 'flypy' }).canonical).toBe('yihver')
    expect(resolveChineseTyping(byWord('中国'), { inputScheme: 'flypy' }).canonical).toBe('vsgo')

    // 自然碼 (ZRM)
    expect(resolveChineseTyping(byWord('爱'), { inputScheme: 'zrm' }).canonical).toBe('ai')
    expect(resolveChineseTyping(byWord('旅游'), { inputScheme: 'zrm' }).canonical).toBe('lvyb')
    expect(resolveChineseTyping(byWord('中国'), { inputScheme: 'zrm' }).canonical).toBe('vsgo')

    // 微軟雙拼 (MSPY: o-prefix zero-initial, y=ü, ;=ing)
    expect(resolveChineseTyping(byWord('爱'), { inputScheme: 'mspy' }).canonical).toBe('ol')
    expect(resolveChineseTyping(byWord('女'), { inputScheme: 'mspy' }).canonical).toBe('ny')
    expect(resolveChineseTyping(byWord('女儿'), { inputScheme: 'mspy' }).canonical).toBe('nyor')
    expect(resolveChineseTyping(byWord('哪儿'), { inputScheme: 'mspy' }).canonical).toBe('naor')
    expect(encodeSyllableShuangpin('ming', 'mspy')).toEqual(['m;'])

    // 搜狗雙拼 (Sogou: o-prefix zero-initial + ZRM 26-key finals)
    expect(resolveChineseTyping(byWord('爱'), { inputScheme: 'sogou' }).canonical).toBe('ol')
    expect(resolveChineseTyping(byWord('女'), { inputScheme: 'sogou' }).canonical).toBe('nv')
    expect(resolveChineseTyping(byWord('中国'), { inputScheme: 'sogou' }).canonical).toBe('vsgo')
  })

  it('evaluates live prefix, expectedKeys, and numbered tones in Shuangpin mode', () => {
    const gongshi = chineseAdapter.words.find((w) => w.script.text === '公事')!
    const flypyOpts = { inputScheme: 'flypy', toneMode: 'toneless' }

    const step1 = chineseAdapter.evaluate('g', gongshi, flypyOpts)
    expect(step1.status).toBe('prefix')
    expect(step1.matchedLength).toBe(1)
    expect(step1.expectedKeys?.[0]?.key).toBe('s')

    const step2 = chineseAdapter.evaluate('gs', gongshi, flypyOpts)
    expect(step2.status).toBe('prefix')
    expect(step2.expectedKeys?.[0]?.key).toBe('u')

    expect(chineseAdapter.matches('gsui', gongshi, flypyOpts)).toBe(true)
    expect(chineseAdapter.matches('gongshi', gongshi, flypyOpts)).toBe(false)

    // Numbered tones with Shuangpin: 公事 (gōngshì) → gs1ui4
    const flypyToned = { inputScheme: 'flypy', toneMode: 'numbered' }
    expect(chineseAdapter.matches('gs1ui4', gongshi, flypyToned)).toBe(true)
    expect(chineseAdapter.matches('gs2ui4', gongshi, flypyToned)).toBe(false)
    expect(chineseAdapter.matches('gsui', gongshi, flypyToned)).toBe(false)
  })

  it('dynamically resolves keyboard profiles, keymap groups, and keyCards per scheme', () => {
    expect(chineseAdapter.resolveKeyboardProfile?.({ inputScheme: 'quanpin' }).kind).toBe('none')

    for (const scheme of SCHEMES) {
      const profile = chineseAdapter.resolveKeyboardProfile?.({ inputScheme: scheme })
      expect(profile?.kind).toBe('qwerty-dual')
      const expectedKeyCount = Object.keys(SHUANGPIN_SCHEMES[scheme].keyFinalsDisplay).length
      expect(Object.keys(profile?.caps ?? {}).length).toBe(expectedKeyCount)
      if (scheme === 'mspy') {
        expect(profile?.caps?.[';']?.bottom).toContain('ing')
      } else {
        expect(profile?.caps?.[';']).toBeUndefined()
      }

      const groups = chineseAdapter.resolveKeymapGroups?.({ inputScheme: scheme }) ?? []
      expect(groups.length).toBe(2)

      const cards = chineseAdapter.resolveKeyCards?.({ inputScheme: scheme }) ?? []
      expect(cards.length).toBe(expectedKeyCount)
      expect(cards.some((c) => c.examples.length >= 2)).toBe(true)
    }
  })
})
