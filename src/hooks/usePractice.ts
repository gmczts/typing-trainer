/**
 * Shared practice engine built on a pure `practiceReducer`.
 *
 * Supports:
 * - Fixed 10-word levels OR arbitrary custom decks (SRS due, wrong words, favorites)
 * - ScaffoldMode (`guided | recall | dictation`)
 * - Per-language `typingOptions` passed into `plugin.evaluate()`
 * - Live EvaluationResult for real-time phoneme alignment & keyboard highlighting
 * - WPM / CPM calculation
 * - Safe timer/timeout cleanup on unmount or restart (zero leaked timeouts)
 * - Automatic SRS + activity persistence via `useAppStore()`
 *
 * HARD LESSON (IME leak): the input element in PracticeScreen should still be
 * keyed by `${level ?? 'deck'}:${session.index}:${sessionId}` so React remounts
 * a fresh `<input>` on every word change, preventing IME composition leaks.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../core/sound'
import {
  WORDS_PER_LEVEL,
  type EvaluationResult,
  type LanguagePlugin,
  type Lexeme,
  type ScaffoldMode,
} from '../core/types'
import { shuffle } from '../core/utils'
import { useAppStore } from '../state/appStore'

export type PracticePhase = 'practicing' | 'summary'

export interface WrongEntry {
  word: Lexeme
  attempts: string[]
}

export interface PracticeState {
  sessionId: number
  order: Lexeme[]
  index: number
  phase: PracticePhase
  errors: number
  correctFirstTry: number
  hintsUsedCount: number
  wrongEntries: WrongEntry[]
  wrongAttemptsForCurrent: string[]
  hintUsed: boolean
  shakeKey: number
  justCorrect: boolean
  softNotice: string | null
  startedAt: number
  elapsedSeconds: number
  charsTyped: number
}

export type PracticeAction =
  | { type: 'RESET'; order: Lexeme[]; now: number }
  | { type: 'CORRECT_MARK'; softNotice?: string | null; charsCount: number }
  | { type: 'ADVANCE'; now: number }
  | { type: 'WRONG'; attempt: string }
  | { type: 'REVEAL_HINT' }
  | { type: 'SKIP'; now: number }
  | { type: 'FINISH_NOW'; now: number }
  | { type: 'TICK'; now: number }

export function createInitialPracticeState(
  order: Lexeme[],
  now = Date.now(),
  sessionId = 0,
): PracticeState {
  return {
    sessionId,
    order,
    index: 0,
    phase: order.length === 0 ? 'summary' : 'practicing',
    errors: 0,
    correctFirstTry: 0,
    hintsUsedCount: 0,
    wrongEntries: [],
    wrongAttemptsForCurrent: [],
    hintUsed: false,
    shakeKey: 0,
    justCorrect: false,
    softNotice: null,
    startedAt: now,
    elapsedSeconds: 0,
    charsTyped: 0,
  }
}

export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  switch (action.type) {
    case 'RESET':
      return createInitialPracticeState(action.order, action.now, state.sessionId + 1)

    case 'TICK': {
      if (state.phase !== 'practicing') return state
      const elapsed = Math.max(0, Math.floor((action.now - state.startedAt) / 1000))
      if (elapsed === state.elapsedSeconds) return state
      return { ...state, elapsedSeconds: elapsed }
    }

    case 'CORRECT_MARK': {
      if (state.phase !== 'practicing' || state.justCorrect) return state
      const wasFirstTry = state.wrongAttemptsForCurrent.length === 0 && !state.hintUsed
      return {
        ...state,
        correctFirstTry: state.correctFirstTry + (wasFirstTry ? 1 : 0),
        justCorrect: true,
        softNotice: action.softNotice ?? null,
        wrongAttemptsForCurrent: [],
        hintUsed: false,
        charsTyped: state.charsTyped + Math.max(1, action.charsCount),
      }
    }

    case 'ADVANCE': {
      if (state.phase !== 'practicing') return state
      const nextIndex = state.index + 1
      if (nextIndex >= state.order.length) {
        return {
          ...state,
          justCorrect: false,
          phase: 'summary',
          elapsedSeconds: Math.max(0, Math.floor((action.now - state.startedAt) / 1000)),
        }
      }
      return {
        ...state,
        index: nextIndex,
        justCorrect: false,
        softNotice: null,
        wrongAttemptsForCurrent: [],
        hintUsed: false,
      }
    }

    case 'WRONG': {
      if (state.phase !== 'practicing' || state.justCorrect) return state
      const word = state.order[state.index]
      if (!word) return state
      const attempts = [...state.wrongAttemptsForCurrent, action.attempt]
      const hasEntry = state.wrongEntries.some((e) => e.word.id === word.id)
      const wrongEntries = hasEntry
        ? state.wrongEntries.map((e) => (e.word.id === word.id ? { ...e, attempts } : e))
        : [...state.wrongEntries, { word, attempts }]

      return {
        ...state,
        errors: state.errors + 1,
        wrongAttemptsForCurrent: attempts,
        wrongEntries,
        shakeKey: state.shakeKey + 1,
        softNotice: null,
      }
    }

    case 'REVEAL_HINT': {
      if (state.phase !== 'practicing' || state.hintUsed) return state
      const word = state.order[state.index]
      if (!word) return state
      const hasEntry = state.wrongEntries.some((e) => e.word.id === word.id)
      const wrongEntries = hasEntry
        ? state.wrongEntries
        : [...state.wrongEntries, { word, attempts: ['（已檢視答案）'] }]
      return {
        ...state,
        hintUsed: true,
        hintsUsedCount: state.hintsUsedCount + 1,
        wrongEntries,
      }
    }

    case 'SKIP': {
      if (state.phase !== 'practicing' || state.justCorrect) return state
      const word = state.order[state.index]
      if (!word) return state
      const hasEntry = state.wrongEntries.some((e) => e.word.id === word.id)
      const wrongEntries = hasEntry
        ? state.wrongEntries.map((e) =>
            e.word.id === word.id ? { ...e, attempts: [...e.attempts, '（略過）'] } : e,
          )
        : [...state.wrongEntries, { word, attempts: ['（略過）'] }]
      const nextIndex = state.index + 1
      if (nextIndex >= state.order.length) {
        return {
          ...state,
          errors: state.errors + 1,
          wrongEntries,
          wrongAttemptsForCurrent: [],
          hintUsed: false,
          justCorrect: false,
          softNotice: null,
          phase: 'summary',
          elapsedSeconds: Math.max(0, Math.floor((action.now - state.startedAt) / 1000)),
        }
      }
      return {
        ...state,
        index: nextIndex,
        errors: state.errors + 1,
        wrongEntries,
        wrongAttemptsForCurrent: [],
        hintUsed: false,
        justCorrect: false,
        softNotice: null,
      }
    }

    case 'FINISH_NOW': {
      if (state.phase !== 'practicing') return state
      const completedCount = state.index + (state.justCorrect ? 1 : 0)
      return {
        ...state,
        order: state.order.slice(0, completedCount),
        justCorrect: false,
        softNotice: null,
        wrongAttemptsForCurrent: [],
        hintUsed: false,
        phase: 'summary',
        elapsedSeconds: Math.max(0, Math.floor((action.now - state.startedAt) / 1000)),
      }
    }
  }
}

export interface PracticeSummary {
  level?: number
  total: number
  correctFirstTry: number
  errors: number
  hintsUsedCount: number
  accuracy: number
  seconds: number
  wpm: number
  cpm: number
  wrongEntries: WrongEntry[]
}

export interface PracticeSession extends PracticeState {
  word: Lexeme | undefined
  random: boolean
  scaffoldMode: ScaffoldMode
  wpm: number
  cpm: number
  accuracy: number
}

export interface UsePracticeOptions {
  plugin: LanguagePlugin
  /** 1-based level number (ignored if `words` is explicitly provided) */
  level?: number
  /** Custom deck of words (SRS due, wrong words, favorites, etc.) */
  words?: Lexeme[]
  random?: boolean
  focusWordId?: string | null
  scaffoldMode?: ScaffoldMode
  typingOptions?: Record<string, string>
  onComplete?: (summary: PracticeSummary) => void
  /** Automatically persist completion to AppStore (default: true) */
  autoRecord?: boolean
}

function buildOrder(
  source: readonly Lexeme[],
  random: boolean,
  focusWordId?: string | null,
): Lexeme[] {
  const base = random ? shuffle(source) : [...source]
  if (!focusWordId) return base
  const focus = base.find((w) => w.id === focusWordId)
  if (!focus) return base
  return [focus, ...base.filter((w) => w.id !== focusWordId)]
}

function computeSpeed(charsTyped: number, elapsedSeconds: number): { cpm: number; wpm: number } {
  if (charsTyped <= 0 || elapsedSeconds <= 0) return { cpm: 0, wpm: 0 }
  const minutes = Math.max(elapsedSeconds, 1) / 60
  const cpm = Math.round(charsTyped / minutes)
  const wpm = Math.round(cpm / 5)
  return { cpm, wpm }
}

export function usePractice({
  plugin,
  level,
  words,
  random = false,
  focusWordId = null,
  scaffoldMode = 'guided',
  typingOptions,
  onComplete,
  autoRecord = true,
}: UsePracticeOptions) {
  const store = useAppStore()

  const sourceWords = useMemo<Lexeme[]>(() => {
    if (words) return words
    if (typeof level === 'number' && level >= 1) {
      return plugin.words.slice((level - 1) * WORDS_PER_LEVEL, level * WORDS_PER_LEVEL)
    }
    return plugin.words.slice(0, WORDS_PER_LEVEL)
  }, [plugin.words, level, words])

  const initialOrder = useMemo(
    () => buildOrder(sourceWords, random, focusWordId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plugin.id, level, words, random, focusWordId],
  )

  const [state, dispatch] = useReducer(practiceReducer, initialOrder, (order) =>
    createInitialPracticeState(order, Date.now(), 0),
  )

  const advanceTimeoutRef = useRef<number | null>(null)
  const recordedSessionRef = useRef<number>(-1)

  const clearAdvanceTimeout = useCallback(() => {
    if (advanceTimeoutRef.current !== null) {
      window.clearTimeout(advanceTimeoutRef.current)
      advanceTimeoutRef.current = null
    }
  }, [])

  // Reset when the deck/level/plugin changes
  const deckKey = `${plugin.id}:${level ?? 'deck'}:${words ? words.map((w) => w.id).join(',') : ''}:${random}:${focusWordId ?? ''}`
  const prevDeckKeyRef = useRef(deckKey)
  useEffect(() => {
    if (prevDeckKeyRef.current !== deckKey) {
      prevDeckKeyRef.current = deckKey
      clearAdvanceTimeout()
      dispatch({ type: 'RESET', order: initialOrder, now: Date.now() })
    }
  }, [deckKey, initialOrder, clearAdvanceTimeout])

  // Clean up any pending advance timeout on unmount
  useEffect(() => clearAdvanceTimeout, [clearAdvanceTimeout])

  // Elapsed-time ticker while practicing
  useEffect(() => {
    if (state.phase !== 'practicing') return
    const id = window.setInterval(() => {
      dispatch({ type: 'TICK', now: Date.now() })
    }, 500)
    return () => window.clearInterval(id)
  }, [state.phase, state.startedAt])

  const { cpm, wpm } = useMemo(
    () => computeSpeed(state.charsTyped, state.elapsedSeconds),
    [state.charsTyped, state.elapsedSeconds],
  )

  const accuracy = useMemo(() => {
    const total = state.order.length
    if (total === 0) return 0
    return state.correctFirstTry / total
  }, [state.order.length, state.correctFirstTry])

  const summary = useMemo<PracticeSummary | null>(() => {
    if (state.phase !== 'summary') return null
    return {
      level: words ? undefined : level,
      total: state.order.length,
      correctFirstTry: state.correctFirstTry,
      errors: state.errors,
      hintsUsedCount: state.hintsUsedCount,
      accuracy,
      seconds: state.elapsedSeconds,
      wpm,
      cpm,
      wrongEntries: state.wrongEntries,
    }
  }, [
    state.phase,
    state.order.length,
    state.correctFirstTry,
    state.errors,
    state.hintsUsedCount,
    state.elapsedSeconds,
    state.wrongEntries,
    accuracy,
    wpm,
    cpm,
    level,
    words,
  ])

  // Record completion exactly once per sessionId
  useEffect(() => {
    if (state.phase !== 'summary' || !summary || state.order.length === 0) return
    if (recordedSessionRef.current === state.sessionId) return
    recordedSessionRef.current = state.sessionId

    if (store.preferences.soundEffects) {
      playCompleteSound()
    }
    if (autoRecord) {
      store.recordPracticeSession({
        lang: plugin.id,
        level: words ? undefined : level,
        wordIds: state.order.map((w) => w.id),
        wrongWordIds: state.wrongEntries.map((e) => e.word.id),
        errors: state.errors,
        correctFirstTry: state.correctFirstTry,
        seconds: state.elapsedSeconds,
        wpm,
      })
    }
    onComplete?.(summary)
  }, [
    state.phase,
    state.sessionId,
    state.order,
    state.wrongEntries,
    state.errors,
    state.correctFirstTry,
    state.elapsedSeconds,
    summary,
    autoRecord,
    store,
    plugin.id,
    level,
    words,
    wpm,
    onComplete,
  ])

  const word = state.order[state.index]

  const evaluateInput = useCallback(
    (value: string): EvaluationResult => {
      if (!word) {
        return { status: 'prefix', matchedLength: 0, targetLength: 0 }
      }
      return plugin.evaluate(value, word, typingOptions)
    },
    [plugin, word, typingOptions],
  )

  const submit = useCallback(
    (value: string): boolean => {
      if (state.phase !== 'practicing' || state.justCorrect || !word) return false
      const evalResult = plugin.evaluate(value, word, typingOptions)
      const isMatch = evalResult.status === 'match' || plugin.matches(value, word, typingOptions)

      if (isMatch) {
        if (store.preferences.soundEffects) {
          playCorrectSound()
        }
        const charsCount =
          plugin.resolveTyping?.(word, typingOptions)?.canonical.length ??
          word.typing.canonical.length
        dispatch({
          type: 'CORRECT_MARK',
          softNotice: evalResult.softNotice ?? null,
          charsCount,
        })
        clearAdvanceTimeout()
        const baseDelay = store.preferences.autoAdvanceMs || 220
        const delayMs = evalResult.softNotice ? Math.max(650, baseDelay) : baseDelay
        advanceTimeoutRef.current = window.setTimeout(() => {
          advanceTimeoutRef.current = null
          dispatch({ type: 'ADVANCE', now: Date.now() })
        }, delayMs)
        return true
      }

      if (store.preferences.soundEffects) {
        playErrorSound()
      }
      dispatch({ type: 'WRONG', attempt: value })
      return false
    },
    [
      state.phase,
      state.justCorrect,
      word,
      plugin,
      typingOptions,
      clearAdvanceTimeout,
      store.preferences.soundEffects,
      store.preferences.autoAdvanceMs,
    ],
  )

  const revealHint = useCallback(() => {
    dispatch({ type: 'REVEAL_HINT' })
  }, [])

  const skip = useCallback(() => {
    clearAdvanceTimeout()
    dispatch({ type: 'SKIP', now: Date.now() })
  }, [clearAdvanceTimeout])

  const finishNow = useCallback(() => {
    clearAdvanceTimeout()
    dispatch({ type: 'FINISH_NOW', now: Date.now() })
  }, [clearAdvanceTimeout])

  const restart = useCallback(() => {
    clearAdvanceTimeout()
    const freshOrder = buildOrder(sourceWords, random, focusWordId)
    dispatch({ type: 'RESET', order: freshOrder, now: Date.now() })
  }, [clearAdvanceTimeout, sourceWords, random, focusWordId])

  const session: PracticeSession = {
    ...state,
    word,
    random,
    scaffoldMode,
    wpm,
    cpm,
    accuracy,
  }

  return {
    session,
    summary,
    evaluateInput,
    submit,
    revealHint,
    skip,
    finishNow,
    restart,
    hintUsed: state.hintUsed,
    sessionId: state.sessionId,
  }
}
