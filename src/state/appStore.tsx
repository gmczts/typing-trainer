/**
 * Unified reactive AppStore (React Context + localStorage v2).
 *
 * Single source of truth for preferences, per-language progress, SRS records,
 * favorites, and daily activity. All views stay instantaneously synchronized.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { addActivityEntry } from '../core/activity'
import { pushLinguaReviewGrades } from '../core/linguaBridge'
import { getDueWordIds, reviewSrsRecord } from '../core/srs'
import {
  STORAGE_V2_KEY,
  exportBackupJson,
  loadStorageV2,
  mergeStorageV2,
  saveStorageV2,
  validateAndParseBackup,
} from '../core/storage'
import {
  ALL_LANGUAGE_IDS,
  defaultPreferences,
  emptyProgress,
  type AppPreferences,
  type DayActivity,
  type LanguageId,
  type LanguageProgress,
  type LevelResult,
  type LinguaInboxItem,
  type ScaffoldMode,
  type SrsQuality,
  type StorageSchemaV2,
  type Theme,
  type WordDeconstruction,
} from '../core/types'

export interface PracticeCompletionPayload {
  lang: LanguageId
  /** Set for fixed-level practice; omit for custom decks (due/wrong/favorites) */
  level?: number
  wordIds: string[]
  wrongWordIds: string[]
  errors: number
  correctFirstTry: number
  seconds: number
  wpm?: number
}

export interface AppStoreValue {
  state: StorageSchemaV2
  preferences: AppPreferences
  activity: DayActivity[]
  customDeconstructions: Record<string, WordDeconstruction>
  getProgress: (lang: LanguageId) => LanguageProgress
  getDueIds: (lang: LanguageId, now?: number) => string[]
  getAllDueCount: (now?: number) => number
  getLanguageOptions: (lang: LanguageId, defaults?: Record<string, string>) => Record<string, string>
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  setDailyGoal: (goal: number) => void
  setScaffoldMode: (mode: ScaffoldMode) => void
  setAutoSpeak: (enabled: boolean) => void
  setSpeechRate: (rate: number) => void
  updatePreferences: (patch: Partial<AppPreferences>) => void
  resetPreferences: () => void
  setLanguageOption: (lang: LanguageId, optionId: string, value: string) => void
  toggleFavorite: (lang: LanguageId, wordId: string) => void
  reviewWordSrs: (lang: LanguageId, wordId: string, quality: SrsQuality, now?: number) => void
  recordDeconstructionPractice: (
    lang: LanguageId,
    wordId: string,
    quality: SrsQuality,
    hadMistake: boolean,
    now?: number,
  ) => void
  upsertCustomDeconstructions: (cards: readonly WordDeconstruction[]) => void
  deleteCustomDeconstruction: (wordId: string) => void
  setWordMastery: (lang: LanguageId, wordId: string, level: 0 | 1 | 2 | 3) => void
  recordPracticeSession: (payload: PracticeCompletionPayload) => void
  resetLanguageProgress: (lang: LanguageId) => void
  exportBackup: () => string
  importBackup: (rawJson: string, mode: 'replace' | 'merge') => { ok: true } | { ok: false; error: string }
  getLinguaInbox: (lang: LanguageId) => LinguaInboxItem[]
  upsertLinguaInbox: (lang: LanguageId, items: readonly LinguaInboxItem[], replace?: boolean) => void
  clearLinguaInbox: (lang: LanguageId) => void
}

const AppStoreContext = createContext<AppStoreValue | null>(null)

function applyThemeToDocument(theme: Theme): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.setAttribute('data-appearance', theme)
  root.removeAttribute('data-theme')
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#151412' : '#f7f4ee')
  }
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StorageSchemaV2>(() => loadStorageV2())

  const updateState = useCallback((updater: (prev: StorageSchemaV2) => StorageSchemaV2) => {
    setState((prev) => {
      const next: StorageSchemaV2 = {
        ...updater(prev),
        schemaVersion: 2,
        updatedAt: new Date().toISOString(),
      }
      saveStorageV2(next)
      return next
    })
  }, [])

  // Keep <html> theme & reduce-motion attributes and <meta name="theme-color"> synchronized.
  useEffect(() => {
    applyThemeToDocument(state.preferences.theme)
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute(
        'data-reduce-motion',
        state.preferences.reduceMotion ? 'true' : 'false',
      )
    }
  }, [state.preferences.theme, state.preferences.reduceMotion])

  // Sync changes made in other browser tabs.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_V2_KEY && e.newValue) {
        setState(loadStorageV2())
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const getProgress = useCallback(
    (lang: LanguageId): LanguageProgress => state.progress[lang] ?? emptyProgress(),
    [state.progress],
  )

  const getDueIds = useCallback(
    (lang: LanguageId, now = Date.now()): string[] => getDueWordIds(state.progress[lang]?.srs, now),
    [state.progress],
  )

  const getAllDueCount = useCallback(
    (now = Date.now()): number => {
      let total = 0
      for (const lang of ALL_LANGUAGE_IDS) {
        total += getDueWordIds(state.progress[lang]?.srs, now).length
      }
      return total
    },
    [state.progress],
  )

  const getLanguageOptions = useCallback(
    (lang: LanguageId, defaults?: Record<string, string>): Record<string, string> => ({
      ...(defaults ?? {}),
      ...(state.preferences.languageOptions[lang] ?? {}),
    }),
    [state.preferences.languageOptions],
  )

  const setTheme = useCallback(
    (theme: Theme) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, theme },
      }))
    },
    [updateState],
  )

  const toggleTheme = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        theme: prev.preferences.theme === 'dark' ? 'light' : 'dark',
      },
    }))
  }, [updateState])

  const setDailyGoal = useCallback(
    (dailyGoal: number) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, dailyGoal },
      }))
    },
    [updateState],
  )

  const setScaffoldMode = useCallback(
    (scaffoldMode: ScaffoldMode) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, scaffoldMode },
      }))
    },
    [updateState],
  )

  const setAutoSpeak = useCallback(
    (autoSpeak: boolean) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, autoSpeak },
      }))
    },
    [updateState],
  )

  const setSpeechRate = useCallback(
    (speechRate: number) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, speechRate: Math.min(1.5, Math.max(0.5, speechRate)) },
      }))
    },
    [updateState],
  )

  const updatePreferences = useCallback(
    (patch: Partial<AppPreferences>) => {
      updateState((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      }))
    },
    [updateState],
  )

  const resetPreferences = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      preferences: defaultPreferences(prev.preferences.theme),
    }))
  }, [updateState])

  const setLanguageOption = useCallback(
    (lang: LanguageId, optionId: string, value: string) => {
      updateState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          languageOptions: {
            ...prev.preferences.languageOptions,
            [lang]: {
              ...(prev.preferences.languageOptions[lang] ?? {}),
              [optionId]: value,
            },
          },
        },
      }))
    },
    [updateState],
  )

  const toggleFavorite = useCallback(
    (lang: LanguageId, wordId: string) => {
      updateState((prev) => {
        const cur = prev.progress[lang] ?? emptyProgress()
        const set = new Set(cur.favorites)
        if (set.has(wordId)) set.delete(wordId)
        else set.add(wordId)
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [lang]: { ...cur, favorites: [...set] },
          },
        }
      })
    },
    [updateState],
  )

  const maybeWriteBackLingua = useCallback(
    (lang: LanguageId, grades: ReadonlyArray<{ wordId: string; grade: SrsQuality }>) => {
      const cfg = state.preferences.linguaSync
      if (!cfg?.token?.trim() || !cfg.autoWriteBack || grades.length === 0) return
      const inbox = state.linguaInbox?.[lang] ?? []
      const payload: Array<{ id: string; grade: SrsQuality }> = []
      for (const g of grades) {
        if (g.wordId.startsWith('lingua:')) {
          const id = g.wordId.slice('lingua:'.length)
          if (id && !id.startsWith('url:')) payload.push({ id, grade: g.grade })
        } else {
          const match = inbox.find((it) => it.matchedWordId === g.wordId && !it.linguaId.startsWith('url:'))
          if (match) payload.push({ id: match.linguaId, grade: g.grade })
        }
      }
      if (payload.length > 0) {
        void pushLinguaReviewGrades(cfg, payload)
      }
    },
    [state.preferences.linguaSync, state.linguaInbox],
  )

  const reviewWordSrs = useCallback(
    (lang: LanguageId, wordId: string, quality: SrsQuality, now = Date.now()) => {
      updateState((prev) => {
        const cur = prev.progress[lang] ?? emptyProgress()
        const algo = prev.preferences.srsAlgorithm ?? 'fsrs'
        const updatedRecord = reviewSrsRecord(cur.srs[wordId], quality, now, algo)
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [lang]: {
              ...cur,
              srs: { ...cur.srs, [wordId]: updatedRecord },
              mastery: { ...cur.mastery, [wordId]: updatedRecord.mastery },
            },
          },
        }
      })
      maybeWriteBackLingua(lang, [{ wordId, grade: quality }])
    },
    [updateState, maybeWriteBackLingua],
  )

  const recordDeconstructionPractice = useCallback(
    (
      lang: LanguageId,
      wordId: string,
      quality: SrsQuality,
      hadMistake: boolean,
      now = Date.now(),
    ) => {
      const isoNow = new Date(now).toISOString()
      updateState((prev) => {
        const cur = prev.progress[lang] ?? emptyProgress()
        const algo = prev.preferences.srsAlgorithm ?? 'fsrs'
        const updatedRecord = reviewSrsRecord(cur.srs[wordId], quality, now, algo)
        const nextWrongWords = { ...cur.wrongWords }
        if (hadMistake || quality === 'again') {
          nextWrongWords[wordId] = (nextWrongWords[wordId] ?? 0) + 1
        } else if (nextWrongWords[wordId]) {
          if (nextWrongWords[wordId] <= 1) delete nextWrongWords[wordId]
          else nextWrongWords[wordId] -= 1
        }
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [lang]: {
              ...cur,
              wrongWords: nextWrongWords,
              totalAnswered: cur.totalAnswered + 1,
              totalCorrect: cur.totalCorrect + (hadMistake || quality === 'again' ? 0 : 1),
              lastPlayed: isoNow,
              srs: { ...cur.srs, [wordId]: updatedRecord },
              mastery: { ...cur.mastery, [wordId]: updatedRecord.mastery },
            },
          },
          activity: addActivityEntry(prev.activity, lang, 1, new Date(now)),
        }
      })
    },
    [updateState],
  )

  const upsertCustomDeconstructions = useCallback(
    (cards: readonly WordDeconstruction[]) => {
      if (cards.length === 0) return
      updateState((prev) => {
        const next = { ...(prev.customDeconstructions ?? {}) }
        for (const c of cards) {
          next[c.wordId] = { ...c, source: 'custom' }
        }
        return {
          ...prev,
          customDeconstructions: next,
        }
      })
    },
    [updateState],
  )

  const deleteCustomDeconstruction = useCallback(
    (wordId: string) => {
      updateState((prev) => {
        if (!prev.customDeconstructions?.[wordId]) return prev
        const next = { ...prev.customDeconstructions }
        delete next[wordId]
        return {
          ...prev,
          customDeconstructions: next,
        }
      })
    },
    [updateState],
  )

  const setWordMastery = useCallback(
    (lang: LanguageId, wordId: string, level: 0 | 1 | 2 | 3) => {
      const qualityMap: Record<0 | 1 | 2 | 3, SrsQuality | null> = {
        0: null,
        1: 'again',
        2: 'good',
        3: 'easy',
      }
      updateState((prev) => {
        const cur = prev.progress[lang] ?? emptyProgress()
        const nextSrs = { ...cur.srs }
        const q = qualityMap[level]
        if (q === null) {
          delete nextSrs[wordId]
        } else {
          const algo = prev.preferences.srsAlgorithm ?? 'fsrs'
          const rec = reviewSrsRecord(cur.srs[wordId], q, Date.now(), algo)
          nextSrs[wordId] = { ...rec, mastery: level }
        }
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [lang]: {
              ...cur,
              srs: nextSrs,
              mastery: { ...cur.mastery, [wordId]: level },
            },
          },
        }
      })
    },
    [updateState],
  )

  const recordPracticeSession = useCallback(
    (payload: PracticeCompletionPayload) => {
      const now = Date.now()
      const isoNow = new Date(now).toISOString()
      const total = payload.wordIds.length
      const wrongSet = new Set(payload.wrongWordIds)

      updateState((prev) => {
        const cur = prev.progress[payload.lang] ?? emptyProgress()
        const nextWrongWords = { ...cur.wrongWords }
        for (const id of payload.wrongWordIds) {
          nextWrongWords[id] = (nextWrongWords[id] ?? 0) + 1
        }

        const nextSrs = { ...cur.srs }
        const nextMastery = { ...cur.mastery }
        const algo = prev.preferences.srsAlgorithm ?? 'fsrs'
        for (const id of payload.wordIds) {
          const quality: SrsQuality = wrongSet.has(id) ? 'again' : 'good'
          const updated = reviewSrsRecord(nextSrs[id], quality, now, algo)
          nextSrs[id] = updated
          nextMastery[id] = updated.mastery
        }

        let completedLevels = cur.completedLevels
        let results = cur.results
        if (typeof payload.level === 'number' && payload.level >= 1) {
          completedLevels = Array.from(new Set([...cur.completedLevels, payload.level])).sort((a, b) => a - b)
          const levelResult: LevelResult = {
            level: payload.level,
            accuracy: total === 0 ? 0 : payload.correctFirstTry / total,
            errors: payload.errors,
            seconds: payload.seconds,
            wpm: payload.wpm,
            date: isoNow,
            wrongWordIds: [...payload.wrongWordIds],
          }
          results = { ...cur.results, [payload.level]: levelResult }
        }

        return {
          ...prev,
          progress: {
            ...prev.progress,
            [payload.lang]: {
              ...cur,
              completedLevels,
              results,
              wrongWords: nextWrongWords,
              totalAnswered: cur.totalAnswered + total,
              totalCorrect: cur.totalCorrect + payload.correctFirstTry,
              totalSessions: cur.totalSessions + 1,
              lastPlayed: isoNow,
              srs: nextSrs,
              mastery: nextMastery,
            },
          },
          activity: addActivityEntry(prev.activity, payload.lang, total, new Date(now)),
        }
      })
    },
    [updateState],
  )

  const resetLanguageProgress = useCallback(
    (lang: LanguageId) => {
      updateState((prev) => ({
        ...prev,
        progress: {
          ...prev.progress,
          [lang]: emptyProgress(),
        },
      }))
    },
    [updateState],
  )

  const getLinguaInbox = useCallback(
    (lang: LanguageId): LinguaInboxItem[] => state.linguaInbox?.[lang] ?? [],
    [state.linguaInbox],
  )

  const upsertLinguaInbox = useCallback(
    (lang: LanguageId, items: readonly LinguaInboxItem[], replace = false) => {
      if (items.length === 0 && !replace) return
      updateState((prev) => {
        const existing = replace ? [] : (prev.linguaInbox?.[lang] ?? [])
        const byKey = new Map<string, LinguaInboxItem>()
        for (const it of existing) byKey.set(it.linguaId || it.word.toLowerCase(), it)
        for (const it of items) byKey.set(it.linguaId || it.word.toLowerCase(), it)
        const nextList = [...byKey.values()].slice(0, 80)
        return {
          ...prev,
          linguaInbox: {
            ...(prev.linguaInbox ?? {}),
            [lang]: nextList,
          },
        }
      })
    },
    [updateState],
  )

  const clearLinguaInbox = useCallback(
    (lang: LanguageId) => {
      updateState((prev) => {
        const next = { ...(prev.linguaInbox ?? {}) }
        delete next[lang]
        return { ...prev, linguaInbox: next }
      })
    },
    [updateState],
  )

  const exportBackup = useCallback(() => exportBackupJson(state), [state])

  const importBackup = useCallback(
    (rawJson: string, mode: 'replace' | 'merge'): { ok: true } | { ok: false; error: string } => {
      const result = validateAndParseBackup(rawJson)
      if (!result.ok) return result
      updateState((prev) => (mode === 'merge' ? mergeStorageV2(prev, result.data) : result.data))
      return { ok: true }
    },
    [updateState],
  )

  const value = useMemo<AppStoreValue>(
    () => ({
      state,
      preferences: state.preferences,
      activity: state.activity,
      customDeconstructions: state.customDeconstructions ?? {},
      getProgress,
      getDueIds,
      getAllDueCount,
      getLanguageOptions,
      setTheme,
      toggleTheme,
      setDailyGoal,
      setScaffoldMode,
      setAutoSpeak,
      setSpeechRate,
      updatePreferences,
      resetPreferences,
      setLanguageOption,
      toggleFavorite,
      reviewWordSrs,
      recordDeconstructionPractice,
      upsertCustomDeconstructions,
      deleteCustomDeconstruction,
      setWordMastery,
      recordPracticeSession,
      resetLanguageProgress,
      exportBackup,
      importBackup,
      getLinguaInbox,
      upsertLinguaInbox,
      clearLinguaInbox,
    }),
    [
      state,
      getProgress,
      getDueIds,
      getAllDueCount,
      getLanguageOptions,
      setTheme,
      toggleTheme,
      setDailyGoal,
      setScaffoldMode,
      setAutoSpeak,
      setSpeechRate,
      updatePreferences,
      resetPreferences,
      setLanguageOption,
      toggleFavorite,
      reviewWordSrs,
      recordDeconstructionPractice,
      upsertCustomDeconstructions,
      deleteCustomDeconstruction,
      setWordMastery,
      recordPracticeSession,
      resetLanguageProgress,
      exportBackup,
      importBackup,
      getLinguaInbox,
      upsertLinguaInbox,
      clearLinguaInbox,
    ],
  )

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext)
  if (!ctx) {
    throw new Error('useAppStore must be used inside <AppStoreProvider>')
  }
  return ctx
}
