import { useCallback, useMemo, useRef, useState } from 'react'
import {
  Check,
  Download,
  Eye,
  EyeOff,
  Keyboard,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Volume2,
} from 'lucide-react'
import { downloadDeconstructionPoster } from '../core/cardPoster'
import { sanitizeDeconstructionSvg } from '../core/deconstruction'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../core/sound'
import { isSpeechSupported, speakText } from '../core/speech'
import type { LanguagePlugin, Lexeme, SrsQuality, WordDeconstruction } from '../core/types'
import { renderDiagramPreset } from '../data/deconstructions/svgPresets'
import { useAppStore } from '../state/appStore'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { cn } from '../lib/utils'

export interface WordDeconstructionCardProps {
  plugin: LanguagePlugin
  word: Lexeme
  card: WordDeconstruction
  /** Mastery level 0..3 from AppStore */
  mastery: number
  isFavorite: boolean
  onToggleFavorite: () => void
  onRateSrs?: (quality: SrsQuality, hadMistake: boolean) => void
  onPracticeWord?: () => void
  onOpenImportForWord?: () => void
  onDeleteCustom?: () => void
  /** Compact variant when displayed inside a Dictionary modal/drawer */
  compact?: boolean
}

function normalizeLiteral(s: string): string {
  return s.trim().toLowerCase()
}

export function WordDeconstructionCard({
  plugin,
  word,
  card,
  mastery,
  isFavorite,
  onToggleFavorite,
  onRateSrs,
  onPracticeWord,
  onOpenImportForWord,
  onDeleteCustom,
  compact = false,
}: WordDeconstructionCardProps) {
  const { preferences, getLanguageOptions } = useAppStore()
  const typingOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )
  const resolvedTyping = useMemo(
    () => (plugin.resolveTyping ? plugin.resolveTyping(word, typingOptions) : word.typing),
    [plugin, word, typingOptions],
  )

  const speechAvailable = isSpeechSupported()

  const [mode, setMode] = useState<'interactive' | 'reading'>('interactive')
  const [resetTick, setResetTick] = useState(0)
  const [inputs, setInputs] = useState<string[]>(() => card.clozeItems.map(() => ''))
  const [solved, setSolved] = useState<boolean[]>(() => card.clozeItems.map(() => false))
  const [shakeIdx, setShakeIdx] = useState<number | null>(null)
  const [hadMistake, setHadMistake] = useState(false)
  const [ratedQuality, setRatedQuality] = useState<SrsQuality | null>(null)
  const [showTypingHint, setShowTypingHint] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  const allSolved = solved.length > 0 && solved.every(Boolean)

  // Resolve safe SVG markup (either sanitized custom SVG or built-in preset)
  const diagramSvg = useMemo(() => {
    if (card.diagram.svg) {
      const clean = sanitizeDeconstructionSvg(card.diagram.svg)
      if (clean) return clean
    }
    return renderDiagramPreset(card.diagram.presetId ?? 'generic-focus', {
      label: word.script.text,
      contrastLabel: card.diagram.caption,
    })
  }, [card.diagram.svg, card.diagram.presetId, card.diagram.caption, word.script.text])

  const matchesCloze = useCallback(
    (value: string, blank: string): boolean => {
      const trimmed = value.trim()
      if (!trimmed) return false
      if (normalizeLiteral(trimmed) === normalizeLiteral(blank)) return true
      // Also allow native typing codes from the active language plugin (pinyin, shuangpin, romaji, 2-bulsik)
      const normBlank = normalizeLiteral(blank)
      if (
        normBlank === normalizeLiteral(word.script.text) ||
        normBlank === normalizeLiteral(word.typing.canonical)
      ) {
        return plugin.matches(trimmed, word, typingOptions)
      }
      return false
    },
    [plugin, word, typingOptions],
  )

  const evaluateClozePrefix = useCallback(
    (value: string, blank: string): 'match' | 'prefix' | 'mismatch' => {
      const trimmed = value.trim()
      if (!trimmed) return 'prefix'
      if (matchesCloze(trimmed, blank)) return 'match'
      if (normalizeLiteral(blank).startsWith(normalizeLiteral(trimmed))) return 'prefix'
      const normBlank = normalizeLiteral(blank)
      if (
        normBlank === normalizeLiteral(word.script.text) ||
        normBlank === normalizeLiteral(word.typing.canonical)
      ) {
        return plugin.evaluate(trimmed, word, typingOptions).status
      }
      return 'mismatch'
    },
    [matchesCloze, plugin, word, typingOptions],
  )

  const markSolved = useCallback(
    (idx: number) => {
      setSolved((prev) => {
        if (prev[idx]) return prev
        const next = [...prev]
        next[idx] = true
        const finishedAll = next.every(Boolean)
        if (preferences.soundEffects) {
          if (finishedAll) playCompleteSound()
          else playCorrectSound()
        }
        // Focus next unsolved blank automatically
        const nextIdx = next.findIndex((s, i) => !s && i > idx)
        const fallbackIdx = nextIdx >= 0 ? nextIdx : next.findIndex((s) => !s)
        if (fallbackIdx >= 0) {
          setTimeout(() => {
            inputRefs.current[fallbackIdx]?.focus()
          }, 40)
        }
        return next
      })
    },
    [preferences.soundEffects],
  )

  const handleInputChange = (idx: number, nextValue: string) => {
    const item = card.clozeItems[idx]
    if (!item || solved[idx]) return
    setInputs((prev) => {
      const copy = [...prev]
      copy[idx] = nextValue
      return copy
    })
    if (matchesCloze(nextValue, item.blank)) {
      markSolved(idx)
    }
  }

  const handleInputKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const item = card.clozeItems[idx]
    if (!item || solved[idx]) return
    if (e.key === 'Enter') {
      e.preventDefault()
      const val = inputs[idx] ?? ''
      if (matchesCloze(val, item.blank)) {
        markSolved(idx)
      } else {
        setHadMistake(true)
        setShakeIdx(idx)
        if (preferences.soundEffects) playErrorSound()
        setTimeout(() => setShakeIdx((cur) => (cur === idx ? null : cur)), 360)
      }
    }
  }

  const handleResetCloze = () => {
    setInputs(card.clozeItems.map(() => ''))
    setSolved(card.clozeItems.map(() => false))
    setHadMistake(false)
    setRatedQuality(null)
    setShakeIdx(null)
    setResetTick((t) => t + 1)
    setTimeout(() => inputRefs.current[0]?.focus(), 30)
  }

  const handleRate = (quality: SrsQuality) => {
    if (!onRateSrs) return
    setRatedQuality(quality)
    onRateSrs(quality, hadMistake)
  }

  const handleExportPng = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await downloadDeconstructionPoster({
        card,
        word,
        plugin,
        theme: preferences.theme,
      })
    } catch (err) {
      setExportError(err instanceof Error ? err.message : '匯出失敗，請重試。')
    } finally {
      setExporting(false)
    }
  }

  const headwordDisplay =
    word.script.lang === 'en'
      ? word.script.text.charAt(0).toUpperCase() + word.script.text.slice(1)
      : word.script.text

  const uniqueBlanks = useMemo(
    () => Array.from(new Set(card.clozeItems.map((c) => c.blank))),
    [card.clozeItems],
  )

  const sourceLabel =
    card.source === 'custom'
      ? '自訂匯入'
      : card.source === 'synthesized'
        ? '辭典自動合成'
        : '精選拆詞'

  return (
    <div className={cn('mx-auto w-full', compact ? 'max-w-[540px]' : 'max-w-[560px]')}>
      {/* Compact Utility Bar (Lichen Tactile Controls) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={card.source === 'synthesized' ? 'secondary' : 'brand'}>
            {sourceLabel}
          </Badge>
          {mastery > 0 && (
            <Badge variant="outline" className="font-mono text-[11px]">
              熟練度 Lv.{mastery}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {speechAvailable && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                speakText(
                  word.script.text,
                  plugin.resolveSpeechLang?.(typingOptions) ?? plugin.speechLang,
                  preferences.speechRate,
                )
              }
              title="播放發音"
              aria-label="播放發音"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">發音</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMode((m) => (m === 'interactive' ? 'reading' : 'interactive'))}
            title={mode === 'interactive' ? '切換為純閱讀卡片' : '切換為互動打字填空'}
          >
            {mode === 'interactive' ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                <span>純閱讀</span>
              </>
            ) : (
              <>
                <Keyboard className="h-3.5 w-3.5" />
                <span>互動填空</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting}
            onClick={handleExportPng}
            title="匯出高解析度 PNG 長圖"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>匯出 PNG</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? '取消收藏' : '加入收藏'}
            title={isFavorite ? '取消收藏' : '加入收藏'}
          >
            <Star
              className={cn(
                'h-3.5 w-3.5',
                isFavorite ? 'fill-amber text-amber' : 'text-muted-foreground',
              )}
            />
          </Button>

          {card.source === 'custom' && onDeleteCustom && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:border-danger/40 hover:text-danger"
              onClick={onDeleteCustom}
              aria-label="刪除自訂拆詞卡"
              title="刪除這張自訂匯入卡片（恢復預設）"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {exportError && (
        <div className="mb-3 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
          {exportError}
        </div>
      )}

      {/* The Archival 7-Layer Paper Sheet */}
      <article
        className="lichen-paper-card rounded-[18px] px-6 py-7 sm:px-10 sm:py-9"
        aria-label={`${word.script.text} 拆詞記憶卡`}
      >
        {/* Layer 1: One-line Core Image Tagline */}
        <p className="text-center text-[15px] font-semibold tracking-[0.02em] text-foreground">
          {card.tagline}
        </p>

        {/* Layer 2: Minimalist Line-Art Schematic Diagram */}
        <div className="mt-4 flex flex-col items-center">
          <div
            className="decon-svg-frame w-full text-foreground"
            role="img"
            aria-label={`${word.script.text} 核心意象示意圖`}
            dangerouslySetInnerHTML={{ __html: diagramSvg }}
          />
          {card.diagram.caption && (
            <p className="mt-1.5 text-center text-xs text-muted-foreground">
              {card.diagram.caption}
            </p>
          )}
        </div>

        {/* Layer 3: Headword, Formula & Phonetics */}
        <header className="mt-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              lang={word.script.lang}
              className="font-display text-[40px] font-bold leading-[1.08] tracking-tight text-foreground sm:text-[46px]"
            >
              {headwordDisplay}
            </h2>
            {onPracticeWord && (
              <button
                type="button"
                onClick={onPracticeWord}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-raised/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground cursor-pointer"
              >
                <Play className="h-3 w-3" />
                進課程打字
              </button>
            )}
          </div>

          <p className="mt-2.5 font-display text-[17px] font-medium leading-relaxed text-foreground">
            {card.formula.parts.join(' + ')} <span className="text-muted-foreground">=</span>{' '}
            {card.formula.result}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
            {word.phonetics.primary && (
              <span className="font-mono">{word.phonetics.primary}</span>
            )}
            {word.glosses.primary && <span>{word.glosses.primary}</span>}
          </div>

          {/* Vermilion Proofreader Rule */}
          <div className="mt-4 h-[1.5px] w-7 bg-brand" aria-hidden="true" />
        </header>

        {/* Layer 4: Primitive Scene */}
        <section className="mt-6">
          <h3 className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
            原始畫面
          </h3>
          <p className="mt-2 font-display text-[15.5px] leading-[1.9] text-foreground">
            {card.primitiveScene}
          </p>
        </section>

        {/* Layer 5: Explanation (Etymology + Contrastive Anchor + Reminder) */}
        {(card.explanation.etymology || card.explanation.contrast || card.explanation.reminder) && (
          <section className="mt-6 space-y-3.5">
            <h3 className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
              解釋
            </h3>

            {card.explanation.etymology && (
              <p className="font-display text-[15px] leading-[1.9] text-foreground">
                {card.explanation.etymology}
              </p>
            )}

            {card.explanation.contrast && (
              <p className="font-display text-[15px] leading-[1.9] text-foreground">
                最好的參照是{' '}
                <span className="font-medium italic">{card.explanation.contrast.refWord}</span>：
                <span className="proofread-underline font-medium">
                  {card.explanation.contrast.lead}
                </span>
                {card.explanation.contrast.body ? ` ${card.explanation.contrast.body}` : ''}
              </p>
            )}

            {card.explanation.reminder && (
              <p className="font-display text-[15px] leading-[1.9] text-foreground">
                <span className="proofread-underline font-medium">
                  {card.explanation.reminder.lead}
                </span>
                {card.explanation.reminder.body ? ` ${card.explanation.reminder.body}` : ''}
              </p>
            )}
          </section>
        )}

        {/* Layer 6: Situational Cloze (Interactive Typing or Archival Reading) */}
        {card.clozeItems.length > 0 && (
          <section className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
                  生活填空
                </h3>
                {mode === 'interactive' && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {solved.filter(Boolean).length} / {card.clozeItems.length}
                  </span>
                )}
              </div>

              {mode === 'interactive' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTypingHint((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                  >
                    {showTypingHint ? (
                      <EyeOff className="h-3 w-3" />
                    ) : (
                      <Eye className="h-3 w-3" />
                    )}
                    {showTypingHint ? '隱藏鍵碼提示' : '鍵碼提示'}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCloze}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    重填
                  </button>
                </div>
              )}
            </div>

            {mode === 'interactive' && showTypingHint && (
              <div className="mt-2 rounded-lg border border-border bg-surface-raised/70 px-3 py-1.5 text-xs text-muted-foreground">
                可輸入詞形 <span className="font-mono font-semibold text-foreground">{word.script.text}</span>
                {resolvedTyping.displayAnswer !== word.script.text && (
                  <>
                    {' '}
                    或鍵碼{' '}
                    <span className="font-mono font-semibold text-brand">
                      {resolvedTyping.displayAnswer}
                    </span>
                  </>
                )}
              </div>
            )}

            <ol className="mt-3 space-y-3">
              {card.clozeItems.map((item, idx) => {
                const isSolved = solved[idx] ?? false
                const currentVal = inputs[idx] ?? ''
                const evalStatus = evaluateClozePrefix(currentVal, item.blank)
                const isShaking = shakeIdx === idx
                const widthCh = Math.max(6, Math.min(18, item.blank.length + 3))

                return (
                  <li key={`${card.wordId}-cloze-${idx}`} className="space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-x-1 font-display text-[15.5px] leading-[1.85] text-foreground">
                      <span className="mr-0.5 text-muted-foreground">{item.scene}：</span>
                      <span lang={word.script.lang}>{item.before}</span>

                      {mode === 'reading' ? (
                        <span
                          lang={word.script.lang}
                          className="mx-0.5 inline-block min-w-[3.2em] border-b border-foreground/45 px-1 text-center font-medium text-brand"
                        >
                          {item.blank}
                        </span>
                      ) : isSolved ? (
                        <span
                          lang={word.script.lang}
                          className="animate-pop mx-0.5 inline-flex items-center gap-1 rounded-md bg-success-soft px-1.5 py-0.5 font-medium text-success"
                        >
                          {item.blank}
                          <Check className="h-3.5 w-3.5 shrink-0" />
                        </span>
                      ) : (
                        <input
                          key={`${card.wordId}:${idx}:${resetTick}`}
                          ref={(el) => {
                            inputRefs.current[idx] = el
                          }}
                          type="text"
                          value={currentVal}
                          onChange={(e) => handleInputChange(idx, e.target.value)}
                          onKeyDown={(e) => handleInputKeyDown(idx, e)}
                          autoCapitalize={plugin.inputProps.autoCapitalize ?? 'none'}
                          autoCorrect={plugin.inputProps.autoCorrect ?? 'off'}
                          spellCheck={false}
                          lang={plugin.inputProps.lang ?? word.script.lang}
                          aria-label={`${item.scene} 填空第 ${idx + 1} 題`}
                          placeholder={showTypingHint ? resolvedTyping.displayAnswer : '…'}
                          style={{ width: `${widthCh}ch` }}
                          className={cn(
                            'mx-1 inline-block rounded-md border-b-2 bg-surface-raised/60 px-2 py-0.5 text-center font-mono text-[14px] text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            evalStatus === 'mismatch'
                              ? 'border-danger bg-danger-soft/60 text-danger'
                              : 'border-border-strong focus:border-brand focus:bg-surface',
                            isShaking && 'animate-shake',
                          )}
                        />
                      )}

                      <span lang={word.script.lang}>{item.after}</span>
                    </div>

                    {(item.translation || (showTypingHint && item.reading)) && (
                      <p className="text-xs text-muted-foreground">
                        {item.translation}
                        {showTypingHint && item.reading ? ` · ${item.reading}` : ''}
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>

            {mode === 'reading' && uniqueBlanks.length > 0 && (
              <p className="mt-2.5 text-xs text-muted-foreground">
                {uniqueBlanks.length === 1
                  ? `（都填 ${uniqueBlanks[0]}）`
                  : `（依序填 ${uniqueBlanks.join(' / ')}）`}
              </p>
            )}
          </section>
        )}

        {/* Layer 7: Bilingual Punchline */}
        <section className="mt-7">
          <h3 className="text-[11px] font-semibold tracking-[0.08em] text-muted-foreground">
            一語道破
          </h3>
          {card.punchline.target && (
            <p
              lang={word.script.lang}
              className="mt-2 font-mono text-[15px] font-medium leading-[1.7] text-foreground"
            >
              {card.punchline.target}
            </p>
          )}
          {card.punchline.native && (
            <p className="mt-1.5 font-display text-[15.5px] font-semibold leading-[1.8] text-foreground">
              {card.punchline.native}
            </p>
          )}
        </section>

        {/* Synthesized Card Upgrade Nudge */}
        {card.source === 'synthesized' && onOpenImportForWord && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-border-strong bg-surface-raised/50 px-3.5 py-2.5 text-xs">
            <span className="text-muted-foreground">
              此為辭典自動合成卡，可用專屬 AI Prompt 升級為手繪意象精選版。
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenImportForWord}
              className="h-7 px-2.5 text-xs"
            >
              <Sparkles className="h-3 w-3" />
              取得 AI Prompt
            </Button>
          </div>
        )}

        {/* Archival Footer */}
        <footer className="mt-7 flex items-center justify-between border-t border-border pt-3.5 text-[11px] text-muted-foreground">
          <span className="font-medium tracking-wide">Lexicon Press · 拆詞記憶卡</span>
          <span className="font-mono">
            {plugin.name} · #{word.index + 1}
          </span>
        </footer>
      </article>

      {/* SRS Rating Dock (Always reachable after finishing cloze or in reading mode) */}
      {onRateSrs && (
        <div
          className={cn(
            'mt-4 rounded-2xl border border-border bg-surface px-4 py-3.5 transition-[border-color,box-shadow]',
            allSolved && !ratedQuality && 'border-brand/40 shadow-xs',
          )}
        >
          {ratedQuality ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-success">
                <Check className="h-4 w-4" />
                已同步至 SM-2 間隔複習排程（
                {ratedQuality === 'again'
                  ? '再練一次'
                  : ratedQuality === 'easy'
                    ? '很熟練'
                    : '記住了'}
                ）
              </span>
              <button
                type="button"
                onClick={handleResetCloze}
                className="text-muted-foreground underline underline-offset-4 hover:text-foreground cursor-pointer"
              >
                重新演練填空
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                <p className="font-semibold text-foreground">
                  {allSolved
                    ? '生活填空全數完成，記下此刻的記憶錨點：'
                    : '完成填空或閱讀後，記錄本詞記憶狀態（連動 SRS）：'}
                </p>
                {hadMistake && (
                  <p className="mt-0.5 text-[11px] text-amber">
                    剛剛填空曾有試錯，建議選「再練一次」縮短複習間隔。
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleRate('again')}
                  className="border-danger/35 text-danger hover:bg-danger-soft hover:text-danger"
                >
                  再練一次
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleRate('good')}
                  className="lichen-solid-cta border-0"
                >
                  記住了
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleRate('easy')}
                  className="border-teal/40 text-teal hover:bg-teal-soft hover:text-teal"
                >
                  很熟練
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
