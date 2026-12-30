import {
  FINAL_SECONDARY_CSS_VARS,
  FINAL_TIER_CSS_VARS,
  getFinalLegend,
  resolveKeycapFinalLines,
  type FinalColorFamily,
} from '../core/doublePinyinColors'
import type { KeyboardKeyCap, KeyboardProfile, KeyStrokeHint } from '../core/types'
import { cn } from '../lib/utils'

export interface InteractiveKeyboardProps {
  profile: KeyboardProfile
  expectedKeys?: KeyStrokeHint[]
  onKeyClick?: (key: string) => void
  compact?: boolean
  className?: string
}

/** Authentic 26-key physical QWERTY letter rows (no fake punctuation keys). */
const QWERTY_ROWS: readonly (readonly string[])[] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
] as const

const DEFAULT_ACCENT_KEYS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'] as const

function DualKeyCap({
  letter,
  cap,
  finalColorFamily,
  isActive,
  isNext,
  compact,
  onClick,
}: {
  letter: string
  cap?: KeyboardKeyCap
  finalColorFamily?: FinalColorFamily
  isActive: boolean
  isNext: boolean
  compact: boolean
  onClick?: (key: string) => void
}) {
  const initial = cap?.top && cap.top !== '—' ? cap.top : ''
  const finalFamily = cap?.bottom ?? ''
  const rawLines = cap?.bottomLines ?? (finalFamily ? [finalFamily] : [])
  const coloredLines =
    finalColorFamily && rawLines.length > 0
      ? resolveKeycapFinalLines(rawLines, finalColorFamily)
      : null
  const isMultiLine = Boolean(coloredLines && coloredLines.length > 1)
  const longestLineLen = coloredLines
    ? Math.max(...coloredLines.map((line) => line.map((t) => t.text).join(' ').length))
    : finalFamily.length

  return (
    <button
      type="button"
      tabIndex={-1}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onClick?.(letter)}
      aria-label={`鍵位 ${letter.toUpperCase()}${initial ? ` 聲母 ${initial}` : ''}${finalFamily ? ` 韻母 ${finalFamily}` : ''}`}
      className={cn(
        'flex flex-1 flex-col items-center justify-between rounded-[7px] border text-center transition-[transform,background-color,border-color,color,box-shadow] select-none',
        compact ? 'min-h-[44px] px-0.5 py-0.5' : 'min-h-[54px] px-1 py-1',
        isActive
          ? '-translate-y-0.5 border-brand bg-brand text-white shadow-sm'
          : isNext
            ? 'border-brand/70 bg-brand-soft text-foreground'
            : 'border-border-strong bg-surface-raised text-foreground hover:bg-fill/70',
        !cap && 'opacity-45',
      )}
    >
      <div
        className={cn(
          'flex w-full items-center justify-between px-0.5 font-mono leading-none',
          compact ? 'text-[9px]' : 'text-[10px]',
          isActive ? 'text-white/95' : 'text-muted-foreground',
        )}
      >
        <span className="font-bold uppercase">{letter}</span>
        {initial && (
          <span className={cn('font-semibold', isActive ? 'text-white' : 'text-foreground')}>
            {initial}
          </span>
        )}
      </div>
      {coloredLines && coloredLines.length > 0 ? (
        <div
          className={cn(
            'flex w-full flex-col items-center justify-end font-mono font-extrabold',
            isMultiLine
              ? compact
                ? 'gap-0 text-[8.5px] leading-[1.08]'
                : longestLineLen >= 8
                  ? 'gap-0 text-[9.5px] leading-[1.12] tracking-tight'
                  : 'gap-0 text-[10px] leading-[1.14]'
              : compact
                ? 'text-[9.5px] leading-tight'
                : longestLineLen >= 8
                  ? 'text-[10px] leading-tight tracking-tight'
                  : 'text-[11px] sm:text-[11.5px] leading-tight',
          )}
        >
          {coloredLines.map((line, li) => (
            <div
              key={li}
              className="flex max-w-full flex-nowrap items-center justify-center gap-1 whitespace-nowrap"
            >
              {line.map((tok, ti) => (
                <span
                  key={`${tok.text}-${ti}`}
                  style={
                    isActive
                      ? undefined
                      : {
                          color: tok.isSecondary
                            ? FINAL_SECONDARY_CSS_VARS[tok.tier]
                            : FINAL_TIER_CSS_VARS[tok.tier],
                        }
                  }
                  className={
                    isActive
                      ? 'text-white font-extrabold'
                      : tok.isSecondary
                        ? 'font-semibold'
                        : 'font-extrabold'
                  }
                >
                  {tok.text}
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div
          className={cn(
            'w-full truncate font-medium leading-tight',
            compact ? 'text-[9px]' : 'text-[10px] sm:text-[11px]',
            isActive ? 'text-white' : 'text-muted-foreground',
          )}
        >
          {finalFamily || '\u00a0'}
        </div>
      )}
    </button>
  )
}

function JamoKeyCap({
  letter,
  cap,
  isActive,
  isActiveShift,
  isNext,
  compact,
  onClick,
}: {
  letter: string
  cap?: KeyboardKeyCap
  isActive: boolean
  isActiveShift: boolean
  isNext: boolean
  compact: boolean
  onClick?: (key: string) => void
}) {
  const baseJamo = cap?.top ?? cap?.bottom ?? ''
  const shiftJamo = cap?.shift ?? ''

  return (
    <button
      type="button"
      tabIndex={-1}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onClick?.(isActiveShift && shiftJamo ? letter.toUpperCase() : letter)}
      aria-label={`鍵位 ${letter.toUpperCase()} ${baseJamo}${shiftJamo ? ` Shift ${shiftJamo}` : ''}`}
      className={cn(
        'flex flex-1 flex-col items-center justify-between rounded-[7px] border text-center transition-[transform,background-color,border-color,color,box-shadow] select-none',
        compact ? 'min-h-[44px] px-0.5 py-0.5' : 'min-h-[54px] px-1 py-1',
        isActive
          ? '-translate-y-0.5 border-brand bg-brand text-white shadow-sm'
          : isNext
            ? 'border-brand/70 bg-brand-soft text-foreground'
            : 'border-border-strong bg-surface-raised text-foreground hover:bg-fill/70',
        !cap && 'opacity-45',
      )}
    >
      <div
        className={cn(
          'flex w-full items-center justify-between px-0.5 font-mono leading-none',
          compact ? 'text-[9px]' : 'text-[10px]',
          isActive ? 'text-white/95' : 'text-muted-foreground',
        )}
      >
        <span className="font-bold uppercase">{letter}</span>
        {shiftJamo && (
          <span
            className={cn(
              'font-ko font-semibold',
              isActive && isActiveShift
                ? 'rounded bg-white/25 px-0.5 text-white'
                : isActive
                  ? 'text-white/80'
                  : 'text-brand',
            )}
          >
            ⇧{shiftJamo}
          </span>
        )}
      </div>
      <div
        className={cn(
          'font-ko font-bold leading-none',
          compact ? 'text-sm' : 'text-base sm:text-lg',
          isActive ? 'text-white' : 'text-foreground',
        )}
      >
        {isActive && isActiveShift && shiftJamo ? shiftJamo : baseJamo || '\u00a0'}
      </div>
    </button>
  )
}

export function InteractiveKeyboard({
  profile,
  expectedKeys,
  onKeyClick,
  compact = false,
  className,
}: InteractiveKeyboardProps) {
  if (profile.kind === 'none') return null

  const primaryHint = expectedKeys?.[0]
  const secondaryHint = expectedKeys?.[1]
  const primaryKey = primaryHint?.key.toLowerCase() ?? null
  const secondaryKey =
    secondaryHint && secondaryHint.key.toLowerCase() !== primaryKey
      ? secondaryHint.key.toLowerCase()
      : null

  // 1. Accent / Diacritic Bar (e.g. Spanish á é í ó ú ü ñ)
  if (profile.kind === 'accent-bar') {
    const keys =
      profile.accentKeys && profile.accentKeys.length > 0
        ? profile.accentKeys
        : DEFAULT_ACCENT_KEYS

    return (
      <div className={cn('flex flex-col items-center gap-1.5', className)}>
        <div
          className="flex flex-wrap items-center justify-center gap-1.5"
          role="group"
          aria-label="重音符號快捷列"
        >
          {keys.map((ch) => {
            const lower = ch.toLowerCase()
            const isActive = primaryKey === lower
            const isNext = secondaryKey === lower
            return (
              <button
                key={ch}
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onKeyClick?.(ch)}
                aria-label={`插入字元 ${ch}`}
                className={cn(
                  'inline-flex items-center justify-center rounded-lg border font-bold transition-[transform,background-color,border-color,color,box-shadow] select-none',
                  compact ? 'h-9 min-w-[38px] px-2 text-base' : 'h-10 min-w-[44px] px-2.5 text-lg',
                  isActive
                    ? '-translate-y-0.5 border-brand bg-brand text-white shadow-sm'
                    : isNext
                      ? 'border-brand/70 bg-brand-soft text-brand'
                      : 'border-border-strong bg-surface text-foreground shadow-xs hover:bg-surface-raised',
                )}
              >
                {ch}
              </button>
            )
          })}
        </div>
        {profile.legend && !compact && (
          <p className="text-center text-xs text-muted-foreground">{profile.legend}</p>
        )}
      </div>
    )
  }

  // 2. QWERTY Dual-Role (Cantonese / Mandarin Shuangpin) & QWERTY Jamo (KS X 5002 2-Bulsik)
  const isJamo = profile.kind === 'qwerty-jamo'
  const showShiftBanner = isJamo && primaryHint?.shift === true
  const hasSemicolonKey = !isJamo && Boolean(profile.caps?.[';'])
  const rows: readonly (readonly string[])[] = hasSemicolonKey
    ? [QWERTY_ROWS[0], [...QWERTY_ROWS[1], ';'], QWERTY_ROWS[2]]
    : QWERTY_ROWS

  return (
    <div
      className={cn(
        'rounded-[14px] border border-border bg-surface shadow-xs',
        compact ? 'p-1.5' : 'p-2.5 sm:p-3',
        className,
      )}
      aria-label={isJamo ? '互動兩套式鍵盤' : '互動雙拼鍵盤'}
    >
      {showShiftBanner && (
        <div className="mb-1.5 flex items-center justify-center">
          <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">
            ⇧ 按住 Shift + {primaryHint.key.toUpperCase()}
            {primaryHint.label ? `（${primaryHint.label}）` : ''}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1">
        {rows.map((row, rowIndex) => (
          <div
            key={rowIndex}
            className={cn(
              'flex justify-center gap-1',
              rowIndex === 1 && !hasSemicolonKey && 'px-[4%]',
              rowIndex === 2 && 'px-[11%]',
            )}
          >
            {row.map((letter) => {
              const cap = profile.caps?.[letter]
              const isActive = primaryKey === letter
              const isNext = secondaryKey === letter

              return isJamo ? (
                <JamoKeyCap
                  key={letter}
                  letter={letter}
                  cap={cap}
                  isActive={isActive}
                  isActiveShift={Boolean(primaryHint?.shift)}
                  isNext={isNext}
                  compact={compact}
                  onClick={onKeyClick}
                />
              ) : (
                <DualKeyCap
                  key={letter}
                  letter={letter}
                  cap={cap}
                  finalColorFamily={profile.finalColorFamily}
                  isActive={isActive}
                  isNext={isNext}
                  compact={compact}
                  onClick={onKeyClick}
                />
              )
            })}
          </div>
        ))}
      </div>

      {(profile.legend || profile.finalColorFamily) && (
        <div className="mt-2 flex flex-col items-center gap-1">
          {profile.finalColorFamily && (
            <div
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[10.5px] font-semibold"
              aria-label="韻母主元音家族色標"
            >
              <span className="text-muted-foreground">韻母元音：</span>
              {getFinalLegend(profile.finalColorFamily).map((item) => (
                <span key={item.tier} className="inline-flex items-center gap-1">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: item.cssVar }}
                    aria-hidden="true"
                  />
                  <span style={{ color: item.cssVar }}>{item.label}</span>
                </span>
              ))}
              <span className="text-muted-foreground">（主韻/跨族實色粗體 · 同族次韻柔色細體）</span>
            </div>
          )}
          {profile.legend && (
            <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
              {profile.legend}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
