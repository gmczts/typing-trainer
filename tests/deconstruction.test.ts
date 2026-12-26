import { describe, expect, it } from 'vitest'
import {
  buildDeconstructionPrompt,
  sanitizeDeconstructionSvg,
  synthesizeDeconstruction,
  validateAndParseDeconstructions,
} from '../src/core/deconstruction'
import { buildHash, parseHash } from '../src/core/router'
import { exportBackupJson, mergeStorageV2, validateAndParseBackup } from '../src/core/storage'
import { ALL_LANGUAGE_IDS, emptyStorageV2 } from '../src/core/types'
import { loadBuiltinDeconstructions } from '../src/data/deconstructions'
import { renderDiagramPreset } from '../src/data/deconstructions/svgPresets'
import { loadPlugin, META_BY_ID } from '../src/languages'
import { englishAdapter } from '../src/languages/english/adapter'

describe('English 10,000-word plugin (src/languages/english/adapter.ts)', () => {
  it('loads all 10,000 unique words across 6 semantic units matching META_BY_ID', () => {
    expect(englishAdapter.id).toBe('english')
    expect(englishAdapter.words.length).toBe(10000)
    expect(META_BY_ID.english.wordCount).toBe(10000)
    expect(englishAdapter.units.length).toBe(6)

    const unitTotal = englishAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(10000)
    expect(englishAdapter.units[0]?.id).toBe('core-image')
    expect(englishAdapter.units[0]?.count).toBe(20)
    expect(englishAdapter.units[englishAdapter.units.length - 1]?.levelEnd).toBe(1000)

    const seen = new Set<string>()
    let ipaCount = 0
    let oxfordCount = 0
    let exchangeCount = 0
    const dirtyTagRe = /\[(?:计|法|机|医|化|经|电|建)\]/

    for (let i = 0; i < englishAdapter.words.length; i++) {
      const w = englishAdapter.words[i]!
      expect(w.id).toBe(`english:${i}`)
      expect(w.script.text.length).toBeGreaterThan(0)
      expect(seen.has(w.script.text)).toBe(false)
      seen.add(w.script.text)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(dirtyTagRe.test(w.glosses.primary ?? '')).toBe(false)
      if (w.phonetics.primary) ipaCount++
      if (w.phonetics.secondary?.includes('Oxford')) oxfordCount++
      if (w.linguisticNote?.badge === '詞形變化') exchangeCount++
      expect(englishAdapter.matches(w.script.text, w)).toBe(true)
    }

    // Core 20 preserve hand-crafted examples and exact headwords
    for (let i = 0; i < 20; i++) {
      const w = englishAdapter.words[i]!
      expect(w.example?.text).toBeTruthy()
      expect(w.example?.translation).toBeTruthy()
      expect(englishAdapter.matches(w.script.text.toUpperCase(), w)).toBe(true)
    }

    expect(ipaCount).toBeGreaterThan(9500)
    expect(oxfordCount).toBeGreaterThan(3000)
    expect(exchangeCount).toBeGreaterThan(7000)
  })

  it('evaluates prefix, match, and mismatch accurately', () => {
    const makeWord = englishAdapter.words[0]!
    expect(makeWord.script.text).toBe('make')
    expect(englishAdapter.evaluate('ma', makeWord).status).toBe('prefix')
    expect(englishAdapter.evaluate('ma', makeWord).expectedKeys?.[0]?.key).toBe('k')
    expect(englishAdapter.evaluate('make', makeWord).status).toBe('match')
    expect(englishAdapter.evaluate('mx', makeWord).status).toBe('mismatch')
  })
})

describe('Built-in 7-layer deconstruction packs across all languages', () => {
  it('binds every built-in card cleanly to a real Lexeme in its language plugin', async () => {
    const loaded = await Promise.all(
      ALL_LANGUAGE_IDS.map(async (lang) => {
        const [plugin, pack] = await Promise.all([loadPlugin(lang), loadBuiltinDeconstructions(lang)])
        return { lang, plugin, pack }
      }),
    )

    for (const { plugin, pack } of loaded) {
      expect(pack.size).toBeGreaterThanOrEqual(3)

      const byId = new Map(plugin.words.map((w) => [w.id, w]))
      for (const [id, card] of pack.entries()) {
        const lexeme = byId.get(id)
        expect(lexeme, `Missing Lexeme for ${id}`).toBeDefined()
        expect(card.tagline.length).toBeGreaterThan(2)
        expect(card.primitiveScene.length).toBeGreaterThan(10)
        expect(card.clozeItems.length).toBeGreaterThanOrEqual(3)
        expect(card.punchline.native.length).toBeGreaterThan(2)

        if (card.diagram.presetId) {
          const svg = renderDiagramPreset(card.diagram.presetId, { label: lexeme!.script.text })
          expect(svg).toContain('<svg')
          expect(svg).toContain('</svg>')
        }
      }
    }
  }, 20_000)
})

describe('SVG sanitizer & JSON importer (src/core/deconstruction.ts)', () => {
  it('strips scripts, event handlers, foreignObject and normalizes ink/brand colors', () => {
    const dirty = `
      <svg viewBox="0 0 320 120" onload="alert(1)">
        <script>alert("xss")</script>
        <foreignObject><div>bad</div></foreignObject>
        <path d="M10 60 L200 60" stroke="#000000" onclick="evil()" fill="none" />
        <circle cx="220" cy="60" r="10" fill="#c9381f" />
      </svg>
    `
    const clean = sanitizeDeconstructionSvg(dirty)
    expect(clean).not.toBeNull()
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('foreignObject')
    expect(clean).not.toContain('onload')
    expect(clean).not.toContain('onclick')
    expect(clean).toContain('stroke="currentColor"')
    expect(clean).toContain('fill="var(--brand, #c9381f)"')
  })

  it('parses fenced JSON, resolves headword -> wordId, and rejects invalid payloads', () => {
    const raw = [
      '```json',
      JSON.stringify([
        {
          word: 'make',
          tagline: 'make = 自訂測試口訣',
          diagram: {
            svg: '<svg viewBox="0 0 320 120"><line x1="20" y1="60" x2="300" y2="60" stroke="#c9381f" /></svg>',
            caption: 'get（拿現成的）',
          },
          formula: { parts: ['無', '雙手'], result: '有' },
          primitiveScene: '原本沒有的東西，動手做出來了。',
          explanation: {
            etymology: '古英語 macian。',
          },
          clozeItems: [{ scene: '咖啡', before: 'I ', blank: 'make', after: ' coffee.' }],
          punchline: { target: 'Make brings new things.', native: 'Make 是無中生有。' },
        },
      ]),
      '```',
    ].join('\n')

    const parsed = validateAndParseDeconstructions(raw, englishAdapter)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.cards.length).toBe(1)
      expect(parsed.cards[0]!.wordId).toBe('english:0')
      expect(parsed.cards[0]!.source).toBe('custom')
      expect(parsed.cards[0]!.diagram.svg).toContain('var(--brand, #c9381f)')
    }

    expect(validateAndParseDeconstructions('{broken', englishAdapter).ok).toBe(false)
    expect(validateAndParseDeconstructions('[]', englishAdapter).ok).toBe(false)
  })

  it('synthesizes a fallback deconstruction card with auto-clozed example', () => {
    const word = englishAdapter.words[0]!
    const card = synthesizeDeconstruction(word, englishAdapter)
    expect(card.source).toBe('synthesized')
    expect(card.wordId).toBe(word.id)
    expect(card.clozeItems.length).toBe(1)
    expect(card.clozeItems[0]!.blank.toLowerCase()).toBe('make')
  })

  it('builds Traditional Chinese prompt referencing the target language and words', () => {
    const prompt = buildDeconstructionPrompt({
      plugin: englishAdapter,
      words: ['make', 'take'],
    })
    expect(prompt).toContain('英文')
    expect(prompt).toContain('make、take')
    expect(prompt).toContain('viewBox')
  })
})

describe('Router & v2 storage integration for deconstruction cards', () => {
  it('roundtrips workspace cards tab with optional focusWordId', () => {
    const r1 = { kind: 'workspace', lang: 'english', tab: 'cards' } as const
    expect(parseHash(buildHash(r1))).toEqual(r1)

    const r2 = {
      kind: 'workspace',
      lang: 'english',
      tab: 'cards',
      focusWordId: 'english:2',
    } as const
    expect(buildHash(r2)).toBe('#/english/cards?word=english%3A2')
    expect(parseHash(buildHash(r2))).toEqual(r2)
  })

  it('persists and merges customDeconstructions in v2 backups', () => {
    const a = emptyStorageV2('light')
    const b = emptyStorageV2('dark')
    a.customDeconstructions = {
      'english:0': synthesizeDeconstruction(englishAdapter.words[0]!, englishAdapter),
    }
    b.customDeconstructions = {
      'english:1': synthesizeDeconstruction(englishAdapter.words[1]!, englishAdapter),
    }

    const exported = exportBackupJson(a)
    const validated = validateAndParseBackup(exported)
    expect(validated.ok).toBe(true)
    if (validated.ok) {
      expect(Object.keys(validated.data.customDeconstructions ?? {})).toEqual(['english:0'])
    }

    const merged = mergeStorageV2(a, b)
    expect(Object.keys(merged.customDeconstructions ?? {}).sort()).toEqual([
      'english:0',
      'english:1',
    ])
  })
})
