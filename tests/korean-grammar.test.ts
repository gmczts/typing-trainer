import { describe, expect, it } from 'vitest'
import { migrateFromV1, validateAndParseBackup } from '../src/core/storage'
import { ALL_LANGUAGE_IDS, emptyStorageV2 } from '../src/core/types'
import { META_BY_ID } from '../src/languages'
import {
  koreanGrammarAdapter,
  koreanGrammarEvaluate,
  koreanGrammarMatches,
} from '../src/languages/korean-grammar/adapter'

describe('Korean Grammar plugin (src/languages/korean-grammar/adapter.ts)', () => {
  it('loads all 551 TOPIK patterns across 4 semantic units matching META_BY_ID', () => {
    expect(koreanGrammarAdapter.id).toBe('korean-grammar')
    expect(koreanGrammarAdapter.words.length).toBe(551)
    expect(META_BY_ID['korean-grammar'].wordCount).toBe(551)
    expect(koreanGrammarAdapter.units.length).toBe(4)

    const unitTotal = koreanGrammarAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitTotal).toBe(551)
    expect(koreanGrammarAdapter.units.map((u) => u.id)).toEqual([
      'topik-1-2',
      'topik-3-4',
      'topik-5-6',
      'extra',
    ])

    for (let i = 0; i < koreanGrammarAdapter.words.length; i++) {
      const w = koreanGrammarAdapter.words[i]!
      expect(w.id).toBe(`korean-grammar:${i}`)
      expect(w.script.text.length).toBeGreaterThan(0)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(w.typing.canonical.length).toBeGreaterThan(0)
      expect(w.typing.breakdown?.length).toBeGreaterThan(0)
      expect(koreanGrammarMatches(w.typing.canonical, w)).toBe(true)
    }
  })

  it('supports vowel-harmony alternates, space-tolerant matching, and next-key hints', () => {
    const aeoSeo = koreanGrammarAdapter.words.find((w) => w.script.text === '－아/어서')
    expect(aeoSeo).toBeDefined()
    expect(koreanGrammarMatches('아서', aeoSeo!)).toBe(true)
    expect(koreanGrammarMatches('어서', aeoSeo!)).toBe(true)
    expect(koreanGrammarEvaluate('어', aeoSeo!).status).toBe('prefix')
    expect(koreanGrammarEvaluate('어', aeoSeo!).expectedKeys?.[0]?.label).toBe('ㅅ')

    const suItda = koreanGrammarAdapter.words.find((w) => w.script.text === '－ㄹ/을 수 있다 [없다]')
    expect(suItda).toBeDefined()
    expect(koreanGrammarMatches('을 수 있다', suItda!)).toBe(true)
    expect(koreanGrammarMatches('을수있다', suItda!)).toBe(true)
    expect(koreanGrammarMatches('수 있다', suItda!)).toBe(true)
    expect(koreanGrammarMatches('수있다', suItda!)).toBe(true)

    const aeoYoQ = koreanGrammarAdapter.words.find((w) => w.script.text === '－아/어요?')
    expect(aeoYoQ).toBeDefined()
    expect(koreanGrammarMatches('아요', aeoYoQ!)).toBe(true)
    expect(koreanGrammarMatches('어요', aeoYoQ!)).toBe(true)
  })

  it('disambiguates duplicate grammar forms via senseTag and attaches Korean-Japanese notes', () => {
    const daeros = koreanGrammarAdapter.words.filter((w) => w.script.text === '－(ㄴ/는) 대로')
    expect(daeros.length).toBe(2)
    expect(daeros[0]!.script.senseTag).toBeTruthy()
    expect(daeros[1]!.script.senseTag).toBeTruthy()
    expect(daeros[0]!.script.senseTag).not.toBe(daeros[1]!.script.senseTag)

    const gime = koreanGrammarAdapter.words.find((w) => w.script.text === '－(ㄴ/는) 김에')
    expect(gime).toBeDefined()
    expect(gime!.phonetics.primary).toBe('기메')
    expect(gime!.linguisticNote?.kind).toBe('contrastive')
    expect(gime!.linguisticNote?.badge).toContain('韓日對照')
    expect(gime!.linguisticNote?.body).toContain('－(ㄹ/을) 겸')
  })

  it('joins persisted v2 & v1 storage cleanly without affecting existing korean vocabulary progress', () => {
    expect(ALL_LANGUAGE_IDS).toContain('korean-grammar')

    const old = emptyStorageV2('light') as unknown as { progress: Record<string, unknown> }
    delete old.progress['korean-grammar']
    old.progress.korean = {
      completedLevels: [1, 2],
      results: {},
      wrongWords: { 'korean:0': 1 },
      totalAnswered: 20,
      totalCorrect: 19,
      totalSessions: 2,
      lastPlayed: '2026-12-08T00:00:00.000Z',
      mastery: { 'korean:0': 3 },
      favorites: ['korean:0'],
      srs: {},
    }

    const parsed = validateAndParseBackup(JSON.stringify(old))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.progress['korean-grammar']).toBeDefined()
      expect(parsed.data.progress['korean-grammar'].totalAnswered).toBe(0)
      expect(parsed.data.progress.korean.completedLevels).toEqual([1, 2])
      expect(parsed.data.progress.korean.favorites).toEqual(['korean:0'])
    }

    const v1 = migrateFromV1({
      getItem: (k: string) =>
        k === 'typing-trainer:korean'
          ? JSON.stringify({ completedLevels: [3], totalAnswered: 30, totalCorrect: 28 })
          : null,
    })
    expect(v1.progress['korean-grammar']).toBeDefined()
    expect(v1.progress.korean.completedLevels).toEqual([3])
  })
})
