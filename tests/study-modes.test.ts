import { describe, expect, it } from 'vitest'
import { buildHash, parseHash } from '../src/core/router'
import { exportBackupJson, validateAndParseBackup } from '../src/core/storage'
import {
  buildMatchRound,
  buildSmartMixedDeck,
  maskExampleCloze,
  pickClozeDeck,
} from '../src/core/studyModes'
import {
  emptyStorageV2,
  type LanguagePlugin,
  type Lexeme,
} from '../src/core/types'

function makeLexeme(overrides: Partial<Lexeme> & { id: string; text: string }): Lexeme {
  const { id, text, ...rest } = overrides
  return {
    id,
    languageId: 'german',
    level: 1,
    unitId: 'u1',
    script: { text, lang: 'de', ...rest.script },
    phonetics: { primary: text, ...rest.phonetics },
    glosses: { primary: `釋義-${id}`, ...rest.glosses },
    typing: {
      canonical: text.toLowerCase(),
      displayAnswer: text,
      ...rest.typing,
    },
    example: rest.example,
  }
}

function makeMockPlugin(words: Lexeme[]): LanguagePlugin {
  return {
    id: 'german',
    name: '德語',
    nativeName: 'Deutsch',
    subtitle: 'Mock',
    tagline: 'Mock',
    accent: '#c9381f',
    speechLang: 'de-DE',
    badgeLabel: 'DE',
    words,
    units: [{ id: 'u1', title: 'Unit 1', subtitle: '', levelStart: 1, levelEnd: 5 }],
    keyboard: { kind: 'none' },
    defaultOptions: {},
    evaluate: (input, word) => {
      const clean = input.trim().toLowerCase()
      const target = word.typing.canonical.toLowerCase()
      if (clean === target) return { status: 'exact', normalized: clean }
      if (target.startsWith(clean)) return { status: 'prefix', normalized: clean }
      return { status: 'wrong', normalized: clean }
    },
  }
}

describe('Context Cloze masking (maskExampleCloze & pickClozeDeck)', () => {
  it('masks exact Latin words including inflected German/Spanish forms and respects short word boundaries', () => {
    const enWord = makeLexeme({
      id: 'en:1',
      text: 'resilient',
      languageId: 'english',
      script: { text: 'resilient', lang: 'en' },
      example: { text: 'Teams remain resilient under pressure.', translation: '團隊在壓力下仍具韌性。' },
    })
    const enCloze = maskExampleCloze(enWord)
    expect(enCloze).not.toBeNull()
    expect(enCloze?.before).toBe('Teams remain ')
    expect(enCloze?.blank).toBe('resilient')
    expect(enCloze?.after).toBe(' under pressure.')
    expect(enCloze?.matchedExact).toBe(true)

    const deVerb = makeLexeme({
      id: 'de:1',
      text: 'sprechen',
      example: { text: 'Wir sprechen heute über das Projekt.', translation: '我們今天討論這個專案。' },
    })
    const deCloze = maskExampleCloze(deVerb)
    expect(deCloze?.blank).toBe('sprechen')

    // German grammar pattern with formula annotation
    const deGrammar = makeLexeme({
      id: 'de-g:1',
      text: 'weil + ... + Verb（句尾）',
      typing: { canonical: 'weil', displayAnswer: 'weil' },
      example: { text: 'Ich bleibe zu Hause, weil es stark regnet.', translation: '我留在家裡，因為雨下得很大。' },
    })
    const deGrammarCloze = maskExampleCloze(deGrammar)
    expect(deGrammarCloze?.blank).toBe('weil')
    expect(deGrammarCloze?.before).toContain('zu Hause, ')

    // Spanish grammar pattern with accented token
    const esGrammar = makeLexeme({
      id: 'es-g:1',
      text: 'ojalá + Subjuntivo',
      languageId: 'spanish-grammar',
      script: { text: 'ojalá + Subjuntivo', lang: 'es' },
      typing: { canonical: 'ojalá', displayAnswer: 'ojalá' },
      example: { text: 'Ojalá tengas un buen viaje.', translation: '希望你旅途愉快。' },
    })
    const esCloze = maskExampleCloze(esGrammar)
    expect(esCloze?.blank).toBe('Ojalá')

    // Short Latin token should not match inside a longer word
    const shortEs = makeLexeme({
      id: 'es:short',
      text: 'el',
      languageId: 'spanish',
      script: { text: 'el', lang: 'es' },
      example: { text: 'Hola Felipe, el libro está aquí.', translation: '你好費利佩，書在這裡。' },
    })
    const shortCloze = maskExampleCloze(shortEs)
    expect(shortCloze?.before).toBe('Hola Felipe, ')
    expect(shortCloze?.blank).toBe('el')
  })

  it('masks CJK, Wu, Cantonese, Japanese and Korean verb stems inside examples', () => {
    const wuWord = makeLexeme({
      id: 'wu:1',
      text: '白相',
      languageId: 'wu',
      script: { text: '白相', lang: 'zh-Hans' },
      example: { text: '阿拉明朝去外灘白相。', translation: '我們明天去外灘玩。' },
    })
    const wuCloze = maskExampleCloze(wuWord)
    expect(wuCloze?.blank).toBe('白相')
    expect(wuCloze?.before).toBe('阿拉明朝去外灘')

    const koVerb = makeLexeme({
      id: 'ko:1',
      text: '먹다',
      languageId: 'korean',
      script: { text: '먹다', lang: 'ko' },
      example: { text: '점심을 같이 먹었어요.', translation: '一起吃了午餐。' },
    })
    const koCloze = maskExampleCloze(koVerb)
    expect(koCloze?.blank).toBe('먹')

    const jaVerb = makeLexeme({
      id: 'ja:1',
      text: '食べる',
      languageId: 'japanese-vocab',
      script: { text: '食べる', lang: 'ja' },
      example: { text: '朝ごはんを食べました。', translation: '吃了早餐。' },
    })
    const jaCloze = maskExampleCloze(jaVerb)
    expect(jaCloze?.blank).toBe('食べ')
  })

  it('returns null when example is missing and tops up from fallbackPool in pickClozeDeck', () => {
    const noEx = makeLexeme({ id: 'no-ex', text: 'Haus' })
    expect(maskExampleCloze(noEx)).toBeNull()

    const fallback = Array.from({ length: 10 }, (_, idx) =>
      makeLexeme({
        id: `fb:${idx}`,
        text: `wort${idx}`,
        example: { text: `Das ist wort${idx} im Satz.`, translation: `句中第 ${idx} 詞` },
      }),
    )
    const deck = pickClozeDeck([noEx], fallback, 5)
    expect(deck.length).toBe(5)
    expect(new Set(deck.map((d) => d.word.id)).size).toBe(5)
  })
})

describe('Smart Mixed Daily Deck (buildSmartMixedDeck)', () => {
  it('balances due SRS, weak wrong words, and frontier new words without duplicates', () => {
    const words = Array.from({ length: 40 }, (_, i) =>
      makeLexeme({
        id: `w:${i}`,
        text: `word${i}`,
        level: Math.floor(i / 10) + 1,
      }),
    )
    const plugin = makeMockPlugin(words)
    const progress = emptyStorageV2('light').progress.german
    progress.completedLevels = [1] // frontier starts at level 2 (index 10..19)
    progress.wrongWords = {
      'w:1': 5,
      'w:2': 3,
      'w:3': 2,
      'w:4': 1,
      'w:5': 1,
    }
    const dueIds = ['w:0', 'w:1', 'w:6', 'w:7', 'w:8', 'w:9', 'w:30']

    const mixed = buildSmartMixedDeck(plugin, dueIds, progress, 15)
    expect(mixed.length).toBe(15)
    const ids = new Set(mixed.map((w) => w.id))
    expect(ids.size).toBe(15)

    // First 6 due words must be included
    for (const id of ['w:0', 'w:1', 'w:6', 'w:7', 'w:8', 'w:9']) {
      expect(ids.has(id)).toBe(true)
    }
    // Top wrong words not already added via dueIds ('w:2', 'w:3', 'w:4', 'w:5') should be included
    for (const id of ['w:2', 'w:3', 'w:4', 'w:5']) {
      expect(ids.has(id)).toBe(true)
    }
    // Remaining 5 slots come from frontier level 2 (w:10 .. w:14)
    for (const id of ['w:10', 'w:11', 'w:12', 'w:13', 'w:14']) {
      expect(ids.has(id)).toBe(true)
    }
  })
})

describe('Bilingual Match Pairs (buildMatchRound)', () => {
  it('guarantees unique headwords and unique glosses across the round', () => {
    const primary = [
      makeLexeme({ id: 'a', text: 'Haus', glosses: { primary: '房子' } }),
      makeLexeme({ id: 'b', text: 'Gebäude', glosses: { primary: '房子' } }), // duplicate gloss
      makeLexeme({ id: 'c', text: 'haus', glosses: { primary: '住宅' } }), // duplicate headword (case-insensitive)
    ]
    const fallback = Array.from({ length: 10 }, (_, i) =>
      makeLexeme({
        id: `f:${i}`,
        text: `term${i}`,
        glosses: { primary: `獨立釋義-${i}` },
      }),
    )

    const round = buildMatchRound(primary, fallback, 6)
    expect(round.length).toBe(6)
    const heads = new Set(round.map((item) => item.word.script.text.toLowerCase()))
    const glosses = new Set(round.map((item) => item.gloss.toLowerCase()))
    expect(heads.size).toBe(6)
    expect(glosses.size).toBe(6)
  })
})

describe('Router & Storage integration for new modes', () => {
  it('parses and serializes #/:lang/practice/deck/smart cleanly', () => {
    const parsed = parseHash('#/german/practice/deck/smart')
    expect(parsed).toEqual({ kind: 'practice-deck', lang: 'german', deckKind: 'smart' })
    expect(buildHash(parsed)).toBe('#/german/practice/deck/smart')
  })

  it('preserves scaffoldMode = meaning through backup export & validation', () => {
    const state = emptyStorageV2('light')
    state.preferences.scaffoldMode = 'meaning'
    const json = exportBackupJson(state)
    const res = validateAndParseBackup(json)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.data.preferences.scaffoldMode).toBe('meaning')
    }
  })
})
