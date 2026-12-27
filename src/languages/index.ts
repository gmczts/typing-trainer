/**
 * Language plugin registry — lazy dynamic loading.
 *
 * Each language's adapter module statically imports its word corpus JSON.
 * Loading plugins exclusively through dynamic import() lets Vite emit one
 * async chunk per language so the home screen loads zero word JSON.
 */
import type { LanguageId, LanguagePlugin } from '../core/types'

export { LANGUAGE_META, META_BY_ID, type LanguageMeta } from './meta'

const loaders: Record<LanguageId, () => Promise<LanguagePlugin>> = {
  english: async () => (await import('./english/adapter')).englishAdapter,
  cantonese: async () => (await import('./cantonese/adapter')).cantoneseAdapter,
  wu: async () => (await import('./wu/adapter')).wuAdapter,
  korean: async () => (await import('./korean/adapter')).koreanAdapter,
  'korean-grammar': async () =>
    (await import('./korean-grammar/adapter')).koreanGrammarAdapter,
  spanish: async () => (await import('./spanish/adapter')).spanishAdapter,
  'spanish-grammar': async () =>
    (await import('./spanish-grammar/adapter')).spanishGrammarAdapter,
  german: async () => (await import('./german/adapter')).germanAdapter,
  'german-grammar': async () =>
    (await import('./german-grammar/adapter')).germanGrammarAdapter,
  japanese: async () => (await import('./japanese/adapter')).japaneseAdapter,
  'japanese-vocab': async () =>
    (await import('./japanese-vocab/adapter')).japaneseVocabAdapter,
  chinese: async () => (await import('./chinese/adapter')).chineseAdapter,
  poetry: async () => (await import('./poetry/adapter')).poetryAdapter,
}

/** One cached promise per language — each plugin chunk is fetched at most once. */
const cache = new Map<LanguageId, Promise<LanguagePlugin>>()
/** Resolved plugins for synchronous revisit lookup without loading flash. */
const resolved = new Map<LanguageId, LanguagePlugin>()

export function loadPlugin(id: LanguageId): Promise<LanguagePlugin> {
  let p = cache.get(id)
  if (!p) {
    p = loaders[id]().then((plugin) => {
      resolved.set(id, plugin)
      return plugin
    })
    cache.set(id, p)
  }
  return p
}

export function getCachedPlugin(id: LanguageId): LanguagePlugin | undefined {
  return resolved.get(id)
}

/** Compatibility aliases for `loadPlugin` / `getCachedPlugin`. */
export const loadAdapter = loadPlugin
export const getCachedAdapter = getCachedPlugin
