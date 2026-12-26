/**
 * Lightweight strongly-typed Hash Router for GitHub Pages compatibility
 * (`/typing-trainer/`), browser back/forward navigation, and refresh persistence.
 *
 * Supported routes:
 *   #/                                  -> home
 *   #/:lang                             -> language workspace (default tab: learn)
 *   #/:lang/:tab                        -> language workspace tab (learn | cards | review | lexicon | lab)
 *   #/:lang/practice/:level             -> fixed level practice
 *   #/:lang/practice/deck/:deckKind     -> custom deck practice (due | wrong | favorites | sprint)
 */

import { useCallback, useEffect, useState } from 'react'
import { ALL_LANGUAGE_IDS, type LanguageId } from './types'

export type WorkspaceTab = 'learn' | 'cards' | 'review' | 'lexicon' | 'lab'
export type DeckKind = 'due' | 'wrong' | 'favorites' | 'sprint' | 'smart' | 'lingua'

export type AppRoute =
  | { kind: 'home' }
  | { kind: 'workspace'; lang: LanguageId; tab: WorkspaceTab; focusWordId?: string }
  | { kind: 'practice-level'; lang: LanguageId; level: number; focusWordId?: string }
  | { kind: 'practice-deck'; lang: LanguageId; deckKind: DeckKind; payload?: string }

const VALID_LANGS = new Set<string>(ALL_LANGUAGE_IDS)
const VALID_TABS = new Set<string>(['learn', 'cards', 'review', 'lexicon', 'lab'])
const VALID_DECKS = new Set<string>(['due', 'wrong', 'favorites', 'sprint', 'smart', 'lingua'])

function isLanguageId(s: string | undefined): s is LanguageId {
  return s !== undefined && VALID_LANGS.has(s)
}

function isWorkspaceTab(s: string | undefined): s is WorkspaceTab {
  return s !== undefined && VALID_TABS.has(s)
}

function isDeckKind(s: string | undefined): s is DeckKind {
  return s !== undefined && VALID_DECKS.has(s)
}

/** Parse a `window.location.hash` string into a typed `AppRoute`. */
export function parseHash(hash: string): AppRoute {
  const raw = hash.replace(/^#/, '')
  const [pathPart = '', queryPart = ''] = raw.split('?')
  const segments = pathPart
    .split('/')
    .map((s) => decodeURIComponent(s).trim())
    .filter(Boolean)

  if (segments.length === 0) return { kind: 'home' }

  const lang = segments[0]
  if (!isLanguageId(lang)) return { kind: 'home' }

  if (segments.length === 1) {
    return { kind: 'workspace', lang, tab: 'learn' }
  }

  const second = segments[1]
  if (second === 'practice') {
    const third = segments[2]
    if (third === 'deck' && isDeckKind(segments[3])) {
      const params = new URLSearchParams(queryPart)
      const payload = params.get('payload') ?? undefined
      return payload
        ? { kind: 'practice-deck', lang, deckKind: segments[3], payload }
        : { kind: 'practice-deck', lang, deckKind: segments[3] }
    }
    const levelNum = Number(third)
    if (Number.isInteger(levelNum) && levelNum >= 1) {
      const params = new URLSearchParams(queryPart)
      const focusWordId = params.get('focus') ?? undefined
      return { kind: 'practice-level', lang, level: levelNum, focusWordId }
    }
    return { kind: 'workspace', lang, tab: 'learn' }
  }

  if (isWorkspaceTab(second)) {
    const params = new URLSearchParams(queryPart)
    const focusWordId = params.get('word') ?? undefined
    return focusWordId
      ? { kind: 'workspace', lang, tab: second, focusWordId }
      : { kind: 'workspace', lang, tab: second }
  }

  return { kind: 'workspace', lang, tab: 'learn' }
}

/** Serialize an `AppRoute` into a hash string starting with `#/`. */
export function buildHash(route: AppRoute): string {
  switch (route.kind) {
    case 'home':
      return '#/'
    case 'workspace': {
      const base = route.tab === 'learn' ? `#/${route.lang}` : `#/${route.lang}/${route.tab}`
      return route.focusWordId ? `${base}?word=${encodeURIComponent(route.focusWordId)}` : base
    }
    case 'practice-level': {
      const base = `#/${route.lang}/practice/${route.level}`
      return route.focusWordId ? `${base}?focus=${encodeURIComponent(route.focusWordId)}` : base
    }
    case 'practice-deck':
      return `#/${route.lang}/practice/deck/${route.deckKind}`
  }
}

/** React hook binding `window.location.hash` to a typed `AppRoute` + `navigate` helper. */
export function useHashRoute(): {
  route: AppRoute
  navigate: (next: AppRoute, options?: { replace?: boolean }) => void
} {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseHash(window.location.hash) : { kind: 'home' },
  )

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash(window.location.hash))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const navigate = useCallback((next: AppRoute, options?: { replace?: boolean }) => {
    const targetHash = buildHash(next)
    if (typeof window === 'undefined') {
      setRoute(next)
      return
    }
    if (window.location.hash === targetHash) {
      setRoute(next)
      return
    }
    if (options?.replace) {
      window.history.replaceState(null, '', targetHash)
      setRoute(next)
    } else {
      window.location.hash = targetHash
      // Also update synchronously so callers see immediate state transition
      setRoute(next)
    }
  }, [])

  return { route, navigate }
}
