import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Grid2X2,
  Headphones,
  HelpCircle,
  Keyboard,
  Layers,
  PenLine,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react'
import { exportAnkiCsv, type AnkiExportScope } from '../core/ankiExport'
import type { DeckKind } from '../core/router'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../core/sound'
import { isSpeechSupported, speakText } from '../core/speech'
import { formatSrsInterval, previewSrsIntervals } from '../core/srs'
import type { LanguagePlugin, Lexeme, SrsAlgorithm, SrsQuality, WordSrsRecord } from '../core/types'
import { shuffle } from '../core/utils'
import { scriptFontClass } from '../lib/scriptFont'
import { useAppStore } from '../state/appStore'
import { ClozeDrillSession } from './modes/ClozeDrillSession'
import { MatchPairsSession } from './modes/MatchPairsSession'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { cn } from '../lib/utils'

type StudioMode = 'srs' | 'flashcard' | 'quiz' | 'cloze' | 'match' | 'wordbook'
type DeckSource = 'due' | 'wrong' | 'favorites' | 'lesson'
type WordBookFilter = 'favorites' | 'wrong' | 'learning'
type QuizDirection = 'word-to-meaning' | 'meaning-to-word' | 'audio-to-meaning'

export interface ReviewStudioProps {
  plugin: LanguagePlugin
  onStartDeck: (deckKind: DeckKind) => void
  onPracticeWord: (word: Lexeme) => void
}

function getChoiceGloss(word: Lexeme): string {
  return word.glosses.primary || word.phonetics.primary || word.typing.displayAnswer
}

function buildQuizOptions(target: Lexeme, pool: readonly Lexeme[]): Lexeme[] {
  const targetGloss = getChoiceGloss(target)
  const targetHead = target.script.text.trim().toLowerCase()
  const seenGloss = new Set<string>([targetGloss])
  const seenHead = new Set<string>([targetHead])
  const distractors: Lexeme[] = []

  const sameUnitPos = shuffle(
    pool.filter(
      (w) =>
        w.id !== target.id &&
        w.unitId === target.unitId &&
        Boolean(target.glosses.pos?.raw) &&
        w.glosses.pos?.raw === target.glosses.pos?.raw,
    ),
  )
  const sameUnit = shuffle(pool.filter((w) => w.id !== target.id && w.unitId === target.unitId))
  const samePos = shuffle(
    pool.filter(
      (w) =>
        w.id !== target.id &&
        Boolean(target.glosses.pos?.raw) &&
        w.glosses.pos?.raw === target.glosses.pos?.raw,
    ),
  )
  const rest = shuffle(pool.filter((w) => w.id !== target.id))

  for (const bucket of [sameUnitPos, sameUnit, samePos, rest]) {
    for (const cand of bucket) {
      if (distractors.length >= 3) break
      const g = getChoiceGloss(cand)
      const h = cand.script.text.trim().toLowerCase()
      if (!g || !h || seenGloss.has(g) || seenHead.has(h)) continue
      seenGloss.add(g)
      seenHead.add(h)
      distractors.push(cand)
    }
    if (distractors.length >= 3) break
  }

  return shuffle([target, ...distractors])
}

interface FlashcardSessionProps {
  plugin: LanguagePlugin
  initialWords: Lexeme[]
  favoriteSet: Set<string>
  srsMap: Record<string, WordSrsRecord>
  srsAlgorithm: SrsAlgorithm
  speechAvailable: boolean
  speechRate: number
  onToggleFavorite: (wordId: string) => void
  onRate: (wordId: string, quality: SrsQuality) => void
}

function FlashcardSession({
  plugin,
  initialWords,
  favoriteSet,
  srsMap,
  srsAlgorithm,
  speechAvailable,
  speechRate,
  onToggleFavorite,
  onRate,
}: FlashcardSessionProps) {
  const { getLanguageOptions, preferences } = useAppStore()
  const typingOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )
  const effectiveSpeechLang = plugin.resolveSpeechLang?.(typingOptions) ?? plugin.speechLang
  const [order, setOrder] = useState<Lexeme[]>(() => initialWords)
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [reverseSide, setReverseSide] = useState(false)
  const [nowTs, setNowTs] = useState(() => Date.now())

  const current = order[index] ?? null

  const prev = useCallback(() => {
    if (order.length === 0) return
    setFlipped(false)
    setNowTs(Date.now())
    setIndex((i) => (i - 1 + order.length) % order.length)
  }, [order.length])

  const next = useCallback(() => {
    if (order.length === 0) return
    setFlipped(false)
    setNowTs(Date.now())
    setIndex((i) => (i + 1) % order.length)
  }, [order.length])

  const rate = useCallback(
    (quality: SrsQuality) => {
      if (!current) return
      if (preferences.soundEffects) {
        if (quality === 'again') {
          playErrorSound()
        } else {
          playCorrectSound()
        }
      }
      onRate(current.id, quality)
      setFlipped(false)
      setNowTs(Date.now())
      if (order.length > 1) {
        setIndex((i) => (i + 1) % order.length)
      }
    },
    [current, onRate, order.length, preferences.soundEffects],
  )

  const nextIntervals = useMemo(() => {
    if (!current) return null
    return previewSrsIntervals(srsMap[current.id], nowTs, srsAlgorithm)
  }, [current, srsMap, nowTs, srsAlgorithm])

  useEffect(() => {
    if (!current) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
      ) {
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        setFlipped((f) => !f)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      } else if (e.key === '1') {
        e.preventDefault()
        rate('again')
      } else if (e.key === '2') {
        e.preventDefault()
        rate('hard')
      } else if (e.key === '3') {
        e.preventDefault()
        rate('good')
      } else if (e.key === '4') {
        e.preventDefault()
        rate('easy')
      } else if ((e.key === 'r' || e.key === 'R') && speechAvailable) {
        e.preventDefault()
        speakText(current.script.text, effectiveSpeechLang, speechRate)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current, prev, next, rate, speechAvailable, effectiveSpeechLang, speechRate])

  if (!current) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm font-medium">此詞組目前沒有詞條</p>
        <p className="mt-1 text-xs text-muted-foreground">
          請選擇其他複習來源，或切換至「指定課程」練習。
        </p>
      </Card>
    )
  }

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground">
          第 {index + 1} / {order.length} 張 · 空白鍵翻面 · ←/→ 切換
          {speechAvailable ? ' · R 朗讀' : ''}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant={reverseSide ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => {
              setReverseSide((r) => !r)
              setFlipped(false)
            }}
            title="切換正面顯示詞頭或中文釋義（主動回想）"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {reverseSide ? '釋義優先' : '詞頭優先'}
          </Button>
          {speechAvailable && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => speakText(current.script.text, effectiveSpeechLang, speechRate)}
              aria-label={`朗讀 ${current.script.text}`}
            >
              <Volume2 className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onToggleFavorite(current.id)}
            aria-label={favoriteSet.has(current.id) ? '取消收藏' : '加入收藏'}
          >
            <Star
              className={cn(
                'h-4 w-4',
                favoriteSet.has(current.id) ? 'fill-amber text-amber' : 'text-muted-foreground',
              )}
            />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setOrder((prevOrder) => shuffle(prevOrder))
              setIndex(0)
              setFlipped(false)
            }}
          >
            <Shuffle className="h-3.5 w-3.5" />
            洗牌
          </Button>
        </div>
      </div>

      <div className="flip-scene mx-auto max-w-xl">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl"
          aria-label={flipped ? '翻回正面' : '翻看完整解答'}
        >
          <div className={cn('flip-card h-72 sm:h-80', flipped && 'flipped')}>
            <div className="flip-face flex flex-col items-center justify-center rounded-2xl border border-border bg-surface-raised/65 p-6 text-center">
              <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
                {reverseSide && <Badge variant="brand">看義回想</Badge>}
                {current.glosses.pos && (
                  <Badge variant="secondary">{current.glosses.pos.label}</Badge>
                )}
              </div>
              {reverseSide ? (
                <>
                  <div className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-snug max-w-md">
                    {getChoiceGloss(current)}
                  </div>
                  {current.glosses.secondary && (
                    <p className="mt-2 max-w-md text-xs text-muted-foreground line-clamp-2">
                      {current.glosses.secondary}
                    </p>
                  )}
                  <p className="mt-6 text-xs text-muted-foreground">
                    先在心中說出目標詞與讀音，再按空白鍵翻面核對
                  </p>
                </>
              ) : (
                <>
                  <div
                    lang={current.script.lang}
                    className={cn(
                      'text-4xl sm:text-5xl font-bold tracking-tight text-foreground',
                      scriptFontClass(current.script.lang),
                    )}
                  >
                    {current.script.text}
                  </div>
                  {current.script.senseTag && (
                    <Badge variant="outline" className="mt-3">
                      {current.script.senseTag}
                    </Badge>
                  )}
                  <p className="mt-6 text-xs text-muted-foreground">
                    點擊卡片或按空白鍵翻看讀音與釋義
                  </p>
                </>
              )}
            </div>

            <div className="flip-face back flex flex-col justify-between overflow-y-auto thin-scroll rounded-2xl border border-brand/30 bg-surface p-6">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span lang={current.script.lang} className="text-2xl font-bold">
                    {current.script.text}
                  </span>
                  {current.phonetics.primary && (
                    <span className="font-mono text-lg font-semibold text-brand">
                      {current.phonetics.primary}
                    </span>
                  )}
                </div>
                {current.glosses.primary && (
                  <p className="text-base font-medium text-foreground">{current.glosses.primary}</p>
                )}
                {current.glosses.secondary && (
                  <p className="text-xs text-muted-foreground">{current.glosses.secondary}</p>
                )}
                {(() => {
                  const activeTyping = plugin.resolveTyping?.(current, typingOptions) ?? current.typing
                  return activeTyping.breakdown ? (
                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-surface-raised px-2.5 py-1 font-mono text-xs text-muted-foreground">
                      拆鍵：{activeTyping.breakdown}
                    </div>
                  ) : null
                })()}
                {current.example && (
                  <div className="rounded-lg bg-surface-raised/70 p-2.5 text-xs space-y-0.5">
                    <div lang={current.script.lang} className="font-medium">
                      {current.example.text}
                    </div>
                    {current.example.translation && (
                      <div className="text-muted-foreground">{current.example.translation}</div>
                    )}
                  </div>
                )}
                {current.linguisticNote && (
                  <div className="rounded-lg border border-border bg-surface-raised/50 p-2.5 text-xs">
                    <span className="font-semibold text-indigo">
                      [{current.linguisticNote.badge}]
                    </span>{' '}
                    {current.linguisticNote.body}
                  </div>
                )}
              </div>
            </div>
          </div>
        </button>
      </div>

      <div className="mx-auto max-w-xl space-y-3">
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              {
                q: 'again' as const,
                label: '重來',
                keyHint: '1',
                cls: 'border-danger/35 text-danger hover:bg-danger-soft',
              },
              {
                q: 'hard' as const,
                label: '困難',
                keyHint: '2',
                cls: 'border-amber/40 text-amber hover:bg-amber-soft',
              },
              {
                q: 'good' as const,
                label: '記得',
                keyHint: '3',
                cls: 'border-teal/40 text-teal hover:bg-teal-soft',
              },
              {
                q: 'easy' as const,
                label: '簡單',
                keyHint: '4',
                cls: 'border-brand/40 text-brand hover:bg-brand-soft',
              },
            ]
          ).map((btn) => (
            <button
              key={btn.q}
              type="button"
              onClick={() => rate(btn.q)}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border bg-surface px-2 py-2 text-center transition-colors cursor-pointer',
                btn.cls,
              )}
            >
              <span className="text-xs font-semibold">
                {btn.label} <span className="font-mono opacity-70">({btn.keyHint})</span>
              </span>
              {nextIntervals && (
                <span className="mt-0.5 font-mono text-[10px] opacity-80">
                  {formatSrsInterval(nextIntervals[btn.q])}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="outline" size="sm" onClick={prev}>
            <ChevronLeft className="h-4 w-4" />
            上一張
          </Button>
          <span className="font-mono text-[11px] text-muted-foreground">
            排程：{srsAlgorithm === 'fsrs' ? 'FSRS-6' : 'SM-2'}
          </span>
          <Button type="button" variant="outline" size="sm" onClick={next}>
            下一張
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  )
}

interface QuizSessionProps {
  plugin: LanguagePlugin
  initialWords: Lexeme[]
  speechAvailable: boolean
  speechRate: number
  onRate: (wordId: string, quality: 'again' | 'good') => void
}

function QuizSession({
  plugin,
  initialWords,
  speechAvailable,
  speechRate,
  onRate,
}: QuizSessionProps) {
  const { getLanguageOptions, preferences } = useAppStore()
  const langOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )
  const effectiveSpeechLang = plugin.resolveSpeechLang?.(langOptions) ?? plugin.speechLang
  const [direction, setDirection] = useState<QuizDirection>('word-to-meaning')
  const [deck, setDeck] = useState<Lexeme[]>(() => shuffle(initialWords))
  const [index, setIndex] = useState(0)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [done, setDone] = useState(false)

  const current = deck[index] ?? null

  const options = useMemo(() => {
    if (!current) return []
    return buildQuizOptions(current, plugin.words)
  }, [current, plugin.words])

  // Auto-play audio for listening quiz questions
  useEffect(() => {
    if (direction !== 'audio-to-meaning' || !current || done || !speechAvailable) return
    speakText(current.script.text, effectiveSpeechLang, speechRate)
  }, [direction, current, done, speechAvailable, effectiveSpeechLang, speechRate])

  const handlePick = useCallback(
    (option: Lexeme) => {
      if (!current || pickedId !== null) return
      setPickedId(option.id)
      const isCorrect = option.id === current.id
      if (isCorrect) {
        if (preferences.soundEffects) playCorrectSound()
        setCorrectCount((c) => c + 1)
        onRate(current.id, 'good')
      } else {
        if (preferences.soundEffects) playErrorSound()
        onRate(current.id, 'again')
      }
    },
    [current, pickedId, onRate, preferences.soundEffects],
  )

  const handleNext = useCallback(() => {
    if (pickedId === null) return
    if (index + 1 >= deck.length) {
      if (preferences.soundEffects) playCompleteSound()
      setDone(true)
    } else {
      setIndex((i) => i + 1)
      setPickedId(null)
    }
  }, [pickedId, index, deck.length, preferences.soundEffects])

  const restartWithDirection = (nextDir: QuizDirection) => {
    setDirection(nextDir)
    setDeck(shuffle(initialWords))
    setIndex(0)
    setPickedId(null)
    setCorrectCount(0)
    setDone(false)
  }

  const restart = () => restartWithDirection(direction)

  useEffect(() => {
    if (!current || done) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
      ) {
        return
      }
      if ((e.key === 'r' || e.key === 'R') && speechAvailable) {
        e.preventDefault()
        speakText(current.script.text, effectiveSpeechLang, speechRate)
        return
      }
      if (pickedId === null) {
        const idx = Number(e.key) - 1
        if (idx >= 0 && idx < options.length && options[idx]) {
          e.preventDefault()
          handlePick(options[idx])
        }
      } else if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault()
        handleNext()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    current,
    done,
    pickedId,
    options,
    handlePick,
    handleNext,
    speechAvailable,
    effectiveSpeechLang,
    speechRate,
  ])

  if (deck.length === 0) {
    return (
      <Card className="p-10 text-center">
        <p className="text-sm font-medium">此詞組目前沒有可測驗的詞條</p>
        <p className="mt-1 text-xs text-muted-foreground">
          請選擇其他來源或指定課程開始測驗。
        </p>
      </Card>
    )
  }

  if (done) {
    const dirLabel =
      direction === 'word-to-meaning'
        ? '看詞選義'
        : direction === 'meaning-to-word'
          ? '看義選詞'
          : '聽音選義'
    return (
      <Card className="mx-auto max-w-lg p-6 text-center space-y-4">
        <Badge variant="teal">{dirLabel} · 測驗完成</Badge>
        <h3 className="font-display text-2xl font-bold">
          答對 {correctCount} / {deck.length} 題（{Math.round((correctCount / deck.length) * 100)}%）
        </h3>
        <p className="text-xs text-muted-foreground">
          所有作答結果已同步更新至間隔重複（SRS）排程。
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Button type="button" onClick={restart}>
            <RotateCcw className="h-4 w-4" />
            再測一次
          </Button>
          {direction !== 'meaning-to-word' && (
            <Button
              type="button"
              variant="outline"
              onClick={() => restartWithDirection('meaning-to-word')}
            >
              換練看義選詞
            </Button>
          )}
        </div>
      </Card>
    )
  }

  if (!current) return null

  const answered = pickedId !== null

  return (
    <Card className="mx-auto max-w-xl p-5 sm:p-6 space-y-5">
      {/* Quiz Direction Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-raised p-0.5">
          {(
            [
              { id: 'word-to-meaning', label: '看詞選義', disabled: false },
              { id: 'meaning-to-word', label: '看義選詞', disabled: false },
              { id: 'audio-to-meaning', label: '聽音選義', disabled: !speechAvailable },
            ] as const
          ).map((dir) => {
            const active = direction === dir.id
            return (
              <button
                key={dir.id}
                type="button"
                disabled={dir.disabled}
                onClick={() => restartWithDirection(dir.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                  active
                    ? 'bg-surface text-foreground font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {dir.label}
              </button>
            )
          })}
        </div>

        <span className="font-mono text-xs text-muted-foreground">
          {index + 1}/{deck.length} · 答對 {correctCount} · 1–4 作答
        </span>
      </div>

      {/* Prompt Card */}
      <div className="rounded-2xl border border-border bg-surface-raised/60 p-6 text-center">
        {direction === 'word-to-meaning' && (
          <>
            <div className="flex items-center justify-center gap-2">
              <span
                lang={current.script.lang}
                className={cn(
                  'text-3xl sm:text-4xl font-bold',
                  scriptFontClass(current.script.lang),
                )}
              >
                {current.script.text}
              </span>
              {speechAvailable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => speakText(current.script.text, effectiveSpeechLang, speechRate)}
                  aria-label={`朗讀 ${current.script.text}`}
                >
                  <Volume2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            {current.phonetics.primary && (
              <div className="mt-2 font-mono text-base font-semibold text-brand">
                {current.phonetics.primary}
              </div>
            )}
            {current.glosses.pos && (
              <Badge variant="secondary" className="mt-2">
                {current.glosses.pos.label}
              </Badge>
            )}
          </>
        )}

        {direction === 'meaning-to-word' && (
          <>
            <Badge variant="brand" className="mb-2">
              看義選詞
            </Badge>
            <div className="text-xl sm:text-2xl font-bold text-foreground leading-snug">
              {getChoiceGloss(current)}
            </div>
            {current.glosses.secondary && (
              <p className="mt-1.5 text-xs text-muted-foreground">{current.glosses.secondary}</p>
            )}
            {current.glosses.pos && (
              <Badge variant="secondary" className="mt-2.5">
                {current.glosses.pos.label}
              </Badge>
            )}
          </>
        )}

        {direction === 'audio-to-meaning' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-center">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => speakText(current.script.text, effectiveSpeechLang, speechRate)}
                className="gap-2 border-brand/35"
              >
                <Headphones className="h-4 w-4 text-brand" />
                播放題目發音 (R)
              </Button>
            </div>
            {answered ? (
              <div className="pt-1">
                <div
                  lang={current.script.lang}
                  className={cn('text-2xl font-bold', scriptFontClass(current.script.lang))}
                >
                  {current.script.text}
                </div>
                {current.phonetics.primary && (
                  <div className="mt-0.5 font-mono text-sm font-semibold text-brand">
                    {current.phonetics.primary}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                聆聽發音並選出對應的中文釋義，作答後揭曉詞頭與音標。
              </p>
            )}
          </div>
        )}
      </div>

      {/* Options */}
      <div className="grid grid-cols-1 gap-2.5">
        {options.map((opt, idx) => {
          const isTarget = opt.id === current.id
          const isPicked = opt.id === pickedId

          let stateClass =
            'border-border bg-surface hover:border-border-strong hover:bg-surface-raised'
          if (answered) {
            if (isTarget) {
              stateClass = 'border-teal bg-teal-soft text-teal font-semibold'
            } else if (isPicked && !isTarget) {
              stateClass = 'border-danger bg-danger-soft text-danger'
            } else {
              stateClass = 'border-border bg-surface opacity-55'
            }
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered}
              onClick={() => handlePick(opt)}
              className={cn(
                'flex min-h-12 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors cursor-pointer disabled:cursor-default',
                stateClass,
              )}
            >
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current/25 font-mono text-xs font-bold">
                {idx + 1}
              </span>
              {direction === 'meaning-to-word' ? (
                <span className="flex flex-1 flex-wrap items-baseline gap-2 leading-snug">
                  <span
                    lang={opt.script.lang}
                    className={cn('text-base font-bold', scriptFontClass(opt.script.lang))}
                  >
                    {opt.script.text}
                  </span>
                  {answered && opt.phonetics.primary && (
                    <span className="font-mono text-xs opacity-80">{opt.phonetics.primary}</span>
                  )}
                </span>
              ) : (
                <span className="flex-1 leading-snug">{getChoiceGloss(opt)}</span>
              )}
              {answered && isTarget && <Check className="h-4 w-4 shrink-0" />}
              {answered && isPicked && !isTarget && <X className="h-4 w-4 shrink-0" />}
            </button>
          )
        })}
      </div>

      {answered && (
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-xs text-muted-foreground">
            {pickedId === current.id
              ? '答對了！已更新複習排程'
              : direction === 'meaning-to-word'
                ? `正確答案：${current.script.text}${current.phonetics.primary ? ` (${current.phonetics.primary})` : ''}`
                : `正確釋義：${getChoiceGloss(current)}`}
          </span>
          <Button type="button" onClick={handleNext}>
            {index + 1 >= deck.length ? '查看結果' : '下一題 (Enter)'}
          </Button>
        </div>
      )}
    </Card>
  )
}

export function ReviewStudio({ plugin, onStartDeck, onPracticeWord }: ReviewStudioProps) {
  const {
    getProgress,
    getDueIds,
    getLanguageOptions,
    toggleFavorite,
    reviewWordSrs,
    preferences,
    customDeconstructions,
  } = useAppStore()
  const progress = getProgress(plugin.id)
  const langOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )
  const effectiveSpeechLang = plugin.resolveSpeechLang?.(langOptions) ?? plugin.speechLang
  const srsAlgorithm: SrsAlgorithm = preferences.srsAlgorithm ?? 'fsrs'
  const speechAvailable = isSpeechSupported()
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  const wordById = useMemo(() => {
    const map = new Map<string, Lexeme>()
    for (const w of plugin.words) map.set(w.id, w)
    return map
  }, [plugin.words])

  const dueIds = getDueIds(plugin.id)
  const dueWords = useMemo(
    () => dueIds.map((id) => wordById.get(id)).filter((w): w is Lexeme => w !== undefined),
    [dueIds, wordById],
  )

  const wrongWords = useMemo(() => {
    return Object.entries(progress.wrongWords)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => wordById.get(id))
      .filter((w): w is Lexeme => w !== undefined)
  }, [progress.wrongWords, wordById])

  const favoriteWords = useMemo(
    () =>
      progress.favorites
        .map((id) => wordById.get(id))
        .filter((w): w is Lexeme => w !== undefined),
    [progress.favorites, wordById],
  )

  const learningWords = useMemo(
    () => plugin.words.filter((w) => (progress.mastery[w.id] ?? 0) === 1),
    [plugin.words, progress.mastery],
  )

  const favoriteSet = useMemo(() => new Set(progress.favorites), [progress.favorites])

  const [mode, setMode] = useState<StudioMode>('srs')
  const [deckSource, setDeckSource] = useState<DeckSource>(() =>
    dueWords.length > 0 ? 'due' : 'lesson',
  )

  // Tier + Lesson selector (replaces the old 600-option flat <select>)
  const [selectedUnitId, setSelectedUnitId] = useState<string>(() => plugin.units[0]?.id ?? '')
  const activeUnit = useMemo(
    () => plugin.units.find((u) => u.id === selectedUnitId) ?? plugin.units[0],
    [plugin.units, selectedUnitId],
  )
  const [selectedLesson, setSelectedLesson] = useState<number>(
    () => activeUnit?.levelStart ?? 1,
  )

  const handleSelectUnit = (unitId: string) => {
    setSelectedUnitId(unitId)
    const unit = plugin.units.find((u) => u.id === unitId)
    if (unit) {
      setSelectedLesson(unit.levelStart)
    }
  }

  const lessonWords = useMemo(
    () => plugin.words.filter((w) => w.level === selectedLesson),
    [plugin.words, selectedLesson],
  )

  const sourceWords = useMemo<Lexeme[]>(() => {
    if (deckSource === 'due') return dueWords
    if (deckSource === 'wrong') return wrongWords
    if (deckSource === 'favorites') return favoriteWords
    return lessonWords
  }, [deckSource, dueWords, wrongWords, favoriteWords, lessonWords])

  const [wbFilter, setWbFilter] = useState<WordBookFilter>('favorites')

  const unitLessons = useMemo(() => {
    if (!activeUnit) return []
    const list: number[] = []
    for (let l = activeUnit.levelStart; l <= activeUnit.levelEnd; l++) {
      list.push(l)
    }
    return list
  }, [activeUnit])

  const wordbookList =
    wbFilter === 'favorites'
      ? favoriteWords
      : wbFilter === 'wrong'
        ? wrongWords
        : learningWords

  const sessionKey = `${plugin.id}:${deckSource}:${deckSource === 'lesson' ? selectedLesson : 'all'}`

  const handleRate = useCallback(
    (wordId: string, quality: SrsQuality) => {
      reviewWordSrs(plugin.id, wordId, quality)
    },
    [plugin.id, reviewWordSrs],
  )

  const handleExportAnki = useCallback(
    (scope: AnkiExportScope) => {
      const res = exportAnkiCsv(plugin, progress, {
        scope,
        deconstructions: customDeconstructions,
      })
      if (res.count === 0) {
        setExportNotice('目前範圍尚無可匯出的詞條。')
        return
      }
      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = res.filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setExportNotice(`已匯出 ${res.count} 筆詞條至 ${res.filename}（UTF-8 CSV，可直接匯入 Anki）`)
    },
    [plugin, progress, customDeconstructions],
  )

  const handleToggleFav = useCallback(
    (wordId: string) => {
      toggleFavorite(plugin.id, wordId)
    },
    [plugin.id, toggleFavorite],
  )

  return (
    <div className="space-y-5">
      {/* Sub-mode Switcher (6 learning modes) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 rounded-xl border border-border bg-surface-raised p-1">
        {(
          [
            { id: 'srs', label: '間隔重複', icon: RefreshCw, badge: dueWords.length },
            { id: 'flashcard', label: '翻面閃卡', icon: Layers, badge: 0 },
            { id: 'quiz', label: '多向測驗', icon: HelpCircle, badge: 0 },
            { id: 'cloze', label: '語境填空', icon: PenLine, badge: 0 },
            { id: 'match', label: '雙語配對', icon: Grid2X2, badge: 0 },
            {
              id: 'wordbook',
              label: '詞條簿',
              icon: BookMarked,
              badge: favoriteWords.length + wrongWords.length,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon
          const active = mode === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer [@media(pointer:coarse)]:min-h-10',
                active
                  ? 'bg-surface text-foreground font-bold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              aria-pressed={active}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.id === 'srs' && item.badge > 0 && (
                <Badge variant="brand" className="h-5 px-1.5 text-[10px]">
                  {item.badge}
                </Badge>
              )}
            </button>
          )
        })}
      </div>

      {/* Mode 1: SRS Overview & Direct Typing Decks */}
      {mode === 'srs' && (
        <div className="space-y-4">
          {/* Smart Daily Mixed Workout Banner */}
          <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-brand/25 bg-surface">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="brand">每日智慧混練</Badge>
                <span className="font-mono text-xs text-muted-foreground">15 詞自動配比</span>
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold">
                到期詞＋弱點錯詞＋前線新詞，一次打通記憶迴路
              </h3>
              <p className="text-xs text-muted-foreground">
                不知今天該練哪課？系統依 FSRS-6 記憶狀態自動挑選 15 詞，亦可直接切入「語境填空」或「雙語配對」。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button type="button" onClick={() => onStartDeck('smart')}>
                <Sparkles className="h-4 w-4" />
                開始每日混練
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setMode('cloze')}>
                <PenLine className="h-3.5 w-3.5" />
                語境填空
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setMode('match')}>
                <Grid2X2 className="h-3.5 w-3.5" />
                雙語配對
              </Button>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Card className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant={dueWords.length > 0 ? 'brand' : 'secondary'}>間隔重複到期</Badge>
                  <span className="font-mono text-2xl font-bold">{dueWords.length}</span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold">今日到期複習</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  根據記憶曲線自動排程，優先鞏固即將遺忘的詞條。
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  disabled={dueWords.length === 0}
                  onClick={() => onStartDeck('due')}
                  className="w-full"
                >
                  <Keyboard className="h-4 w-4" />
                  開始打字複習（{dueWords.length}）
                </Button>
                {dueWords.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDeckSource('due')
                        setMode('flashcard')
                      }}
                    >
                      翻面閃卡
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDeckSource('due')
                        setMode('quiz')
                      }}
                    >
                      多向測驗
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDeckSource('due')
                        setMode('cloze')
                      }}
                    >
                      語境填空
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setDeckSource('due')
                        setMode('match')
                      }}
                    >
                      雙語配對
                    </Button>
                  </div>
                )}
              </div>
            </Card>

            <Card className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant={wrongWords.length > 0 ? 'destructive' : 'secondary'}>
                    弱點強化
                  </Badge>
                  <span className="font-mono text-2xl font-bold">{wrongWords.length}</span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold">曾答錯詞條</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  集中重練最容易出錯的詞彙，消除鍵位與拼寫盲區。
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={wrongWords.length === 0}
                  onClick={() => onStartDeck('wrong')}
                  className="w-full"
                >
                  <Keyboard className="h-4 w-4" />
                  打字重練錯詞（{wrongWords.length}）
                </Button>
                {wrongWords.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setWbFilter('wrong')
                      setMode('wordbook')
                    }}
                  >
                    檢視錯詞清單
                  </Button>
                )}
              </div>
            </Card>

            <Card className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant={favoriteWords.length > 0 ? 'amber' : 'secondary'}>個人精選</Badge>
                  <span className="font-mono text-2xl font-bold">{favoriteWords.length}</span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold">已收藏詞條</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  隨時針對您標記星號的重點詞彙進行打字或閃卡複習。
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={favoriteWords.length === 0}
                  onClick={() => onStartDeck('favorites')}
                  className="w-full"
                >
                  <Keyboard className="h-4 w-4" />
                  打字練習收藏（{favoriteWords.length}）
                </Button>
                {favoriteWords.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setWbFilter('favorites')
                      setMode('wordbook')
                    }}
                  >
                    檢視收藏清單
                  </Button>
                )}
              </div>
            </Card>
          </div>

          {dueWords.length > 0 && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold">到期詞條預覽</h3>
                <span className="text-xs text-muted-foreground">點擊任一詞條可單獨直練</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {dueWords.slice(0, 10).map((word) => (
                  <div
                    key={word.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span lang={word.script.lang} className="font-semibold">
                          {word.script.text}
                        </span>
                        {word.phonetics.primary && (
                          <span className="font-mono text-xs text-brand">
                            {word.phonetics.primary}
                          </span>
                        )}
                      </div>
                      {word.glosses.primary && (
                        <div className="truncate text-xs text-muted-foreground">
                          {word.glosses.primary}
                        </div>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onPracticeWord(word)}
                    >
                      <Play className="h-3.5 w-3.5" />
                      練此詞
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Shared Deck Source + Tier/Lesson Picker for Flashcard, Quiz, Cloze & Match */}
      {(mode === 'flashcard' || mode === 'quiz' || mode === 'cloze' || mode === 'match') && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'due', label: `今日到期 (${dueWords.length})` },
                  { id: 'wrong', label: `曾答錯 (${wrongWords.length})` },
                  { id: 'favorites', label: `已收藏 (${favoriteWords.length})` },
                  { id: 'lesson', label: '指定課程' },
                ] as const
              ).map((src) => {
                const active = deckSource === src.id
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => setDeckSource(src.id)}
                    className={cn(
                      'h-8 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer [@media(pointer:coarse)]:min-h-10',
                      active
                        ? 'border-transparent bg-primary text-primary-foreground'
                        : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {src.label}
                  </button>
                )
              })}
            </div>

            {deckSource !== 'lesson' && sourceWords.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onStartDeck(deckSource)}
              >
                <Keyboard className="h-3.5 w-3.5" />
                改用打字練習此詞組
              </Button>
            )}
          </div>

          {deckSource === 'lesson' && (
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
              {plugin.units.length > 1 && (
                <label className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-muted-foreground">分級</span>
                  <select
                    value={activeUnit?.id ?? ''}
                    onChange={(e) => handleSelectUnit(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-surface px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {plugin.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}（第 {u.levelStart}–{u.levelEnd} 課）
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2 text-xs">
                <span className="font-medium text-muted-foreground">課次</span>
                <select
                  value={selectedLesson}
                  onChange={(e) => setSelectedLesson(Number(e.target.value))}
                  className="h-9 rounded-lg border border-input bg-surface px-2.5 font-mono text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {unitLessons.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      第 {lvl} 課
                    </option>
                  ))}
                </select>
              </label>

              <span className="text-xs text-muted-foreground font-mono">
                本課共 {lessonWords.length} 條
              </span>
            </div>
          )}
        </Card>
      )}

      {/* Mode 2: 3D Flip Flashcards */}
      {mode === 'flashcard' && (
        <FlashcardSession
          key={sessionKey}
          plugin={plugin}
          initialWords={sourceWords}
          favoriteSet={favoriteSet}
          srsMap={progress.srs}
          srsAlgorithm={srsAlgorithm}
          speechAvailable={speechAvailable}
          speechRate={preferences.speechRate}
          onToggleFavorite={handleToggleFav}
          onRate={handleRate}
        />
      )}

      {/* Mode 3: Multi-Direction 4-Choice Quiz */}
      {mode === 'quiz' && (
        <QuizSession
          key={sessionKey}
          plugin={plugin}
          initialWords={sourceWords}
          speechAvailable={speechAvailable}
          speechRate={preferences.speechRate}
          onRate={handleRate}
        />
      )}

      {/* Mode 4: Context Cloze Typing Drill */}
      {mode === 'cloze' && (
        <ClozeDrillSession
          key={`${sessionKey}:cloze`}
          plugin={plugin}
          initialWords={sourceWords}
          speechAvailable={speechAvailable}
          speechRate={preferences.speechRate}
          onRate={handleRate}
        />
      )}

      {/* Mode 5: 6-Pair Bilingual Memory Match */}
      {mode === 'match' && (
        <MatchPairsSession
          key={`${sessionKey}:match`}
          plugin={plugin}
          initialWords={sourceWords}
          onRate={handleRate}
        />
      )}

      {/* Mode 6: WordBook */}
      {mode === 'wordbook' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'favorites', label: `已收藏 (${favoriteWords.length})` },
                  { id: 'wrong', label: `曾答錯 (${wrongWords.length})` },
                  { id: 'learning', label: `學習中 (${learningWords.length})` },
                ] as const
              ).map((tab) => {
                const active = wbFilter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setWbFilter(tab.id)}
                    className={cn(
                      'h-8 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer [@media(pointer:coarse)]:min-h-10',
                      active
                        ? 'border-transparent bg-primary text-primary-foreground'
                        : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExportAnki(wbFilter)}
                disabled={wordbookList.length === 0}
              >
                <Download className="h-3.5 w-3.5" />
                匯出此分類 Anki CSV
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExportAnki('all-active')}
              >
                <Download className="h-3.5 w-3.5" />
                匯出全已學 Anki
              </Button>
              {(wbFilter === 'favorites' || wbFilter === 'wrong') && wordbookList.length > 0 && (
                <Button type="button" size="sm" onClick={() => onStartDeck(wbFilter)}>
                  <Keyboard className="h-3.5 w-3.5" />
                  打字練習此清單（{wordbookList.length}）
                </Button>
              )}
            </div>
          </div>

          {exportNotice && (
            <div className="rounded-xl border border-teal/35 bg-teal-soft/50 px-3.5 py-2 text-xs text-teal">
              {exportNotice}
            </div>
          )}

          {wordbookList.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-sm font-medium">目前此分類尚無詞條</p>
              <p className="mt-1 text-xs text-muted-foreground">
                練習時答錯的詞彙或您點擊星號收藏的詞條會自動收錄於此。
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {wordbookList.slice(0, 100).map((word) => {
                const wrongCount = progress.wrongWords[word.id] ?? 0
                const isFav = favoriteSet.has(word.id)
                return (
                  <Card
                    key={word.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span lang={word.script.lang} className="text-lg font-bold">
                          {word.script.text}
                        </span>
                        {word.phonetics.primary && (
                          <span className="font-mono text-sm font-semibold text-brand">
                            {word.phonetics.primary}
                          </span>
                        )}
                        {wrongCount > 0 && (
                          <Badge variant="destructive" className="text-[10px]">
                            錯 {wrongCount} 次
                          </Badge>
                        )}
                      </div>
                      {word.glosses.primary && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {word.glosses.primary}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {speechAvailable && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            speakText(word.script.text, effectiveSpeechLang, preferences.speechRate)
                          }
                          aria-label={`朗讀 ${word.script.text}`}
                        >
                          <Volume2 className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => toggleFavorite(plugin.id, word.id)}
                        aria-label={isFav ? '取消收藏' : '加入收藏'}
                      >
                        <Star
                          className={cn(
                            'h-4 w-4',
                            isFav ? 'fill-amber text-amber' : 'text-muted-foreground',
                          )}
                        />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onPracticeWord(word)}
                      >
                        <Play className="h-3.5 w-3.5" />
                        練此詞
                      </Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
