/**
 * PoetryStudio — Bespoke Classical Chinese Poetry Learning Workspace.
 *
 * Implements 5 progressive cognitive learning modes tailored for classical poetry:
 * 1. 賞讀臨摹 (copy)       — Full-poem archival sheet reading + line-by-line typing
 * 2. 階梯消隱 (fade)       — 3-stage active recall (Lv.1 留首字 / Lv.2 詩眼遮罩 / Lv.3 全篇盲默)
 * 3. 上下對句 (couplet)    — Call & response couplet drills (上→下 / 下→上 / 雙向混練)
 * 4. 意象飛花令 (feihualing) — Traditional keyword imagery challenge across 14 poetic themes
 * 5. 碎玉拼句 (tiles)      — Zero-IME tactile character-tile reconstruction with optional distractors
 *
 * Highlights:
 * - 120 verified classical masterpieces (358 couplets) across 10 literary units
 * - Dedicated Cantonese (`zh-HK`) & Mandarin (`zh-TW`) sequential line-by-line recitation
 *   with live active-line highlighting, speed toggle (0.75x / 0.9x / 1.0x), and per-line 粵/國 buttons
 * - Mobile-first ergonomics: compact 1-row mode switcher, Radix slide-over bookshelf drawer,
 *   clause-grouped verse wrapping (zero awkward single-char orphans), and sticky keyboard-aware input
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  EyeOff,
  Feather,
  Flame,
  Grid2X2,
  Library,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Volume2,
  X,
  Zap,
} from 'lucide-react'
import {
  buildCoupletPrompts,
  buildFeihualingDeck,
  buildTilePuzzle,
  buildVerseCells,
  countMatchedHanzi,
  getFeihualingKeywordStats,
  type CoupletDirection,
  type FadeLevel,
  type PoetryStudioMode,
  type VerseCharCell,
} from '../core/poetryModes'
import type { DeckKind } from '../core/router'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../core/sound'
import {
  getVoiceAvailability,
  isSpeechSupported,
  speakSequence,
  speakText,
  stopSpeaking,
  subscribeVoicesChanged,
} from '../core/speech'
import type { LanguagePlugin } from '../core/types'
import { formatDuration, shuffle } from '../core/utils'
import { useVisualViewportHeight } from '../hooks/useVisualViewport'
import { isShuangpinScheme } from '../languages/chinese/shuangpin'
import {
  POETRY_ANTHOLOGY,
  POETRY_UNITS_RAW,
  evaluatePoetryText,
  isCantonesePoetryScheme,
  resolvePoetryLichenCantoneseScheme,
  resolvePoetryTypingForText,
  type EnrichedPoem,
  type PoetryPronunciation,
} from '../languages/poetry/adapter'
import { cn } from '../lib/utils'
import { useAppStore } from '../state/appStore'
import { InteractiveKeyboard } from './InteractiveKeyboard'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Input } from './ui/input'
import { Progress } from './ui/progress'

export interface PoetryStudioProps {
  plugin: LanguagePlugin
  onStartDeck: (deckKind: DeckKind) => void
  onStartLevel: (level: number, focusWordId?: string) => void
  onOpenCards: (wordId?: string) => void
}

const STUDIO_MODES: readonly {
  id: PoetryStudioMode
  label: string
  shortLabel: string
  desc: string
  icon: typeof BookOpen
}[] = [
  { id: 'copy', label: '賞讀臨摹', shortLabel: '臨摹', desc: '全篇賞析・逐句臨帖', icon: Feather },
  { id: 'fade', label: '階梯消隱', shortLabel: '消隱', desc: '首字→詩眼→全篇盲默', icon: EyeOff },
  { id: 'couplet', label: '上下對句', shortLabel: '對句', desc: '上句接下句・飛速提取', icon: ArrowLeftRight },
  { id: 'feihualing', label: '意象飛花令', shortLabel: '飛花', desc: '以字會詩・聯想成網', icon: Flame },
  { id: 'tiles', label: '碎玉拼句', shortLabel: '拼句', desc: '免輸入法・節奏組詩', icon: Grid2X2 },
] as const

const FADE_LEVELS: readonly { id: FadeLevel; label: string; shortLabel: string; hint: string }[] = [
  { id: 'cue-first', label: 'Lv.1 留首字', shortLabel: '留首字', hint: '保留每句首字作為提取線索' },
  { id: 'poetic-eye', label: 'Lv.2 詩眼遮罩', shortLabel: '遮詩眼', hint: '遮罩煉字與核心意象詞' },
  { id: 'blank', label: 'Lv.3 全篇盲默', shortLabel: '全盲默', hint: '僅留句格，可按 Tab 偷看一字' },
] as const

const SCHEME_OPTIONS = [
  { value: 'hanzi', label: '漢字直打' },
  { value: 'jyutping', label: '粵拼全拼' },
  { value: 'lichen-yue', label: '粵雙經典' },
  { value: 'lichen-yue-v2-int', label: '粵雙1・穩健' },
  { value: 'lichen-yue-v2-low', label: '粵雙2・低重碼' },
  { value: 'lichen-yue-v2-erg', label: '粵雙3・工學' },
  { value: 'quanpin', label: '國語全拼' },
  { value: 'flypy', label: '小鶴雙拼' },
  { value: 'zrm', label: '自然碼' },
  { value: 'mspy', label: '微軟雙拼' },
  { value: 'sogou', label: '搜狗雙拼' },
] as const

const RECITE_RATES = [0.75, 0.9, 1.0] as const

function inputPlaceholderFor(scheme: string): string {
  if (resolvePoetryLichenCantoneseScheme(scheme)) return '依 LichenIME 粵雙鍵位輸入…'
  if (scheme === 'jyutping') return '輸入粵拼（免空白，可帶 1–6 聲）…'
  if (isShuangpinScheme(scheme)) return '依雙拼鍵位輸入本句…'
  if (scheme === 'quanpin') return '輸入漢語拼音（免空白）…'
  return '輸入詩句漢字（免標點、相容繁簡）…'
}

function getPronunciation(options: Record<string, string>): PoetryPronunciation {
  const p = options.pronunciation
  if (p === 'cantonese' || p === 'both') return p
  return 'mandarin'
}

function speechLangForPronunciation(pron: PoetryPronunciation): string {
  return pron === 'cantonese' ? 'zh-HK' : 'zh-TW'
}

/** Group cells by clause punctuation so 5-char and 7-char clauses stay intact on mobile screens. */
function groupCellsByClause(cells: readonly VerseCharCell[]): VerseCharCell[][] {
  const groups: VerseCharCell[][] = []
  let current: VerseCharCell[] = []
  for (const cell of cells) {
    current.push(cell)
    if (!cell.isHanzi && /[，。；？！?!]/.test(cell.char)) {
      groups.push(current)
      current = []
    }
  }
  if (current.length > 0) groups.push(current)
  return groups
}

/* ========================================================================== */
/* Shared Bookshelf Content (used by both Desktop Sidebar & Mobile Drawer)    */
/* ========================================================================== */

interface BookshelfListProps {
  pluginColor: string
  selectedPoemId: string
  selectedUnitId: string
  searchQuery: string
  filteredPoems: readonly EnrichedPoem[]
  masteredPoemsCount: number
  masteryMap: Record<string, number>
  onSearchChange: (q: string) => void
  onUnitChange: (unitId: string) => void
  onSelectPoem: (poemId: string) => void
  onOpenLevel: (level: number, focusWordId?: string) => void
  selectedPoem: EnrichedPoem
  listMaxHeightClass?: string
}

function BookshelfList({
  pluginColor,
  selectedPoemId,
  selectedUnitId,
  searchQuery,
  filteredPoems,
  masteredPoemsCount,
  masteryMap,
  onSearchChange,
  onUnitChange,
  onSelectPoem,
  onOpenLevel,
  selectedPoem,
  listMaxHeightClass = 'max-h-[440px]',
}: BookshelfListProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-foreground">
          典藏詩集（{POETRY_ANTHOLOGY.length} 首）
        </span>
        <span className="font-mono text-muted-foreground">
          已習 {masteredPoemsCount}/{POETRY_ANTHOLOGY.length}
        </span>
      </div>
      <Progress
        value={Math.round((masteredPoemsCount / POETRY_ANTHOLOGY.length) * 100)}
        className="h-1.5"
        indicatorStyle={{ backgroundColor: pluginColor }}
      />

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="搜篇名、作者、名句、粵拼…"
          className="h-9 pl-8 text-xs"
        />
      </div>

      {/* Unit Filter Pills — horizontally scrollable on narrow viewports */}
      <div className="thin-scroll flex flex-nowrap gap-1 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        <button
          type="button"
          onClick={() => onUnitChange('all')}
          className={cn(
            'shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer touch-manipulation',
            selectedUnitId === 'all'
              ? 'bg-primary text-primary-foreground'
              : 'bg-surface-raised text-muted-foreground hover:text-foreground',
          )}
        >
          全部 {POETRY_ANTHOLOGY.length}
        </button>
        {POETRY_UNITS_RAW.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => onUnitChange(u.id)}
            className={cn(
              'shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer touch-manipulation',
              selectedUnitId === u.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-surface-raised text-muted-foreground hover:text-foreground',
            )}
          >
            {u.title.replace(/^.+・/, '')}
          </button>
        ))}
      </div>

      {/* Scrollable Poem List */}
      <div className={cn('thin-scroll space-y-1.5 overflow-y-auto pr-1', listMaxHeightClass)}>
        {filteredPoems.map((p) => {
          const active = p.id === selectedPoemId
          const practicedCount = p.lexemeIds.filter((id) => (masteryMap[id] ?? 0) >= 1).length
          const allDone = practicedCount === p.lexemeIds.length
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPoem(p.id)}
              className={cn(
                'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer touch-manipulation',
                active
                  ? 'border-brand/60 bg-brand-soft'
                  : 'border-border/70 bg-surface hover:border-border-strong hover:bg-surface-raised/60',
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className={cn('truncate font-display text-sm font-bold', active && 'text-brand')}>
                    {p.title}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {p.dynasty}・{p.author}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {p.lines[0]?.text}
                </p>
              </div>
              <div className="shrink-0 flex items-center gap-1">
                {allDone ? (
                  <Check className="h-3.5 w-3.5 text-teal" />
                ) : practicedCount > 0 ? (
                  <span className="font-mono text-[10px] text-amber">
                    {practicedCount}/{p.lines.length}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] text-muted-foreground/70">
                    {p.lines.length}聯
                  </span>
                )}
              </div>
            </button>
          )
        })}
        {filteredPoems.length === 0 && (
          <p className="py-6 text-center text-xs text-muted-foreground">
            找不到符合的詩詞篇目
          </p>
        )}
      </div>

      <div className="border-t border-border pt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
        <span>也可依標準課次逐聯練習</span>
        <button
          type="button"
          onClick={() => onOpenLevel(selectedPoem.level, selectedPoem.lexemeIds[0])}
          className="font-semibold text-brand hover:underline cursor-pointer"
        >
          第 {selectedPoem.level} 課 →
        </button>
      </div>
    </div>
  )
}

/* ========================================================================== */
/* Sub-panel A: Read & Copy + Progressive Fade Poem Stage                     */
/* ========================================================================== */

interface PoemStageProps {
  poem: EnrichedPoem
  plugin: LanguagePlugin
  mode: 'copy' | 'fade'
  fadeLevel: FadeLevel
  onFadeLevelChange: (lvl: FadeLevel) => void
  onSwitchToFade: () => void
  onNextPoem: () => void
  options: Record<string, string>
  showPinyin: boolean
  showNotes: boolean
  reciteRate: number
  onCycleReciteRate: () => void
  onTogglePinyin: () => void
  onToggleNotes: () => void
}

function PoemStage({
  poem,
  plugin,
  mode,
  fadeLevel,
  onFadeLevelChange,
  onSwitchToFade,
  onNextPoem,
  options,
  showPinyin,
  showNotes,
  reciteRate,
  onCycleReciteRate,
  onTogglePinyin,
  onToggleNotes,
}: PoemStageProps) {
  const {
    preferences,
    getProgress,
    toggleFavorite,
    recordPracticeSession,
  } = useAppStore()

  const vvHeight = useVisualViewportHeight()
  const isKeyboardTight = vvHeight !== null && vvHeight < 580

  const progress = getProgress('poetry')
  const scheme = options.inputScheme ?? 'hanzi'
  const pronunciation = getPronunciation(options)
  const activeSpeechLang = speechLangForPronunciation(pronunciation)
  const showDualKeyboard = isShuangpinScheme(scheme) || resolvePoetryLichenCantoneseScheme(scheme) !== null
  const keyboardProfile = useMemo(
    () => (plugin.resolveKeyboardProfile ? plugin.resolveKeyboardProfile(options) : plugin.keyboardProfile),
    [plugin, options],
  )
  const speechAvailable = isSpeechSupported()

  const [activeLineIdx, setActiveLineIdx] = useState(0)
  const [inputValue, setInputValue] = useState('')
  const [peekCount, setPeekCount] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const [completedLines, setCompletedLines] = useState<number[]>([])
  const [wrongLineIds, setWrongLineIds] = useState<string[]>([])
  const [errorCount, setErrorCount] = useState(0)
  const [finished, setFinished] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [recitingLineIdx, setRecitingLineIdx] = useState<number | null>(null)
  const [recitingLang, setRecitingLang] = useState<'zh-HK' | 'zh-TW' | null>(null)
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null)
  const [, setVoiceTick] = useState(0)

  const startTimeRef = useRef<number | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const lineRefs = useRef<Array<HTMLDivElement | null>>([])
  const cancelReciteRef = useRef<(() => void) | null>(null)
  const isComposingRef = useRef(false)

  useEffect(() => {
    const unsub = subscribeVoicesChanged(() => setVoiceTick((t) => t + 1))
    return () => {
      unsub()
      cancelReciteRef.current?.()
      stopSpeaking()
    }
  }, [])

  const cantoVoiceInfo = getVoiceAvailability('zh-HK')
  const activeLine = poem.lines[activeLineIdx] ?? poem.lines[0]!
  const activeLexemeId = poem.lexemeIds[activeLineIdx] ?? poem.lexemeIds[0]!
  const poemFavorited = poem.lexemeIds.some((id) => progress.favorites.includes(id))

  const evalResult = useMemo(
    () => evaluatePoetryText(inputValue, activeLine.text, activeLine.pinyin, options, activeLine.jyutping),
    [inputValue, activeLine.text, activeLine.pinyin, activeLine.jyutping, options],
  )

  const activeTyping = useMemo(
    () => resolvePoetryTypingForText(activeLine.text, activeLine.pinyin, options, activeLine.jyutping),
    [activeLine.text, activeLine.pinyin, activeLine.jyutping, options],
  )

  const { matchedHanzi, hasMismatch } = useMemo(
    () => countMatchedHanzi(inputValue, activeLine.text, activeLine.pinyin, options, activeLine.jyutping),
    [inputValue, activeLine.text, activeLine.pinyin, activeLine.jyutping, options],
  )

  const handleStopRecite = () => {
    cancelReciteRef.current?.()
    cancelReciteRef.current = null
    stopSpeaking()
    setRecitingLineIdx(null)
    setRecitingLang(null)
  }

  const handleRecitePoem = (lang: 'zh-HK' | 'zh-TW') => {
    if (recitingLang === lang && recitingLineIdx !== null) {
      handleStopRecite()
      return
    }
    handleStopRecite()
    setVoiceNotice(null)

    const segments = [`${poem.title}，${poem.author}`, ...poem.lines.map((l) => l.text)]
    setRecitingLang(lang)
    const cancel = speakSequence(segments, lang, {
      rate: reciteRate,
      pauseMs: 360,
      onLineStart: (seqIdx) => {
        // seqIdx 0 is title+author; seqIdx >= 1 maps to poem.lines[seqIdx - 1]
        setRecitingLineIdx(seqIdx === 0 ? -1 : seqIdx - 1)
      },
      onComplete: () => {
        setRecitingLineIdx(null)
        setRecitingLang(null)
        cancelReciteRef.current = null
      },
      onUnavailable: () => {
        setRecitingLineIdx(null)
        setRecitingLang(null)
        cancelReciteRef.current = null
        if (lang === 'zh-HK') {
          setVoiceNotice(
            '此瀏覽器尚未偵測到粵語語音包（請於 iOS／macOS 設定開啟「粵語（香港）Sinji」或 Android／Edge 啟用廣東話語音）。',
          )
        }
      },
    })
    cancelReciteRef.current = cancel
  }

  const handleReciteSingleLine = (text: string, lang: 'zh-HK' | 'zh-TW') => {
    handleStopRecite()
    setVoiceNotice(null)
    const ok = speakText(text, lang, reciteRate)
    if (!ok && lang === 'zh-HK') {
      setVoiceNotice(
        '此瀏覽器尚未偵測到粵語語音包（請於系統語音設定啟用「粵語（香港）」即可原聲朗讀）。',
      )
    }
  }

  const commitLineComplete = (skipped: boolean) => {
    const nextWrong = skipped
      ? Array.from(new Set([...wrongLineIds, activeLexemeId]))
      : wrongLineIds
    const nextErrors = skipped ? errorCount + 1 : errorCount
    const nextCompleted = Array.from(new Set([...completedLines, activeLineIdx]))

    if (activeLineIdx + 1 >= poem.lines.length) {
      const startedAt = startTimeRef.current ?? Date.now()
      const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
      setCompletedLines(nextCompleted)
      setWrongLineIds(nextWrong)
      setErrorCount(nextErrors)
      setElapsedSec(seconds)
      setFinished(true)
      setInputValue('')
      if (preferences.soundEffects) playCompleteSound()

      const correctFirstTry = Math.max(0, poem.lines.length - nextWrong.length)
      recordPracticeSession({
        lang: 'poetry',
        wordIds: [...poem.lexemeIds],
        wrongWordIds: nextWrong,
        errors: nextErrors,
        correctFirstTry,
        seconds,
      })
    } else {
      const nextIdx = activeLineIdx + 1
      setCompletedLines(nextCompleted)
      setWrongLineIds(nextWrong)
      setErrorCount(nextErrors)
      setActiveLineIdx(nextIdx)
      setInputValue('')
      setPeekCount(0)
      if (preferences.soundEffects) {
        if (skipped) playErrorSound()
        else playCorrectSound()
      }
      window.requestAnimationFrame(() => {
        inputRef.current?.focus()
        lineRefs.current[nextIdx]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      })
    }
  }

  const handleInputChange = (val: string) => {
    if (finished) return
    if (startTimeRef.current === null && val.trim().length > 0) {
      startTimeRef.current = Date.now()
    }
    setInputValue(val)

    if (isComposingRef.current) return

    const res = evaluatePoetryText(val, activeLine.text, activeLine.pinyin, options, activeLine.jyutping)
    if (res.status === 'match') {
      commitLineComplete(false)
    } else if (res.status === 'mismatch') {
      setErrorCount((c) => c + 1)
      if (!wrongLineIds.includes(activeLexemeId)) {
        setWrongLineIds((prev) => [...prev, activeLexemeId])
      }
      setShakeKey((k) => k + 1)
      if (preferences.soundEffects) playErrorSound()
    }
  }

  const handleCompositionEnd = (val: string) => {
    isComposingRef.current = false
    handleInputChange(val)
  }

  const handlePeekNextChar = () => {
    setPeekCount((c) => c + 1)
    inputRef.current?.focus()
  }

  const handleRestartPoem = () => {
    handleStopRecite()
    setActiveLineIdx(0)
    setInputValue('')
    setPeekCount(0)
    setCompletedLines([])
    setWrongLineIds([])
    setErrorCount(0)
    setFinished(false)
    setElapsedSec(0)
    startTimeRef.current = null
    window.requestAnimationFrame(() => inputRef.current?.focus())
  }

  // Keyboard shortcuts inside stage: Alt+R recite current line in active dialect, Alt+Y recite Cantonese
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR') {
        e.preventDefault()
        cancelReciteRef.current?.()
        cancelReciteRef.current = null
        stopSpeaking()
        const targetLang = activeSpeechLang === 'zh-HK' ? 'zh-HK' : 'zh-TW'
        const ok = speakText(activeLine.text, targetLang, reciteRate)
        if (!ok && targetLang === 'zh-HK') {
          setVoiceNotice('此瀏覽器尚未偵測到粵語語音包（請於系統語音設定啟用「粵語（香港）」即可原聲朗讀）。')
        }
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyY') {
        e.preventDefault()
        cancelReciteRef.current?.()
        cancelReciteRef.current = null
        stopSpeaking()
        const ok = speakText(activeLine.text, 'zh-HK', reciteRate)
        if (!ok) {
          setVoiceNotice('此瀏覽器尚未偵測到粵語語音包（請於系統語音設定啟用「粵語（香港）」即可原聲朗讀）。')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeLine.text, activeSpeechLang, reciteRate])

  const totalHanziInPoem = useMemo(
    () => poem.lines.reduce((sum, l) => sum + l.text.replace(/[^\u4e00-\u9fff]/g, '').length, 0),
    [poem.lines],
  )
  const cpm = elapsedSec > 0 ? Math.round((totalHanziInPoem / elapsedSec) * 60) : 0
  const accuracyPct =
    poem.lines.length > 0
      ? Math.round(((poem.lines.length - wrongLineIds.length) / poem.lines.length) * 100)
      : 100

  return (
    <div className="lichen-paper-card rounded-2xl p-3.5 sm:p-6 space-y-4 sm:space-y-5">
      {/* Poem Archival Header */}
      <div className="flex flex-col gap-2.5 border-b border-border pb-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:pb-4">
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded border border-brand/45 bg-brand-soft px-1.5 py-0.5 font-display text-xs font-bold text-brand">
                {poem.dynasty}
              </span>
              <h2 className="font-display text-xl font-bold tracking-wide text-foreground sm:text-[26px]">
                {poem.title}
              </h2>
              {poem.subtitle && (
                <span className="font-display text-xs sm:text-sm text-muted-foreground">
                  · {poem.subtitle}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{poem.author}</span>
              <span>{poem.form}</span>
              {poem.rhyme && <span className="hidden sm:inline">押韻：{poem.rhyme}</span>}
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => toggleFavorite('poetry', poem.lexemeIds[0]!)}
            aria-label={poemFavorited ? '取消收藏此詩' : '收藏此詩'}
            title={poemFavorited ? '取消收藏此詩' : '收藏此詩'}
            className={cn('h-8 w-8 shrink-0 sm:hidden touch-manipulation', poemFavorited && 'text-amber')}
          >
            <Star className={cn('h-4 w-4', poemFavorited && 'fill-current')} />
          </Button>
        </div>

        {/* Dedicated Cantonese & Mandarin Recitation + Display Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {speechAvailable && (
            <>
              <Button
                type="button"
                variant={recitingLang === 'zh-HK' ? 'default' : 'outline'}
                size="sm"
                onClick={() => handleRecitePoem('zh-HK')}
                title={
                  cantoVoiceInfo.voiceName
                    ? `粵語逐句朗讀全詩（${cantoVoiceInfo.voiceName} · Alt+Y 讀單句）`
                    : '粵語逐句朗讀全詩（Alt+Y 讀單句）'
                }
                className={cn(
                  'h-8 px-2.5 text-xs touch-manipulation',
                  recitingLang === 'zh-HK'
                    ? 'bg-brand text-white hover:bg-brand/90'
                    : 'border-brand/40 text-brand hover:bg-brand-soft hover:text-brand',
                )}
              >
                {recitingLang === 'zh-HK' ? (
                  <Square className="h-3 w-3 fill-current" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                <span>{recitingLang === 'zh-HK' ? '停粵讀' : '粵讀'}</span>
              </Button>

              <Button
                type="button"
                variant={recitingLang === 'zh-TW' ? 'default' : 'outline'}
                size="sm"
                onClick={() => handleRecitePoem('zh-TW')}
                title="國語逐句朗讀全詩（Alt+R 讀單句）"
                className="h-8 px-2.5 text-xs touch-manipulation"
              >
                {recitingLang === 'zh-TW' ? (
                  <Square className="h-3 w-3 fill-current" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                <span>{recitingLang === 'zh-TW' ? '停國讀' : '國讀'}</span>
              </Button>

              <button
                type="button"
                onClick={onCycleReciteRate}
                title="切換詩詞朗讀語速（0.75× 慢讀跟誦 / 0.9× 吟誦 / 1.0× 標準）"
                className="h-8 rounded-lg border border-border bg-surface px-2 font-mono text-[11px] font-semibold text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground cursor-pointer touch-manipulation"
              >
                {reciteRate.toFixed(2).replace(/0$/, '')}×
              </button>
            </>
          )}

          <Button
            type="button"
            variant={showPinyin ? 'secondary' : 'outline'}
            size="sm"
            onClick={onTogglePinyin}
            className="h-8 px-2.5 text-xs touch-manipulation"
            aria-pressed={showPinyin}
          >
            {pronunciation === 'cantonese' ? '粵拼' : pronunciation === 'both' ? '雙註' : '拼音'}
          </Button>
          <Button
            type="button"
            variant={showNotes ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleNotes}
            className="h-8 px-2.5 text-xs touch-manipulation"
            aria-pressed={showNotes}
          >
            譯註
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => toggleFavorite('poetry', poem.lexemeIds[0]!)}
            aria-label={poemFavorited ? '取消收藏此詩' : '收藏此詩'}
            title={poemFavorited ? '取消收藏此詩' : '收藏此詩'}
            className={cn('hidden h-8 w-8 sm:inline-flex touch-manipulation', poemFavorited && 'text-amber')}
          >
            <Star className={cn('h-4 w-4', poemFavorited && 'fill-current')} />
          </Button>
        </div>
      </div>

      {/* Honest Cantonese Voice Availability Notice (only shown if triggered on bare OS without zh-HK voice) */}
      {voiceNotice && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-amber/35 bg-amber-soft px-3 py-2 text-xs text-foreground">
          <p className="leading-relaxed">{voiceNotice}</p>
          <button
            type="button"
            onClick={() => setVoiceNotice(null)}
            aria-label="關閉提示"
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Progressive Fade Level Selector (only in fade mode) */}
      {mode === 'fade' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/70 p-1.5 sm:p-2">
          <div className="grid w-full grid-cols-3 gap-1 sm:flex sm:w-auto sm:gap-1.5" role="group" aria-label="消隱背誦難度">
            {FADE_LEVELS.map((lvl) => {
              const active = fadeLevel === lvl.id
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => onFadeLevelChange(lvl.id)}
                  className={cn(
                    'rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation sm:px-3',
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-surface hover:text-foreground',
                  )}
                  aria-pressed={active}
                >
                  <span className="hidden sm:inline">{lvl.label}</span>
                  <span className="sm:hidden">{lvl.shortLabel}</span>
                </button>
              )
            })}
          </div>
          <span className="hidden px-2 text-xs text-muted-foreground sm:inline">
            {FADE_LEVELS.find((l) => l.id === fadeLevel)?.hint}
          </span>
        </div>
      )}

      {/* Background Context Note (hidden when mobile soft keyboard is open to preserve space) */}
      {(mode === 'copy' || finished) && showNotes && !isKeyboardTight && (
        <p className="rounded-xl border border-border bg-surface-raised/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground sm:px-3.5 sm:py-2.5">
          <span className="font-semibold text-foreground">題解：</span>
          {poem.background}
        </p>
      )}

      {/* Full Poem Stanza Sheet with Clause-Grouped Wrapping */}
      <div className="space-y-2.5">
        {poem.lines.map((line, lIdx) => {
          const isDone = completedLines.includes(lIdx)
          const isActive = !finished && lIdx === activeLineIdx
          const isReciting = recitingLineIdx === lIdx
          const effectiveFade = isDone || finished ? 'none' : mode === 'fade' ? fadeLevel : 'none'
          const cells = buildVerseCells(line, effectiveFade)
          const clauseGroups = groupCellsByClause(cells)

          let hiddenSeenAfterMatched = 0

          return (
            <div
              key={`${poem.id}-line-${lIdx}`}
              ref={(el) => {
                lineRefs.current[lIdx] = el
              }}
              onClick={() => {
                if (!finished && lIdx !== activeLineIdx) {
                  setActiveLineIdx(lIdx)
                  setInputValue('')
                  setPeekCount(0)
                  window.requestAnimationFrame(() => inputRef.current?.focus())
                }
              }}
              className={cn(
                'rounded-xl border px-3 py-2.5 transition-colors sm:px-4 sm:py-3',
                isReciting
                  ? 'border-teal bg-teal-soft/60 ring-1 ring-teal/35'
                  : isActive
                    ? 'border-brand/55 bg-surface shadow-xs'
                    : isDone
                      ? 'border-teal/25 bg-teal-soft/45'
                      : 'border-border/70 bg-surface/55 cursor-pointer hover:border-border-strong',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                {/* Clause-grouped verse rendering so 5/7-char clauses stay intact on mobile */}
                <div
                  lang="zh-TW"
                  className="flex flex-wrap items-end gap-x-2.5 gap-y-2 font-display text-lg leading-relaxed tracking-wide sm:gap-x-3 sm:text-2xl sm:tracking-wider"
                >
                  {clauseGroups.map((group, gIdx) => (
                    <span key={gIdx} className="inline-flex flex-wrap items-end gap-x-0.5">
                      {group.map((cell, cIdx) => {
                        if (!cell.isHanzi) {
                          return (
                            <span
                              key={cIdx}
                              className="mx-0.5 text-muted-foreground/80 select-none"
                            >
                              {cell.char}
                            </span>
                          )
                        }

                        const isMatched = isActive && cell.hanziIndex < matchedHanzi
                        const isCursor = isActive && cell.hanziIndex === matchedHanzi

                        let isVisible = isDone || finished || cell.visibleByDefault || isMatched
                        let isPeeked = false
                        if (!isVisible && isActive && cell.hanziIndex >= matchedHanzi) {
                          if (hiddenSeenAfterMatched < peekCount) {
                            isVisible = true
                            isPeeked = true
                          }
                          hiddenSeenAfterMatched++
                        }

                        const showRuby =
                          showPinyin && (mode === 'copy' || isDone || finished || isMatched || isPeeked)

                        return (
                          <span
                            key={cIdx}
                            className="inline-flex flex-col items-center px-[1px] sm:px-0.5"
                          >
                            {showRuby && (pronunciation === 'mandarin' || pronunciation === 'both') && (
                              <span className="mb-0.5 font-mono text-[9px] leading-none text-muted-foreground sm:text-[10px]">
                                {cell.pinyin ?? ''}
                              </span>
                            )}
                            {showRuby && (pronunciation === 'cantonese' || pronunciation === 'both') && (
                              <span
                                className={cn(
                                  'mb-0.5 font-mono text-[9px] leading-none sm:text-[10px]',
                                  cell.isEnteringTone
                                    ? 'font-semibold text-teal'
                                    : 'text-brand/85',
                                )}
                                title={cell.isEnteringTone ? '中古入聲字 (-p / -t / -k)' : undefined}
                              >
                                {cell.jyutping ?? ''}
                              </span>
                            )}
                            <span
                              className={cn(
                                'inline-flex h-7 min-w-[1.2em] items-center justify-center rounded px-0.5 transition-colors sm:h-8 sm:min-w-[1.25em]',
                                isMatched
                                  ? 'text-teal font-bold'
                                  : isDone || finished
                                    ? 'text-foreground'
                                    : isCursor && hasMismatch
                                      ? 'border-b-2 border-danger bg-danger-soft text-danger'
                                      : isCursor
                                        ? 'border-b-2 border-brand bg-brand-soft/60 text-foreground'
                                        : isPeeked
                                          ? 'bg-amber-soft text-amber font-semibold'
                                          : !isVisible
                                            ? 'border border-dashed border-border-strong bg-surface-raised text-transparent select-none'
                                            : cell.isPoeticEye && mode === 'copy'
                                              ? 'proofread-underline text-foreground'
                                              : 'text-foreground/90',
                              )}
                              aria-label={isVisible ? cell.char : '待填詩字'}
                            >
                              {isVisible ? cell.char : '　'}
                            </span>
                          </span>
                        )
                      })}
                    </span>
                  ))}
                </div>

                {/* Per-line Cantonese & Mandarin quick recite buttons */}
                <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                  {speechAvailable && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleReciteSingleLine(line.text, 'zh-HK')
                        }}
                        aria-label={`粵語朗讀第 ${lIdx + 1} 聯`}
                        title="粵語朗讀本聯"
                        className="inline-flex h-7 items-center justify-center rounded-md px-1.5 text-[11px] font-bold text-brand/85 transition-colors hover:bg-brand-soft hover:text-brand cursor-pointer touch-manipulation"
                      >
                        粵
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleReciteSingleLine(line.text, 'zh-TW')
                        }}
                        aria-label={`國語朗讀第 ${lIdx + 1} 聯`}
                        title="國語朗讀本聯"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground cursor-pointer touch-manipulation"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  {isDone && <Check className="h-4 w-4 text-teal" aria-label="已完成" />}
                </div>
              </div>

              {/* Translation & Poetic Note */}
              {showNotes && (mode === 'copy' || isDone || finished || isActive) && (
                <div className="mt-2 space-y-1 border-t border-border/60 pt-2 text-xs">
                  <p className="text-muted-foreground leading-relaxed">
                    {line.translation}
                  </p>
                  {line.note && (mode === 'copy' || isDone || finished) && (
                    <p className="text-[11px] leading-relaxed text-indigo">
                      註：{line.note}
                    </p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Active Typing Area (Compact 1-row sticky bar on Mobile above OS keyboard) OR Completion Summary */}
      {!finished ? (
        <div className="sticky bottom-0 z-10 -mx-3.5 rounded-b-2xl border-t border-border bg-surface/95 px-3.5 py-2.5 backdrop-blur-md space-y-2 sm:static sm:mx-0 sm:rounded-none sm:bg-transparent sm:px-0 sm:py-0 sm:pt-4 sm:backdrop-blur-none sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">
              第 <strong className="font-mono text-foreground">{activeLineIdx + 1}</strong>/{poem.lines.length} 聯
              {scheme !== 'hanzi' && activeTyping.breakdown ? (
                <span className="ml-2 font-mono text-[11px] text-teal">
                  {activeTyping.breakdown}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 font-mono">
              {matchedHanzi} / {activeLine.text.replace(/[^\u4e00-\u9fff]/g, '').length} 字
            </span>
          </div>

          <div
            key={shakeKey}
            className={cn(
              'flex items-center gap-1.5 sm:gap-2',
              shakeKey > 0 && hasMismatch && 'animate-shake',
            )}
          >
            <Input
              ref={inputRef}
              key={`${poem.id}:${mode}:${fadeLevel}:${activeLineIdx}:${scheme}`}
              value={inputValue}
              onChange={(e) => handleInputChange(e.target.value)}
              onCompositionStart={() => {
                isComposingRef.current = true
              }}
              onCompositionEnd={(e) => handleCompositionEnd(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab' && mode === 'fade') {
                  e.preventDefault()
                  handlePeekNextChar()
                }
              }}
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={inputPlaceholderFor(scheme)}
              className={cn(
                'practice-input h-11 sm:h-12 min-w-0 flex-1 font-display text-base sm:text-lg tracking-wider',
                hasMismatch && 'border-danger focus-visible:ring-danger',
              )}
            />

            <div className="flex shrink-0 items-center gap-1.5">
              {mode === 'fade' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePeekNextChar}
                  title="偷看下一個字 (Tab)"
                  className="h-11 px-2.5 text-xs touch-manipulation sm:h-10 sm:px-3"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">提示一字</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => commitLineComplete(true)}
                className="h-11 px-2.5 text-xs touch-manipulation sm:h-10 sm:px-3"
              >
                <span className="hidden sm:inline">跳過本聯</span>
                <span className="sm:hidden">跳過</span>
              </Button>
            </div>
          </div>

          {/* Interactive Shuangpin / Cantonese Double Jyutping keyboard */}
          {showDualKeyboard && keyboardProfile.kind !== 'none' && !isKeyboardTight && (
            <div className="pt-1">
              <InteractiveKeyboard
                profile={keyboardProfile}
                expectedKeys={evalResult.expectedKeys}
              />
            </div>
          )}
          {(pronunciation === 'cantonese' || pronunciation === 'both') && showPinyin && !isKeyboardTight && (
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              粵拼說明：<span className="font-semibold text-teal">青黛色音節</span>為保留中古漢語塞音韻尾的入聲字（-p / -t / -k），粵讀更貼近唐宋原韻。
            </p>
          )}
        </div>
      ) : (
        <div className="animate-pop space-y-4 rounded-xl border border-teal/35 bg-teal-soft/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-teal text-white font-display font-bold">
                成
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  《{poem.title}》全篇完成
                </h3>
                <p className="text-xs text-muted-foreground">
                  已寫入 FSRS 記憶曲線與今日練習紀錄
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 font-mono text-xs">
              <div>
                <span className="text-muted-foreground">正確率 </span>
                <strong className="text-foreground">{accuracyPct}%</strong>
              </div>
              <div>
                <span className="text-muted-foreground">用時 </span>
                <strong className="text-foreground">{formatDuration(elapsedSec)}</strong>
              </div>
              {cpm > 0 && (
                <div>
                  <span className="text-muted-foreground">字速 </span>
                  <strong className="text-foreground">{cpm} 字/分</strong>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface/90 p-3 text-xs leading-relaxed text-foreground">
            <span className="font-semibold text-brand">核心賞析：</span>
            {poem.appreciation}
          </div>

          <div className="flex flex-wrap gap-2">
            {mode === 'copy' && (
              <Button type="button" onClick={onSwitchToFade} className="lichen-solid-cta h-10 touch-manipulation">
                <EyeOff className="h-4 w-4" />
                進階：階梯消隱背誦
              </Button>
            )}
            <Button type="button" variant="outline" onClick={handleRestartPoem} className="h-10 touch-manipulation">
              <RotateCcw className="h-3.5 w-3.5" />
              重練本首
            </Button>
            <Button type="button" variant="outline" onClick={onNextPoem} className="h-10 touch-manipulation">
              下一首名篇
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ========================================================================== */
/* Sub-panel B: Couplet Call & Response (上下對句)                            */
/* ========================================================================== */

interface CoupletArenaProps {
  options: Record<string, string>
  reciteRate: number
}

function CoupletArena({ options, reciteRate }: CoupletArenaProps) {
  const { preferences, reviewWordSrs } = useAppStore()
  const scheme = options.inputScheme ?? 'hanzi'
  const [unitFilter, setUnitFilter] = useState<string>('all')
  const [direction, setDirection] = useState<CoupletDirection>('next')
  const [deckSeed, setDeckSeed] = useState(1)

  const deck = useMemo(() => {
    const raw = buildCoupletPrompts(POETRY_ANTHOLOGY, direction, unitFilter)
    return shuffle(raw).slice(0, 12)
    // deckSeed triggers intentional re-shuffle
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [direction, unitFilter, deckSeed])

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <Card className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto">
          {(
            [
              { id: 'next', label: '上句 → 續下句', short: '上接下' },
              { id: 'prev', label: '下句 → 補上句', short: '下補上' },
              { id: 'mixed', label: '雙向隨機', short: '雙向' },
            ] as const
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDirection(d.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation sm:px-3',
                direction === d.id
                  ? 'border-transparent bg-primary text-primary-foreground'
                  : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
              )}
            >
              <span className="hidden sm:inline">{d.label}</span>
              <span className="sm:hidden">{d.short}</span>
            </button>
          ))}
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
          <select
            aria-label="篩選詩詞單元"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-9 flex-1 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground sm:h-8 sm:flex-none"
          >
            <option value="all">全部 {POETRY_ANTHOLOGY.length} 首名篇</option>
            {POETRY_UNITS_RAW.map((u) => (
              <option key={u.id} value={u.id}>
                {u.title}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDeckSeed((s) => s + 1)}
            className="h-9 sm:h-8 text-xs shrink-0 touch-manipulation"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            換一批
          </Button>
        </div>
      </Card>

      <CoupletSession
        key={`${direction}:${unitFilter}:${deckSeed}:${scheme}`}
        deck={deck}
        options={options}
        soundEffects={preferences.soundEffects}
        reciteRate={reciteRate}
        onGrade={(lexemeId, quality) => reviewWordSrs('poetry', lexemeId, quality)}
        onRestart={() => setDeckSeed((s) => s + 1)}
      />
    </div>
  )
}

interface CoupletSessionProps {
  deck: ReturnType<typeof buildCoupletPrompts>
  options: Record<string, string>
  soundEffects: boolean
  reciteRate: number
  onGrade: (lexemeId: string, quality: 'again' | 'good') => void
  onRestart: () => void
}

function CoupletSession({
  deck,
  options,
  soundEffects,
  reciteRate,
  onGrade,
  onRestart,
}: CoupletSessionProps) {
  const [index, setIndex] = useState(0)
  const [inputValue, setInputValue] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [showGloss, setShowGloss] = useState(false)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [hadMistake, setHadMistake] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)
  const isComposingRef = useRef(false)

  const current = deck[index]
  const scheme = options.inputScheme ?? 'hanzi'

  if (!current) {
    return (
      <Card className="p-6 text-center space-y-4">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-teal text-white font-display text-lg font-bold">
          完
        </div>
        <h3 className="font-display text-xl font-bold">本輪上下對句完成</h3>
        <p className="text-sm text-muted-foreground">
          答對 <strong className="font-mono text-foreground">{score}</strong> / {deck.length} 聯 · 最高連擊{' '}
          <strong className="font-mono text-brand">{bestStreak}</strong>
        </p>
        <Button type="button" onClick={onRestart} className="lichen-solid-cta">
          <RefreshCw className="h-4 w-4" />
          再來一輪（12 聯）
        </Button>
      </Card>
    )
  }

  const advance = (solvedClean: boolean) => {
    onGrade(current.lexemeId, solvedClean ? 'good' : 'again')
    if (solvedClean) {
      setScore((s) => s + 1)
      const nextStreak = streak + 1
      setStreak(nextStreak)
      setBestStreak((b) => Math.max(b, nextStreak))
      if (soundEffects) playCorrectSound()
    } else {
      setStreak(0)
      if (soundEffects) playErrorSound()
    }
    setIndex((i) => i + 1)
    setInputValue('')
    setRevealed(false)
    setShowGloss(false)
    setHadMistake(false)
  }

  const handleChange = (val: string) => {
    setInputValue(val)
    if (isComposingRef.current) return
    const res = evaluatePoetryText(
      val,
      current.answerText,
      current.answerPinyin,
      options,
      current.answerJyutping,
    )
    if (res.status === 'match') {
      advance(!hadMistake && !revealed)
    } else if (res.status === 'mismatch') {
      setHadMistake(true)
      setShakeKey((k) => k + 1)
      if (soundEffects) playErrorSound()
    }
  }

  const typingHint = resolvePoetryTypingForText(
    current.answerText,
    current.answerPinyin,
    options,
    current.answerJyutping,
  )
  const pronunciation = getPronunciation(options)

  return (
    <div className="lichen-paper-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">
            {current.direction === 'next' ? '上句 → 續寫下句' : '下句 → 補寫上句'}
          </Badge>
          <span>
            {current.poem.dynasty}・{current.poem.author}《{current.poem.title}》
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono">
          <span>
            {index + 1} / {deck.length}
          </span>
          {streak > 0 && <span className="font-bold text-brand">連對 {streak}</span>}
        </div>
      </div>

      <Progress value={Math.round((index / deck.length) * 100)} className="h-1.5" />

      {/* Couplet Display */}
      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 text-center space-y-3">
        {current.direction === 'next' ? (
          <>
            <div lang="zh-TW" className="font-display text-xl font-bold tracking-wider sm:text-3xl">
              {current.promptText}，
            </div>
            <div className="font-display text-lg tracking-widest text-muted-foreground sm:text-2xl">
              {revealed ? (
                <span className="text-brand font-bold">{current.answerText}</span>
              ) : (
                <span>{'□ '.repeat(current.answerText.replace(/[^\u4e00-\u9fff]/g, '').length).trim()}</span>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="font-display text-lg tracking-widest text-muted-foreground sm:text-2xl">
              {revealed ? (
                <span className="text-brand font-bold">{current.answerText}</span>
              ) : (
                <span>{'□ '.repeat(current.answerText.replace(/[^\u4e00-\u9fff]/g, '').length).trim()}</span>
              )}
            </div>
            <div lang="zh-TW" className="font-display text-xl font-bold tracking-wider sm:text-3xl">
              ，{current.promptText}。
            </div>
          </>
        )}

        {showGloss && (
          <p className="mx-auto max-w-xl text-xs leading-relaxed text-muted-foreground pt-1">
            白話譯意：{current.translation}
          </p>
        )}
        {revealed && (pronunciation === 'cantonese' || pronunciation === 'both') && (
          <p className="font-mono text-xs text-brand/90">粵拼：{current.answerJyutping}</p>
        )}
        {revealed && scheme !== 'hanzi' && typingHint.breakdown && (
          <p className="font-mono text-xs text-teal">{typingHint.breakdown}</p>
        )}
      </div>

      <div key={shakeKey} className={cn('space-y-2.5 sm:space-y-0 sm:flex sm:gap-2', shakeKey > 0 && hadMistake && 'animate-shake')}>
        <Input
          key={current.id}
          value={inputValue}
          onChange={(e) => handleChange(e.target.value)}
          onCompositionStart={() => {
            isComposingRef.current = true
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false
            handleChange(e.currentTarget.value)
          }}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={inputPlaceholderFor(scheme)}
          className="practice-input h-11 sm:h-12 flex-1 font-display text-base sm:text-lg tracking-wider"
        />
        <div className="flex flex-wrap shrink-0 items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowGloss((v) => !v)}
            className="h-10 text-xs touch-manipulation"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>譯意</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRevealed(true)}
            className="h-10 text-xs touch-manipulation"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>答案</span>
          </Button>
          {isSpeechSupported() && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => speakText(current.fullLineText, 'zh-HK', reciteRate)}
                aria-label="粵語朗讀整聯"
                className="h-10 border-brand/40 text-xs text-brand hover:bg-brand-soft touch-manipulation"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>粵</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => speakText(current.fullLineText, 'zh-TW', reciteRate)}
                aria-label="國語朗讀整聯"
                className="h-10 w-10 touch-manipulation"
              >
                <Volume2 className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => advance(false)}
            className="h-10 text-xs touch-manipulation"
          >
            跳過
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ========================================================================== */
/* Sub-panel C: Imagery Feihualing (意象飛花令)                               */
/* ========================================================================== */

function FeihualingArena({ options, reciteRate }: { options: Record<string, string>; reciteRate: number }) {
  const { preferences, reviewWordSrs } = useAppStore()
  const keywordStats = useMemo(() => getFeihualingKeywordStats(POETRY_ANTHOLOGY), [])
  const [keyword, setKeyword] = useState<string>('月')
  const [roundSeed, setRoundSeed] = useState(1)

  const deck = useMemo(() => {
    const all = buildFeihualingDeck(POETRY_ANTHOLOGY, keyword)
    return shuffle(all).slice(0, 10)
    // roundSeed triggers intentional re-shuffle
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, roundSeed])

  const pickRandomKeyword = () => {
    const others = keywordStats.filter((k) => k.keyword !== keyword && k.count > 0)
    const chosen = others[Math.floor(Math.random() * others.length)]
    if (chosen) {
      setKeyword(chosen.keyword)
      setRoundSeed((s) => s + 1)
    }
  }

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <Card className="p-3.5 sm:p-4 space-y-2.5 sm:space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold">選擇飛花令字</h3>
            <p className="hidden text-xs text-muted-foreground sm:block">
              以單一意象貫穿 120 首歷代名篇，強化橫向聯想記憶
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={pickRandomKeyword} className="h-8 text-xs touch-manipulation">
            <Dices className="h-3.5 w-3.5" />
            隨機抽令
          </Button>
        </div>

        {/* Horizontally scrollable on mobile; crisp 7-col grid on sm+ */}
        <div className="thin-scroll flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0">
          {keywordStats.map((k) => {
            const active = keyword === k.keyword
            return (
              <button
                key={k.keyword}
                type="button"
                onClick={() => {
                  setKeyword(k.keyword)
                  setRoundSeed((s) => s + 1)
                }}
                className={cn(
                  'flex min-w-[54px] shrink-0 flex-col items-center rounded-xl border px-2 py-2 transition-colors cursor-pointer touch-manipulation sm:min-w-0',
                  active
                    ? 'border-brand bg-brand text-white shadow-xs'
                    : 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised',
                )}
              >
                <span className="font-display text-base sm:text-lg font-bold leading-none">{k.keyword}</span>
                <span
                  className={cn(
                    'mt-1 font-mono text-[10px]',
                    active ? 'text-white/85' : 'text-muted-foreground',
                  )}
                >
                  {k.count} 句
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      <FeihualingSession
        key={`${keyword}:${roundSeed}:${options.inputScheme ?? 'hanzi'}`}
        keyword={keyword}
        deck={deck}
        options={options}
        soundEffects={preferences.soundEffects}
        reciteRate={reciteRate}
        onGrade={(lexemeId, quality) => reviewWordSrs('poetry', lexemeId, quality)}
        onReplay={() => setRoundSeed((s) => s + 1)}
        onRandomKeyword={pickRandomKeyword}
      />
    </div>
  )
}

interface FeihualingSessionProps {
  keyword: string
  deck: ReturnType<typeof buildFeihualingDeck>
  options: Record<string, string>
  soundEffects: boolean
  reciteRate: number
  onGrade: (lexemeId: string, quality: 'again' | 'good') => void
  onReplay: () => void
  onRandomKeyword: () => void
}

function FeihualingSession({
  keyword,
  deck,
  options,
  soundEffects,
  reciteRate,
  onGrade,
  onReplay,
  onRandomKeyword,
}: FeihualingSessionProps) {
  const [index, setIndex] = useState(0)
  const [inputValue, setInputValue] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [hadMistake, setHadMistake] = useState(false)
  const [score, setScore] = useState(0)
  const [shakeKey, setShakeKey] = useState(0)
  const isComposingRef = useRef(false)

  const current = deck[index]
  const scheme = options.inputScheme ?? 'hanzi'

  if (!current) {
    return (
      <Card className="p-6 text-center space-y-4">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-xl border-2 border-brand bg-brand-soft font-display text-2xl font-bold text-brand">
          {keyword}
        </div>
        <h3 className="font-display text-xl font-bold">「{keyword}」字飛花令完賽</h3>
        <p className="text-sm text-muted-foreground">
          本輪接出 <strong className="font-mono text-foreground">{score}</strong> / {deck.length} 句名句
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={onRandomKeyword} className="lichen-solid-cta">
            <Dices className="h-4 w-4" />
            換下一個令字
          </Button>
          <Button type="button" variant="outline" onClick={onReplay}>
            再練一次「{keyword}」
          </Button>
        </div>
      </Card>
    )
  }

  const advance = (clean: boolean) => {
    onGrade(current.lexemeId, clean ? 'good' : 'again')
    if (clean) {
      setScore((s) => s + 1)
      if (soundEffects) playCorrectSound()
    } else if (soundEffects) {
      playErrorSound()
    }
    setIndex((i) => i + 1)
    setInputValue('')
    setRevealed(false)
    setHadMistake(false)
  }

  const handleChange = (val: string) => {
    setInputValue(val)
    if (isComposingRef.current) return
    const res = evaluatePoetryText(
      val,
      current.clauseText,
      current.clausePinyin,
      options,
      current.clauseJyutping,
    )
    if (res.status === 'match') {
      advance(!hadMistake && !revealed)
    } else if (res.status === 'mismatch') {
      setHadMistake(true)
      setShakeKey((k) => k + 1)
      if (soundEffects) playErrorSound()
    }
  }

  const pronunciation = getPronunciation(options)

  return (
    <div className="lichen-paper-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="inline-grid h-8 w-8 place-items-center rounded-lg border-2 border-brand bg-brand-soft font-display text-base font-bold text-brand">
            {keyword}
          </span>
          <span>
            {current.poem.dynasty}・{current.poem.author}《{current.poem.title}》
          </span>
        </div>
        <span className="font-mono">
          第 {index + 1}/{deck.length} 令 · 已接 {score}
        </span>
      </div>

      <Progress value={Math.round((index / deck.length) * 100)} className="h-1.5" />

      <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 text-center space-y-3">
        {current.companionClause && current.companionPosition === 'before' && (
          <p className="font-display text-sm sm:text-base text-muted-foreground">
            上句提示：{current.companionClause}，
          </p>
        )}

        <div lang="zh-TW" className="font-display text-2xl font-bold tracking-[0.18em] sm:text-3xl sm:tracking-[0.2em]">
          {revealed ? (
            <span className="text-foreground">{current.clauseText}</span>
          ) : (
            Array.from(current.maskedPreview).map((ch, idx) => (
              <span
                key={idx}
                className={cn(
                  'mx-0.5 inline-block',
                  ch === keyword ? 'text-brand underline decoration-brand/50 underline-offset-4' : 'text-muted-foreground/70',
                )}
              >
                {ch}
              </span>
            ))
          )}
        </div>

        {current.companionClause && current.companionPosition === 'after' && (
          <p className="font-display text-sm sm:text-base text-muted-foreground">
            下句提示：，{current.companionClause}。
          </p>
        )}

        <p className="mx-auto max-w-xl text-xs text-muted-foreground">{current.translation}</p>
      </div>

      <div key={shakeKey} className={cn('space-y-2.5 sm:space-y-0 sm:flex sm:gap-2', shakeKey > 0 && hadMistake && 'animate-shake')}>
        <Input
          key={current.id}
          value={inputValue}
          onChange={(e) => handleChange(e.target.value)}
          onCompositionStart={() => {
            isComposingRef.current = true
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false
            handleChange(e.currentTarget.value)
          }}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={`打出含「${keyword}」字的完整詩句…`}
          className="practice-input h-11 sm:h-12 flex-1 font-display text-base sm:text-lg tracking-wider"
        />
        <div className="flex flex-wrap shrink-0 items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRevealed(true)}
            className="h-10 text-xs touch-manipulation"
          >
            <Eye className="h-3.5 w-3.5" />
            看句
          </Button>
          {isSpeechSupported() && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => speakText(current.clauseText, 'zh-HK', reciteRate)}
                aria-label="粵語朗讀本句"
                className="h-10 border-brand/40 text-xs text-brand hover:bg-brand-soft touch-manipulation"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>粵</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => speakText(current.clauseText, 'zh-TW', reciteRate)}
                aria-label="國語朗讀本句"
                className="h-10 w-10 touch-manipulation"
              >
                <Volume2 className="h-4 w-4" />
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => advance(false)}
            className="h-10 text-xs touch-manipulation"
          >
            跳過
          </Button>
        </div>
      </div>

      {revealed && (pronunciation === 'cantonese' || pronunciation === 'both') && (
        <p className="font-mono text-xs text-brand/90 text-center">粵拼：{current.clauseJyutping}</p>
      )}
      {scheme !== 'hanzi' && revealed && (
        <p className="font-mono text-xs text-teal text-center">
          {
            resolvePoetryTypingForText(
              current.clauseText,
              current.clausePinyin,
              options,
              current.clauseJyutping,
            ).breakdown
          }
        </p>
      )}
    </div>
  )
}

/* ========================================================================== */
/* Sub-panel D: Verse Tile Assembly (碎玉拼句 · Zero-IME)                      */
/* ========================================================================== */

function TileAssemblyArena({
  selectedPoem,
  speechLang,
  reciteRate,
}: {
  selectedPoem: EnrichedPoem
  speechLang: string
  reciteRate: number
}) {
  const { preferences, reviewWordSrs } = useAppStore()
  const [poem, setPoem] = useState<EnrichedPoem>(selectedPoem)
  const [lineIdx, setLineIdx] = useState(0)
  const [hardMode, setHardMode] = useState(false)
  const [seed, setSeed] = useState(1)

  const puzzle = useMemo(
    () => buildTilePuzzle(poem, lineIdx, hardMode ? 3 : 0, POETRY_ANTHOLOGY, seed * 97 + lineIdx * 13),
    [poem, lineIdx, hardMode, seed],
  )

  const pickRandomLine = () => {
    const p = POETRY_ANTHOLOGY[Math.floor(Math.random() * POETRY_ANTHOLOGY.length)]!
    const l = Math.floor(Math.random() * p.lines.length)
    setPoem(p)
    setLineIdx(l)
    setSeed((s) => s + 1)
  }

  const goNextLine = () => {
    if (lineIdx + 1 < poem.lines.length) {
      setLineIdx((i) => i + 1)
      setSeed((s) => s + 1)
    } else {
      const nextP = POETRY_ANTHOLOGY[(poem.poemIndex + 1) % POETRY_ANTHOLOGY.length]!
      setPoem(nextP)
      setLineIdx(0)
      setSeed((s) => s + 1)
    }
  }

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <Card className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            aria-label="選擇要拼句的詩詞"
            value={poem.id}
            onChange={(e) => {
              const found = POETRY_ANTHOLOGY.find((p) => p.id === e.target.value)
              if (found) {
                setPoem(found)
                setLineIdx(0)
                setSeed((s) => s + 1)
              }
            }}
            className="h-9 flex-1 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground sm:h-8 sm:flex-none"
          >
            {POETRY_ANTHOLOGY.map((p) => (
              <option key={p.id} value={p.id}>
                {p.dynasty}・{p.author}《{p.title}》
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setHardMode((v) => !v)
              setSeed((s) => s + 1)
            }}
            className={cn(
              'h-9 sm:h-8 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation',
              hardMode
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
            )}
            aria-pressed={hardMode}
          >
            {hardMode ? '干擾字 (+3)' : '標準拼句'}
          </button>

          <Button type="button" variant="outline" size="sm" onClick={pickRandomLine} className="h-9 sm:h-8 text-xs touch-manipulation">
            <Dices className="h-3.5 w-3.5" />
            隨機
          </Button>
        </div>
      </Card>

      <TilePuzzleSession
        key={`${poem.id}:${lineIdx}:${hardMode}:${seed}`}
        puzzle={puzzle}
        speechLang={speechLang}
        soundEffects={preferences.soundEffects}
        reciteRate={reciteRate}
        onComplete={(lexemeId, clean) => reviewWordSrs('poetry', lexemeId, clean ? 'good' : 'hard')}
        onNext={goNextLine}
      />
    </div>
  )
}

function TilePuzzleSession({
  puzzle,
  speechLang,
  soundEffects,
  reciteRate,
  onComplete,
  onNext,
}: {
  puzzle: ReturnType<typeof buildTilePuzzle>
  speechLang: string
  soundEffects: boolean
  reciteRate: number
  onComplete: (lexemeId: string, clean: boolean) => void
  onNext: () => void
}) {
  const [placedTileIds, setPlacedTileIds] = useState<string[]>([])
  const [hadMistake, setHadMistake] = useState(false)
  const [solved, setSolved] = useState(false)
  const [wrongFlashTileId, setWrongFlashTileId] = useState<string | null>(null)

  const usedSet = useMemo(() => new Set(placedTileIds), [placedTileIds])
  const tileById = useMemo(
    () => new Map(puzzle.tiles.map((t) => [t.id, t])),
    [puzzle.tiles],
  )

  const handlePickTile = (tileId: string) => {
    if (solved || usedSet.has(tileId)) return
    const tile = tileById.get(tileId)
    if (!tile) return
    const expectedChar = puzzle.targetHanzi[placedTileIds.length]
    if (tile.char === expectedChar) {
      const next = [...placedTileIds, tileId]
      setPlacedTileIds(next)
      setWrongFlashTileId(null)
      if (next.length === puzzle.targetHanzi.length) {
        setSolved(true)
        if (soundEffects) playCompleteSound()
        onComplete(puzzle.lexemeId, !hadMistake)
      } else if (soundEffects) {
        playCorrectSound()
      }
    } else {
      setHadMistake(true)
      setWrongFlashTileId(tileId)
      if (soundEffects) playErrorSound()
    }
  }

  const handleHintNext = () => {
    if (solved) return
    const expectedChar = puzzle.targetHanzi[placedTileIds.length]
    const match = puzzle.tiles.find((t) => !usedSet.has(t.id) && !t.isDistractor && t.char === expectedChar)
    if (match) {
      setHadMistake(true)
      handlePickTile(match.id)
    }
  }

  return (
    <div className="lichen-paper-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {puzzle.poem.dynasty}・{puzzle.poem.author}《{puzzle.poem.title}》 · {puzzle.lineIndex + 1}/{puzzle.poem.lines.length} 聯
        </span>
        <div className="flex items-center gap-1.5">
          {isSpeechSupported() && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => speakText(puzzle.line.text, 'zh-HK', reciteRate)}
                className="h-8 border-brand/40 text-xs text-brand hover:bg-brand-soft touch-manipulation"
              >
                <Volume2 className="h-3.5 w-3.5" />
                粵讀
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => speakText(puzzle.line.text, 'zh-TW', reciteRate)}
                className="h-8 text-xs touch-manipulation"
              >
                <Volume2 className="h-3.5 w-3.5" />
                國讀
              </Button>
            </>
          )}
          <span className="font-mono">
            {placedTileIds.length}/{puzzle.targetHanzi.length}
          </span>
        </div>
      </div>

      {/* Translation Cue */}
      <p className="rounded-xl border border-border bg-surface-raised/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground sm:px-3.5 sm:py-2.5">
        <span className="font-semibold text-foreground">白話線索：</span>
        {puzzle.line.translation}
      </p>

      {/* Target Slots */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-4 sm:px-4 sm:py-5">
        {puzzle.slots.map((slot, sIdx) => {
          if (!slot.isHanzi) {
            return (
              <span
                key={sIdx}
                className="mx-0.5 font-display text-lg text-muted-foreground select-none sm:mx-1 sm:text-xl"
              >
                {slot.char}
              </span>
            )
          }
          const placedId = placedTileIds[slot.hanziIndex]
          const placedTile = placedId ? tileById.get(placedId) : undefined
          const isCurrentSlot = !solved && slot.hanziIndex === placedTileIds.length
          return (
            <span
              key={sIdx}
              className={cn(
                'grid h-10 w-10 place-items-center rounded-lg border font-display text-lg font-bold transition-colors sm:h-11 sm:w-11 sm:text-xl',
                placedTile
                  ? 'border-teal/40 bg-teal-soft text-teal'
                  : isCurrentSlot
                    ? 'border-brand border-2 bg-brand-soft/50 text-brand'
                    : 'border-dashed border-border-strong bg-surface-raised/60 text-transparent',
              )}
            >
              {placedTile ? placedTile.char : '　'}
            </span>
          )
        })}
      </div>

      {/* Tactile Character Tiles */}
      {!solved ? (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-center gap-2">
            {puzzle.tiles.map((tile) => {
              const used = usedSet.has(tile.id)
              const flashing = wrongFlashTileId === tile.id
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={used}
                  onClick={() => handlePickTile(tile.id)}
                  className={cn(
                    'grid h-11 w-11 place-items-center rounded-xl border font-display text-lg font-bold shadow-xs transition-all cursor-pointer touch-manipulation sm:h-12 sm:w-12 sm:text-xl',
                    used
                      ? 'border-border/40 bg-surface-raised/40 text-muted-foreground/25 cursor-default shadow-none'
                      : flashing
                        ? 'animate-shake border-danger bg-danger-soft text-danger'
                        : 'border-border-strong bg-surface text-foreground hover:-translate-y-0.5 hover:border-brand hover:bg-brand-soft/40 active:translate-y-0',
                  )}
                >
                  {tile.char}
                </button>
              )
            })}
          </div>

          <div className="flex justify-center gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" onClick={handleHintNext} className="h-9 text-xs touch-manipulation">
              <Lightbulb className="h-3.5 w-3.5" />
              提示下一字
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPlacedTileIds([])}
              disabled={placedTileIds.length === 0}
              className="h-9 text-xs touch-manipulation"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重排
            </Button>
          </div>
        </div>
      ) : (
        <div className="animate-pop flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal/35 bg-teal-soft/55 p-4">
          <div className="space-y-0.5">
            <div className="font-display text-sm font-bold text-foreground">
              拼句成功！{speechLang === 'zh-HK' ? puzzle.line.jyutping : puzzle.line.pinyin}
            </div>
            {speechLang !== 'zh-HK' && (
              <p className="font-mono text-[11px] text-brand/85">粵拼：{puzzle.line.jyutping}</p>
            )}
            {puzzle.line.note && (
              <p className="text-xs text-muted-foreground">{puzzle.line.note}</p>
            )}
          </div>
          <Button type="button" onClick={onNext} className="lichen-solid-cta h-10 touch-manipulation">
            下一聯
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}

/* ========================================================================== */
/* Main PoetryStudio Container                                                */
/* ========================================================================== */

export function PoetryStudio({
  plugin,
  onStartDeck,
  onStartLevel,
  onOpenCards,
}: PoetryStudioProps) {
  const { getProgress, getDueIds, getLanguageOptions, setLanguageOption } = useAppStore()
  const progress = getProgress('poetry')
  const dueCount = getDueIds('poetry').length
  const options = getLanguageOptions('poetry', plugin.defaultOptions)
  const scheme = options.inputScheme ?? 'hanzi'
  const pronunciation = getPronunciation(options)
  const activeSpeechLang = speechLangForPronunciation(pronunciation)

  const handleSelectScheme = (nextScheme: string) => {
    setLanguageOption('poetry', 'inputScheme', nextScheme)
    if (isCantonesePoetryScheme(nextScheme) && pronunciation === 'mandarin') {
      setLanguageOption('poetry', 'pronunciation', 'cantonese')
    }
  }

  const [mode, setMode] = useState<PoetryStudioMode>('copy')
  const [fadeLevel, setFadeLevel] = useState<FadeLevel>('cue-first')
  const [selectedUnitId, setSelectedUnitId] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedPoemId, setSelectedPoemId] = useState<string>(POETRY_ANTHOLOGY[0]!.id)
  const [showPinyin, setShowPinyin] = useState(true)
  const [showNotes, setShowNotes] = useState(true)
  const [reciteRateIdx, setReciteRateIdx] = useState<number>(1) // default 0.9x poetry cadence
  const [mobileBookshelfOpen, setMobileBookshelfOpen] = useState(false)
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false)

  const reciteRate = RECITE_RATES[reciteRateIdx] ?? 0.9

  const selectedPoem = useMemo(
    () => POETRY_ANTHOLOGY.find((p) => p.id === selectedPoemId) ?? POETRY_ANTHOLOGY[0]!,
    [selectedPoemId],
  )

  const filteredPoems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return POETRY_ANTHOLOGY.filter((p) => {
      if (selectedUnitId !== 'all' && p.unitId !== selectedUnitId) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.dynasty.toLowerCase().includes(q) ||
        p.lines.some((l) => l.text.includes(q) || l.jyutping.toLowerCase().includes(q))
      )
    })
  }, [selectedUnitId, searchQuery])

  const masteredPoemsCount = useMemo(
    () =>
      POETRY_ANTHOLOGY.filter((p) =>
        p.lexemeIds.every((id) => (progress.mastery[id] ?? 0) >= 1),
      ).length,
    [progress.mastery],
  )

  const handleStepPoem = (delta: 1 | -1) => {
    const list = filteredPoems.length > 0 ? filteredPoems : POETRY_ANTHOLOGY
    const curIdx = list.findIndex((p) => p.id === selectedPoem.id)
    const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + list.length) % list.length
    setSelectedPoemId(list[nextIdx]!.id)
  }

  const activeSchemeLabel =
    SCHEME_OPTIONS.find((s) => s.value === scheme)?.label ?? '漢字直打'

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Mode Strip + Pronunciation & Input Scheme Switcher */}
      <Card className="p-2.5 sm:p-4 space-y-2.5 sm:space-y-3">
        {/* Mobile: sleek 1-row 5-mode pill bar (~40px). Desktop/sm+: descriptive 5-column cards */}
        <div className="grid grid-cols-5 gap-1 sm:gap-1.5">
          {STUDIO_MODES.map((m) => {
            const Icon = m.icon
            const active = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-xl border px-1.5 py-2 text-center transition-colors cursor-pointer touch-manipulation sm:items-start sm:px-3 sm:py-2.5 sm:text-left',
                  active
                    ? 'border-brand bg-brand-soft text-foreground'
                    : 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised/60',
                )}
                aria-pressed={active}
              >
                <div className="flex items-center gap-1 text-[11px] font-bold sm:gap-1.5 sm:text-xs">
                  <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-brand' : 'text-muted-foreground')} />
                  <span className={cn('hidden sm:inline', active && 'text-brand')}>{m.label}</span>
                  <span className={cn('sm:hidden', active && 'text-brand')}>{m.shortLabel}</span>
                </div>
                <span className="hidden text-[11px] text-muted-foreground line-clamp-1 sm:block">{m.desc}</span>
              </button>
            )
          })}
        </div>

        {/* Mobile Compact Quick Control Row: 1-tap 國/粵/雙 + expandable Input/Deck drawer */}
        <div className="flex items-center justify-between gap-2 border-t border-border pt-2 sm:hidden">
          <div className="inline-flex items-center gap-1" role="group" aria-label="快速切換國粵音">
            {(
              [
                { value: 'mandarin', label: '國' },
                { value: 'cantonese', label: '粵' },
                { value: 'both', label: '雙註' },
              ] as const
            ).map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setLanguageOption('poetry', 'pronunciation', p.value)}
                className={cn(
                  'h-7 rounded-full border px-2.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation',
                  pronunciation === p.value
                    ? 'border-brand bg-brand text-white'
                    : 'border-border bg-surface text-muted-foreground',
                )}
                aria-pressed={pronunciation === p.value}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMobileSettingsOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-surface-raised px-2.5 text-[11px] font-medium text-foreground cursor-pointer touch-manipulation"
            aria-expanded={mobileSettingsOpen}
          >
            <SlidersHorizontal className="h-3 w-3 text-muted-foreground" />
            <span className="max-w-[96px] truncate">{activeSchemeLabel}</span>
            <ChevronDown className={cn('h-3 w-3 transition-transform', mobileSettingsOpen && 'rotate-180')} />
          </button>
        </div>

        {/* Full Settings Row (always visible on sm+, toggleable on mobile) */}
        <div className={cn('space-y-2.5 border-t border-border pt-2.5 sm:pt-3', !mobileSettingsOpen && 'hidden sm:block')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
              <span className="text-xs font-semibold text-muted-foreground">注音與朗誦：</span>
              {(
                [
                  { value: 'mandarin', label: '國語拼音' },
                  { value: 'cantonese', label: '粵音粵拼' },
                  { value: 'both', label: '普粵雙註' },
                ] as const
              ).map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setLanguageOption('poetry', 'pronunciation', p.value)}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer',
                    pronunciation === p.value
                      ? 'border-brand bg-brand text-white'
                      : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={pronunciation === p.value}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onStartDeck('smart')}
                className="h-7 text-xs"
              >
                <Sparkles className="h-3 w-3 text-teal" />
                智慧混練
              </Button>
              {dueCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onStartDeck('due')}
                  className="h-7 border-brand/40 text-xs text-brand hover:bg-brand-soft"
                >
                  <RefreshCw className="h-3 w-3" />
                  到期複習 ({dueCount})
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onStartDeck('sprint')}
                className="h-7 text-xs"
              >
                <Zap className="h-3 w-3 text-amber" />
                60 秒衝刺
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenCards()}
                className="h-7 text-xs"
              >
                意象賞析卡
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">輸入方式：</span>
            {SCHEME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectScheme(opt.value)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer touch-manipulation',
                  scheme === opt.value
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                )}
                aria-pressed={scheme === opt.value}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Main Content Area by Mode */}
      {mode === 'copy' || mode === 'fade' ? (
        <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-[310px_1fr] lg:gap-5">
          {/* Mobile/Tablet 1-Row Compact Poem Switcher + Drawer Trigger (< lg) */}
          <div className="flex items-center gap-1.5 lg:hidden">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => handleStepPoem(-1)}
              aria-label="上一首詩詞"
              className="h-10 w-10 shrink-0 touch-manipulation"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            <button
              type="button"
              onClick={() => setMobileBookshelfOpen(true)}
              className="flex h-10 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-left shadow-xs transition-colors hover:border-border-strong cursor-pointer touch-manipulation"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Library className="h-4 w-4 shrink-0 text-brand" />
                <span className="truncate font-display text-sm font-bold text-foreground">
                  《{selectedPoem.title}》
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {selectedPoem.author}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                {selectedPoem.poemIndex + 1}/{POETRY_ANTHOLOGY.length} ▾
              </span>
            </button>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => handleStepPoem(1)}
              aria-label="下一首詩詞"
              className="h-10 w-10 shrink-0 touch-manipulation"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {/* Mobile Bookshelf Sheet Drawer (Radix Dialog) */}
          <Dialog.Root open={mobileBookshelfOpen} onOpenChange={setMobileBookshelfOpen}>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs" />
              <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-hidden rounded-t-2xl border-t border-border bg-surface p-4 shadow-xl focus:outline-none">
                <div className="mb-3 flex items-center justify-between">
                  <Dialog.Title className="font-display text-base font-bold text-foreground">
                    挑選古典詩詞（{POETRY_ANTHOLOGY.length} 首）
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <Button type="button" variant="ghost" size="icon" aria-label="關閉書目" className="h-8 w-8">
                      <X className="h-4 w-4" />
                    </Button>
                  </Dialog.Close>
                </div>
                <BookshelfList
                  pluginColor={plugin.color}
                  selectedPoemId={selectedPoem.id}
                  selectedUnitId={selectedUnitId}
                  searchQuery={searchQuery}
                  filteredPoems={filteredPoems}
                  masteredPoemsCount={masteredPoemsCount}
                  masteryMap={progress.mastery}
                  onSearchChange={setSearchQuery}
                  onUnitChange={setSelectedUnitId}
                  onSelectPoem={(id) => {
                    setSelectedPoemId(id)
                    setMobileBookshelfOpen(false)
                  }}
                  onOpenLevel={(lvl, focusId) => {
                    setMobileBookshelfOpen(false)
                    onStartLevel(lvl, focusId)
                  }}
                  selectedPoem={selectedPoem}
                  listMaxHeightClass="max-h-[52dvh]"
                />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          {/* Desktop Left Anthology Bookshelf (lg+) */}
          <Card className="hidden p-4 lg:block">
            <BookshelfList
              pluginColor={plugin.color}
              selectedPoemId={selectedPoem.id}
              selectedUnitId={selectedUnitId}
              searchQuery={searchQuery}
              filteredPoems={filteredPoems}
              masteredPoemsCount={masteredPoemsCount}
              masteryMap={progress.mastery}
              onSearchChange={setSearchQuery}
              onUnitChange={setSelectedUnitId}
              onSelectPoem={setSelectedPoemId}
              onOpenLevel={onStartLevel}
              selectedPoem={selectedPoem}
            />
          </Card>

          {/* Right Archival Poem Stage */}
          <PoemStage
            key={`${selectedPoem.id}:${mode}:${fadeLevel}`}
            poem={selectedPoem}
            plugin={plugin}
            mode={mode}
            fadeLevel={fadeLevel}
            onFadeLevelChange={setFadeLevel}
            onSwitchToFade={() => {
              setMode('fade')
              setFadeLevel('cue-first')
            }}
            onNextPoem={() => handleStepPoem(1)}
            options={options}
            showPinyin={showPinyin}
            showNotes={showNotes}
            reciteRate={reciteRate}
            onCycleReciteRate={() => setReciteRateIdx((i) => (i + 1) % RECITE_RATES.length)}
            onTogglePinyin={() => setShowPinyin((v) => !v)}
            onToggleNotes={() => setShowNotes((v) => !v)}
          />
        </div>
      ) : mode === 'couplet' ? (
        <CoupletArena options={options} reciteRate={reciteRate} />
      ) : mode === 'feihualing' ? (
        <FeihualingArena options={options} reciteRate={reciteRate} />
      ) : (
        <TileAssemblyArena selectedPoem={selectedPoem} speechLang={activeSpeechLang} reciteRate={reciteRate} />
      )}
    </div>
  )
}
