import { Flame, RefreshCw } from 'lucide-react'
import {
  DAILY_GOAL_OPTIONS,
  getStreak,
  getTodayWords,
  last7Days,
} from '../core/activity'
import { ALL_LANGUAGE_IDS, type LanguageId } from '../core/types'
import { META_BY_ID } from '../languages'
import { useAppStore } from '../state/appStore'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { cn } from '../lib/utils'

export interface DashboardProps {
  onQuickReview: (lang: LanguageId) => void
}

const RING_RADIUS = 46
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

export function Dashboard({ onQuickReview }: DashboardProps) {
  const { preferences, activity, getProgress, getDueIds, setDailyGoal } = useAppStore()

  const dailyGoal = preferences.dailyGoal
  const todayWords = getTodayWords(activity)
  const streak = getStreak(activity)
  const bars = last7Days(activity)
  const weekTotal = bars.reduce((sum, b) => sum + b.words, 0)
  const maxBar = Math.max(dailyGoal, ...bars.map((b) => b.words), 1)

  const goalPct = Math.min(1, dailyGoal > 0 ? todayWords / dailyGoal : 0)
  const dashOffset = RING_CIRCUMFERENCE * (1 - goalPct)
  const remaining = Math.max(0, dailyGoal - todayWords)

  // Aggregate cross-language KPIs and SRS due counts
  let totalAnswered = 0
  let totalCorrect = 0
  let totalMastered = 0
  const dueByLang: { id: LanguageId; name: string; count: number }[] = []

  for (const id of ALL_LANGUAGE_IDS) {
    const p = getProgress(id)
    totalAnswered += p.totalAnswered
    totalCorrect += p.totalCorrect
    for (const m of Object.values(p.mastery)) {
      if (m >= 2) totalMastered += 1
    }
    const dueCount = getDueIds(id).length
    if (dueCount > 0) {
      dueByLang.push({ id, name: META_BY_ID[id].name, count: dueCount })
    }
  }

  dueByLang.sort((a, b) => b.count - a.count)
  const totalDue = dueByLang.reduce((sum, d) => sum + d.count, 0)
  const topDueLang = dueByLang[0]?.id ?? null
  const accuracyPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : null

  return (
    <section aria-label="學習節奏與間隔重複">
      <p className="mb-3 text-xs font-semibold tracking-wider text-muted-foreground">
        學習節奏與間隔重複
      </p>
      <Card className="p-5 sm:p-6">
        {/* Goal Ring + Streak */}
        <div className="flex items-center gap-5">
          <div className="relative h-[108px] w-[108px] shrink-0">
            <svg
              width="108"
              height="108"
              viewBox="0 0 108 108"
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="54"
                cy="54"
                r={RING_RADIUS}
                fill="none"
                stroke="var(--fill)"
                strokeWidth="8"
              />
              <circle
                cx="54"
                cy="54"
                r={RING_RADIUS}
                fill="none"
                stroke={goalPct >= 1 ? 'var(--brand)' : 'var(--teal)'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="font-display text-2xl font-bold leading-none tabular-nums">
                {todayWords}
                <span className="font-sans text-xs font-medium text-muted-foreground">
                  /{dailyGoal}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">今日詞數</div>
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold leading-tight">今日目標</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {remaining === 0 ? '已達成今日目標，表現出色' : `距離今日目標尚餘 ${remaining} 詞`}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <Badge variant={streak > 0 ? 'brand' : 'secondary'}>
                <Flame className="h-3.5 w-3.5" />
                {streak > 0 ? `連續 ${streak} 天` : '今日開始累積'}
              </Badge>
            </div>
          </div>
        </div>

        {/* 3 Compact KPI Stats */}
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-4">
          <div className="rounded-[10px] bg-surface-raised px-3 py-2.5">
            <div className="font-mono text-lg font-bold leading-tight">
              {totalAnswered.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">累計練習詞</div>
          </div>
          <div className="rounded-[10px] bg-surface-raised px-3 py-2.5">
            <div className="font-mono text-lg font-bold leading-tight">
              {totalMastered.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">已掌握詞條</div>
          </div>
          <div className="rounded-[10px] bg-surface-raised px-3 py-2.5">
            <div className="font-mono text-lg font-bold leading-tight">
              {accuracyPct !== null ? `${accuracyPct}%` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">首次正確率</div>
          </div>
        </div>

        {/* 7-Day Learning Rhythm Chart */}
        <div className="mt-5 border-t border-border pt-4">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-xs font-semibold">近 7 日練習量</span>
            <span className="font-mono text-xs text-muted-foreground">
              {weekTotal.toLocaleString()} 詞 / 週
            </span>
          </div>
          <div className="flex h-[88px] items-end gap-2">
            {bars.map((bar) => {
              const heightPx =
                bar.words > 0 ? Math.max(8, Math.round((bar.words / maxBar) * 52)) : 4
              return (
                <div
                  key={bar.date}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {bar.words > 0 ? bar.words : ''}
                  </span>
                  <div
                    className={cn(
                      'w-full rounded-t-[5px] rounded-b-[2px] transition-[height,background-color] duration-300',
                      bar.isToday
                        ? 'bg-brand'
                        : bar.words > 0
                          ? 'bg-teal/75'
                          : 'bg-fill',
                    )}
                    style={{ height: `${heightPx}px` }}
                    title={`${bar.date}：${bar.words} 詞`}
                  />
                  <span
                    className={cn(
                      'text-[11px]',
                      bar.isToday ? 'font-bold text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {bar.isToday ? '今日' : bar.label.replace('週', '')}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Daily Goal Selector */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3.5">
          <span className="text-xs text-muted-foreground">每日目標詞數</span>
          <div className="flex items-center gap-1">
            {DAILY_GOAL_OPTIONS.map((goal) => {
              const active = dailyGoal === goal
              return (
                <button
                  key={goal}
                  type="button"
                  onClick={() => setDailyGoal(goal)}
                  className={cn(
                    'h-7 min-w-8 rounded-lg px-2 font-mono text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-surface-raised text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={active}
                >
                  {goal}
                </button>
              )
            })}
          </div>
        </div>

        {/* Cross-Language SRS Due Review Banner */}
        <div
          className={cn(
            'mt-4 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3',
            totalDue > 0
              ? 'border-brand/25 bg-brand-soft'
              : 'border-border bg-surface-raised/60',
          )}
        >
          <div className="min-w-0">
            <div
              className={cn(
                'text-xs font-bold',
                totalDue > 0 ? 'text-brand' : 'text-foreground',
              )}
            >
              {totalDue > 0 ? `跨語種待複習（共 ${totalDue} 條）` : '跨語種間隔重複（SRS）'}
            </div>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">
              {totalDue > 0
                ? dueByLang.map((d) => `${d.name} ${d.count}`).join(' · ') + ' 條到期'
                : '目前無到期詞條，請持續累積新課程'}
            </div>
          </div>
          {topDueLang && (
            <Button
              type="button"
              size="sm"
              onClick={() => onQuickReview(topDueLang)}
              className="shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              開始複習
            </Button>
          )}
        </div>
      </Card>
    </section>
  )
}
