import { describe, expect, it } from 'vitest'
import {
  buildLinguaDeckLexemes,
  decodeLinguaPayload,
  encodeLinguaPayload,
  linguaLangToPlugin,
  pluginLangToLingua,
} from '../src/core/linguaBridge'
import { parseHash } from '../src/core/router'
import { exportBackupJson } from '../src/core/storage'
import { emptyStorageV2 } from '../src/core/types'
import { loadAdapter } from '../src/languages'

describe('Lingua <-> Lexicon Press Flywheel Bridge', () => {
  it('maps language codes cleanly in both directions', () => {
    expect(linguaLangToPlugin('en')).toBe('english')
    expect(linguaLangToPlugin('ko')).toBe('korean')
    expect(linguaLangToPlugin('ja')).toBe('japanese-vocab')
    expect(linguaLangToPlugin('es')).toBe('spanish')
    expect(linguaLangToPlugin('zh')).toBe('chinese')

    expect(pluginLangToLingua('english')).toBe('en')
    expect(pluginLangToLingua('korean')).toBe('ko')
    expect(pluginLangToLingua('korean-grammar')).toBe('ko')
    expect(pluginLangToLingua('japanese-vocab')).toBe('ja')
    expect(pluginLangToLingua('spanish')).toBe('es')
  })

  it('round-trips compact base64url payloads including Unicode definitions', () => {
    const encoded = encodeLinguaPayload('english', [
      { id: 'v-1', w: 'make', m: '製造；讓…成為', c: 'Make it count.', b: 'Atomic Habits' },
      { id: 'v-2', w: 'serendipity', m: '意外發現珍寶的好運', c: 'Pure serendipity.' },
    ])
    const decoded = decodeLinguaPayload(encoded, 1700000000000)
    expect(decoded).toHaveLength(2)
    expect(decoded[0]?.linguaId).toBe('v-1')
    expect(decoded[0]?.word).toBe('make')
    expect(decoded[0]?.meaning).toBe('製造；讓…成為')
    expect(decoded[1]?.word).toBe('serendipity')

    const parsedRoute = parseHash(`#/english/practice/deck/lingua?payload=${encoded}`)
    expect(parsedRoute.kind).toBe('practice-deck')
    if (parsedRoute.kind === 'practice-deck') {
      expect(parsedRoute.deckKind).toBe('lingua')
      expect(parsedRoute.payload).toBe(encoded)
    }
  })

  it('matches built-in Lexemes when present and synthesizes clean Lexemes for unseen words', async () => {
    const englishPlugin = await loadAdapter('english')
    const { lexemes, wordIdToLinguaId } = buildLinguaDeckLexemes(
      [
        {
          linguaId: 'lingua-make-1',
          word: 'make',
          meaning: '製造',
          importedAt: 1,
        },
        {
          linguaId: 'lingua-rare-2',
          word: 'ultracrepidarian',
          meaning: '越俎代庖的評論者',
          context: 'An ultracrepidarian critic.',
          bookTitle: 'Essays',
          importedAt: 1,
        },
      ],
      englishPlugin,
    )

    expect(lexemes).toHaveLength(2)
    expect(lexemes[0]?.id.startsWith('english:')).toBe(true)
    expect(wordIdToLinguaId[lexemes[0]!.id]).toBe('lingua-make-1')

    expect(lexemes[1]?.id).toBe('lingua:lingua-rare-2')
    expect(lexemes[1]?.script.text).toBe('ultracrepidarian')
    expect(lexemes[1]?.example?.text).toBe('An ultracrepidarian critic.')
    expect(wordIdToLinguaId['lingua:lingua-rare-2']).toBe('lingua-rare-2')
  })

  it('strips linguaSync.token when exporting JSON backup to prevent credential leakage', () => {
    const store = emptyStorageV2('light')
    store.preferences.linguaSync = {
      baseUrl: 'https://lingua.prosorp.dpdns.org',
      token: 'super-secret-sync-token',
      autoWriteBack: true,
    }
    const json = exportBackupJson(store)
    expect(json).not.toContain('super-secret-sync-token')
    expect(json).toContain('https://lingua.prosorp.dpdns.org')
  })
})
