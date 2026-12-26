import { ChevronRight } from 'lucide-react'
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
  german: 'ß',
  japanese: 'あ',
  'japanese-vocab': '語',
  chinese: '拼',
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

  const totalCorpusCount = LANGUAGE_META.reduce((sum, m) => sum + m.wordCount, 0)

  return (
    <main className="mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-7 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[360px_1fr]">
      {/* Left: Daily Rhythm & Cross-Language SRS Dashboard */}
      <Dashboard onQuickReview={onQuickReview} />

      {/* Right: Six Language Lexicons */}
      <section aria-label="選擇語言詞庫">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-semibold tracking-wider text-muted-foreground">
            選擇語言詞庫（共 {totalCorpusCount.toLocaleString()} 條）
          </p>
          <span className="text-xs text-muted-foreground">
            純本地儲存 · 支援離線練習與 JSON 備份
          </span>
        </div>

        <div className="flex flex-col gap-3">
          {LANGUAGE_META.map((meta) => {
            const prog = getProgress(meta.id)
            const totalLevels = levelCountFor(meta.wordCount)
            const completedCount = prog.completedLevels.length
            const pct = totalLevels > 0 ? Math.round((completedCount / totalLevels) * 100) : 0
            const nextLevel = nextUnfinishedLevel(prog.completedLevels, totalLevels)
            const masteredCount = Object.values(prog.mastery).filter((m) => m >= 2).length
            const dueCount = getDueIds(meta.id).length
            const started = completedCount > 0 || prog.totalAnswered > 0

            return (
              <Card
                key={meta.id}
                onClick={() => onSelect(meta.id)}
                className="group cursor-pointer p-4 transition-colors hover:border-border-strong sm:px-5 sm:py-4"
              >
                <div className="flex items-center gap-4">
                  {/* Script Emblem */}
                  <div
                    className={cn(
                      'grid h-[52px] w-[52px] shrink-0 place-items-center rounded-xl text-2xl font-bold text-white shadow-xs',
                      emblemFontClass(meta.id),
                    )}
                    style={{ backgroundColor: meta.color }}
                    aria-hidden="true"
                  >
                    {getEmblem(meta)}
                  </div>

                  {/* Metadata & Progress */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <h2 className="font-display text-lg font-bold leading-snug">{meta.name}</h2>
                      <span className="text-xs text-muted-foreground">{meta.englishName}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{meta.tagline}</p>

                    <div className="mt-2.5 flex items-center gap-3">
                      <Progress
                        value={started ? Math.max(pct, 2) : 0}
                        className="h-1.5 flex-1"
                        indicatorStyle={{ backgroundColor: meta.color }}
                      />
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">
                        {started
                          ? `已掌握 ${masteredCount} · 第 ${nextLevel} 課`
                          : `尚未開始 · 共 ${totalLevels} 課`}
                      </span>
                    </div>
                  </div>

                  {/* Due Pill + Action */}
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {dueCount > 0 ? (
                      <Badge variant="brand">待複習 {dueCount}</Badge>
                    ) : started ? (
                      <Badge variant="secondary">無待複習</Badge>
                    ) : null}

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelect(meta.id)
                      }}
                      className="group-hover:border-border-strong group-hover:bg-surface-raised"
                    >
                      {started ? '繼續練習' : '開始練習'}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      </section>
    </main>
  )
}
