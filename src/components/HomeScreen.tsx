import { useMemo, useState } from 'react'
import { ArrowUpDown, ChevronRight } from 'lucide-react'
import { levelCountFor, type LanguageId } from '../core/types'
import { nextUnfinishedLevel } from '../core/utils'
import { LANGUAGE_META, type LanguageMeta } from '../languages'
import { useAppStore } from '../state/appStore'
import { Dashboard } from './Dashboard'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Progress } from './ui/progress'
import { cn } from '../lib/utils'

const EMBLEM_FALLBACK: Record<LanguageId, string> = {
  english: 'A',
  cantonese: '粵',
  wu: '吳',
  korean: '한',
  'korean-grammar': '문',
  spanish: 'Ñ',
  'spanish-grammar': '¿',
  german: 'ß',
  'german-grammar': '§',
  japanese: 'あ',
  'japanese-vocab': '語',
  chinese: '拼',
  poetry: '詩',
}

type LangCategory = 'all' | 'active' | 'poetry' | 'grammar' | 'sinitic' | 'european' | 'jk'
type SortMode = 'smart' | 'default'

const CATEGORY_TABS: readonly { id: LangCategory; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '進行中' },
  { id: 'poetry', label: '古典詩詞' },
  { id: 'grammar', label: '文法專區' },
  { id: 'sinitic', label: '漢語方言' },
  { id: 'european', label: '歐語' },
  { id: 'jk', label: '日韓' },
] as const

const GRAMMAR_IDS = new Set<LanguageId>([
  'japanese',
  'korean-grammar',
  'spanish-grammar',
  'german-grammar',
])

const LANG_GROUP: Record<LanguageId, Exclude<LangCategory, 'all' | 'active' | 'grammar' | 'poetry'>> = {
  english: 'european',
  spanish: 'european',
  'spanish-grammar': 'european',
  german: 'european',
  'german-grammar': 'european',
  cantonese: 'sinitic',
  wu: 'sinitic',
  chinese: 'sinitic',
  poetry: 'sinitic',
  korean: 'jk',
  'korean-grammar': 'jk',
  japanese: 'jk',
  'japanese-vocab': 'jk',
}

function getEmblem(meta: LanguageMeta): string {
  const maybe = (meta as LanguageMeta & { nativeEmblem?: string }).nativeEmblem
  return maybe || EMBLEM_FALLBACK[meta.id]
}

function emblemFontClass(id: LanguageId): string {
  if (id === 'korean' || id === 'korean-grammar') return 'font-ko'
  if (id === 'japanese' || id === 'japanese-vocab') return 'font-ja'
  return 'font-display'
}

export interface HomeScreenProps {
  onSelect: (id: LanguageId) => void
  onQuickReview: (id: LanguageId) => void
}

export function HomeScreen({ onSelect, onQuickReview }: HomeScreenProps) {
  const { getProgress, getDueIds } = useAppStore()
  const [category, setCategory] = useState<LangCategory>('all')
  const [sortMode, setSortMode] = useState<SortMode>('smart')

  const totalCorpusCount = LANGUAGE_META.reduce((sum, m) => sum + m.wordCount, 0)

  const cards = useMemo(() => {
    const enriched = LANGUAGE_META.map((meta, idx) => {
      const prog = getProgress(meta.id)
      const totalLevels = levelCountFor(meta.wordCount)
      const completedCount = prog.completedLevels.length
      const pct = totalLevels > 0 ? Math.round((completedCount / totalLevels) * 100) : 0
      const nextLevel = nextUnfinishedLevel(prog.completedLevels, totalLevels)
      const masteredCount = Object.values(prog.mastery).filter((m) => m >= 2).length
      const dueCount = getDueIds(meta.id).length
      const started = completedCount > 0 || prog.totalAnswered > 0
      const shortcutKey = idx < 9 ? String(idx + 1) : idx === 9 ? '0' : null
      return {
        meta,
        idx,
        shortcutKey,
        totalLevels,
        completedCount,
        pct,
        nextLevel,
        masteredCount,
        dueCount,
        started,
        lastPlayed: prog.lastPlayed ?? '',
      }
    })

    const filtered = enriched.filter((item) => {
      if (category === 'all') return true
      if (category === 'active') return item.started || item.dueCount > 0
      if (category === 'poetry') return item.meta.id === 'poetry'
      if (category === 'grammar') return GRAMMAR_IDS.has(item.meta.id)
      return LANG_GROUP[item.meta.id] === category
    })

    if (sortMode === 'smart') {
      filtered.sort((a, b) => {
        if ((b.dueCount > 0) !== (a.dueCount > 0)) return b.dueCount > 0 ? 1 : -1
        if (a.lastPlayed !== b.lastPlayed) return b.lastPlayed.localeCompare(a.lastPlayed)
        if (b.started !== a.started) return b.started ? 1 : -1
        return a.idx - b.idx
      })
    }

    return filtered
  }, [category, sortMode, getProgress, getDueIds])

  const activeCount = useMemo(
    () =>
      LANGUAGE_META.filter((m) => {
        const p = getProgress(m.id)
        return p.completedLevels.length > 0 || p.totalAnswered > 0 || getDueIds(m.id).length > 0
      }).length,
    [getProgress, getDueIds],
  )

  return (
    <main className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-7 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[340px_1fr]">
      {/* Left: Daily Rhythm & Cross-Language SRS Dashboard */}
      <Dashboard onQuickReview={onQuickReview} />

      {/* Right: 10 Language Lexicons with Category Filter & Smart Sort */}
      <section aria-label="選擇語言詞庫">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground">
            選擇語言詞庫（{LANGUAGE_META.length} 模組 · 共 {totalCorpusCount.toLocaleString()} 條）
          </p>
          <span className="text-xs text-muted-foreground">
            純本地儲存 · 支援離線練習與 JSON 備份
          </span>
        </div>

        {/* Category Filter & Sort Toolbar */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="語言分類篩選">
            {CATEGORY_TABS.map((tab) => {
              const selected = category === tab.id
              const suffix =
                tab.id === 'all'
                  ? ` ${LANGUAGE_META.length}`
                  : tab.id === 'active' && activeCount > 0
                    ? ` ${activeCount}`
                    : ''
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCategory(tab.id)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    selected
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground',
                  )}
                >
                  {tab.label}
                  {suffix}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => setSortMode((prev) => (prev === 'smart' ? 'default' : 'smart'))}
            title="切換排序方式（待複習／最近練習置頂 vs 預設順序）"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors cursor-pointer hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
            <span>{sortMode === 'smart' ? '最近與複習優先' : '預設順序'}</span>
          </button>
        </div>

        {cards.length === 0 ? (
          <Card className="p-6 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">尚無進行中的語言詞庫</p>
            <p className="text-xs text-muted-foreground">
              切換回「全部」挑選任一語言開始第一課，系統將自動追蹤進度與複習排程。
            </p>
            <div className="pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setCategory('all')}>
                顯示全部語言
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {cards.map((item) => {
              const {
                meta,
                shortcutKey,
                totalLevels,
                pct,
                nextLevel,
                masteredCount,
                dueCount,
                started,
              } = item

              return (
                <Card
                  key={meta.id}
                  onClick={() => onSelect(meta.id)}
                  className="group cursor-pointer p-4 transition-colors hover:border-border-strong"
                >
                  <div className="flex items-start gap-3.5">
                    {/* Script Emblem */}
                    <div
                      className={cn(
                        'relative grid h-[48px] w-[48px] shrink-0 place-items-center rounded-xl text-xl font-bold text-white shadow-xs',
                        emblemFontClass(meta.id),
                      )}
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    >
                      {getEmblem(meta)}
                      {shortcutKey && (
                        <span className="absolute -bottom-1 -right-1 hidden h-4 min-w-4 items-center justify-center rounded border border-border-strong bg-surface px-1 font-mono text-[9px] font-semibold text-muted-foreground sm:inline-flex">
                          {shortcutKey}
                        </span>
                      )}
                    </div>

                    {/* Metadata & Progress */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <h2 className="font-display text-base font-bold leading-snug">
                              {meta.name}
                            </h2>
                            <span className="truncate text-[11px] text-muted-foreground">
                              {meta.englishName}
                            </span>
                          </div>
                        </div>
                        {dueCount > 0 ? (
                          <Badge variant="brand" className="shrink-0">
                            待複習 {dueCount}
                          </Badge>
                        ) : started ? (
                          <Badge variant="secondary" className="shrink-0">
                            無待複習
                          </Badge>
                        ) : null}
                      </div>

                      <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
                        {meta.tagline}
                      </p>

                      <div className="mt-2.5 flex items-center gap-2.5">
                        <Progress
                          value={started ? Math.max(pct, 2) : 0}
                          className="h-1.5 flex-1"
                          indicatorStyle={{ backgroundColor: meta.color }}
                        />
                        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                          {started
                            ? `掌握 ${masteredCount} · 第 ${nextLevel} 課`
                            : `${totalLevels} 課`}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            onSelect(meta.id)
                          }}
                          className="h-7 shrink-0 px-2.5 text-xs group-hover:border-border-strong group-hover:bg-surface-raised"
                        >
                          {started ? '繼續' : '開始'}
                          <ChevronRight className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}
