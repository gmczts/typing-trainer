import { describe, expect, it } from 'vitest'
import {
  buildCoupletPrompts,
  buildFeihualingDeck,
  buildTilePuzzle,
  buildVerseCells,
  countMatchedHanzi,
  getFeihualingKeywordStats,
  splitLineIntoClauses,
} from '../src/core/poetryModes'
import { exportBackupJson, migrateFromV1, validateAndParseBackup } from '../src/core/storage'
import { isCantoneseLang } from '../src/core/speech'
import { buildSmartMixedDeck, maskExampleCloze } from '../src/core/studyModes'
import { ALL_LANGUAGE_IDS, emptyStorageV2 } from '../src/core/types'
import { META_BY_ID } from '../src/languages/meta'
import {
  POETRY_ANTHOLOGY,
  evaluatePoetryText,
  extractHanzi,
  normalizePoetryHanzi,
  parsePoetryJyutping,
  parsePoetryPinyin,
  poetryAdapter,
  poetryEvaluate,
  poetryMatches,
  resolvePoetryTyping,
} from '../src/languages/poetry/adapter'

describe('Classical Poetry plugin (src/languages/poetry/adapter.ts)', () => {
  it('loads all 120 poems and 358 verse lines across 10 units matching META_BY_ID while keeping original 0..205 locked', () => {
    expect(ALL_LANGUAGE_IDS).toContain('poetry')
    expect(poetryAdapter.id).toBe('poetry')
    expect(POETRY_ANTHOLOGY.length).toBe(120)
    expect(poetryAdapter.words.length).toBe(358)
    expect(META_BY_ID.poetry.wordCount).toBe(358)
    expect(poetryAdapter.units.length).toBe(10)

    const unitSum = poetryAdapter.units.reduce((sum, u) => sum + u.count, 0)
    expect(unitSum).toBe(358)

    // Verify original curated deconstruction anchor indices remain 100% locked
    expect(poetryAdapter.words[0]?.script.text).toBe('床前明月光，疑是地上霜。')
    expect(poetryAdapter.words[4]?.script.text).toBe('白日依山盡，黃河入海流。')
    expect(poetryAdapter.words[7]?.script.text).toBe('孤舟簑笠翁，獨釣寒江雪。')
    expect(poetryAdapter.words[93]?.script.text).toBe('但願人長久，千里共嬋娟。')
    expect(poetryAdapter.words[110]?.script.text).toBe('眾裡尋他千百度，驀然回首，那人卻在，燈火闌珊處。')
    expect(poetryAdapter.words[136]?.script.text).toBe('知否，知否？應是綠肥紅瘦。')

    // Verify speech locale resolution switches dynamically between zh-HK and zh-TW
    expect(poetryAdapter.resolveSpeechLang?.({ pronunciation: 'cantonese' })).toBe('zh-HK')
    expect(poetryAdapter.resolveSpeechLang?.({ inputScheme: 'jyutping' })).toBe('zh-HK')
    expect(poetryAdapter.resolveSpeechLang?.({ inputScheme: 'lichen-yue' })).toBe('zh-HK')
    expect(poetryAdapter.resolveSpeechLang?.({ pronunciation: 'mandarin', inputScheme: 'hanzi' })).toBe('zh-TW')
    expect(isCantoneseLang('zh-HK')).toBe(true)
    expect(isCantoneseLang('yue-Hant-HK')).toBe(true)
    expect(isCantoneseLang('zh-TW')).toBe(false)

    const seenPoemIds = new Set<string>()
    for (const poem of POETRY_ANTHOLOGY) {
      expect(seenPoemIds.has(poem.id)).toBe(false)
      seenPoemIds.add(poem.id)
      expect(poem.lines.length).toBeGreaterThanOrEqual(2)
      expect(poem.lexemeIds.length).toBe(poem.lines.length)

      for (const line of poem.lines) {
        const hanzi = extractHanzi(line.text)
        const syllables = parsePoetryPinyin(line.pinyin)
        const jySyllables = parsePoetryJyutping(line.jyutping)
        expect(syllables.length, `Pinyin mismatch in ${poem.id}: ${line.text}`).toBe(hanzi.length)
        expect(jySyllables.length, `Jyutping mismatch in ${poem.id}: ${line.text}`).toBe(hanzi.length)
        for (const jy of jySyllables) {
          expect(jy.full).toMatch(/^[a-z]+[1-6]$/)
        }
        for (const eye of line.poeticEyes) {
          expect(line.text).toContain(eye)
        }
      }
    }

    for (let i = 0; i < poetryAdapter.words.length; i++) {
      const w = poetryAdapter.words[i]!
      expect(w.id).toBe(`poetry:${i}`)
      expect(w.script.text.length).toBeGreaterThan(0)
      expect(w.glosses.primary?.length).toBeGreaterThan(0)
      expect(poetryMatches(w.script.text, w)).toBe(true)
    }
  })

  it('supports Traditional, Simplified, Variant Hanzi and ignores punctuation in hanzi mode', () => {
    const jingyesi1 = poetryAdapter.words[0]! // 床前明月光，疑是地上霜。
    const jingyesi2 = poetryAdapter.words[1]! // 舉頭望明月，低頭思故鄉。
    const jiangxue2 = poetryAdapter.words[7]! // 孤舟簑笠翁，獨釣寒江雪。

    // Traditional with or without punctuation
    expect(poetryMatches('床前明月光，疑是地上霜。', jingyesi1)).toBe(true)
    expect(poetryMatches('床前明月光疑是地上霜', jingyesi1)).toBe(true)

    // Variant character tolerance (牀 -> 床, 蓑 -> 簑)
    expect(poetryMatches('牀前明月光疑是地上霜', jingyesi1)).toBe(true)
    expect(poetryMatches('孤舟蓑笠翁独钓寒江雪', jiangxue2)).toBe(true)

    // Full Simplified Chinese tolerance
    expect(poetryMatches('举头望明月低头思故乡', jingyesi2)).toBe(true)

    // Prefix & mismatch detection
    const pref = poetryEvaluate('舉頭望', jingyesi2)
    expect(pref.status).toBe('prefix')
    expect(pref.matchedLength).toBe(3)

    const mis = poetryEvaluate('舉頭看', jingyesi2)
    expect(mis.status).toBe('mismatch')
    expect(mis.matchedLength).toBe(2)

    // Raw Latin IME preedit should not flash mismatch before Hanzi commit
    const imePreedit = poetryEvaluate('jutou', jingyesi2)
    expect(imePreedit.status).toBe('prefix')
    expect(normalizePoetryHanzi('舉頭望明月')).toBe(normalizePoetryHanzi('举头望明月'))
  })

  it('supports Quanpin (toneless & numbered) and encodes all 206 lines cleanly in all 4 Shuangpin schemes', () => {
    const line0 = poetryAdapter.words[0]! // 床前明月光，疑是地上霜。
    expect(
      poetryMatches('chuangqianmingyueguangyishidishangshuang', line0, {
        inputScheme: 'quanpin',
        toneMode: 'toneless',
      }),
    ).toBe(true)
    expect(
      poetryMatches('chuang2qian2ming2yue4guang1yi2shi4di4shang4shuang1', line0, {
        inputScheme: 'quanpin',
        toneMode: 'numbered',
      }),
    ).toBe(true)
    // Wrong tone rejected in numbered mode
    expect(
      poetryMatches('chuang1qian2ming2yue4guang1yi2shi4di4shang4shuang1', line0, {
        inputScheme: 'quanpin',
        toneMode: 'numbered',
      }),
    ).toBe(false)

    const schemes = ['flypy', 'zrm', 'mspy', 'sogou'] as const
    for (const scheme of schemes) {
      const profile = poetryAdapter.resolveKeyboardProfile?.({ inputScheme: scheme })
      expect(profile?.kind).toBe('qwerty-dual')

      for (const word of poetryAdapter.words) {
        const typing = resolvePoetryTyping(word, { inputScheme: scheme, toneMode: 'toneless' })
        const hanziLen = extractHanzi(word.script.text).length
        expect(typing.canonical.length).toBe(hanziLen * 2)
        expect(poetryMatches(typing.canonical, word, { inputScheme: scheme, toneMode: 'toneless' })).toBe(
          true,
        )
      }
    }
  })

  it('supports Cantonese Jyutping (toneless & 1-6 toned), literary overrides, and LichenIME Double Jyutping across all 358 lines', () => {
    const line0 = poetryAdapter.words[0]! // 床前明月光，疑是地上霜。
    expect(line0.phonetics.secondary).toBe('cong4 cin4 ming4 jyut6 gwong1, ji4 si6 dei6 soeng6 soeng1')

    // Toneless & toned Jyutping matching
    expect(
      poetryMatches('congcinmingjyutgwongjisideisoengsoeng', line0, {
        inputScheme: 'jyutping',
        toneMode: 'toneless',
      }),
    ).toBe(true)
    expect(
      poetryMatches('cong4cin4ming4jyut6gwong1ji4si6dei6soeng6soeng1', line0, {
        inputScheme: 'jyutping',
        toneMode: 'numbered',
      }),
    ).toBe(true)
    // Wrong Cantonese tone rejected
    expect(
      poetryMatches('cong1cin4ming4jyut6gwong1ji4si6dei6soeng6soeng1', line0, {
        inputScheme: 'jyutping',
        toneMode: 'numbered',
      }),
    ).toBe(false)

    // Key classical literary Cantonese readings & entering-tone rhymes
    const saixiaqu = POETRY_ANTHOLOGY.find((p) => p.id === 'tang-saixiaqu')!
    expect(saixiaqu.lines[0]!.jyutping).toContain('sin4 jyu1')
    expect(saixiaqu.lines[1]!.jyutping).toContain('hing1 kei4')

    const niannujiao = POETRY_ANTHOLOGY.find((p) => p.id === 'song-niannujiao')!
    expect(niannujiao.lines[3]!.jyutping).toContain('jyu5 sin3 gwaan1 gan1')

    const jiangxue = POETRY_ANTHOLOGY.find((p) => p.id === 'tang-jiangxue')!
    const jiangxueCells = buildVerseCells(jiangxue.lines[0]!, 'none').filter((c) => c.isHanzi)
    expect(jiangxueCells.find((c) => c.char === '絕')?.isEnteringTone).toBe(true)
    expect(jiangxueCells.find((c) => c.char === '滅')?.isEnteringTone).toBe(true)

    // All 4 LichenIME Cantonese Double Jyutping schemes (v1 + v2 int/low/erg, 2 keys/char) across all 358 lines
    for (const yueScheme of [
      'lichen-yue',
      'lichen-yue-v2-int',
      'lichen-yue-v2-low',
      'lichen-yue-v2-erg',
    ] as const) {
      const yueProfile = poetryAdapter.resolveKeyboardProfile?.({ inputScheme: yueScheme })
      expect(yueProfile?.kind).toBe('qwerty-dual')
      expect(poetryAdapter.resolveSpeechLang?.({ inputScheme: yueScheme })).toBe('zh-HK')
      expect(poetryAdapter.resolveKeymapGroups?.({ inputScheme: yueScheme }).length).toBeGreaterThan(2)
      expect(poetryAdapter.resolveKeyCards?.({ inputScheme: yueScheme }).length).toBe(26)

      for (const word of poetryAdapter.words) {
        const typing = resolvePoetryTyping(word, { inputScheme: yueScheme, toneMode: 'toneless' })
        const hanziLen = extractHanzi(word.script.text).length
        expect(typing.canonical.length).toBe(hanziLen * 2)
        expect(
          poetryMatches(typing.canonical, word, { inputScheme: yueScheme, toneMode: 'toneless' }),
        ).toBe(true)
        expect(
          poetryMatches(typing.strictAnswer ?? '', word, {
            inputScheme: yueScheme,
            toneMode: 'numbered',
          }),
        ).toBe(true)
      }

      // Live per-Hanzi match counter on line 0 & Y->J alias tolerance
      const line0Typing = resolvePoetryTyping(line0, { inputScheme: yueScheme, toneMode: 'toneless' })
      // Line 0 contains 月 (jyut6) and 疑 (ji4); replacing initial j -> y at syllable starts must match
      const yAliasCanonical = line0Typing.canonical.replace(/(..)/g, (pair) =>
        pair.startsWith('j') ? `y${pair[1]!}` : pair,
      )
      expect(
        poetryMatches(yAliasCanonical, line0, { inputScheme: yueScheme, toneMode: 'toneless' }),
      ).toBe(true)
      const partial = countMatchedHanzi(
        line0Typing.canonical.slice(0, 6),
        line0.script.text,
        line0.phonetics.primary ?? '',
        { inputScheme: yueScheme, toneMode: 'toneless' },
        line0.phonetics.secondary,
      )
      expect(partial).toEqual({ matchedHanzi: 3, hasMismatch: false })
    }
  })
})

describe('Poetry Studio 5 progressive learning mode engines (src/core/poetryModes.ts)', () => {
  it('builds progressive fade cells accurately across none / cue-first / poetic-eye / blank', () => {
    const poem = POETRY_ANTHOLOGY[0]! // 靜夜思
    const line = poem.lines[0]! // 床前明月光，疑是地上霜。

    const noneCells = buildVerseCells(line, 'none').filter((c) => c.isHanzi)
    expect(noneCells.every((c) => c.visibleByDefault)).toBe(true)

    const cueFirst = buildVerseCells(line, 'cue-first').filter((c) => c.isHanzi)
    const visibleCue = cueFirst.filter((c) => c.visibleByDefault).map((c) => c.char)
    expect(visibleCue).toEqual(['床', '疑'])

    const eyeCells = buildVerseCells(line, 'poetic-eye').filter((c) => c.isHanzi)
    const hiddenEyes = eyeCells.filter((c) => !c.visibleByDefault).map((c) => c.char).join('')
    expect(hiddenEyes).toBe('明月光地上霜')

    const blankCells = buildVerseCells(line, 'blank').filter((c) => c.isHanzi)
    expect(blankCells.every((c) => !c.visibleByDefault)).toBe(true)

    // Live alignment counter
    const aligned = countMatchedHanzi('床前明月', line.text, line.pinyin, { inputScheme: 'hanzi' })
    expect(aligned).toEqual({ matchedHanzi: 4, hasMismatch: false })
  })

  it('generates Couplet Call & Response prompts with exact aligned sub-clause Pinyin', () => {
    const nextPrompts = buildCoupletPrompts(POETRY_ANTHOLOGY, 'next')
    const prevPrompts = buildCoupletPrompts(POETRY_ANTHOLOGY, 'prev')
    expect(nextPrompts.length).toBeGreaterThan(150)
    expect(prevPrompts.length).toBe(nextPrompts.length)

    for (const prompt of nextPrompts.slice(0, 30)) {
      expect(prompt.direction).toBe('next')
      expect(
        evaluatePoetryText(prompt.answerText, prompt.answerText, prompt.answerPinyin, { inputScheme: 'hanzi' }, prompt.answerJyutping).status,
      ).toBe('match')
      const qp = parsePoetryPinyin(prompt.answerPinyin).map((s) => s.plain).join('')
      expect(
        evaluatePoetryText(qp, prompt.answerText, prompt.answerPinyin, { inputScheme: 'quanpin' }, prompt.answerJyutping).status,
      ).toBe('match')
      const jy = parsePoetryJyutping(prompt.answerJyutping).map((s) => s.plain).join('')
      expect(
        evaluatePoetryText(jy, prompt.answerText, prompt.answerPinyin, { inputScheme: 'jyutping' }, prompt.answerJyutping).status,
      ).toBe('match')
    }

    const clauses = splitLineIntoClauses(POETRY_ANTHOLOGY[0]!.lines[0]!)
    expect(clauses.map((c) => c.text)).toEqual(['床前明月光', '疑是地上霜'])
  })

  it('builds Feihualing decks across all 14 imagery themes with valid masked previews', () => {
    const stats = getFeihualingKeywordStats(POETRY_ANTHOLOGY)
    expect(stats.length).toBe(14)
    for (const s of stats) {
      expect(s.count, `Keyword ${s.keyword} should have >= 5 verses`).toBeGreaterThanOrEqual(5)
    }

    const moonDeck = buildFeihualingDeck(POETRY_ANTHOLOGY, '月')
    expect(moonDeck.length).toBeGreaterThanOrEqual(25)
    for (const item of moonDeck) {
      expect(item.clauseText).toContain('月')
      expect(item.maskedPreview).toContain('月')
      expect(item.maskedPreview).toContain('□')
      expect(evaluatePoetryText(item.clauseText, item.clauseText, item.clausePinyin).status).toBe('match')
    }
  })

  it('builds zero-IME Verse Tile Assembly puzzles with and without distractors', () => {
    const poem = POETRY_ANTHOLOGY[2]! // 登鸛雀樓
    const standard = buildTilePuzzle(poem, 0, 0, POETRY_ANTHOLOGY, 42)
    expect(standard.targetHanzi.join('')).toBe('白日依山盡黃河入海流')
    expect(standard.tiles.length).toBe(10)
    expect(standard.tiles.every((t) => !t.isDistractor)).toBe(true)

    const challenge = buildTilePuzzle(poem, 0, 3, POETRY_ANTHOLOGY, 42)
    expect(challenge.tiles.length).toBe(13)
    const distractors = challenge.tiles.filter((t) => t.isDistractor)
    expect(distractors.length).toBe(3)
    const targetSet = new Set(challenge.targetHanzi)
    for (const d of distractors) {
      expect(targetSet.has(d.char)).toBe(false)
    }
  })
})

describe('Poetry integration with Study Modes & v2 Storage backward compatibility', () => {
  it('supports Cloze masking, Smart Mixed deck, and older v2 backup import without poetry key', () => {
    const word0 = poetryAdapter.words[0]!
    const cloze = maskExampleCloze(word0)
    expect(cloze).not.toBeNull()
    expect(cloze?.blank).toBe(word0.script.text)

    const smartDeck = buildSmartMixedDeck(poetryAdapter, [], emptyStorageV2().progress.poetry, 15)
    expect(smartDeck.length).toBe(15)

    // Backward-compatibility: legacy v2 backup missing `progress.poetry`
    const legacy = emptyStorageV2('light')
    const rawObj = JSON.parse(exportBackupJson(legacy)) as { progress: Record<string, unknown> }
    delete rawObj.progress.poetry
    const parsed = validateAndParseBackup(JSON.stringify(rawObj))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.data.progress.poetry).toBeDefined()
      expect(parsed.data.progress.poetry.totalAnswered).toBe(0)
    }

    const v1 = migrateFromV1({ getItem: () => null })
    expect(v1.progress.poetry).toBeDefined()
  })
})
