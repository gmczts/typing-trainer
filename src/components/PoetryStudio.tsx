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
 * Fully integrated with FSRS-6 SRS, daily activity tracking, Web Speech recitation,
 * Earshot wood tactile SFX, and all 6 input schemes (漢字直打 / 全拼 / 四大雙拼).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronRight,
  Dices,
  Eye,
  EyeOff,
  Feather,
  Flame,
  Grid2X2,
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Volume2,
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
} from '../core/poetryModes'
import type { DeckKind } from '../core/router'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../core/sound'
import { isSpeechSupported, speakText, stopSpeaking } from '../core/speech'
import type { LanguagePlugin } from '../core/types'
import { formatDuration, shuffle } from '../core/utils'
import { isShuangpinScheme } from '../languages/chinese/shuangpin'
import {
  POETRY_ANTHOLOGY,
  POETRY_UNITS_RAW,
  evaluatePoetryText,
  isCantonesePoetryScheme,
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
  { id: 'feihualing', label: '意象飛花令', shortLabel: '飛花令', desc: '以字會詩・聯想成網', icon: Flame },
  { id: 'tiles', label: '碎玉拼句', shortLabel: '拼句', desc: '免輸入法・節奏組詩', icon: Grid2X2 },
] as const

const FADE_LEVELS: readonly { id: FadeLevel; label: string; hint: string }[] = [
  { id: 'cue-first', label: 'Lv.1 留首字', hint: '保留每句首字作為提取線索' },
  { id: 'poetic-eye', label: 'Lv.2 詩眼遮罩', hint: '遮罩煉字與核心意象詞' },
  { id: 'blank', label: 'Lv.3 全篇盲默', hint: '僅留句格，可按 Tab 偷看一字' },
] as const

function inputPlaceholderFor(scheme: string): string {
  if (scheme === 'lichen-yue') return '依 LichenIME 粵語雙拼鍵位輸入本句…'
  if (scheme === 'jyutping') return '輸入粵拼 Jyutping（免空白，可帶 1–6 聲調）…'
  if (isShuangpinScheme(scheme)) return '依雙拼鍵位輸入本句…'
  if (scheme === 'quanpin') return '輸入漢語拼音（免空白）…'
  return '直接輸入詩句漢字（免打標點、相容繁簡）…'
}

function getPronunciation(options: Record<string, string>): PoetryPronunciation {
  const p = options.pronunciation
  if (p === 'cantonese' || p === 'both') return p
  return 'mandarin'
}

function speechLangForPronunciation(pron: PoetryPronunciation): string {
  return pron === 'cantonese' ? 'zh-HK' : 'zh-TW'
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
  onTogglePinyin,
  onToggleNotes,
}: PoemStageProps) {
  const {
    preferences,
    getProgress,
    toggleFavorite,
    recordPracticeSession,
  } = useAppStore()

  const progress = getProgress('poetry')
  const scheme = options.inputScheme ?? 'hanzi'
  const pronunciation = getPronunciation(options)
  const activeSpeechLang = speechLangForPronunciation(pronunciation)
  const showDualKeyboard = isShuangpinScheme(scheme) || scheme === 'lichen-yue'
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
  const startTimeRef = useRef<number | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const isComposingRef = useRef(false)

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

  const handleRecitePoem = useCallback(
    (langOverride?: string) => {
      const fullText = `${poem.title}。${poem.author}。${poem.lines.map((l) => l.text).join('')}`
      speakText(fullText, langOverride ?? activeSpeechLang, preferences.speechRate)
    },
    [poem, activeSpeechLang, preferences.speechRate],
  )

  const handleReciteLine = useCallback(
    (text: string, langOverride?: string) => {
      speakText(text, langOverride ?? activeSpeechLang, preferences.speechRate)
    },
    [activeSpeechLang, preferences.speechRate],
  )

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
      setCompletedLines(nextCompleted)
      setWrongLineIds(nextWrong)
      setErrorCount(nextErrors)
      setActiveLineIdx((i) => i + 1)
      setInputValue('')
      setPeekCount(0)
      if (preferences.soundEffects) {
        if (skipped) playErrorSound()
        else playCorrectSound()
      }
      window.requestAnimationFrame(() => inputRef.current?.focus())
    }
  }

  const handleInputChange = (val: string) => {
    if (finished) return
    if (startTimeRef.current === null && val.trim().length > 0) {
      startTimeRef.current = Date.now()
    }
    setInputValue(val)

    // Avoid firing premature mismatch/complete during active IME composition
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
    stopSpeaking()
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

  // Keyboard shortcuts inside stage: Alt+R recite current line, Tab peek char in fade mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR') {
        e.preventDefault()
        handleReciteLine(activeLine.text)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeLine.text, handleReciteLine])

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
    <div className="lichen-paper-card rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Poem Archival Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded border border-brand/45 bg-brand-soft px-1.5 py-0.5 font-display text-xs font-bold text-brand">
              {poem.dynasty}
            </span>
            <h2 className="font-display text-2xl font-bold tracking-wide text-foreground sm:text-[26px]">
              {poem.title}
            </h2>
            {poem.subtitle && (
              <span className="font-display text-sm text-muted-foreground">
                · {poem.subtitle}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">{poem.author}</span>
            <span>{poem.form}</span>
            {poem.rhyme && <span className="hidden sm:inline">押韻：{poem.rhyme}</span>}
          </div>
        </div>

        {/* Stage Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          {speechAvailable && pronunciation === 'both' ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleRecitePoem('zh-HK')}
                title="粵語朗誦全詩"
                className="h-8 text-xs"
              >
                <Volume2 className="h-3.5 w-3.5 text-brand" />
                <span>粵誦</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleRecitePoem('zh-TW')}
                title="國語朗誦全詩"
                className="h-8 text-xs"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>國誦</span>
              </Button>
            </>
          ) : speechAvailable ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleRecitePoem()}
              title={pronunciation === 'cantonese' ? '粵語朗誦全詩' : '國語朗誦全詩'}
              className="h-8 text-xs"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{pronunciation === 'cantonese' ? '粵語朗誦' : '朗誦'}</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant={showPinyin ? 'secondary' : 'outline'}
            size="sm"
            onClick={onTogglePinyin}
            className="h-8 text-xs"
            aria-pressed={showPinyin}
          >
            {pronunciation === 'cantonese' ? '粵拼' : pronunciation === 'both' ? '雙註' : '拼音'}
          </Button>
          <Button
            type="button"
            variant={showNotes ? 'secondary' : 'outline'}
            size="sm"
            onClick={onToggleNotes}
            className="h-8 text-xs"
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
            className={cn('h-8 w-8', poemFavorited && 'text-amber')}
          >
            <Star className={cn('h-4 w-4', poemFavorited && 'fill-current')} />
          </Button>
        </div>
      </div>

      {/* Progressive Fade Level Selector (only in fade mode) */}
      {mode === 'fade' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/70 p-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="消隱背誦難度">
            {FADE_LEVELS.map((lvl) => {
              const active = fadeLevel === lvl.id
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => onFadeLevelChange(lvl.id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:bg-surface hover:text-foreground',
                  )}
                  aria-pressed={active}
                >
                  {lvl.label}
                </button>
              )
            })}
          </div>
          <span className="px-2 text-xs text-muted-foreground">
            {FADE_LEVELS.find((l) => l.id === fadeLevel)?.hint}
          </span>
        </div>
      )}

      {/* Background Context Note (shown in copy mode or after completion) */}
      {(mode === 'copy' || finished) && showNotes && (
        <p className="rounded-xl border border-border bg-surface-raised/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">題解與背景：</span>
          {poem.background}
        </p>
      )}

      {/* Full Poem Stanza Sheet */}
      <div className="space-y-2.5">
        {poem.lines.map((line, lIdx) => {
          const isDone = completedLines.includes(lIdx)
          const isActive = !finished && lIdx === activeLineIdx
          const effectiveFade = isDone || finished ? 'none' : mode === 'fade' ? fadeLevel : 'none'
          const cells = buildVerseCells(line, effectiveFade)

          // In fade mode, allow peeking up to `peekCount` hidden Hanzi beyond `matchedHanzi`
          let hiddenSeenAfterMatched = 0

          return (
            <div
              key={`${poem.id}-line-${lIdx}`}
              onClick={() => {
                if (!finished && lIdx !== activeLineIdx) {
                  setActiveLineIdx(lIdx)
                  setInputValue('')
                  setPeekCount(0)
                  window.requestAnimationFrame(() => inputRef.current?.focus())
                }
              }}
              className={cn(
                'rounded-xl border px-4 py-3 transition-colors',
                isActive
                  ? 'border-brand/55 bg-surface shadow-xs'
                  : isDone
                    ? 'border-teal/25 bg-teal-soft/50'
                    : 'border-border/70 bg-surface/55 cursor-pointer hover:border-border-strong',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div
                  lang="zh-TW"
                  className="flex flex-wrap items-end gap-x-0.5 gap-y-2 font-display text-xl leading-relaxed tracking-wider sm:text-2xl"
                >
                  {cells.map((cell, cIdx) => {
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

                    const showRuby = showPinyin && (mode === 'copy' || isDone || finished || isMatched || isPeeked)

                    return (
                      <span
                        key={cIdx}
                        className="inline-flex flex-col items-center px-0.5"
                      >
                        {showRuby && (pronunciation === 'mandarin' || pronunciation === 'both') && (
                          <span className="mb-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                            {cell.pinyin ?? ''}
                          </span>
                        )}
                        {showRuby && (pronunciation === 'cantonese' || pronunciation === 'both') && (
                          <span
                            className={cn(
                              'mb-0.5 font-mono text-[10px] leading-none',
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
                            'inline-flex h-8 min-w-[1.25em] items-center justify-center rounded px-0.5 transition-colors',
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
                </div>

                <div className="flex shrink-0 items-center gap-1 pt-1">
                  {speechAvailable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleReciteLine(line.text)
                      }}
                      aria-label={`朗讀第 ${lIdx + 1} 聯`}
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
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

      {/* Active Typing Area OR Completion Summary */}
      {!finished ? (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              第 <strong className="font-mono text-foreground">{activeLineIdx + 1}</strong> / {poem.lines.length} 聯
              {scheme !== 'hanzi' && activeTyping.breakdown ? (
                <span className="ml-2 font-mono text-[11px] text-teal">
                  {activeTyping.breakdown}
                </span>
              ) : null}
            </span>
            <span className="font-mono">
              已對齊 {matchedHanzi} / {activeLine.text.replace(/[^\u4e00-\u9fff]/g, '').length} 字
            </span>
          </div>

          <div
            key={shakeKey}
            className={cn(
              'flex flex-col gap-2 sm:flex-row sm:items-center',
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
                'practice-input h-12 flex-1 font-display text-lg tracking-wider',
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
                  className="h-10 text-xs"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>提示一字</span>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => commitLineComplete(true)}
                className="h-10 text-xs"
              >
                跳過本聯
              </Button>
            </div>
          </div>

          {/* Interactive Shuangpin / Cantonese Double Jyutping keyboard */}
          {showDualKeyboard && keyboardProfile.kind !== 'none' && (
            <div className="pt-1">
              <InteractiveKeyboard
                profile={keyboardProfile}
                expectedKeys={evalResult.expectedKeys}
              />
            </div>
          )}
          {(pronunciation === 'cantonese' || pronunciation === 'both') && showPinyin && (
            <p className="text-[11px] text-muted-foreground">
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
              <Button type="button" onClick={onSwitchToFade} className="lichen-solid-cta">
                <EyeOff className="h-4 w-4" />
                進階：階梯消隱背誦
              </Button>
            )}
            <Button type="button" variant="outline" onClick={handleRestartPoem}>
              <RotateCcw className="h-3.5 w-3.5" />
              重練本首
            </Button>
            <Button type="button" variant="outline" onClick={onNextPoem}>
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
  speechLang: string
}

function CoupletArena({ options, speechLang }: CoupletArenaProps) {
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
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'next', label: '上句 → 續下句' },
              { id: 'prev', label: '下句 → 補上句' },
              { id: 'mixed', label: '雙向隨機' },
            ] as const
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDirection(d.id)}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                direction === d.id
                  ? 'border-transparent bg-primary text-primary-foreground'
                  : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
              )}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="篩選詩詞單元"
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
          >
            <option value="all">全部 60 首名篇</option>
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
            className="h-8 text-xs"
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
        speechLang={speechLang}
        soundEffects={preferences.soundEffects}
        speechRate={preferences.speechRate}
        onGrade={(lexemeId, quality) => reviewWordSrs('poetry', lexemeId, quality)}
        onRestart={() => setDeckSeed((s) => s + 1)}
      />
    </div>
  )
}

interface CoupletSessionProps {
  deck: ReturnType<typeof buildCoupletPrompts>
  options: Record<string, string>
  speechLang: string
  soundEffects: boolean
  speechRate: number
  onGrade: (lexemeId: string, quality: 'again' | 'good') => void
  onRestart: () => void
}

function CoupletSession({
  deck,
  options,
  speechLang,
  soundEffects,
  speechRate,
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
    <div className="lichen-paper-card rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Badge variant="brand">
            {current.direction === 'next' ? '上句 → 續寫下句' : '下句 → 補寫上句'}
          </Badge>
          <span>
            {current.poem.dynasty}・{current.poem.author}《{current.poem.title}》
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono">
          <span>
            第 {index + 1} / {deck.length} 題
          </span>
          {streak > 0 && <span className="font-bold text-brand">連對 {streak}</span>}
        </div>
      </div>

      <Progress value={Math.round((index / deck.length) * 100)} className="h-1.5" />

      {/* Couplet Display */}
      <div className="rounded-xl border border-border bg-surface p-5 text-center space-y-3">
        {current.direction === 'next' ? (
          <>
            <div lang="zh-TW" className="font-display text-2xl font-bold tracking-wider sm:text-3xl">
              {current.promptText}，
            </div>
            <div className="font-display text-xl tracking-widest text-muted-foreground sm:text-2xl">
              {revealed ? (
                <span className="text-brand font-bold">{current.answerText}</span>
              ) : (
                <span>{'□ '.repeat(current.answerText.replace(/[^\u4e00-\u9fff]/g, '').length).trim()}</span>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="font-display text-xl tracking-widest text-muted-foreground sm:text-2xl">
              {revealed ? (
                <span className="text-brand font-bold">{current.answerText}</span>
              ) : (
                <span>{'□ '.repeat(current.answerText.replace(/[^\u4e00-\u9fff]/g, '').length).trim()}</span>
              )}
            </div>
            <div lang="zh-TW" className="font-display text-2xl font-bold tracking-wider sm:text-3xl">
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

      <div key={shakeKey} className={cn('flex flex-col gap-2 sm:flex-row', shakeKey > 0 && hadMistake && 'animate-shake')}>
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
          className="practice-input h-12 flex-1 font-display text-lg tracking-wider"
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowGloss((v) => !v)}
            className="h-10 text-xs"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>譯意提示</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRevealed(true)}
            className="h-10 text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>看答案</span>
          </Button>
          {isSpeechSupported() && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => speakText(current.fullLineText, speechLang, speechRate)}
              aria-label="朗讀整聯"
              className="h-10 w-10"
            >
              <Volume2 className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => advance(false)}
            className="h-10 text-xs"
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

function FeihualingArena({ options, speechLang }: { options: Record<string, string>; speechLang: string }) {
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
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold">選擇飛花令字</h3>
            <p className="text-xs text-muted-foreground">
              以單一意象貫穿歷代名篇，強化橫向聯想記憶
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={pickRandomKeyword} className="h-8 text-xs">
            <Dices className="h-3.5 w-3.5" />
            隨機抽令
          </Button>
        </div>

        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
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
                  'flex flex-col items-center rounded-xl border px-2 py-2 transition-colors cursor-pointer',
                  active
                    ? 'border-brand bg-brand text-white shadow-xs'
                    : 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised',
                )}
              >
                <span className="font-display text-lg font-bold leading-none">{k.keyword}</span>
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
        speechLang={speechLang}
        soundEffects={preferences.soundEffects}
        speechRate={preferences.speechRate}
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
  speechLang: string
  soundEffects: boolean
  speechRate: number
  onGrade: (lexemeId: string, quality: 'again' | 'good') => void
  onReplay: () => void
  onRandomKeyword: () => void
}

function FeihualingSession({
  keyword,
  deck,
  options,
  speechLang,
  soundEffects,
  speechRate,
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
        <div className="flex justify-center gap-2">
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
    <div className="lichen-paper-card rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2.5">
          <span className="inline-grid h-8 w-8 place-items-center rounded-lg border-2 border-brand bg-brand-soft font-display text-base font-bold text-brand">
            {keyword}
          </span>
          <span>
            {current.poem.dynasty}・{current.poem.author}《{current.poem.title}》
          </span>
        </div>
        <span className="font-mono">
          第 {index + 1} / {deck.length} 令 · 已接 {score} 句
        </span>
      </div>

      <Progress value={Math.round((index / deck.length) * 100)} className="h-1.5" />

      <div className="rounded-xl border border-border bg-surface p-5 text-center space-y-3">
        {current.companionClause && current.companionPosition === 'before' && (
          <p className="font-display text-base text-muted-foreground">
            上句提示：{current.companionClause}，
          </p>
        )}

        <div lang="zh-TW" className="font-display text-2xl font-bold tracking-[0.2em] sm:text-3xl">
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
          <p className="font-display text-base text-muted-foreground">
            下句提示：，{current.companionClause}。
          </p>
        )}

        <p className="mx-auto max-w-xl text-xs text-muted-foreground">{current.translation}</p>
      </div>

      <div key={shakeKey} className={cn('flex flex-col gap-2 sm:flex-row', shakeKey > 0 && hadMistake && 'animate-shake')}>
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
          className="practice-input h-12 flex-1 font-display text-lg tracking-wider"
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRevealed(true)}
            className="h-10 text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            看句
          </Button>
          {isSpeechSupported() && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => speakText(current.clauseText, speechLang, speechRate)}
              aria-label="朗讀本句"
              className="h-10 w-10"
            >
              <Volume2 className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => advance(false)}
            className="h-10 text-xs"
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
}: {
  selectedPoem: EnrichedPoem
  speechLang: string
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
    <div className="space-y-4">
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground"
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
              'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
              hardMode
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
            )}
            aria-pressed={hardMode}
          >
            {hardMode ? '干擾字挑戰 (+3 字)' : '標準拼句'}
          </button>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={pickRandomLine} className="h-8 text-xs">
          <Dices className="h-3.5 w-3.5" />
          隨機名句
        </Button>
      </Card>

      <TilePuzzleSession
        key={`${poem.id}:${lineIdx}:${hardMode}:${seed}`}
        puzzle={puzzle}
        speechLang={speechLang}
        soundEffects={preferences.soundEffects}
        speechRate={preferences.speechRate}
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
  speechRate,
  onComplete,
  onNext,
}: {
  puzzle: ReturnType<typeof buildTilePuzzle>
  speechLang: string
  soundEffects: boolean
  speechRate: number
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
    <div className="lichen-paper-card rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {puzzle.poem.dynasty}・{puzzle.poem.author}《{puzzle.poem.title}》 · 第 {puzzle.lineIndex + 1} / {puzzle.poem.lines.length} 聯
        </span>
        <div className="flex items-center gap-2">
          {isSpeechSupported() && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => speakText(puzzle.line.text, speechLang, speechRate)}
              className="h-7 text-xs"
            >
              <Volume2 className="h-3.5 w-3.5" />
              聽讀音
            </Button>
          )}
          <span className="font-mono">
            {placedTileIds.length} / {puzzle.targetHanzi.length} 字
          </span>
        </div>
      </div>

      {/* Translation Cue */}
      <p className="rounded-xl border border-border bg-surface-raised/60 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <span className="font-semibold text-foreground">白話線索：</span>
        {puzzle.line.translation}
      </p>

      {/* Target Slots */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-5">
        {puzzle.slots.map((slot, sIdx) => {
          if (!slot.isHanzi) {
            return (
              <span
                key={sIdx}
                className="mx-1 font-display text-xl text-muted-foreground select-none"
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
                'grid h-11 w-11 place-items-center rounded-lg border font-display text-xl font-bold transition-colors',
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
                    'grid h-12 w-12 place-items-center rounded-xl border font-display text-xl font-bold shadow-xs transition-all cursor-pointer',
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
            <Button type="button" variant="outline" size="sm" onClick={handleHintNext} className="text-xs">
              <Lightbulb className="h-3.5 w-3.5" />
              提示下一字
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPlacedTileIds([])}
              disabled={placedTileIds.length === 0}
              className="text-xs"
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
          <Button type="button" onClick={onNext} className="lichen-solid-cta">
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
        p.lines.some((l) => l.text.includes(q))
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

  const handleNextPoem = () => {
    const list = filteredPoems.length > 0 ? filteredPoems : POETRY_ANTHOLOGY
    const curIdx = list.findIndex((p) => p.id === selectedPoem.id)
    const next = list[(curIdx + 1) % list.length] ?? POETRY_ANTHOLOGY[0]!
    setSelectedPoemId(next.id)
  }

  return (
    <div className="space-y-5">
      {/* Mode Strip + Input Scheme Switcher */}
      <Card className="p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
          {STUDIO_MODES.map((m) => {
            const Icon = m.icon
            const active = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  'flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-brand bg-brand-soft text-foreground'
                    : 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised/60',
                )}
                aria-pressed={active}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Icon className={cn('h-3.5 w-3.5', active ? 'text-brand' : 'text-muted-foreground')} />
                  <span className={cn(active && 'text-brand')}>{m.label}</span>
                </div>
                <span className="text-[11px] text-muted-foreground line-clamp-1">{m.desc}</span>
              </button>
            )
          })}
        </div>

        {/* Pronunciation + Input Scheme + Quick Actions Bar */}
        <div className="space-y-2.5 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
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
            {(
              [
                { value: 'hanzi', label: '漢字直打' },
                { value: 'jyutping', label: '粵拼全拼' },
                { value: 'lichen-yue', label: 'LichenIME 粵雙' },
                { value: 'quanpin', label: '國語全拼' },
                { value: 'flypy', label: '小鶴雙拼' },
                { value: 'zrm', label: '自然碼' },
                { value: 'mspy', label: '微軟雙拼' },
                { value: 'sogou', label: '搜狗雙拼' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectScheme(opt.value)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer',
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
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[310px_1fr]">
          {/* Left Anthology Bookshelf */}
          <Card className="p-4 space-y-3">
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
              indicatorStyle={{ backgroundColor: plugin.color }}
            />

            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜篇名、作者、名句…"
                className="h-8 pl-8 text-xs"
              />
            </div>

            {/* Unit Filter Pills */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setSelectedUnitId('all')}
                className={cn(
                  'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                  selectedUnitId === 'all'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-surface-raised text-muted-foreground hover:text-foreground',
                )}
              >
                全部
              </button>
              {POETRY_UNITS_RAW.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedUnitId(u.id)}
                  className={cn(
                    'rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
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
            <div className="thin-scroll max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
              {filteredPoems.map((p) => {
                const active = p.id === selectedPoem.id
                const practicedCount = p.lexemeIds.filter((id) => (progress.mastery[id] ?? 0) >= 1).length
                const allDone = practicedCount === p.lexemeIds.length
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPoemId(p.id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer',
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
                onClick={() => onStartLevel(selectedPoem.level, selectedPoem.lexemeIds[0])}
                className="font-semibold text-brand hover:underline cursor-pointer"
              >
                第 {selectedPoem.level} 課 →
              </button>
            </div>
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
            onNextPoem={handleNextPoem}
            options={options}
            showPinyin={showPinyin}
            showNotes={showNotes}
            onTogglePinyin={() => setShowPinyin((v) => !v)}
            onToggleNotes={() => setShowNotes((v) => !v)}
          />
        </div>
      ) : mode === 'couplet' ? (
        <CoupletArena options={options} speechLang={activeSpeechLang} />
      ) : mode === 'feihualing' ? (
        <FeihualingArena options={options} speechLang={activeSpeechLang} />
      ) : (
        <TileAssemblyArena selectedPoem={selectedPoem} speechLang={activeSpeechLang} />
      )}
    </div>
  )
}
