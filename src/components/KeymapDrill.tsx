import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Keyboard,
  Pause,
  Play,
  RotateCcw,
  Target,
  Zap,
} from 'lucide-react'
import type {
  KeyboardProfile,
  KeymapGroup,
  KeyStrokeHint,
  LanguagePlugin,
} from '../core/types'
import { playCorrectSound, playErrorSound } from '../core/sound'
import { cn } from '../lib/utils'
import { InteractiveKeyboard } from './InteractiveKeyboard'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'

export interface DrillTarget {
  /** Stable unique target id (e.g. 'dual-final:l', 'jamo-shift:q', 'group:a:á') */
  id: string
  /** Lowercase physical key (a-z or ';') */
  key: string
  /** Whether Shift must be held (e.g. Korean tense consonants / compound vowels) */
  shift: boolean
  /** Short category label shown above the prompt */
  category: string
  /** Prompt displayed to the user (e.g. 'zh', 'iang · uang', 'ㅃ', 'á') */
  prompt: string
  /** True for Korean Jamo glyphs so font-ko is applied */
  isJamo?: boolean
}

export interface KeyStat {
  attempts: number
  errors: number
}

export interface KeymapDrillProps {
  plugin: LanguagePlugin
  keyboardProfile: KeyboardProfile
  keymapGroups: KeymapGroup[]
  soundEffects: boolean
}

interface DrillFeedback {
  kind: 'correct' | 'wrong'
  message: string
  reactionMs?: number
}

const IGNORED_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'Tab',
  'Escape',
  'Enter',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  ' ',
  'Unidentified',
])

const SINGLE_PHYSICAL_KEY_RE = /^[a-z;]$/

function isHangulConsonantJamo(ch: string): boolean {
  return ch >= '\u3131' && ch <= '\u314e'
}

/**
 * Extract single-key blind-typing drill targets from a KeyboardProfile's caps
 * (for `qwerty-dual` and `qwerty-jamo`) or fallback to single-char physical keys
 * in `keymapGroups`.
 */
// oxlint-disable-next-line react/only-export-components
export function extractDrillTargets(
  keyboardProfile: KeyboardProfile,
  keymapGroups: KeymapGroup[],
): DrillTarget[] {
  const targets: DrillTarget[] = []

  if (keyboardProfile.kind === 'qwerty-dual' && keyboardProfile.caps) {
    for (const [rawKey, cap] of Object.entries(keyboardProfile.caps)) {
      const key = rawKey.toLowerCase()
      if (!SINGLE_PHYSICAL_KEY_RE.test(key)) continue

      const top = cap.top?.trim()
      if (top && top !== '—') {
        targets.push({
          id: `dual-initial:${key}`,
          key,
          shift: false,
          category: '聲母',
          prompt: top,
        })
      }

      const bottom = cap.bottom?.trim()
      if (bottom && bottom !== '—') {
        targets.push({
          id: `dual-final:${key}`,
          key,
          shift: false,
          category: '韻母',
          prompt: bottom,
        })
      }
    }
    return targets
  }

  if (keyboardProfile.kind === 'qwerty-jamo' && keyboardProfile.caps) {
    for (const [rawKey, cap] of Object.entries(keyboardProfile.caps)) {
      const key = rawKey.toLowerCase()
      if (!SINGLE_PHYSICAL_KEY_RE.test(key)) continue

      const base = (cap.top ?? cap.bottom ?? '').trim()
      if (base) {
        targets.push({
          id: `jamo:${key}`,
          key,
          shift: false,
          category: isHangulConsonantJamo(base) ? '輔音' : '元音',
          prompt: base,
          isJamo: true,
        })
      }

      const shifted = cap.shift?.trim()
      if (shifted) {
        targets.push({
          id: `jamo-shift:${key}`,
          key,
          shift: true,
          category: isHangulConsonantJamo(shifted) ? 'Shift 緊音' : 'Shift 雙元音',
          prompt: shifted,
          isJamo: true,
        })
      }
    }
    return targets
  }

  // Fallback: extract non-trivial single-key mappings from keymapGroups
  const seen = new Set<string>()
  for (const group of keymapGroups) {
    const groupCategory = group.title.split('·')[0]?.trim() || '鍵位'
    for (const info of group.keys) {
      const key = info.key.trim().toLowerCase()
      const label = info.label.trim()
      if (!SINGLE_PHYSICAL_KEY_RE.test(key)) continue
      if (!label || label.toLowerCase() === key) continue

      const id = `group:${key}:${label}`
      if (seen.has(id)) continue
      seen.add(id)

      targets.push({
        id,
        key,
        shift: false,
        category: groupCategory,
        prompt: label,
      })
    }
  }

  return targets
}

function formatKeyCap(key: string, shift: boolean): string {
  const display = key === ';' ? ';' : key.toUpperCase()
  return shift ? `Shift + ${display}` : display
}

function formatShortKey(key: string, shift: boolean): string {
  const display = key === ';' ? ';' : key.toUpperCase()
  return shift ? `⇧${display}` : display
}

function resolvePhysicalKey(e: KeyboardEvent): string | null {
  if (IGNORED_KEYS.has(e.key)) return null
  if (/^F\d{1,2}$/.test(e.key)) return null

  // Prefer physical key code so blind typing still works even if an OS IME is active
  if (/^Key[A-Z]$/.test(e.code)) {
    return e.code.slice(3).toLowerCase()
  }
  if (e.code === 'Semicolon') {
    return ';'
  }
  if (e.key.length === 1) {
    const lower = e.key.toLowerCase()
    if (SINGLE_PHYSICAL_KEY_RE.test(lower)) {
      return lower
    }
  }
  return null
}

function pickRandomTarget(pool: DrillTarget[], excludeId?: string): DrillTarget | null {
  if (pool.length === 0) return null
  if (pool.length === 1) return pool[0] ?? null
  const candidates = excludeId ? pool.filter((t) => t.id !== excludeId) : pool
  const list = candidates.length > 0 ? candidates : pool
  return list[Math.floor(Math.random() * list.length)] ?? null
}

export function KeymapDrill({
  plugin,
  keyboardProfile,
  keymapGroups,
  soundEffects,
}: KeymapDrillProps) {
  const allTargets = useMemo(
    () => extractDrillTargets(keyboardProfile, keymapGroups),
    [keyboardProfile, keymapGroups],
  )

  const categories = useMemo(() => {
    const unique: string[] = []
    for (const t of allTargets) {
      if (!unique.includes(t.category)) unique.push(t.category)
    }
    return unique
  }, [allTargets])

  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [weakOnly, setWeakOnly] = useState(false)
  const [active, setActive] = useState(true)
  const [showKeyboard, setShowKeyboard] = useState(false)
  const [touchShift, setTouchShift] = useState(false)

  // Session metrics
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [totalAttempts, setTotalAttempts] = useState(0)
  const [totalCorrect, setTotalCorrect] = useState(0)
  const [totalReactionMs, setTotalReactionMs] = useState(0)
  const [reactionCount, setReactionCount] = useState(0)
  const [keyStats, setKeyStats] = useState<Record<string, KeyStat>>({})

  // Current prompt & feedback
  const [currentTarget, setCurrentTarget] = useState<DrillTarget | null>(() =>
    pickRandomTarget(allTargets),
  )
  const [feedback, setFeedback] = useState<DrillFeedback | null>(null)
  const [flashState, setFlashState] = useState<'idle' | 'correct' | 'wrong'>('idle')
  const [shakeNonce, setShakeNonce] = useState(0)
  const [revealMissKey, setRevealMissKey] = useState<KeyStrokeHint | null>(null)

  const shownAtRef = useRef<number>(0)
  const missedCurrentRef = useRef(false)
  const flashTimerRef = useRef<number | null>(null)
  const revealTimerRef = useRef<number | null>(null)

  useEffect(() => {
    shownAtRef.current = performance.now()
  }, [])

  const targetById = useMemo(() => {
    const map = new Map<string, DrillTarget>()
    for (const t of allTargets) map.set(t.id, t)
    return map
  }, [allTargets])

  // Compute weakest keys sorted by error rate desc, then error count desc
  const weakEntries = useMemo(() => {
    const list: { target: DrillTarget; attempts: number; errors: number; errorRate: number }[] = []
    for (const [id, stat] of Object.entries(keyStats)) {
      if (stat.errors <= 0) continue
      const target = targetById.get(id)
      if (!target) continue
      list.push({
        target,
        attempts: stat.attempts,
        errors: stat.errors,
        errorRate: stat.attempts > 0 ? stat.errors / stat.attempts : 0,
      })
    }
    list.sort((a, b) => b.errorRate - a.errorRate || b.errors - a.errors)
    return list
  }, [keyStats, targetById])

  const activePool = useMemo(() => {
    if (weakOnly && weakEntries.length > 0) {
      return weakEntries.map((e) => e.target)
    }
    if (selectedCategory === 'all') return allTargets
    const filtered = allTargets.filter((t) => t.category === selectedCategory)
    return filtered.length > 0 ? filtered : allTargets
  }, [allTargets, selectedCategory, weakOnly, weakEntries])

  const clearTimers = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current)
      flashTimerRef.current = null
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current)
      revealTimerRef.current = null
    }
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  // Ensure currentTarget stays valid when pool changes (e.g. switching category or weak-only mode)
  const advanceToPool = useCallback(
    (pool: DrillTarget[], excludeId?: string) => {
      const next = pickRandomTarget(pool, excludeId)
      setCurrentTarget(next)
      missedCurrentRef.current = false
      shownAtRef.current = performance.now()
      setTouchShift(false)
    },
    [],
  )

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat)
    setWeakOnly(false)
    setFeedback(null)
    setRevealMissKey(null)
    setFlashState('idle')
    const nextPool = cat === 'all' ? allTargets : allTargets.filter((t) => t.category === cat)
    advanceToPool(nextPool.length > 0 ? nextPool : allTargets)
  }

  const handleToggleWeakOnly = () => {
    if (weakOnly) {
      setWeakOnly(false)
      setFeedback(null)
      setRevealMissKey(null)
      const nextPool =
        selectedCategory === 'all'
          ? allTargets
          : allTargets.filter((t) => t.category === selectedCategory)
      advanceToPool(nextPool.length > 0 ? nextPool : allTargets)
    } else if (weakEntries.length >= 2) {
      setWeakOnly(true)
      setFeedback(null)
      setRevealMissKey(null)
      advanceToPool(weakEntries.map((e) => e.target))
    }
  }

  const handleReset = () => {
    clearTimers()
    setStreak(0)
    setBestStreak(0)
    setTotalAttempts(0)
    setTotalCorrect(0)
    setTotalReactionMs(0)
    setReactionCount(0)
    setKeyStats({})
    setWeakOnly(false)
    setFeedback(null)
    setFlashState('idle')
    setRevealMissKey(null)
    setActive(true)
    const nextPool =
      selectedCategory === 'all'
        ? allTargets
        : allTargets.filter((t) => t.category === selectedCategory)
    advanceToPool(nextPool.length > 0 ? nextPool : allTargets)
  }

  const evaluateStroke = useCallback(
    (pressedKey: string, shiftPressed: boolean) => {
      if (!active || !currentTarget) return

      const isJamo = keyboardProfile.kind === 'qwerty-jamo'
      const keyMatches = pressedKey === currentTarget.key
      const shiftMatches = isJamo
        ? shiftPressed === currentTarget.shift
        : !currentTarget.shift || shiftPressed

      const now = performance.now()
      const elapsedMs = shownAtRef.current > 0 ? Math.round(now - shownAtRef.current) : 0

      setTotalAttempts((n) => n + 1)

      if (keyMatches && shiftMatches) {
        if (soundEffects) playCorrectSound()

        const nextStreak = streak + 1
        setTotalCorrect((n) => n + 1)
        setStreak(nextStreak)
        setBestStreak((b) => Math.max(b, nextStreak))

        if (!missedCurrentRef.current && elapsedMs >= 30 && elapsedMs <= 10000) {
          setTotalReactionMs((sum) => sum + elapsedMs)
          setReactionCount((c) => c + 1)
        }

        setKeyStats((prev) => {
          const cur = prev[currentTarget.id] ?? { attempts: 0, errors: 0 }
          return {
            ...prev,
            [currentTarget.id]: { attempts: cur.attempts + 1, errors: cur.errors },
          }
        })

        clearTimers()
        setRevealMissKey(null)
        setFlashState('correct')
        setFeedback({
          kind: 'correct',
          message: `${currentTarget.prompt} → ${formatKeyCap(currentTarget.key, currentTarget.shift)}`,
          reactionMs: !missedCurrentRef.current && elapsedMs <= 10000 ? elapsedMs : undefined,
        })

        flashTimerRef.current = window.setTimeout(() => {
          setFlashState('idle')
        }, 260)

        advanceToPool(activePool, currentTarget.id)
      } else {
        if (soundEffects) playErrorSound()

        missedCurrentRef.current = true
        setStreak(0)
        setShakeNonce((n) => n + 1)

        setKeyStats((prev) => {
          const cur = prev[currentTarget.id] ?? { attempts: 0, errors: 0 }
          return {
            ...prev,
            [currentTarget.id]: { attempts: cur.attempts + 1, errors: cur.errors + 1 },
          }
        })

        const expectedLabel = formatKeyCap(currentTarget.key, currentTarget.shift)
        const pressedLabel = formatKeyCap(pressedKey, isJamo && shiftPressed)

        let message: string
        if (keyMatches && currentTarget.shift && !shiftPressed) {
          message = `按到 ${pressedKey.toUpperCase()}，此鍵須同時按住 ${expectedLabel}`
        } else if (keyMatches && !currentTarget.shift && shiftPressed) {
          message = `多按了 Shift，直接按 ${expectedLabel} 即可`
        } else {
          message = `按到 ${pressedLabel}，正確鍵位為 ${expectedLabel}`
        }

        clearTimers()
        setFlashState('wrong')
        setFeedback({ kind: 'wrong', message })
        setRevealMissKey({
          key: currentTarget.key,
          shift: currentTarget.shift,
          label: currentTarget.prompt,
        })

        flashTimerRef.current = window.setTimeout(() => {
          setFlashState('idle')
        }, 420)

        revealTimerRef.current = window.setTimeout(() => {
          setRevealMissKey(null)
        }, 2400)
      }
    },
    [
      active,
      activePool,
      advanceToPool,
      clearTimers,
      currentTarget,
      keyboardProfile.kind,
      soundEffects,
      streak,
    ],
  )

  // Global physical keyboard listener — instant single-keystroke response
  useEffect(() => {
    if (!active || !currentTarget) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const targetEl = e.target as HTMLElement | null
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return
      }

      const physicalKey = resolvePhysicalKey(e)
      if (!physicalKey) return

      e.preventDefault()
      evaluateStroke(physicalKey, e.shiftKey)
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, currentTarget, evaluateStroke])

  const handleVirtualKeyClick = useCallback(
    (key: string) => {
      if (!active) return
      const isUpper = key.length === 1 && key >= 'A' && key <= 'Z'
      const normalized = key.toLowerCase()
      if (!SINGLE_PHYSICAL_KEY_RE.test(normalized)) return
      evaluateStroke(normalized, touchShift || isUpper)
    },
    [active, evaluateStroke, touchShift],
  )

  if (allTargets.length === 0 || !currentTarget) {
    return null
  }

  const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null
  const avgReactionMs = reactionCount > 0 ? Math.round(totalReactionMs / reactionCount) : null
  const hasInteractiveKeyboard =
    keyboardProfile.kind === 'qwerty-dual' || keyboardProfile.kind === 'qwerty-jamo'
  const showKeyboardSection = hasInteractiveKeyboard && (showKeyboard || revealMissKey !== null)
  const isJamoProfile = keyboardProfile.kind === 'qwerty-jamo'

  return (
    <div className="space-y-4">
      {/* Top Toolbar: Status, Category Filter & Controls */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                'inline-flex h-2.5 w-2.5 rounded-full transition-colors',
                active ? 'bg-success animate-pulse' : 'bg-muted-foreground/40',
              )}
              aria-hidden="true"
            />
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                {plugin.name} · 鍵位反應盲打
              </h2>
              <p className="text-xs text-muted-foreground">
                {active
                  ? '直接敲擊實體鍵盤作答，無須點擊輸入框'
                  : '訓練已暫停，按「繼續訓練」恢復鍵盤偵測'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {hasInteractiveKeyboard && (
              <Button
                type="button"
                variant={showKeyboard ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setShowKeyboard((v) => !v)}
                aria-pressed={showKeyboard}
              >
                {showKeyboard ? (
                  <Eye className="h-3.5 w-3.5 text-brand" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
                )}
                顯示鍵盤提示
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setActive((prev) => {
                  const next = !prev
                  if (next) shownAtRef.current = performance.now()
                  return next
                })
              }}
            >
              {active ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  暫停
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  繼續訓練
                </>
              )}
            </Button>

            <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              重設
            </Button>
          </div>
        </div>

        {/* Category Filter Pills (when multiple categories exist) */}
        {categories.length > 1 && (
          <div
            className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3"
            role="group"
            aria-label="篩選訓練鍵位類別"
          >
            <span className="mr-1 text-xs text-muted-foreground">範圍：</span>
            <button
              type="button"
              onClick={() => handleSelectCategory('all')}
              aria-pressed={!weakOnly && selectedCategory === 'all'}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                !weakOnly && selectedCategory === 'all'
                  ? 'border-brand bg-brand text-white'
                  : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
              )}
            >
              全部（{allTargets.length}）
            </button>
            {categories.map((cat) => {
              const count = allTargets.filter((t) => t.category === cat).length
              const isSelected = !weakOnly && selectedCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  aria-pressed={isSelected}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    isSelected
                      ? 'border-brand bg-brand text-white'
                      : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                  )}
                >
                  {cat}（{count}）
                </button>
              )
            })}
          </div>
        )}
      </Card>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Card className="px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Flame className="h-3.5 w-3.5 text-brand" />
            目前連擊
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-foreground">{streak}</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              最佳 {bestStreak}
            </span>
          </div>
        </Card>

        <Card className="px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 text-teal" />
            正確率
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-foreground">
              {accuracy !== null ? `${accuracy}%` : '—'}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {totalCorrect}/{totalAttempts}
            </span>
          </div>
        </Card>

        <Card className="px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Gauge className="h-3.5 w-3.5 text-indigo" />
            平均反應
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-foreground">
              {avgReactionMs !== null ? avgReactionMs : '—'}
            </span>
            {avgReactionMs !== null && (
              <span className="font-mono text-[11px] text-muted-foreground">ms</span>
            )}
          </div>
        </Card>

        <Card className="px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Zap className="h-3.5 w-3.5 text-amber" />
            訓練題池
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-foreground">
              {activePool.length}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {weakOnly ? '弱鍵專攻' : '組鍵位'}
            </span>
          </div>
        </Card>
      </div>

      {/* Central Tactile Prompt Stage */}
      <Card
        key={shakeNonce}
        className={cn(
          'relative overflow-hidden px-5 py-8 sm:py-10 text-center transition-colors duration-200',
          flashState === 'correct' && 'border-success/55 bg-success-soft/25',
          flashState === 'wrong' && 'border-danger/60 bg-danger-soft/25 animate-shake',
          !active && 'opacity-70',
        )}
      >
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Badge variant={currentTarget.shift ? 'brand' : 'secondary'}>
            {currentTarget.category}
          </Badge>
          {weakOnly && (
            <Badge variant="amber">
              <Target className="h-3 w-3" />
              專攻弱鍵模式
            </Badge>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <span
            className={cn(
              'font-bold tracking-tight text-foreground',
              currentTarget.isJamo
                ? 'font-ko text-5xl sm:text-6xl'
                : currentTarget.prompt.length > 10
                  ? 'font-mono text-2xl sm:text-3xl'
                  : 'font-mono text-4xl sm:text-5xl',
            )}
          >
            {currentTarget.prompt}
          </span>
          <span className="font-mono text-xl text-muted-foreground" aria-hidden="true">
            →
          </span>
          <span
            className={cn(
              'inline-flex h-12 min-w-12 items-center justify-center rounded-xl border-2 border-dashed px-3 font-mono text-2xl font-bold transition-colors',
              flashState === 'correct'
                ? 'border-success bg-success-soft text-success'
                : flashState === 'wrong'
                  ? 'border-danger bg-danger-soft text-danger'
                  : 'border-border-strong bg-surface-raised text-muted-foreground',
            )}
            aria-label="等待按鍵作答"
          >
            ?
          </span>
        </div>

        {/* Instant Feedback Banner */}
        <div className="mt-6 min-h-7 flex items-center justify-center" aria-live="polite">
          {feedback ? (
            <div
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium',
                feedback.kind === 'correct'
                  ? 'border-success/30 bg-success-soft text-success'
                  : 'border-danger/30 bg-danger-soft text-danger',
              )}
            >
              {feedback.kind === 'correct' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{feedback.message}</span>
              {feedback.reactionMs !== undefined && (
                <span className="font-mono opacity-80">· {feedback.reactionMs} ms</span>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {currentTarget.shift
                ? '提示：此音位需配合 Shift 組合鍵輸入'
                : '按下實體鍵盤對應按鍵，答錯時會自動亮起正確鍵位'}
            </p>
          )}
        </div>
      </Card>

      {/* Interactive Keyboard (visible when user toggles assist ON, or transiently on miss) */}
      {showKeyboardSection && (
        <Card className="p-4 space-y-3 animate-pop">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Keyboard className="h-3.5 w-3.5 text-brand" />
              {revealMissKey && !showKeyboard
                ? '答錯鍵位提示（按對後自動隱藏）'
                : '互動輔助鍵盤（行動裝置可直接點擊作答）'}
            </div>

            {isJamoProfile && showKeyboard && (
              <button
                type="button"
                onClick={() => setTouchShift((s) => !s)}
                aria-pressed={touchShift}
                className={cn(
                  'rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer',
                  touchShift
                    ? 'border-brand bg-brand text-white'
                    : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                )}
              >
                ⇧ Shift {touchShift ? '已鎖定' : '關閉'}
              </button>
            )}
          </div>

          <InteractiveKeyboard
            profile={keyboardProfile}
            expectedKeys={revealMissKey ? [revealMissKey] : undefined}
            onKeyClick={handleVirtualKeyClick}
          />
        </Card>
      )}

      {/* Weak Keys Diagnostics & Drill-Only-Weak-Keys Mode */}
      {(weakEntries.length >= 2 || weakOnly) && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-foreground flex items-center gap-1.5">
                <Target className="h-4 w-4 text-brand" />
                弱鍵統計
              </h3>
              <p className="text-xs text-muted-foreground">
                依錯誤率排序最常按錯的鍵位，可一鍵切換為專攻訓練
              </p>
            </div>

            <Button
              type="button"
              variant={weakOnly ? 'brand' : 'outline'}
              size="sm"
              onClick={handleToggleWeakOnly}
            >
              <Target className="h-3.5 w-3.5" />
              {weakOnly ? '返回全部鍵位' : `專攻弱鍵（${weakEntries.length}）`}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {weakEntries.slice(0, 8).map(({ target, attempts, errors, errorRate }) => {
              const pct = Math.round(errorRate * 100)
              return (
                <div
                  key={target.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-danger/25 bg-danger-soft/50 px-2.5 py-1.5 text-xs"
                >
                  <span className="inline-flex min-w-6 items-center justify-center rounded-md bg-surface px-1.5 py-0.5 font-mono text-[11px] font-bold text-brand border border-border">
                    {formatShortKey(target.key, target.shift)}
                  </span>
                  <span
                    className={cn(
                      'font-semibold text-foreground',
                      target.isJamo ? 'font-ko' : 'font-mono',
                    )}
                  >
                    {target.prompt}
                  </span>
                  <span className="font-mono text-[11px] text-danger">
                    {pct}%（{errors}/{attempts}）
                  </span>
                </div>
              )
            })}
          </div>
        </Card>
      )}
    </div>
  )
}
