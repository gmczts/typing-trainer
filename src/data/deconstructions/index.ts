/**
 * Lazy loader registry for built-in curated 7-layer word deconstruction packs.
 * Zero payload is loaded on the HomeScreen; each pack is fetched only when a
 * language workspace opens its Deconstruction Studio or Dictionary drawer.
 */
import type { LanguageId, WordDeconstruction } from '../../core/types'

const packCache = new Map<LanguageId, Promise<Map<string, WordDeconstruction>>>()

export async function loadBuiltinDeconstructions(
  lang: LanguageId,
): Promise<Map<string, WordDeconstruction>> {
  let cached = packCache.get(lang)
  if (!cached) {
    cached = (async () => {
      const map = new Map<string, WordDeconstruction>()
      if (lang === 'english') {
        const mod = await import('./english')
        for (const card of mod.ENGLISH_DECONSTRUCTIONS) {
          map.set(card.wordId, card)
        }
      } else {
        const mod = await import('./multilingual')
        const list = mod.MULTILINGUAL_DECONSTRUCTIONS[lang] ?? []
        for (const card of list) {
          map.set(card.wordId, card)
        }
      }
      return map
    })()
    packCache.set(lang, cached)
  }
  return cached
}
