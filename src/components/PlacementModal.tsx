import * as Dialog from '@radix-ui/react-dialog'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Compass, HelpCircle, Play, RotateCcw, Volume2, X } from 'lucide-react'
import {
  evaluatePlacement,
  generatePlacementDeck,
  type PlacementAnswer,
} from '../core/placement'
import { isSpeechSupported, speakText } from '../core/speech'
import type { LanguagePlugin } from '../core/types'
import { useAppStore } from '../state/appStore'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Progress } from './ui/progress'
import { cn } from '../lib/utils'

export interface PlacementModalProps {
  open: boolean
  plugin: LanguagePlugin
  onOpenChange: (open: boolean) => void
  onStartRecommended: (level: number, unitId: string) => void
}

function PlacementSessionBody({
  plugin,
  onClose,
  onStartRecommended,
}: {
  plugin: LanguagePlugin
  onClose: () => void
  onStartRecommended: (level: number, unitId: string) => void
}) {
  const { preferences } = useAppStore()
  const speechAvailable = isSpeechSupported()

  const [seed, setSeed] = useState(() => Date.now())
  const deck = useMemo(() => generatePlacementDeck(plugin, seed), [plugin, seed])
  const [answers, setAnswers] = useState<{ bucketIndex: number; answer: PlacementAnswer }[]>([])

  const total = deck.questions.length
  const currentIdx = answers.length
  const current = currentIdx < total ? deck.questions[currentIdx] : null
  const done = total > 0 && currentIdx >= total

  const result = useMemo(
    () => (done ? evaluatePlacement(deck.buckets, answers, plugin.words.length) : null),
    [done, deck.buckets, answers, plugin.words.length],
  )

  const handleAnswer = useCallback(
    (answer: PlacementAnswer) => {
      if (!current) return
      setAnswers((prev) => [...prev, { bucketIndex: current.bucketIndex, answer }])
    },
    [current],
  )

  const handleRestart = () => {
    setSeed((s) => s + 101)
    setAnswers([])
  }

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
      if (e.key === '1') {
        e.preventDefault()
        handleAnswer('know')
      } else if (e.key === '2') {
        e.preventDefault()
        handleAnswer('fuzzy')
      } else if (e.key === '3') {
        e.preventDefault()
        handleAnswer('unknown')
      } else if (e.code === 'Space' && speechAvailable) {
        e.preventDefault()
        speakText(current.word.script.text, plugin.speechLang, preferences.speechRate)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current, handleAnswer, speechAvailable, plugin.speechLang, preferences.speechRate])

  if (total === 0) {
    return (
      <div className="p-6 text-center text-sm text-muted-foreground">
        此語言詞庫暫無足夠詞條可供定級測驗。
      </div>
    )
  }

  if (done && result) {
    const overallPct = Math.round(result.overallMastery * 100)
    return (
      <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-surface-raised/65 p-4">
            <div className="text-xs text-muted-foreground">預估掌握詞彙量</div>
            <div className="mt-1 font-mono text-2xl font-bold text-foreground">
              {result.estimatedVocab.toLocaleString()}
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                / {result.totalCorpusWords.toLocaleString()}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              整體估計掌握率 {overallPct}%
            </div>
          </div>

          <div className="rounded-xl border border-brand/35 bg-brand-soft/60 p-4">
            <div className="text-xs text-muted-foreground">建議起始單元</div>
            <div className="mt-1 font-display text-lg font-bold leading-snug text-brand">
              {result.recommendedUnitTitle}
            </div>
            <div className="mt-0.5 font-mono text-xs text-muted-foreground">
              建議由第 {result.recommendedLevel} 課切入
            </div>
          </div>
        </div>

        <p className="rounded-xl border border-border bg-surface-raised/45 px-4 py-3 text-sm leading-relaxed text-muted-foreground">
          {result.summary}
        </p>

        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-muted-foreground">各分級單元掌握評估</div>
          {result.buckets.map((b) => {
            const pct = Math.round(b.mastery * 100)
            const isRec = b.id === result.recommendedUnitId
            return (
              <div
                key={b.id}
                className={cn(
                  'rounded-xl border px-3.5 py-2.5 space-y-1.5',
                  isRec ? 'border-brand/40 bg-brand-soft/35' : 'border-border bg-surface-raised/40',
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate font-semibold text-foreground">{b.title}</span>
                    {isRec && (
                      <Badge variant="brand" className="h-5 px-1.5 text-xs">
                        推薦起點
                      </Badge>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {pct}%（認識 {b.know} · 模糊 {b.fuzzy} · 未知 {b.unknown}）
                  </span>
                </div>
                <Progress
                  value={pct}
                  className="h-1.5"
                  indicatorStyle={{ backgroundColor: isRec ? 'var(--brand, #c9381f)' : plugin.color }}
                />
              </div>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" size="sm" onClick={handleRestart}>
            <RotateCcw className="h-3.5 w-3.5" />
            重測一次
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              稍後再說
            </Button>
            <Button
              type="button"
              onClick={() => {
                onClose()
                onStartRecommended(result.recommendedLevel, result.recommendedUnitId)
              }}
            >
              <Play className="h-4 w-4" />
              前往第 {result.recommendedLevel} 課
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!current) return null

  const pct = Math.round((currentIdx / total) * 100)

  return (
    <div className="space-y-5 p-5 sm:p-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono">
            第 {currentIdx + 1} / {total} 題 · {current.bucketTitle}
          </span>
          <span className="font-mono">{pct}%</span>
        </div>
        <Progress value={pct} className="h-1.5" indicatorStyle={{ backgroundColor: plugin.color }} />
      </div>

      <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-border bg-surface-raised/60 p-6 text-center">
        {current.word.glosses.pos && (
          <Badge variant="secondary" className="mb-2.5">
            {current.word.glosses.pos.label}
          </Badge>
        )}
        <div className="flex items-center justify-center gap-2.5">
          <span
            lang={current.word.script.lang}
            className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground"
          >
            {current.word.script.text}
          </span>
          {speechAvailable && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() =>
                speakText(current.word.script.text, plugin.speechLang, preferences.speechRate)
              }
              aria-label={`朗讀 ${current.word.script.text}`}
            >
              <Volume2 className="h-4 w-4" />
            </Button>
          )}
        </div>
        {current.word.phonetics.primary && (
          <div className="mt-2 font-mono text-sm text-brand">{current.word.phonetics.primary}</div>
        )}
        <div className="mt-4 text-xs text-muted-foreground">
          憑直覺判斷即可，不需刻意猜測（快捷鍵 1 / 2 / 3{speechAvailable ? ' · 空白鍵發音' : ''}）
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <Button
          type="button"
          variant="outline"
          onClick={() => handleAnswer('know')}
          className="h-12 border-teal/40 text-teal hover:bg-teal-soft hover:text-teal"
        >
          <Check className="h-4 w-4" />
          認識 (1)
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => handleAnswer('fuzzy')}
          className="h-12 border-amber/45 text-amber hover:bg-amber-soft hover:text-amber"
        >
          <HelpCircle className="h-4 w-4" />
          模糊 (2)
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => handleAnswer('unknown')}
          className="h-12 border-danger/35 text-danger hover:bg-danger-soft hover:text-danger"
        >
          <X className="h-4 w-4" />
          不認識 (3)
        </Button>
      </div>
    </div>
  )
}

export function PlacementModal({
  open,
  plugin,
  onOpenChange,
  onStartRecommended,
}: PlacementModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/45 backdrop-blur-[2px] animate-pop" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[min(95vw,560px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-brand" />
              <Dialog.Title className="font-display text-base font-bold">
                {plugin.name} · 快速定級測驗
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="關閉定級測驗">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            透過抽樣詞條快速估算詞彙掌握度並推薦起始課次。
          </Dialog.Description>
          {open && (
            <PlacementSessionBody
              key={plugin.id}
              plugin={plugin}
              onClose={() => onOpenChange(false)}
              onStartRecommended={onStartRecommended}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
