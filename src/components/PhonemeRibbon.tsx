import { Check } from 'lucide-react'
import type { EvaluationResult, Lexeme, ScaffoldMode, TypingSegment } from '../core/types'
import { cn } from '../lib/utils'

export interface PhonemeRibbonProps {
  word: Lexeme
  /** Optional option-resolved typing metadata (e.g. Mandarin Shuangpin). */
  typing?: Lexeme['typing']
  evaluation: EvaluationResult
  scaffoldMode: ScaffoldMode
  hintLevel: number
  compact?: boolean
  className?: string
}

type SegmentState = 'done' | 'current' | 'mismatch' | 'pending'

interface ResolvedSegment {
  segment: TypingSegment
  state: SegmentState
  index: number
}

function resolveSegments(
  segments: TypingSegment[],
  evaluation: EvaluationResult,
): ResolvedSegment[] {
  const codeTotal = segments.reduce((sum, s) => sum + s.code.length, 0)
  const keysTotal = segments.reduce((sum, s) => sum + (s.keys?.length ?? s.code.length), 0)

  const spanMode: 'code' | 'keys' | 'unit' =
    evaluation.targetLength === codeTotal
      ? 'code'
      : evaluation.targetLength === keysTotal
        ? 'keys'
        : evaluation.targetLength === segments.length
          ? 'unit'
          : 'code'

  let cursor = 0
  let assignedCurrent = false

  return segments.map((segment, index) => {
    const span =
      spanMode === 'unit'
        ? 1
        : spanMode === 'keys'
          ? (segment.keys?.length ?? Math.max(1, segment.code.length))
          : Math.max(1, segment.code.length)
    const start = cursor
    const end = cursor + span
    cursor = end

    let state: SegmentState = 'pending'
    if (evaluation.status === 'match' || evaluation.matchedLength >= end) {
      state = 'done'
    } else if (!assignedCurrent && evaluation.matchedLength >= start) {
      assignedCurrent = true
      state = evaluation.status === 'mismatch' ? 'mismatch' : 'current'
    }

    return { segment, state, index }
  })
}

function formatSegmentCode(segment: TypingSegment): string {
  if (segment.keys && segment.keys.length > 0) {
    const joined = segment.keys.map((k) => k.toUpperCase()).join('+')
    if (segment.label.toLowerCase() === segment.code.toLowerCase()) {
      return joined
    }
    return segment.code
  }
  return segment.code
}

function renderSegmentText(
  segment: TypingSegment,
  state: SegmentState,
  revealed: boolean,
  partialReveal: boolean,
): { primary: string; secondary?: string } {
  if (revealed || state === 'done') {
    const codeText = formatSegmentCode(segment)
    const sameText = segment.label.trim().toLowerCase() === codeText.trim().toLowerCase()
    if (sameText) {
      return { primary: segment.label }
    }
    return { primary: segment.label, secondary: codeText }
  }

  if (partialReveal) {
    const firstHint = segment.keys?.[0]?.toUpperCase() ?? segment.code.slice(0, 1)
    return { primary: firstHint ? `${firstHint}…` : '••' }
  }

  return { primary: '••' }
}

export function PhonemeRibbon({
  word,
  typing,
  evaluation,
  scaffoldMode,
  hintLevel,
  compact = false,
  className,
}: PhonemeRibbonProps) {
  const activeTyping = typing ?? word.typing
  const segments = activeTyping.segments
  const isGuided = scaffoldMode === 'guided'
  const isFullRevealed = isGuided || hintLevel >= 2 || evaluation.status === 'match'
  const isFirstHint = !isFullRevealed && hintLevel >= 1
  const nextKey = evaluation.expectedKeys?.[0]

  // Case 1: Structured per-syllable / per-morpheme segments
  if (segments && segments.length > 0) {
    const resolved = resolveSegments(segments, evaluation)
    const firstActiveIndex = resolved.find((r) => r.state === 'current' || r.state === 'mismatch')?.index ?? 0

    return (
      <div
        className={cn(
          'inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-[10px] border border-border bg-surface-raised',
          compact ? 'px-2.5 py-1' : 'px-3.5 py-2',
          className,
        )}
        aria-label="即時音素對齊"
      >
        {resolved.map(({ segment, state, index }) => {
          const allowPartial = isFirstHint && index === firstActiveIndex
          const { primary, secondary } = renderSegmentText(
            segment,
            state,
            isFullRevealed,
            allowPartial,
          )

          return (
            <span key={`${index}-${segment.label}`} className="inline-flex items-center gap-1.5">
              {index > 0 && (
                <span className="text-xs text-muted-foreground/60" aria-hidden="true">
                  ·
                </span>
              )}
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md font-mono font-semibold transition-colors',
                  compact ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-0.5 text-sm',
                  state === 'done' && 'bg-teal-soft text-teal',
                  state === 'current' && 'bg-brand-soft text-brand ring-1 ring-inset ring-brand',
                  state === 'mismatch' &&
                    'bg-danger-soft text-danger ring-1 ring-inset ring-danger/70',
                  state === 'pending' && 'text-muted-foreground',
                )}
              >
                {state === 'done' && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                <span>{primary}</span>
                {secondary && (
                  <span className="font-mono text-[0.88em] opacity-85">{secondary}</span>
                )}
              </span>
            </span>
          )
        })}

        {!compact && evaluation.status === 'mismatch' && (
          <span className="ml-1.5 text-xs font-medium text-danger">輸入有誤，請檢查拼寫</span>
        )}

        {!compact &&
          evaluation.status !== 'mismatch' &&
          evaluation.status !== 'match' &&
          nextKey &&
          (isGuided || hintLevel >= 1) && (
            <span className="ml-1.5 text-xs text-muted-foreground">
              下一步：按{' '}
              <strong className="font-mono font-bold text-brand">
                {nextKey.shift ? `⇧${nextKey.key.toUpperCase()}` : nextKey.key.toUpperCase()}
              </strong>
              {nextKey.label ? `（${nextKey.label}）` : ''}
            </span>
          )}
      </div>
    )
  }

  // Case 2: Breakdown string fallback
  const breakdown = activeTyping.breakdown
  if (!breakdown && evaluation.status !== 'mismatch' && hintLevel === 0) {
    return null
  }

  if (evaluation.status === 'mismatch') {
    return (
      <div
        className={cn(
          'inline-flex items-center gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger',
          className,
        )}
        role="status"
      >
        <span>輸入前綴不符，請檢查拼寫</span>
        {isFullRevealed && breakdown && (
          <span className="font-mono text-foreground/80">· {breakdown}</span>
        )}
      </div>
    )
  }

  if (isFullRevealed && breakdown) {
    return (
      <div
        className={cn(
          'inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-[10px] border border-border bg-surface-raised font-mono font-medium text-foreground/90',
          compact ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
          className,
        )}
        aria-label="鍵位拆解提示"
      >
        <span>{breakdown}</span>
      </div>
    )
  }

  if (isFirstHint) {
    const firstChar =
      nextKey?.key.toUpperCase() ??
      activeTyping.displayAnswer.trim().slice(0, 1)
    return (
      <div
        className={cn(
          'inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-surface-raised px-3 py-1 text-xs font-medium text-muted-foreground',
          className,
        )}
      >
        <span>首鍵提示：</span>
        <strong className="font-mono text-sm font-bold text-brand">
          {nextKey?.shift ? `⇧${firstChar}` : firstChar}
        </strong>
        {nextKey?.label ? <span>（{nextKey.label}）</span> : null}
      </div>
    )
  }

  return null
}
