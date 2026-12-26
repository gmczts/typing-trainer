import { useCallback, useEffect, useState } from 'react'
import { Check, Eye, EyeOff, Flame, RotateCcw, Timer } from 'lucide-react'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../../core/sound'
import { buildMatchRound, type MatchPairItem } from '../../core/studyModes'
import type { LanguagePlugin, Lexeme, SrsQuality } from '../../core/types'
import { shuffle } from '../../core/utils'
import { cn } from '../../lib/utils'
import { scriptFontClass } from '../../lib/scriptFont'
import { useAppStore } from '../../state/appStore'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Card } from '../ui/card'

export interface MatchPairsSessionProps {
  plugin: LanguagePlugin
  initialWords: Lexeme[]
  onRate: (wordId: string, quality: SrsQuality) => void
}

const RIGHT_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'] as const

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`
}

export function MatchPairsSession({ plugin, initialWords, onRate }: MatchPairsSessionProps) {
  const { preferences } = useAppStore()
  const [roundNo, setRoundNo] = useState(1)
  const [showPhonetics, setShowPhonetics] = useState(false)

  const [leftItems, setLeftItems] = useState<MatchPairItem[]>(() =>
    buildMatchRound(initialWords, plugin.words, 6),
  )
  const [rightItems, setRightItems] = useState<MatchPairItem[]>(() => shuffle(leftItems))
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null)
  const [selectedRight, setSelectedRight] = useState<string | null>(null)
  const [matchedIds, setMatchedIds] = useState<Set<string>>(() => new Set())
  const [wrongPair, setWrongPair] = useState<{ left: string; right: string } | null>(null)
  const [missedIds, setMissedIds] = useState<Set<string>>(() => new Set())
  const [combo, setCombo] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [mistakes, setMistakes] = useState(0)
  const [elapsedSec, setElapsedSec] = useState(0)

  const roundComplete = leftItems.length > 0 && matchedIds.size === leftItems.length

  useEffect(() => {
    if (roundComplete || leftItems.length === 0) return
    const timer = window.setInterval(() => {
      setElapsedSec((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [roundComplete, leftItems.length])

  const startNextRound = useCallback(() => {
    const fresh = buildMatchRound(initialWords, plugin.words, 6)
    setLeftItems(fresh)
    setRightItems(shuffle(fresh))
    setSelectedLeft(null)
    setSelectedRight(null)
    setMatchedIds(new Set())
    setWrongPair(null)
    setMissedIds(new Set())
    setCombo(0)
    setMistakes(0)
    setElapsedSec(0)
    setRoundNo((n) => n + 1)
  }, [initialWords, plugin.words])

  const evaluatePair = useCallback(
    (leftId: string, rightId: string) => {
      if (leftId === rightId) {
        const nextMatched = new Set(matchedIds)
        nextMatched.add(leftId)
        setMatchedIds(nextMatched)
        setSelectedLeft(null)
        setSelectedRight(null)
        setWrongPair(null)
        const nextCombo = combo + 1
        setCombo(nextCombo)
        setBestCombo((b) => Math.max(b, nextCombo))
        onRate(leftId, missedIds.has(leftId) ? 'again' : 'good')
        if (preferences.soundEffects) {
          if (nextMatched.size === leftItems.length) {
            playCompleteSound()
          } else {
            playCorrectSound()
          }
        }
      } else {
        setWrongPair({ left: leftId, right: rightId })
        setCombo(0)
        setMistakes((m) => m + 1)
        setMissedIds((prev) => {
          const next = new Set(prev)
          next.add(leftId)
          next.add(rightId)
          return next
        })
        if (preferences.soundEffects) playErrorSound()
        window.setTimeout(() => {
          setWrongPair(null)
          setSelectedLeft(null)
          setSelectedRight(null)
        }, 420)
      }
    },
    [matchedIds, combo, missedIds, leftItems.length, onRate, preferences.soundEffects],
  )

  const pickLeft = useCallback(
    (id: string) => {
      if (matchedIds.has(id) || wrongPair) return
      if (selectedRight) {
        evaluatePair(id, selectedRight)
      } else {
        setSelectedLeft((prev) => (prev === id ? null : id))
      }
    },
    [matchedIds, wrongPair, selectedRight, evaluatePair],
  )

  const pickRight = useCallback(
    (id: string) => {
      if (matchedIds.has(id) || wrongPair) return
      if (selectedLeft) {
        evaluatePair(selectedLeft, id)
      } else {
        setSelectedRight((prev) => (prev === id ? null : id))
      }
    },
    [matchedIds, wrongPair, selectedLeft, evaluatePair],
  )

  // Full keyboard play: 1-6 picks left card, A-F picks right card, Enter starts next round
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
      ) {
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return

      if (roundComplete) {
        if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault()
          startNextRound()
        }
        return
      }

      if (e.key >= '1' && e.key <= '6') {
        const item = leftItems[Number(e.key) - 1]
        if (item) {
          e.preventDefault()
          pickLeft(item.word.id)
        }
        return
      }

      const upper = e.key.toUpperCase()
      const rightIdx = RIGHT_KEYS.indexOf(upper as (typeof RIGHT_KEYS)[number])
      if (rightIdx >= 0 && rightItems[rightIdx]) {
        e.preventDefault()
        pickRight(rightItems[rightIdx]!.word.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [roundComplete, leftItems, rightItems, pickLeft, pickRight, startNextRound])

  if (leftItems.length < 2) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        目前牌組詞條數不足 2 條，無法啟動雙語配對消除。
      </Card>
    )
  }

  const headwordFont = scriptFontClass(leftItems[0]?.word.script.lang)

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      {/* Top Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">第 {roundNo} 輪</Badge>
          <span className="inline-flex items-center gap-1 font-mono font-semibold text-foreground">
            <Timer className="h-3.5 w-3.5 text-muted-foreground" />
            {formatElapsed(elapsedSec)}
          </span>
          <span className="inline-flex items-center gap-1 font-mono font-semibold text-brand">
            <Flame className="h-3.5 w-3.5" />
            連擊 {combo}
          </span>
          <span className="font-mono text-muted-foreground">
            完成 {matchedIds.size}/{leftItems.length} · 失誤 {mistakes}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPhonetics((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
          >
            {showPhonetics ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            <span>{showPhonetics ? '隱藏讀音' : '顯示讀音'}</span>
          </button>
          <Button type="button" variant="outline" size="sm" onClick={startNextRound}>
            <RotateCcw className="h-3.5 w-3.5" />
            換一組
          </Button>
        </div>
      </div>

      {roundComplete ? (
        <div className="mx-auto max-w-md rounded-2xl border border-success/35 bg-success-soft/35 p-6 text-center space-y-4">
          <div className="space-y-1">
            <Badge variant="teal">本輪配對完成</Badge>
            <h3 className="font-display text-2xl font-bold text-foreground">
              耗時 {formatElapsed(elapsedSec)} · 最高連擊 {bestCombo}
            </h3>
            <p className="text-xs text-muted-foreground">
              失誤 {mistakes} 次 · 結果已同步寫入 FSRS 複習排程（按 Enter 立即開始下一輪）
            </p>
          </div>
          <Button type="button" onClick={startNextRound}>
            <RotateCcw className="h-4 w-4" />
            繼續下一輪配對
          </Button>
        </div>
      ) : (
        <>
          <p className="text-center text-xs text-muted-foreground">
            點擊或用鍵盤配對：左欄按 <kbd className="rounded border border-border px-1 font-mono">1–6</kbd>、右欄按{' '}
            <kbd className="rounded border border-border px-1 font-mono">A–F</kbd>
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Left Column: Target Headwords */}
            <div className="space-y-2">
              {leftItems.map((item, idx) => {
                const id = item.word.id
                const isMatched = matchedIds.has(id)
                const isSelected = selectedLeft === id
                const isWrong = wrongPair?.left === id
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => pickLeft(id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isMatched && 'border-teal/30 bg-teal-soft/40 text-teal opacity-55 cursor-default',
                      !isMatched && !isSelected && !isWrong && 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised',
                      isSelected && 'border-brand bg-brand-soft text-brand ring-1 ring-inset ring-brand/60',
                      isWrong && 'border-danger bg-danger-soft text-danger animate-shake',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div lang={item.word.script.lang} className={cn(headwordFont, 'truncate text-base font-bold')}>
                        {item.word.script.text}
                      </div>
                      {showPhonetics && item.word.phonetics.primary && (
                        <div className="truncate font-mono text-[11px] text-muted-foreground">
                          {item.word.phonetics.primary}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-muted-foreground">
                      {isMatched ? <Check className="h-4 w-4 text-teal" /> : idx + 1}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Right Column: Traditional Chinese Glosses */}
            <div className="space-y-2">
              {rightItems.map((item, idx) => {
                const id = item.word.id
                const isMatched = matchedIds.has(id)
                const isSelected = selectedRight === id
                const isWrong = wrongPair?.right === id
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={isMatched}
                    onClick={() => pickRight(id)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isMatched && 'border-teal/30 bg-teal-soft/40 text-teal opacity-55 cursor-default',
                      !isMatched && !isSelected && !isWrong && 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised',
                      isSelected && 'border-brand bg-brand-soft text-brand ring-1 ring-inset ring-brand/60',
                      isWrong && 'border-danger bg-danger-soft text-danger animate-shake',
                    )}
                  >
                    <span className="min-w-0 flex-1 line-clamp-2 text-sm font-medium">
                      {item.gloss}
                    </span>
                    <span className="shrink-0 font-mono text-xs font-semibold text-muted-foreground">
                      {isMatched ? <Check className="h-4 w-4 text-teal" /> : RIGHT_KEYS[idx]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </Card>
  )
}
