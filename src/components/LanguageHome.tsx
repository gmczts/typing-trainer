import { lazy, Suspense, useMemo, useState } from 'react'
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Keyboard,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react'
import type { DeckKind, WorkspaceTab } from '../core/router'
import { levelCountFor, type LanguagePlugin, type Lexeme } from '../core/types'
import { formatDuration, nextUnfinishedLevel } from '../core/utils'
import { useAppStore } from '../state/appStore'
import { DeconstructionStudio } from './DeconstructionStudio'
import { DictionaryView } from './DictionaryView'
import { KeymapLabView } from './KeymapLabView'
import { PlacementModal } from './PlacementModal'
import { ReviewStudio } from './ReviewStudio'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Progress } from './ui/progress'
import { cn } from '../lib/utils'

const LESSONS_PER_PAGE = 24

const LazyPoetryStudio = lazy(() =>
  import('./PoetryStudio').then((m) => ({ default: m.PoetryStudio })),
)

export interface LanguageHomeProps {
  plugin: LanguagePlugin
  activeTab: WorkspaceTab
  focusWordId?: string
  random: boolean
  onTabChange: (tab: WorkspaceTab, focusWordId?: string) => void
  onRandomChange: (random: boolean) => void
  onBack: () => void
  onStartLevel: (level: number, focusWordId?: string) => void
  onStartDeck: (deckKind: DeckKind) => void
}

export function LanguageHome({
  plugin,
  activeTab,
  focusWordId,
  random,
  onTabChange,
  onRandomChange,
  onBack,
  onStartLevel,
  onStartDeck,
}: LanguageHomeProps) {
  const { getProgress, getDueIds } = useAppStore()
  const progress = getProgress(plugin.id)
  const dueIds = getDueIds(plugin.id)
  const dueCount = dueIds.length

  const totalLevels = levelCountFor(plugin.words.length)
  const completedSet = useMemo(() => new Set(progress.completedLevels), [progress.completedLevels])
  const completedCount = progress.completedLevels.length
  const progressPct = totalLevels > 0 ? Math.round((completedCount / totalLevels) * 100) : 0
  const nextLevel = nextUnfinishedLevel(progress.completedLevels, totalLevels)

  const masteredCount = useMemo(
    () => Object.values(progress.mastery).filter((m) => m >= 2).length,
    [progress.mastery],
  )

  const accuracyPct =
    progress.totalAnswered > 0
      ? Math.round((progress.totalCorrect / progress.totalAnswered) * 100)
      : null

  // Most recently completed level
  const latestResult = useMemo(() => {
    const entries = Object.values(progress.results)
    if (entries.length === 0) return null
    entries.sort((a, b) => b.date.localeCompare(a.date))
    return entries[0] ?? null
  }, [progress.results])

  // Map level -> words preview (computed once per plugin)
  const wordsByLevel = useMemo(() => {
    const map = new Map<number, Lexeme[]>()
    for (const word of plugin.words) {
      let arr = map.get(word.level)
      if (!arr) {
        arr = []
        map.set(word.level, arr)
      }
      arr.push(word)
    }
    return map
  }, [plugin.words])

  const wordById = useMemo(() => {
    const map = new Map<string, Lexeme>()
    for (const w of plugin.words) map.set(w.id, w)
    return map
  }, [plugin.words])

  // Top 5 weakest words
  const weakestWords = useMemo(() => {
    return Object.entries(progress.wrongWords)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => {
        const word = wordById.get(id)
        return word ? { word, count } : null
      })
      .filter((x): x is { word: Lexeme; count: number } => x !== null)
  }, [progress.wrongWords, wordById])

  // Default selected tier: the tier containing `nextLevel`
  const nextLevelUnit = useMemo(
    () =>
      plugin.units.find((u) => nextLevel >= u.levelStart && nextLevel <= u.levelEnd) ??
      plugin.units[0],
    [plugin.units, nextLevel],
  )

  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    () => nextLevelUnit?.id ?? plugin.units[0]?.id ?? '',
  )
  const [placementOpen, setPlacementOpen] = useState(false)

  const activeUnit = useMemo(
    () => plugin.units.find((u) => u.id === selectedUnitId) ?? plugin.units[0],
    [plugin.units, selectedUnitId],
  )

  // Default page within the active tier so `nextLevel` is visible immediately if in that tier
  const [pageIndex, setPageIndex] = useState<number>(() => {
    if (!activeUnit) return 0
    if (nextLevel >= activeUnit.levelStart && nextLevel <= activeUnit.levelEnd) {
      return Math.floor((nextLevel - activeUnit.levelStart) / LESSONS_PER_PAGE)
    }
    return 0
  })

  const unitLevels = useMemo(() => {
    if (!activeUnit) {
      return Array.from({ length: totalLevels }, (_, i) => i + 1)
    }
    const list: number[] = []
    for (let lvl = activeUnit.levelStart; lvl <= activeUnit.levelEnd; lvl++) {
      list.push(lvl)
    }
    return list
  }, [activeUnit, totalLevels])

  const totalPages = Math.max(1, Math.ceil(unitLevels.length / LESSONS_PER_PAGE))
  const safePage = Math.min(pageIndex, totalPages - 1)
  const pageLevels = unitLevels.slice(
    safePage * LESSONS_PER_PAGE,
    (safePage + 1) * LESSONS_PER_PAGE,
  )

  const handleUnitChange = (unitId: string) => {
    setSelectedUnitId(unitId)
    const unit = plugin.units.find((u) => u.id === unitId)
    if (unit && nextLevel >= unit.levelStart && nextLevel <= unit.levelEnd) {
      setPageIndex(Math.floor((nextLevel - unit.levelStart) / LESSONS_PER_PAGE))
    } else {
      setPageIndex(0)
    }
  }

  const isPoetry = plugin.id === 'poetry'

  const tabs: { id: WorkspaceTab; label: string; shortLabel: string; icon: typeof BookOpen; badge?: number }[] = [
    { id: 'learn', label: isPoetry ? '詩詞專練' : '課程與進度', shortLabel: isPoetry ? '詩詞' : '課程', icon: BookOpen },
    { id: 'cards', label: isPoetry ? '意象賞析' : '拆詞工坊', shortLabel: isPoetry ? '賞析' : '拆詞', icon: BookMarked },
    { id: 'review', label: '複習工坊', shortLabel: '複習', icon: Layers, badge: dueCount },
    { id: 'lexicon', label: isPoetry ? '詩句總覽' : '辭典', shortLabel: isPoetry ? '總覽' : '辭典', icon: Search },
    { id: 'lab', label: isPoetry ? '格律與雙拼' : '音系與鍵盤', shortLabel: isPoetry ? '格律' : '鍵盤', icon: Keyboard },
  ]

  const primaryCtaLabel =
    completedCount === 0
      ? `開始第 ${nextLevel} 課`
      : nextLevelUnit && plugin.units.length > 1
        ? `繼續 ${nextLevelUnit.title} · 第 ${nextLevel} 課`
        : `繼續第 ${nextLevel} 課`

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-6 sm:py-6">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onBack}
            aria-label="返回語言總覽"
            className="h-9 w-9 sm:h-10 sm:w-10"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h1 className="font-display text-xl sm:text-2xl font-bold leading-tight">{plugin.name}</h1>
              <span className="text-xs sm:text-sm text-muted-foreground">
                {plugin.englishName}（{plugin.words.length.toLocaleString()} 條）
              </span>
            </div>
          </div>
        </div>
        <Badge variant="secondary" className="hidden max-w-full truncate sm:inline-flex">
          {plugin.tagline}
        </Badge>
      </div>

      {/* 5 Clean Non-Overflowing Tabs */}
      <nav
        aria-label={`${plugin.name} 工作區分頁`}
        className="grid grid-cols-5 gap-1 rounded-xl border border-border bg-surface-raised p-1"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={cn(
                'flex h-10 items-center justify-center gap-1.5 rounded-[9px] px-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-surface text-foreground font-bold shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <Badge variant="brand" className="h-5 px-1.5 text-[10px]">
                  {tab.badge}
                </Badge>
              )}
            </button>
          )
        })}
      </nav>

      {/* Tab 1: Learn (Bespoke PoetryStudio for poetry; Hero Progress + Tiered Curriculum for other languages) */}
      {activeTab === 'learn' && isPoetry && (
        <Suspense
          fallback={
            <div className="flex min-h-[320px] items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-brand" />
              <span>正在載入詩詞工坊…</span>
            </div>
          }
        >
          <LazyPoetryStudio
            plugin={plugin}
            onStartDeck={onStartDeck}
            onStartLevel={onStartLevel}
            onOpenCards={(wordId) => onTabChange('cards', wordId)}
          />
        </Suspense>
      )}

      {activeTab === 'learn' && !isPoetry && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[320px_1fr]">
          {/* Left: Hero Progress Card */}
          <Card className="p-5 space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">整體課程進度</span>
                <span className="font-mono font-bold">
                  {completedCount} / {totalLevels} 課（{progressPct}%）
                </span>
              </div>
              <Progress
                value={progressPct}
                className="h-2"
                indicatorStyle={{ backgroundColor: plugin.color }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                size="lg"
                onClick={() => onStartLevel(nextLevel)}
                className="w-full"
              >
                <Play className="h-4 w-4" />
                {primaryCtaLabel}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={dueCount === 0}
                onClick={() => onStartDeck('due')}
                className={cn(
                  'h-10 w-full',
                  dueCount > 0 && 'border-brand/40 text-brand hover:bg-brand-soft hover:text-brand',
                )}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {dueCount > 0 ? `今日到期複習（${dueCount} 詞）` : '今日無到期複習'}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() => onStartDeck('smart')}
                className="h-10 w-full border-teal/40 text-teal hover:bg-teal-soft hover:text-teal"
              >
                <Sparkles className="h-3.5 w-3.5" />
                每日智慧混練（到期＋錯詞＋新詞）
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onStartDeck('sprint')}
                  className="h-10 w-full border-amber/40 text-amber hover:bg-amber-soft hover:text-amber"
                >
                  <Zap className="h-3.5 w-3.5" />
                  60 秒衝刺
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setPlacementOpen(true)}
                  className="h-10 w-full"
                >
                  <Compass className="h-3.5 w-3.5" />
                  快速定級
                </Button>
              </div>
            </div>

            {/* Compact Stats */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-border pt-4">
              <div className="rounded-[10px] bg-surface-raised px-3 py-2.5">
                <div className="font-mono text-xl font-bold leading-tight">
                  {accuracyPct !== null ? `${accuracyPct}%` : '—'}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">首次正確率</div>
              </div>
              <div className="rounded-[10px] bg-surface-raised px-3 py-2.5">
                <div className="font-mono text-xl font-bold leading-tight">
                  {masteredCount.toLocaleString()}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">已掌握詞條</div>
              </div>
            </div>

            {latestResult && (
              <div className="flex items-center justify-between rounded-[10px] bg-surface-raised px-3 py-2 text-xs">
                <span className="text-muted-foreground">最近完成</span>
                <span className="font-mono font-medium">
                  第 {latestResult.level} 課 · {Math.round(latestResult.accuracy * 100)}%
                </span>
              </div>
            )}

            {/* Top 5 Weakest Words */}
            <div className="border-t border-border pt-3.5">
              <div className="mb-2 text-xs font-semibold text-muted-foreground">
                最常出錯詞條（點擊直練）
              </div>
              {weakestWords.length === 0 ? (
                <p className="text-xs text-muted-foreground/80">
                  尚無答錯紀錄，完成練習後將自動追蹤弱點詞條。
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {weakestWords.map(({ word, count }) => (
                    <button
                      key={word.id}
                      type="button"
                      onClick={() => onStartLevel(word.level, word.id)}
                      className="flex items-center justify-between gap-2 rounded-lg bg-surface-raised px-2.5 py-2 text-left text-xs transition-colors hover:bg-fill cursor-pointer"
                    >
                      <span lang={word.script.lang} className="truncate font-semibold text-foreground">
                        {word.script.text}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {word.phonetics.primary ? `${word.phonetics.primary} · ` : ''}錯 {count} 次
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Card>

          {/* Right: Semantic Tiered Curriculum Browser */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">分級課程</h2>
                <p className="text-xs text-muted-foreground">
                  每課 10 條詞目 · 顯示本課首三詞預覽，點擊即可開始練習
                </p>
              </div>

              {/* Sequential / Random Toggle */}
              <div
                className="inline-flex rounded-lg border border-border bg-surface-raised p-0.5"
                role="group"
                aria-label="出題順序"
              >
                <button
                  type="button"
                  onClick={() => onRandomChange(false)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                    !random
                      ? 'bg-surface text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={!random}
                >
                  順序
                </button>
                <button
                  type="button"
                  onClick={() => onRandomChange(true)}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                    random
                      ? 'bg-surface text-foreground shadow-xs font-semibold'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={random}
                >
                  隨機
                </button>
              </div>
            </div>

            {/* Tier Pills */}
            {plugin.units.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {plugin.units.map((unit) => {
                  const active = activeUnit?.id === unit.id
                  const totalInUnit = unit.levelEnd - unit.levelStart + 1
                  let doneInUnit = 0
                  for (let lvl = unit.levelStart; lvl <= unit.levelEnd; lvl++) {
                    if (completedSet.has(lvl)) doneInUnit += 1
                  }
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      onClick={() => handleUnitChange(unit.id)}
                      className={cn(
                        'inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer [@media(pointer:coarse)]:min-h-10',
                        active
                          ? 'border-transparent bg-primary text-primary-foreground'
                          : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                      )}
                      aria-pressed={active}
                    >
                      <span>{unit.title}</span>
                      <span className="font-mono opacity-75">
                        {doneInUnit}/{totalInUnit} 課
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Paginated Rich Lesson Tiles */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {pageLevels.map((lvl) => {
                const isDone = completedSet.has(lvl)
                const isCurrent = lvl === nextLevel
                const result = progress.results[lvl]
                const lvlWords = wordsByLevel.get(lvl) ?? []
                const previewText = lvlWords
                  .slice(0, 3)
                  .map((w) => w.script.text)
                  .join('・')
                const sampleLang = lvlWords[0]?.script.lang

                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onStartLevel(lvl)}
                    className={cn(
                      'flex flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isCurrent
                        ? 'border-brand/60 bg-brand-soft hover:border-brand'
                        : isDone
                          ? 'border-teal/25 bg-teal-soft hover:border-teal/50'
                          : 'border-border bg-surface hover:border-border-strong hover:bg-surface-raised/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className={cn(isCurrent && 'text-brand')}>
                        第 {lvl} 課{isCurrent ? ' · 進行中' : ''}
                      </span>
                      {isDone ? (
                        <Check className="h-3.5 w-3.5 text-teal shrink-0" />
                      ) : isCurrent ? (
                        <Play className="h-3.5 w-3.5 text-brand shrink-0" />
                      ) : (
                        <span className="text-[11px] font-normal text-muted-foreground">未開始</span>
                      )}
                    </div>

                    <div
                      lang={sampleLang}
                      className="truncate text-xs text-muted-foreground"
                      title={previewText}
                    >
                      {previewText || '—'}
                    </div>

                    <div className="font-mono text-[11px] text-muted-foreground">
                      {result
                        ? `正確率 ${Math.round(result.accuracy * 100)}% · ${formatDuration(result.seconds)}`
                        : `本課 ${lvlWords.length} 條`}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 0}
                  onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                  上一頁
                </Button>
                <span className="font-mono text-xs text-muted-foreground">
                  第 {safePage + 1} / {totalPages} 頁（第 {pageLevels[0]}–
                  {pageLevels[pageLevels.length - 1]} 課）
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                >
                  下一頁
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 2: 7-Layer Word Deconstruction Studio */}
      {activeTab === 'cards' && (
        <DeconstructionStudio
          key={`${plugin.id}:${focusWordId ?? ''}`}
          plugin={plugin}
          initialWordId={focusWordId}
          onPracticeWord={(w) => onStartLevel(w.level, w.id)}
        />
      )}

      {/* Tab 3: Review Studio */}
      {activeTab === 'review' && (
        <ReviewStudio
          plugin={plugin}
          onStartDeck={onStartDeck}
          onPracticeWord={(w) => onStartLevel(w.level, w.id)}
        />
      )}

      {/* Tab 4: Dictionary */}
      {activeTab === 'lexicon' && (
        <DictionaryView
          plugin={plugin}
          onPracticeWord={(w) => onStartLevel(w.level, w.id)}
          onOpenCard={(w) => onTabChange('cards', w.id)}
        />
      )}

      {/* Tab 5: Keymap & Phonology Lab */}
      {activeTab === 'lab' && <KeymapLabView plugin={plugin} />}

      <PlacementModal
        open={placementOpen}
        plugin={plugin}
        onOpenChange={setPlacementOpen}
        onStartRecommended={(level, unitId) => {
          if (unitId && plugin.units.some((u) => u.id === unitId)) {
            setSelectedUnitId(unitId)
          }
          onStartLevel(level)
        }}
      />
    </main>
  )
}
