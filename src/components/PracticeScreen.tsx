import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Check,
  ChevronDown,
  Eye,
  Home,
  Image as ImageIcon,
  Keyboard,
  Languages,
  Lightbulb,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  SlidersHorizontal,
  Star,
  Timer,
  Volume2,
  X,
} from 'lucide-react'
import { HangulAutomaton, type HangulAutomatonState } from '../core/hangul'
import { isSpeechSupported, speakText, stopSpeaking } from '../core/speech'
import { maskExampleCloze } from '../core/studyModes'
import {
  levelCountFor,
  type LanguagePlugin,
  type Lexeme,
  type LinguisticNote,
  type ScaffoldMode,
} from '../core/types'
import { usePractice } from '../hooks/usePractice'
import { useVisualViewportHeight } from '../hooks/useVisualViewport'
import { cn } from '../lib/utils'
import { scriptFontClass } from '../lib/scriptFont'
import { useAppStore } from '../state/appStore'
import { InteractiveKeyboard } from './InteractiveKeyboard'
import { PhonemeRibbon } from './PhonemeRibbon'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Progress } from './ui/progress'

/** Visual-viewport height below which compact mode activates (mobile soft keyboard open). */
const COMPACT_VV_HEIGHT = 600

/** Card-area height below which compact mode activates (ResizeObserver fallback). */
const COMPACT_AREA_HEIGHT = 440

const SCAFFOLD_MODES: readonly { id: ScaffoldMode; label: string }[] = [
  { id: 'guided', label: '學習' },
  { id: 'recall', label: '記憶' },
  { id: 'meaning', label: '默寫' },
  { id: 'dictation', label: '聽寫' },
] as const

export interface PracticeScreenProps {
  plugin: LanguagePlugin
  level?: number
  customWords?: Lexeme[]
  deckTitle?: string
  sprintSeconds?: number
  random: boolean
  focusWordId?: string | null
  onRandomChange: (random: boolean) => void
  onExit: () => void
  onGoLevel?: (level: number) => void
}

function formatCompactOptionLabel(label: string): string {
  const beforeDot = label.split(/[・·（(]/)[0]?.trim() ?? label
  if (beforeDot === '粵雙經典') return '粵雙v1'
  if (beforeDot === '粵拼全拼') return '粵拼'
  if (beforeDot === 'SGPB 雙拼') return 'SGPB'
  return beforeDot
}

function neutralPlaceholder(
  kind: LanguagePlugin['keyboardProfile']['kind'],
  pluginId?: LanguagePlugin['id'],
): string {
  switch (kind) {
    case 'qwerty-dual':
      return pluginId === 'cantonese' ? '輸入雙拼碼或漢字…' : '輸入雙拼碼…'
    case 'qwerty-jamo':
      return '輸入韓文…'
    case 'accent-bar':
      return '輸入完整拼寫…'
    default:
      return '輸入答案…'
  }
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return mins > 0 ? `${mins} 分 ${secs} 秒` : `${secs} 秒`
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function LinguisticNoteCard({ note }: { note: LinguisticNote }) {
  const styleMap: Record<
    LinguisticNote['kind'],
    { wrap: string; title: string; icon: typeof Languages }
  > = {
    contrastive: {
      wrap: 'border-indigo/25 bg-indigo-soft',
      title: 'text-indigo',
      icon: Languages,
    },
    'minimal-pair': {
      wrap: 'border-amber/30 bg-amber-soft',
      title: 'text-amber',
      icon: Sparkles,
    },
    tone: {
      wrap: 'border-teal/25 bg-teal-soft',
      title: 'text-teal',
      icon: BookMarked,
    },
    usage: {
      wrap: 'border-border bg-surface-raised',
      title: 'text-foreground',
      icon: BookMarked,
    },
  }

  const theme = styleMap[note.kind]
  const Icon = theme.icon

  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left',
        theme.wrap,
      )}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', theme.title)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className={cn('text-xs font-bold leading-snug', theme.title)}>
          {note.badge}
          {note.title ? ` · ${note.title}` : ''}
        </div>
        <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
          {note.body}
        </p>
      </div>
    </div>
  )
}

export function PracticeScreen({
  plugin,
  level,
  customWords,
  deckTitle,
  sprintSeconds,
  random,
  focusWordId,
  onRandomChange,
  onExit,
  onGoLevel,
}: PracticeScreenProps) {
  const store = useAppStore()
  const {
    preferences,
    setScaffoldMode,
    setLanguageOption,
    getLanguageOptions,
    getProgress,
    toggleFavorite,
  } = store
  const scaffoldMode = preferences.scaffoldMode
  const favoriteSet = useMemo(
    () => new Set(getProgress(plugin.id).favorites),
    [getProgress, plugin.id],
  )

  const typingOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )

  const activeKeyboardProfile = useMemo(
    () => plugin.resolveKeyboardProfile?.(typingOptions) ?? plugin.keyboardProfile,
    [plugin, typingOptions],
  )

  const isBuiltin2Bulsik = typingOptions.inputMode === 'builtin-2bulsik'
  const hasQwertyKeyboard =
    activeKeyboardProfile.kind === 'qwerty-dual' ||
    activeKeyboardProfile.kind === 'qwerty-jamo'
  const hasAccentBar = activeKeyboardProfile.kind === 'accent-bar'

  // Optional one-click wrong-word re-practice deck triggered from summary screen
  const [retryWrongWords, setRetryWrongWords] = useState<Lexeme[] | null>(null)
  const activeCustomWords = retryWrongWords ?? customWords

  // Clear retry deck whenever parent changes level or customWords
  useEffect(() => {
    setRetryWrongWords(null)
  }, [plugin.id, level, customWords])

  const {
    session,
    summary,
    evaluateInput,
    submit,
    revealHint,
    skip,
    finishNow,
    restart,
    hintUsed,
    sessionId,
  } = usePractice({
    plugin,
    level: activeCustomWords ? undefined : level,
    words: activeCustomWords,
    random,
    focusWordId,
    scaffoldMode,
    typingOptions,
  })

  const activeSprintSeconds = retryWrongWords ? undefined : sprintSeconds
  const remainingSeconds =
    activeSprintSeconds !== undefined
      ? Math.max(0, activeSprintSeconds - session.elapsedSeconds)
      : null

  useEffect(() => {
    if (remainingSeconds === 0 && session.phase === 'practicing') {
      finishNow()
    }
  }, [remainingSeconds, session.phase, finishNow])

  const [value, setValue] = useState('')
  const [composing, setComposing] = useState(false)
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0)
  const [noteExpanded, setNoteExpanded] = useState(() => preferences.autoExpandNotes)
  const [noteDialogOpen, setNoteDialogOpen] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [keymapOpen, setKeymapOpen] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const automatonRef = useRef<HangulAutomatonState>(HangulAutomaton.create())
  const cardAreaRef = useRef<HTMLDivElement>(null)
  const [areaHeight, setAreaHeight] = useState(0)
  const [inputFocused, setInputFocused] = useState(false)

  const vvHeight = useVisualViewportHeight()
  const isCoarsePointer = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
    [],
  )
  const speechSupported = useMemo(() => isSpeechSupported(), [])

  const [showKeyboard, setShowKeyboard] = useState(() => !isCoarsePointer)

  // Measure card area height for 3-trigger compact mode
  useEffect(() => {
    const el = cardAreaRef.current
    if (!el) return
    const update = () => setAreaHeight(el.clientHeight)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [session.phase])

  // 3-trigger compact mode (Hard Lesson: real-phone keyboard detection)
  const compact =
    (vvHeight > 0 && vvHeight < COMPACT_VV_HEIGHT) ||
    (areaHeight > 0 && areaHeight < COMPACT_AREA_HEIGHT) ||
    (inputFocused && isCoarsePointer)

  // Auto-collapse on-screen QWERTY keyboard panel when coarse pointer focuses input
  // or when the visual viewport shrinks to compact height (mobile soft keyboard open).
  useEffect(() => {
    if (
      hasQwertyKeyboard &&
      ((inputFocused && isCoarsePointer) || (vvHeight > 0 && vvHeight < COMPACT_VV_HEIGHT))
    ) {
      setShowKeyboard(false)
    }
  }, [inputFocused, isCoarsePointer, hasQwertyKeyboard, vvHeight])

  // Reset input, automaton, progressive hint, and note expansion on word/session change
  useEffect(() => {
    setValue('')
    setComposing(false)
    setHintLevel(0)
    setNoteExpanded(preferences.autoExpandNotes)
    setNoteDialogOpen(false)
    automatonRef.current = HangulAutomaton.create()
    inputRef.current?.focus()
  }, [session.index, sessionId, preferences.autoExpandNotes])

  // Reset automaton when switching inputMode option
  useEffect(() => {
    automatonRef.current = HangulAutomaton.create(value)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBuiltin2Bulsik])

  const word = session.word
  const activeTyping = useMemo(
    () => (word ? (plugin.resolveTyping?.(word, typingOptions) ?? word.typing) : undefined),
    [plugin, word, typingOptions],
  )
  const totalLevels = levelCountFor(plugin.words.length)

  const effectiveSpeechLang = plugin.resolveSpeechLang
    ? plugin.resolveSpeechLang(typingOptions)
    : plugin.speechLang

  // Speak helper & auto-speak in dictation mode or when autoSpeak is enabled
  const handleSpeak = useCallback(() => {
    if (!speechSupported || !word) return
    speakText(word.script.text, effectiveSpeechLang, preferences.speechRate)
  }, [speechSupported, word, effectiveSpeechLang, preferences.speechRate])

  useEffect(() => {
    if (!speechSupported || !word || session.phase !== 'practicing') return
    if (scaffoldMode === 'dictation' || preferences.autoSpeak) {
      speakText(word.script.text, effectiveSpeechLang, preferences.speechRate)
    }
  }, [
    speechSupported,
    word,
    session.phase,
    session.index,
    sessionId,
    scaffoldMode,
    preferences.autoSpeak,
    effectiveSpeechLang,
    preferences.speechRate,
  ])

  useEffect(() => stopSpeaking, [])

  const evaluation = useMemo(
    () => evaluateInput(value),
    [evaluateInput, value],
  )

  const headerTitle = useMemo(() => {
    if (retryWrongWords) return `${plugin.name} · 錯詞重練`
    if (deckTitle) return `${plugin.name} · ${deckTitle}`
    if (typeof level === 'number') return `${plugin.name} · 第 ${level} 課`
    return plugin.name
  }, [retryWrongWords, deckTitle, level, plugin.name])

  const advanceHint = useCallback(() => {
    setHintLevel((prev) => {
      if (prev === 0) return 1
      if (prev === 1) {
        revealHint()
        return 2
      }
      return 2
    })
  }, [revealHint])

  const revealFullAnswer = useCallback(() => {
    setHintLevel(2)
    revealHint()
    inputRef.current?.focus()
  }, [revealHint])

  const handleChange = useCallback(
    (next: string) => {
      setValue(next)
      if (next.trim() !== '' && word) {
        const evalRes = evaluateInput(next)
        if (evalRes.status === 'match' || plugin.matches(next, word, typingOptions)) {
          submit(next)
        }
      }
    },
    [word, evaluateInput, plugin, typingOptions, submit],
  )

  const handleInputChange = (next: string) => {
    if (isBuiltin2Bulsik) {
      // Sync automaton if user pasted text or typed via mobile OS IME
      automatonRef.current = HangulAutomaton.create(next)
    }
    handleChange(next)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      advanceHint()
      return
    }

    if (e.key === 'Enter' && value.trim() !== '' && word) {
      e.preventDefault()
      const ok = submit(value)
      if (!ok) {
        setValue('')
        automatonRef.current = HangulAutomaton.create()
      }
      return
    }

    // Built-in KS X 5002 2-bulsik virtual IME for desktop English keyboards
    if (isBuiltin2Bulsik && !composing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === 'Backspace') {
        e.preventDefault()
        automatonRef.current = HangulAutomaton.backspace(automatonRef.current)
        handleChange(HangulAutomaton.toText(automatonRef.current))
        return
      }
      if (e.key.length === 1 && /^[a-zA-Z ]$/.test(e.key)) {
        e.preventDefault()
        automatonRef.current = HangulAutomaton.feedKey(automatonRef.current, e.key, e.shiftKey)
        handleChange(HangulAutomaton.toText(automatonRef.current))
      }
    }
  }

  const handleKeyboardClick = useCallback(
    (key: string) => {
      if (isBuiltin2Bulsik) {
        const isUpper = key.length === 1 && key >= 'A' && key <= 'Z'
        automatonRef.current = HangulAutomaton.feedKey(automatonRef.current, key, isUpper)
        handleChange(HangulAutomaton.toText(automatonRef.current))
        inputRef.current?.focus()
        return
      }

      const input = inputRef.current
      if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
        const start = input.selectionStart
        const end = input.selectionEnd
        const next = value.slice(0, start) + key + value.slice(end)
        handleChange(next)
        window.requestAnimationFrame(() => {
          input.focus()
          const caret = start + key.length
          input.setSelectionRange(caret, caret)
        })
      } else {
        handleChange(value + key)
        inputRef.current?.focus()
      }
    },
    [isBuiltin2Bulsik, value, handleChange],
  )

  // Keyboard shortcuts during practice & summary (Alt+key works while typing; Summary supports Enter/R/W/Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (keymapOpen || optionsOpen || noteDialogOpen) return

      if (session.phase === 'summary') {
        const target = e.target as HTMLElement | null
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          onExit()
          return
        }
        if (e.key === 'Enter' && !activeCustomWords && typeof level === 'number' && level < totalLevels && onGoLevel) {
          e.preventDefault()
          onGoLevel(level + 1)
          return
        }
        if ((e.key === 'r' || e.key === 'R') && !e.metaKey && !e.ctrlKey && !e.altKey) {
          e.preventDefault()
          restart()
          return
        }
        if ((e.key === 'w' || e.key === 'W') && !e.metaKey && !e.ctrlKey && !e.altKey && session.wrongEntries.length > 0) {
          e.preventDefault()
          setRetryWrongWords(session.wrongEntries.map((entry) => entry.word))
          return
        }
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        if (value.length > 0) {
          setValue('')
          automatonRef.current = HangulAutomaton.create()
          inputRef.current?.focus()
        } else {
          onExit()
        }
        return
      }

      if (!e.altKey || e.metaKey || e.ctrlKey) return
      const code = e.code

      if (code === 'KeyR' && e.shiftKey) {
        e.preventDefault()
        restart()
      } else if (code === 'KeyR') {
        e.preventDefault()
        handleSpeak()
      } else if (code === 'KeyE') {
        e.preventDefault()
        revealFullAnswer()
      } else if (code === 'KeyK') {
        e.preventDefault()
        if (hasQwertyKeyboard) setShowKeyboard((v) => !v)
        else if (activeKeyboardProfile.referenceImageUrl) setKeymapOpen((v) => !v)
      } else if (code === 'KeyN') {
        e.preventDefault()
        setNoteExpanded((v) => !v)
      } else if (code === 'KeyM') {
        e.preventDefault()
        const order: ScaffoldMode[] = ['guided', 'recall', 'meaning', 'dictation']
        const next = order[(order.indexOf(scaffoldMode) + 1) % order.length]
        setScaffoldMode(next)
      } else if (code === 'KeyS' && word) {
        e.preventDefault()
        toggleFavorite(plugin.id, word.id)
      } else if (code === 'ArrowRight') {
        e.preventDefault()
        skip()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    keymapOpen,
    optionsOpen,
    noteDialogOpen,
    session.phase,
    session.wrongEntries,
    activeCustomWords,
    level,
    totalLevels,
    onGoLevel,
    onExit,
    restart,
    value,
    handleSpeak,
    revealFullAnswer,
    skip,
    hasQwertyKeyboard,
    activeKeyboardProfile.referenceImageUrl,
    scaffoldMode,
    setScaffoldMode,
    word,
    toggleFavorite,
    plugin.id,
  ])

  // Summary screen (also handles empty custom deck safely)
  if (session.phase === 'summary') {
    const total = summary?.total ?? session.order.length
    const accuracyPct = Math.round((summary?.accuracy ?? session.accuracy) * 100)
    const elapsed = summary?.seconds ?? session.elapsedSeconds
    const wpm = summary?.wpm ?? session.wpm
    const cpm = summary?.cpm ?? session.cpm
    const wrongEntries = summary?.wrongEntries ?? session.wrongEntries
    const canGoNext =
      !retryWrongWords &&
      !customWords &&
      typeof level === 'number' &&
      level < totalLevels &&
      Boolean(onGoLevel)

    return (
      <div className="mx-auto flex h-[calc(var(--vv)-3rem)] w-full max-w-xl flex-col overflow-y-auto px-4 py-5">
        <div className="lexicon-card animate-pop rounded-2xl p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
            <Check className="h-6 w-6" />
          </div>
          <h2 className="font-display text-2xl font-bold">
            {total === 0
              ? activeSprintSeconds !== undefined
                ? `${headerTitle} 結束`
                : '目前沒有可練習的詞彙'
              : `${headerTitle} 完成`}
          </h2>
          {total > 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">
              共 {total} 個詞 · 耗時 {formatDuration(elapsed)}
            </p>
          ) : (
            activeSprintSeconds !== undefined && (
              <p className="mt-1 text-sm text-muted-foreground">
                本次衝刺時間結束，完成 0 個詞，再試一次吧！
              </p>
            )
          )}

          {total > 0 && (
            <div className="mt-5 grid grid-cols-2 gap-2.5 text-center sm:grid-cols-4">
              <div className="rounded-xl bg-surface-raised p-3">
                <div className="font-mono text-2xl font-bold text-foreground">{accuracyPct}%</div>
                <div className="mt-0.5 text-xs text-muted-foreground">首次正確率</div>
              </div>
              <div className="rounded-xl bg-surface-raised p-3">
                <div className="font-mono text-2xl font-bold text-foreground">
                  {session.correctFirstTry}/{total}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">一次答對</div>
              </div>
              <div className="rounded-xl bg-surface-raised p-3">
                <div className="font-mono text-2xl font-bold text-foreground">
                  {cpm > 0 ? cpm : '—'}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  字元/分{wpm > 0 ? `（${wpm} WPM）` : ''}
                </div>
              </div>
              <div className="rounded-xl bg-surface-raised p-3">
                <div className="font-mono text-2xl font-bold text-foreground">{session.errors}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">錯誤次數</div>
              </div>
            </div>
          )}

          {wrongEntries.length > 0 && (
            <div className="mt-5 text-left">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  需要加強的詞彙（{wrongEntries.length}）
                </h3>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setRetryWrongWords(wrongEntries.map((e) => e.word))}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> 立即重練錯詞
                </Button>
              </div>
              <ul className="space-y-1.5">
                {wrongEntries.map((entry) => (
                  <li
                    key={entry.word.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-raised/70 px-3.5 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <span
                        lang={entry.word.script.lang}
                        className={cn('font-semibold text-foreground', scriptFontClass(entry.word.script.lang))}
                      >
                        {entry.word.script.text}
                      </span>
                      {entry.word.glosses.primary && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {entry.word.glosses.primary}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-brand">
                      {plugin.resolveTyping?.(entry.word, typingOptions)?.displayAnswer ??
                        entry.word.typing.displayAnswer}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2">
            {wrongEntries.length > 0 && (
              <Button onClick={() => setRetryWrongWords(wrongEntries.map((e) => e.word))}>
                <RotateCcw className="h-4 w-4" /> 立即重練錯詞（{wrongEntries.length} 詞）
              </Button>
            )}
            {canGoNext && typeof level === 'number' && onGoLevel && (
              <Button
                variant={wrongEntries.length > 0 ? 'outline' : 'default'}
                onClick={() => {
                  setRetryWrongWords(null)
                  onGoLevel(level + 1)
                }}
              >
                前往第 {level + 1} 課 <ArrowRight className="h-4 w-4" />
              </Button>
            )}
            <Button variant="outline" onClick={restart}>
              <RotateCcw className="h-4 w-4" /> 再練一次
            </Button>
            <Button variant="ghost" onClick={onExit}>
              <Home className="h-4 w-4" /> 返回{plugin.name}主頁
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!word) return null

  const isRevealed = session.justCorrect || hintUsed || hintLevel >= 2
  const hideHeadword = (scaffoldMode === 'dictation' || scaffoldMode === 'meaning') && !isRevealed
  const hidePhonetics =
    (scaffoldMode === 'recall' || scaffoldMode === 'meaning' || scaffoldMode === 'dictation') &&
    !isRevealed
  const maskedMeaningCloze =
    scaffoldMode === 'meaning' && !isRevealed ? maskExampleCloze(word) : null
  const progressPct =
    session.order.length > 0
      ? ((session.index + (session.justCorrect ? 1 : 0)) / session.order.length) * 100
      : 0

  const activeSoftNotice =
    session.softNotice ?? (evaluation.status === 'match' ? evaluation.softNotice ?? null : null)

  const expectedKeysForKeyboard =
    scaffoldMode === 'guided' || hintLevel >= 1 ? evaluation.expectedKeys : undefined

  const headwordFont = scriptFontClass(word.script.lang)

  const primaryOption = plugin.options?.[0]
  const primaryOptionLabel = primaryOption
    ? formatCompactOptionLabel(
        primaryOption.choices.find(
          (c) => c.value === (typingOptions[primaryOption.id] ?? primaryOption.defaultValue),
        )?.label ?? primaryOption.label,
      )
    : null

  const compactHeaderTitle = retryWrongWords
    ? '錯詞重練'
    : deckTitle
      ? deckTitle
      : typeof level === 'number'
        ? `第 ${level} 課`
        : plugin.name

  return (
    <div
      className={cn(
        'mx-auto flex h-[var(--vv)] w-full max-w-3xl flex-col overflow-hidden md:h-[calc(var(--vv)-3rem)]',
        compact ? 'px-2.5 pb-1.5 pt-1' : 'px-3 pb-2.5 pt-2 sm:px-5 sm:pb-3 sm:pt-3',
      )}
    >
      {/* Top Practice Header — collapses to a single 36px row in mobile compact mode */}
      <header
        className={cn(
          'flex shrink-0 items-center justify-between gap-1.5 border-b border-border',
          compact ? 'flex-nowrap pb-1' : 'flex-wrap gap-2 pb-2',
        )}
      >
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Button
            variant="ghost"
            size="icon"
            className={compact ? 'h-8 w-8 shrink-0' : undefined}
            onClick={onExit}
            aria-label="返回"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          {compact ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="truncate text-xs font-bold text-foreground">{compactHeaderTitle}</span>
              {remainingSeconds !== null ? (
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums',
                    remainingSeconds <= 10
                      ? 'bg-danger-soft text-danger animate-pulse'
                      : 'bg-brand-soft text-brand',
                  )}
                >
                  {formatCountdown(remainingSeconds)}
                </span>
              ) : (
                <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground">
                  {session.index + 1}/{session.order.length}
                </span>
              )}
            </div>
          ) : (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-foreground sm:text-base">
                {headerTitle}
              </div>
              <div className="mt-1 flex items-center gap-2">
                {remainingSeconds !== null ? (
                  <>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums transition-colors',
                        remainingSeconds <= 10
                          ? 'border-danger/45 bg-danger-soft text-danger animate-pulse'
                          : 'border-brand/35 bg-brand-soft text-brand',
                      )}
                      aria-label={`剩餘 ${remainingSeconds} 秒`}
                    >
                      <Timer className="h-3.5 w-3.5 shrink-0" />
                      {formatCountdown(remainingSeconds)}
                    </span>
                    <span className="font-mono text-xs font-medium text-muted-foreground">
                      已完成 {session.index + (session.justCorrect ? 1 : 0)} 詞
                    </span>
                  </>
                ) : (
                  <>
                    <Progress value={progressPct} className="h-1.5 w-28 sm:w-36" />
                    <span className="font-mono text-xs font-medium text-muted-foreground">
                      {session.index + 1}/{session.order.length}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Mode & Language Options Controls */}
        <div className={cn('flex items-center gap-1', compact ? 'shrink-0' : 'flex-wrap gap-1.5')}>
          {/* Compact Mobile Per-Language Options Picker Trigger (Dialog lives at root so compact toggle never unmounts it) */}
          {compact && plugin.options && plugin.options.length > 0 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                inputRef.current?.blur()
                setOptionsOpen(true)
              }}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-brand/35 bg-brand-soft px-2 py-1 text-xs font-semibold text-brand"
              aria-label="切換語言與輸入方案"
              title="點擊切換輸入方案與聲調模式"
            >
              <SlidersHorizontal className="h-3 w-3 shrink-0" />
              <span>{primaryOptionLabel ?? '方案'}</span>
            </button>
          )}

          {/* Scaffolding Mode Switcher — compact single cycling button vs full 3-pill switcher */}
          {compact ? (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const order: ScaffoldMode[] = ['guided', 'recall', 'meaning', 'dictation']
                setScaffoldMode(order[(order.indexOf(scaffoldMode) + 1) % order.length])
              }}
              className="shrink-0 whitespace-nowrap rounded-md border border-border bg-surface-raised px-2 py-1 text-xs font-semibold text-foreground"
              aria-label="切換練習模式"
              title="點擊切換 學習 / 記憶 / 默寫 / 聽寫"
            >
              {SCAFFOLD_MODES.find((m) => m.id === scaffoldMode)?.label ?? '學習'}
            </button>
          ) : (
            <div
              className="inline-flex rounded-xl border border-border bg-surface-raised p-0.5"
              role="group"
              aria-label="練習模式"
            >
              {SCAFFOLD_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
                  onClick={() => setScaffoldMode(m.id)}
                  className={cn(
                    'rounded-lg px-2 py-1 text-xs font-medium transition-colors sm:px-2.5',
                    scaffoldMode === m.id
                      ? 'bg-surface font-semibold text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {/* Declarative Per-Language Options */}
          {!compact &&
            plugin.options?.map((opt) => {
              const currentVal = typingOptions[opt.id] ?? opt.defaultValue
              return (
                <div
                  key={opt.id}
                  className="inline-flex flex-wrap rounded-xl border border-border bg-surface-raised p-0.5"
                  role="group"
                  aria-label={opt.label}
                >
                  {opt.choices.map((choice) => (
                    <button
                      key={choice.value}
                      type="button"
                      title={choice.description}
                      onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
                      onClick={() => setLanguageOption(plugin.id, opt.id, choice.value)}
                      className={cn(
                        'rounded-lg px-2 py-1 text-xs font-medium transition-colors',
                        currentVal === choice.value
                          ? 'bg-surface font-semibold text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              )
            })}

          {/* Shuffle toggle (desktop / non-compact) */}
          {!compact && (
            <Button
              variant={random ? 'secondary' : 'ghost'}
              size="icon"
              onClick={() => onRandomChange(!random)}
              aria-label="隨機順序"
              title={random ? '隨機順序：開' : '隨機順序：關'}
            >
              <Shuffle className="h-4 w-4" />
            </Button>
          )}

          {/* Reference Keymap Lightbox Trigger (data-driven) */}
          {activeKeyboardProfile.referenceImageUrl && (
            <Dialog.Root open={keymapOpen} onOpenChange={setKeymapOpen}>
              <Dialog.Trigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn('gap-1 text-xs', compact ? 'h-7 px-2' : 'h-8 px-2.5')}
                  aria-label="檢視鍵位原圖"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">鍵位原圖</span>
                </Button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/80 backdrop-blur-[2px]" />
                <Dialog.Content className="fixed inset-4 z-50 m-auto flex max-h-[92dvh] max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <Dialog.Title className="text-sm font-bold text-foreground">
                      {activeKeyboardProfile.referenceImageAlt ?? `${plugin.name} 參考鍵位圖`}
                    </Dialog.Title>
                    <Dialog.Close asChild>
                      <Button variant="ghost" size="icon" aria-label="關閉鍵位圖">
                        <X className="h-4 w-4" />
                      </Button>
                    </Dialog.Close>
                  </div>
                  <div className="thin-scroll flex-1 overflow-auto p-3">
                    <img
                      src={activeKeyboardProfile.referenceImageUrl}
                      alt={activeKeyboardProfile.referenceImageAlt ?? `${plugin.name} 參考鍵位圖`}
                      className="mx-auto h-auto w-full max-w-[1080px] rounded-lg"
                    />
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          )}

          {/* Favorite Star Button (Alt+S) */}
          {!compact && (
            <Button
              variant="ghost"
              size="icon"
              onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
              onClick={() => toggleFavorite(plugin.id, word.id)}
              aria-label={favoriteSet.has(word.id) ? '取消收藏 (Alt+S)' : '加入收藏 (Alt+S)'}
              title="收藏此詞 (Alt+S)"
            >
              <Star
                className={cn(
                  'h-4 w-4',
                  favoriteSet.has(word.id) ? 'fill-amber text-amber' : 'text-muted-foreground',
                )}
              />
            </Button>
          )}

          {/* Web Speech TTS Button */}
          {speechSupported && (
            <Button
              variant="ghost"
              size="icon"
              className={compact ? 'h-7 w-7 shrink-0' : undefined}
              onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
              onClick={handleSpeak}
              aria-label={`朗讀${plugin.name}`}
              title={`朗讀${plugin.name}`}
            >
              <Volume2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </header>

      {/* Scrollable Specimen Card Area */}
      <div
        ref={cardAreaRef}
        className={cn(
          'thin-scroll flex flex-1 flex-col overflow-y-auto',
          compact ? 'mt-1' : 'mt-2',
        )}
      >
        <div
          key={session.shakeKey}
          className={cn(
            session.shakeKey > 0 && 'animate-shake',
            'flex min-h-full flex-col justify-center py-0.5',
          )}
        >
          <section
            className={cn(
              'lexicon-card animate-pop rounded-2xl text-center transition-colors',
              compact ? 'px-3 py-1.5' : 'px-5 py-4 sm:px-7 sm:py-5',
              session.justCorrect && 'border-success/60 ring-1 ring-success/30',
            )}
          >
            {/* Card top meta row (desktop / non-compact) */}
            {!compact && (
              <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-1.5">
                  {word.glosses.pos && (
                    <span className="rounded-md bg-indigo-soft px-2 py-0.5 font-semibold text-indigo">
                      {word.glosses.pos.label}
                    </span>
                  )}
                  {word.script.senseTag && (
                    <span className="rounded-md bg-surface-raised px-2 py-0.5 font-semibold text-foreground/80">
                      {word.script.senseTag}
                    </span>
                  )}
                </div>
                <span className="font-mono">
                  {session.cpm > 0 ? `速度 ${session.cpm} 字元/分 · ` : ''}
                  首次正確 {session.correctFirstTry}/{session.index + (session.justCorrect ? 1 : 0)}
                </span>
              </div>
            )}

            {/* Primary Phonetics (e.g. Jyutping / Romanization / Pinyin) */}
            {word.phonetics.primary && !hidePhonetics && (
              <div
                className={cn(
                  'font-bold tracking-wide text-brand',
                  compact ? 'text-lg leading-tight' : 'text-2xl leading-snug sm:text-3xl',
                )}
              >
                {word.phonetics.primary}
              </div>
            )}

            {/* Headword (concealed in dictation / meaning mode until answered or revealed) */}
            <div className={cn('flex items-center justify-center gap-2', compact ? 'my-0.5' : 'my-2')}>
              {hideHeadword ? (
                scaffoldMode === 'meaning' ? (
                  <div className="inline-flex items-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-raised px-4 py-2 text-xs font-semibold text-muted-foreground sm:text-sm">
                    <Sparkles className="h-4 w-4 text-brand" />
                    <span>看義默寫：依釋義主動拼打</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="inline-flex items-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface-raised px-5 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
                  >
                    <Volume2 className="h-5 w-5 text-brand" />
                    <span>聽寫模式：點擊重播語音</span>
                  </button>
                )
              ) : (
                <>
                  <div
                    lang={word.script.lang}
                    className={cn(
                      headwordFont,
                      'font-bold leading-tight tracking-wide text-foreground',
                      compact
                        ? preferences.headwordScale === 'xlarge'
                          ? 'text-4xl sm:text-5xl'
                          : 'text-3xl sm:text-4xl'
                        : preferences.headwordScale === 'xlarge'
                          ? 'text-6xl sm:text-7xl'
                          : preferences.headwordScale === 'large'
                            ? 'text-5xl sm:text-7xl'
                            : 'text-5xl sm:text-6xl',
                    )}
                  >
                    {word.script.text}
                  </div>
                  {compact && word.script.senseTag && (
                    <span className="rounded-md bg-indigo-soft px-1.5 py-0.5 text-xs font-semibold text-indigo">
                      {word.script.senseTag}
                    </span>
                  )}
                </>
              )}
            </div>

            {/* Secondary Phonetics & Glosses */}
            <div
              className={cn(
                'flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5',
                compact ? 'text-sm' : 'text-base sm:text-lg',
              )}
            >
              {preferences.showSecondaryPhonetics && word.phonetics.secondary && !hidePhonetics && (
                <span className="font-medium text-teal">
                  {word.phonetics.secondaryKind ? `${word.phonetics.secondaryKind} ` : ''}
                  {word.phonetics.secondary}
                </span>
              )}
              {preferences.showSecondaryPhonetics &&
                word.phonetics.secondary &&
                !hidePhonetics &&
                word.glosses.primary && (
                  <span className="text-muted-foreground/60" aria-hidden="true">
                    ·
                  </span>
                )}
              {word.glosses.primary && (
                <span className="font-semibold text-foreground">{word.glosses.primary}</span>
              )}
            </div>

            {word.glosses.secondary && (
              <div
                className={cn(
                  'mt-0.5 text-muted-foreground',
                  compact ? 'text-xs' : 'text-sm',
                )}
              >
                {word.glosses.secondary}
              </div>
            )}

            {/* Masked example cue in meaning mode (contextual hint without leaking target) */}
            {preferences.showExamples && maskedMeaningCloze && !compact && (
              <div className="mt-2.5 rounded-xl border border-border bg-surface-raised/60 px-3.5 py-2 text-sm text-muted-foreground">
                <span lang={word.script.lang} className={cn('font-medium text-foreground/85', headwordFont)}>
                  {maskedMeaningCloze.before}
                  <span className="mx-1 inline-block rounded bg-brand-soft px-2 py-0.5 font-mono text-xs font-bold text-brand">
                    ____
                  </span>
                  {maskedMeaningCloze.after}
                </span>
                {word.example?.translation && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    — {word.example.translation}
                  </span>
                )}
              </div>
            )}

            {/* Contextual Example Sentence (hidden in compact mode or when disabled in settings) */}
            {preferences.showExamples && word.example && !compact && !hideHeadword && (
              <div className="mt-2.5 text-sm text-muted-foreground">
                <span lang={word.script.lang} className={cn('font-medium text-foreground/85', headwordFont)}>
                  {word.example.text}
                </span>
                {word.example.reading && !hidePhonetics && (
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    · {word.example.reading}
                  </span>
                )}
                {word.example.translation && (
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    — {word.example.translation}
                  </span>
                )}
              </div>
            )}

            {/* Linguistic Note Panel — opens a root-level overlay dialog in compact mode so card is never clipped or unmounted */}
            {word.linguisticNote && !hideHeadword && (
              <div className={cn(compact ? 'mt-1' : 'mt-3.5')}>
                {compact ? (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      inputRef.current?.blur()
                      setNoteDialogOpen(true)
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-surface-raised px-2.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    <BookMarked className="h-3 w-3" />
                    <span>{word.linguisticNote.badge}</span>
                    <ChevronDown className="h-3 w-3" />
                  </button>
                ) : (
                  <LinguisticNoteCard
                    note={
                      hidePhonetics && !noteExpanded
                        ? { ...word.linguisticNote, title: undefined }
                        : word.linguisticNote
                    }
                  />
                )}
              </div>
            )}
          </section>
        </div>

        {/* Wrong attempt feedback */}
        {session.wrongAttemptsForCurrent.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-1.5 text-xs text-danger sm:text-sm">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>輸入有誤：{session.wrongAttemptsForCurrent.join(' · ')}</span>
            {isRevealed && (
              <span className="font-mono font-semibold text-foreground">
                正確答案：{activeTyping?.displayAnswer ?? word.typing.displayAnswer}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Pinned Bottom Typing Dock */}
      <div className={cn('shrink-0', compact ? 'mt-1 space-y-1' : 'mt-2 space-y-2')}>
        {/* Soft Notice Toast (e.g. Spanish relaxed accent reminder) */}
        {activeSoftNotice && (
          <div
            role="status"
            className="animate-pop mx-auto flex max-w-lg items-center justify-center gap-1.5 rounded-lg border border-amber/30 bg-amber-soft px-3 py-1 text-xs font-semibold text-amber"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>{activeSoftNotice}</span>
          </div>
        )}

        {/* Real-time Phoneme/Morpheme Alignment Ribbon */}
        <div className="flex justify-center">
          <PhonemeRibbon
            word={word}
            typing={activeTyping}
            evaluation={evaluation}
            scaffoldMode={scaffoldMode}
            hintLevel={hintLevel}
            compact={compact}
          />
        </div>

        {/* Wu TTS notice in dictation mode: OS Web Speech lacks native Shanghainese voice */}
        {plugin.id === 'wu' && scaffoldMode === 'dictation' && (
          <div className="mx-auto flex max-w-md items-center justify-center gap-1.5 rounded-lg border border-amber/25 bg-amber-soft px-3 py-1.5 text-xs font-medium text-amber">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>系統語音暫無原生吳語聲庫，朗讀將以普通話輔助提示；建議優先使用學習或記憶模式練習吳語拼音。</span>
          </div>
        )}

        {/* Spanish / German Accent Bar: in mobile compact mode, show whenever strict orthography mode is active */}
        {hasAccentBar &&
          (!compact ||
            typingOptions.accentMode === 'strict' ||
            typingOptions.umlautMode === 'strict') && (
          <InteractiveKeyboard
            profile={activeKeyboardProfile}
            expectedKeys={expectedKeysForKeyboard}
            onKeyClick={handleKeyboardClick}
            compact={compact}
          />
        )}

        {/* Typing Input (keyed per word to guarantee zero IME composition leak) */}
        <form
          autoComplete="off"
          onSubmit={(e) => e.preventDefault()}
          className="mx-auto w-full max-w-xl"
        >
          <Input
            key={`${plugin.id}:${level ?? 'deck'}:${sessionId}:${session.index}`}
            ref={inputRef}
            id="typing-answer"
            name="typing-answer"
            type="text"
            autoComplete="off"
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(e) => {
              setComposing(false)
              handleInputChange(e.currentTarget.value)
            }}
            placeholder={neutralPlaceholder(activeKeyboardProfile.kind, plugin.id)}
            enterKeyHint="done"
            autoFocus
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            autoCapitalize={plugin.inputProps.autoCapitalize}
            autoCorrect={plugin.inputProps.autoCorrect}
            spellCheck={plugin.inputProps.spellCheck}
            inputMode={plugin.inputProps.inputMode}
            lang={plugin.inputProps.lang}
            aria-label="輸入答案"
            className={cn(
              'practice-input rounded-xl border-border-strong bg-surface text-center font-mono font-semibold tracking-wider shadow-xs',
              compact ? 'h-11 text-lg' : 'h-14 text-xl sm:h-16 sm:text-2xl md:text-2xl',
              session.justCorrect && 'border-success ring-2 ring-success/35',
              evaluation.status === 'mismatch' &&
                !session.justCorrect &&
                'border-danger/70 ring-1 ring-danger/30',
            )}
          />
        </form>

        {/* Input Footer: Progressive Hint & Reveal Controls */}
        <div
          className={cn(
            'mx-auto flex w-full max-w-xl items-center gap-2 text-xs text-muted-foreground',
            compact && !isRevealed ? 'justify-center' : 'justify-between',
          )}
        >
          {(!compact || isRevealed) && (
            <div className="min-w-0 truncate">
              {isRevealed ? (
                <span>
                  正確答案：
                  <strong className="font-mono text-sm font-bold text-brand">
                    {activeTyping?.displayAnswer ?? word.typing.displayAnswer}
                  </strong>
                </span>
              ) : isBuiltin2Bulsik ? (
                <span>內建兩套式直打已啟用 · 直接使用英文鍵盤輸入</span>
              ) : (
                <span>輸入正確即自動過關 · 按 Tab 漸進提示</span>
              )}
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1">
            {!isRevealed && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs"
                onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
                onClick={advanceHint}
              >
                <Lightbulb className="h-3.5 w-3.5" />
                {hintLevel === 0 ? '首鍵提示' : '再提示'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
              onClick={revealFullAnswer}
              disabled={isRevealed}
            >
              <Eye className="h-3.5 w-3.5" /> 揭曉答案
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
              onClick={skip}
              disabled={session.justCorrect}
              title="略過當前詞條 (Alt+→)"
            >
              <SkipForward className="h-3.5 w-3.5" /> 略過
            </Button>
          </div>
        </div>

        {/* Collapsible Interactive QWERTY Keyboard Panel — hidden in mobile compact mode so OS keyboard never squashes the word card */}
        {hasQwertyKeyboard && !compact && (
          <div className="mx-auto w-full max-w-2xl">
            <button
              type="button"
              onMouseDown={isCoarsePointer ? undefined : (e) => e.preventDefault()}
              onClick={() => setShowKeyboard((v) => !v)}
              aria-expanded={showKeyboard}
              className="flex w-full items-center justify-between rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="inline-flex items-center gap-1.5">
                <Keyboard className="h-3.5 w-3.5" />
                <span>互動鍵盤提示</span>
              </span>
              <ChevronDown
                className={cn('h-3.5 w-3.5 transition-transform', showKeyboard && 'rotate-180')}
              />
            </button>
            {showKeyboard && (
              <div className="mt-1.5">
                <InteractiveKeyboard
                  profile={activeKeyboardProfile}
                  expectedKeys={expectedKeysForKeyboard}
                  onKeyClick={handleKeyboardClick}
                  compact={compact}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Root-level Per-Language Options Dialog (stays mounted even when OS keyboard opens/closes & compact flips) */}
      {plugin.options && plugin.options.length > 0 && (
        <Dialog.Root
          open={optionsOpen}
          onOpenChange={(next) => {
            setOptionsOpen(next)
            if (!next) {
              window.requestAnimationFrame(() => inputRef.current?.focus())
            }
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/50 backdrop-blur-[1px]" />
            <Dialog.Content className="fixed inset-x-3 top-3 z-50 mx-auto flex max-h-[calc(var(--vv)-1.5rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
                <Dialog.Title className="text-sm font-bold text-foreground">
                  {plugin.name} · 方案與模式設定
                </Dialog.Title>
                <Dialog.Close asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="關閉方案設定">
                    <X className="h-4 w-4" />
                  </Button>
                </Dialog.Close>
              </div>
              <div className="thin-scroll flex-1 space-y-3.5 overflow-y-auto px-4 py-3.5">
                {plugin.options.map((opt) => {
                  const currentVal = typingOptions[opt.id] ?? opt.defaultValue
                  const activeChoice = opt.choices.find((c) => c.value === currentVal)
                  return (
                    <div key={opt.id} className="space-y-1.5">
                      <div className="text-xs font-semibold text-muted-foreground">{opt.label}</div>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={opt.label}>
                        {opt.choices.map((choice) => {
                          const active = currentVal === choice.value
                          return (
                            <button
                              key={choice.value}
                              type="button"
                              aria-pressed={active}
                              onClick={() => {
                                setLanguageOption(plugin.id, opt.id, choice.value)
                                setValue('')
                              }}
                              className={cn(
                                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                                active
                                  ? 'border-brand bg-brand text-white shadow-xs'
                                  : 'border-border bg-surface-raised text-foreground hover:border-border-strong',
                              )}
                            >
                              {choice.label}
                            </button>
                          )
                        })}
                      </div>
                      {activeChoice?.description && (
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {activeChoice.description}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="shrink-0 border-t border-border bg-surface-raised/50 px-4 py-2.5">
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setOptionsOpen(false)
                    window.requestAnimationFrame(() => inputRef.current?.focus())
                  }}
                >
                  完成並返回練習
                </Button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {/* Root-level Linguistic Note Dialog (stays mounted across compact/keyboard state transitions) */}
      {word.linguisticNote && (
        <Dialog.Root
          open={noteDialogOpen}
          onOpenChange={(next) => {
            setNoteDialogOpen(next)
            if (!next) {
              window.requestAnimationFrame(() => inputRef.current?.focus())
            }
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/45 backdrop-blur-[1px]" />
            <Dialog.Content className="fixed inset-x-3 top-3 z-50 mx-auto flex max-h-[calc(var(--vv)-1.5rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
                <Dialog.Title className="text-sm font-bold text-foreground">
                  {word.linguisticNote.badge}
                </Dialog.Title>
                <Dialog.Close asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="關閉筆記">
                    <X className="h-4 w-4" />
                  </Button>
                </Dialog.Close>
              </div>
              <div className="thin-scroll flex-1 overflow-y-auto p-4">
                <LinguisticNoteCard
                  note={
                    hidePhonetics
                      ? { ...word.linguisticNote, title: undefined }
                      : word.linguisticNote
                  }
                />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </div>
  )
}
