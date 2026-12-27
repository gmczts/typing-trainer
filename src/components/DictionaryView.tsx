import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookMarked,
  ChevronDown,
  ChevronUp,
  Play,
  Search,
  Star,
  Volume2,
  X,
} from 'lucide-react'
import { isSpeechSupported, speakText } from '../core/speech'
import type { LanguagePlugin, Lexeme } from '../core/types'
import { loadBuiltinDeconstructions } from '../data/deconstructions'
import { useAppStore } from '../state/appStore'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Input } from './ui/input'
import { cn } from '../lib/utils'

type StatusFilter = 'all' | 'favorites' | 'wrong' | 'learning' | 'mastered'

const STATUS_CHIPS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'favorites', label: '已收藏' },
  { id: 'wrong', label: '曾答錯' },
  { id: 'learning', label: '學習中' },
  { id: 'mastered', label: '已掌握' },
]

const PAGE_SIZE = 60

function masteryDotClass(level: number): string {
  if (level >= 3) return 'bg-teal'
  if (level === 2) return 'bg-indigo'
  if (level === 1) return 'bg-amber'
  return 'bg-fill border border-border-strong'
}

function masteryLabel(level: number): string {
  if (level >= 3) return '已掌握'
  if (level === 2) return '熟悉'
  if (level === 1) return '學習中'
  return '未學習'
}

function noteBadgeVariant(kind: NonNullable<Lexeme['linguisticNote']>['kind']) {
  if (kind === 'contrastive') return 'indigo' as const
  if (kind === 'minimal-pair') return 'brand' as const
  if (kind === 'tone') return 'amber' as const
  return 'teal' as const
}

export interface DictionaryViewProps {
  plugin: LanguagePlugin
  onPracticeWord: (word: Lexeme) => void
  onOpenCard?: (word: Lexeme) => void
}

export function DictionaryView({ plugin, onPracticeWord, onOpenCard }: DictionaryViewProps) {
  const {
    getProgress,
    getLanguageOptions,
    toggleFavorite,
    preferences,
    customDeconstructions,
  } = useAppStore()
  const progress = getProgress(plugin.id)
  const typingOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )
  const speechAvailable = isSpeechSupported()

  const [curatedIds, setCuratedIds] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    let active = true
    loadBuiltinDeconstructions(plugin.id).then((map) => {
      if (active) setCuratedIds(new Set(map.keys()))
    })
    return () => {
      active = false
    }
  }, [plugin.id])

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [unitFilter, setUnitFilter] = useState<string>('all')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({})
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Press '/' anywhere outside inputs to focus dictionary search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return
      }
      e.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const favoriteSet = useMemo(() => new Set(progress.favorites), [progress])

  // Precompute active-scheme typing strings once per (plugin, typingOptions) so
  // searching 10,500-word Shuangpin / LichenIME corpora stays O(N) string lookups.
  const activeTypingIndex = useMemo(() => {
    if (!plugin.resolveTyping) return null
    return plugin.words.map((word) => {
      const t = plugin.resolveTyping!(word, typingOptions)
      return {
        canonical: t.canonical.toLowerCase(),
        strict: t.strictAnswer?.toLowerCase() ?? '',
      }
    })
  }, [plugin, typingOptions])

  // Single-pass filter + sort using deferred query for instant mobile typing
  const filteredWords = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    const matches: { word: Lexeme; rank: number }[] = []

    for (const word of plugin.words) {
      if (unitFilter !== 'all' && word.unitId !== unitFilter) continue

      const mastery = progress.mastery[word.id] ?? 0
      const wrongCount = progress.wrongWords[word.id] ?? 0
      const isFav = favoriteSet.has(word.id)

      if (statusFilter === 'favorites' && !isFav) continue
      if (statusFilter === 'wrong' && wrongCount <= 0) continue
      if (statusFilter === 'learning' && mastery !== 1) continue
      if (statusFilter === 'mastered' && mastery < 2) continue

      if (q) {
        const cached = activeTypingIndex?.[word.index]
        const activeCanonicalLower = cached?.canonical ?? ''
        const activeStrictLower = cached?.strict ?? ''
        const matchesBase = word.searchText.includes(q)
        const matchesActive =
          (activeCanonicalLower.length > 0 && activeCanonicalLower.includes(q)) ||
          (activeStrictLower.length > 0 && activeStrictLower.includes(q))

        if (!matchesBase && !matchesActive) continue

        const headLower = word.script.text.toLowerCase()
        const canonicalLower = word.typing.canonical.toLowerCase()
        let rank = 2
        if (
          headLower === q ||
          canonicalLower === q ||
          activeCanonicalLower === q ||
          (activeStrictLower.length > 0 && activeStrictLower === q)
        ) {
          rank = 0
        } else if (
          headLower.startsWith(q) ||
          canonicalLower.startsWith(q) ||
          activeCanonicalLower.startsWith(q) ||
          (activeStrictLower.length > 0 && activeStrictLower.startsWith(q))
        ) {
          rank = 1
        }
        matches.push({ word, rank })
      } else {
        matches.push({ word, rank: 0 })
      }
    }

    if (q) {
      matches.sort((a, b) => a.rank - b.rank || a.word.index - b.word.index)
    } else if (statusFilter === 'wrong') {
      matches.sort(
        (a, b) =>
          (progress.wrongWords[b.word.id] ?? 0) - (progress.wrongWords[a.word.id] ?? 0) ||
          a.word.index - b.word.index,
      )
    }

    return matches.map((m) => m.word)
  }, [plugin, deferredQuery, statusFilter, unitFilter, progress, favoriteSet, activeTypingIndex])

  const visibleWords = filteredWords.slice(0, limit)
  const remainingCount = filteredWords.length - visibleWords.length

  const toggleNote = (id: string) => {
    setExpandedNotes((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="space-y-4">
      {/* Search + Filter Controls */}
      <Card className="p-4 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchInputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(PAGE_SIZE)
            }}
            placeholder={`搜尋 ${plugin.name} 詞條、拼音、釋義或鍵碼…（按 / 快速搜尋）`}
            className="pl-9 pr-9"
            aria-label={`搜尋 ${plugin.name} 辭典`}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setLimit(PAGE_SIZE)
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="清除搜尋字詞"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Status filter chips */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_CHIPS.map((chip) => {
              const active = statusFilter === chip.id
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(chip.id)
                    setLimit(PAGE_SIZE)
                  }}
                  className={cn(
                    'h-8 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer [@media(pointer:coarse)]:min-h-10',
                    active
                      ? 'border-transparent bg-primary text-primary-foreground'
                      : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={active}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>

          <span className="font-mono text-xs text-muted-foreground">
            符合 {filteredWords.length.toLocaleString()} / {plugin.words.length.toLocaleString()} 條
          </span>
        </div>

        {/* Optional Unit / Tier filter pills */}
        {plugin.units.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
            <span className="mr-1 text-[11px] font-medium text-muted-foreground">分級：</span>
            <button
              type="button"
              onClick={() => {
                setUnitFilter('all')
                setLimit(PAGE_SIZE)
              }}
              className={cn(
                'h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer',
                unitFilter === 'all'
                  ? 'bg-brand text-white'
                  : 'bg-surface-raised text-muted-foreground hover:text-foreground',
              )}
            >
              全部
            </button>
            {plugin.units.map((u) => {
              const active = unitFilter === u.id
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setUnitFilter(u.id)
                    setLimit(PAGE_SIZE)
                  }}
                  className={cn(
                    'h-7 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'bg-brand text-white'
                      : 'bg-surface-raised text-muted-foreground hover:text-foreground',
                  )}
                >
                  {u.title}
                </button>
              )
            })}
          </div>
        )}
      </Card>

      {/* Results List */}
      {visibleWords.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-foreground">找不到符合條件的詞條</p>
          <p className="mt-1 text-xs text-muted-foreground">
            請嘗試更換搜尋關鍵字，或切換上方篩選條件。
          </p>
        </Card>
      ) : (
        <div className="space-y-2.5">
          {visibleWords.map((word) => {
            const mastery = progress.mastery[word.id] ?? 0
            const wrongCount = progress.wrongWords[word.id] ?? 0
            const isFav = favoriteSet.has(word.id)
            const noteOpen = Boolean(expandedNotes[word.id])

            return (
              <Card key={word.id} className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  {/* Left: Headword, Phonetics, Glosses */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                      <span
                        className={cn(
                          'inline-block h-2.5 w-2.5 shrink-0 rounded-full self-center',
                          masteryDotClass(mastery),
                        )}
                        title={masteryLabel(mastery)}
                        aria-label={`掌握狀態：${masteryLabel(mastery)}`}
                      />
                      <span
                        lang={word.script.lang}
                        className="text-xl font-bold leading-snug text-foreground"
                      >
                        {word.script.text}
                      </span>
                      {word.script.senseTag && (
                        <Badge variant="secondary" className="text-[11px]">
                          {word.script.senseTag}
                        </Badge>
                      )}
                      {word.phonetics.primary && (
                        <span className="font-mono text-base font-semibold text-brand">
                          {word.phonetics.primary}
                        </span>
                      )}
                      {word.phonetics.secondary && (
                        <span className="font-mono text-xs text-muted-foreground">
                          {word.phonetics.secondary}
                        </span>
                      )}
                    </div>

                    {/* Glosses + POS + Lesson */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground/90">
                      {word.glosses.pos && (
                        <Badge variant="outline" className="text-[11px] font-normal">
                          {word.glosses.pos.label}
                        </Badge>
                      )}
                      {word.glosses.primary && <span>{word.glosses.primary}</span>}
                      {word.glosses.secondary && (
                        <span className="text-xs text-muted-foreground">
                          {word.glosses.secondary}
                        </span>
                      )}
                    </div>

                    {/* Typing breakdown & meta */}
                    {(() => {
                      const activeTyping = plugin.resolveTyping?.(word, typingOptions) ?? word.typing
                      return (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="font-mono">第 {word.level} 課</span>
                          {activeTyping.breakdown && (
                            <span className="font-mono">拆鍵：{activeTyping.breakdown}</span>
                          )}
                          {wrongCount > 0 && (
                            <span className="text-danger font-medium">曾答錯 {wrongCount} 次</span>
                          )}
                        </div>
                      )
                    })()}

                    {/* Example sentence */}
                    {word.example && (
                      <div className="mt-1.5 rounded-lg bg-surface-raised/70 px-3 py-2 text-xs space-y-0.5">
                        <div lang={word.script.lang} className="font-medium text-foreground">
                          {word.example.text}
                        </div>
                        {word.example.reading && (
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {word.example.reading}
                          </div>
                        )}
                        {word.example.translation && (
                          <div className="text-muted-foreground">{word.example.translation}</div>
                        )}
                      </div>
                    )}

                    {/* Expandable Linguistic Note */}
                    {word.linguisticNote && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => toggleNote(word.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-expanded={noteOpen}
                        >
                          <Badge variant={noteBadgeVariant(word.linguisticNote.kind)}>
                            {word.linguisticNote.badge}
                          </Badge>
                          <span>{word.linguisticNote.title ?? '展開語言筆記'}</span>
                          {noteOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {noteOpen && (
                          <div className="mt-2 rounded-xl border border-border bg-surface-raised/60 px-3 py-2.5 text-xs leading-relaxed text-foreground/90">
                            {word.linguisticNote.body}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-start">
                    {speechAvailable && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          speakText(
                            word.script.text,
                            plugin.resolveSpeechLang?.(typingOptions) ?? plugin.speechLang,
                            preferences.speechRate,
                          )
                        }
                        aria-label={`朗讀 ${word.script.text}`}
                      >
                        <Volume2 className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => toggleFavorite(plugin.id, word.id)}
                      aria-label={isFav ? '取消收藏' : '加入收藏'}
                      aria-pressed={isFav}
                    >
                      <Star
                        className={cn(
                          'h-4 w-4',
                          isFav ? 'fill-amber text-amber' : 'text-muted-foreground',
                        )}
                      />
                    </Button>
                    {onOpenCard && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenCard(word)}
                        className={cn(
                          (curatedIds.has(word.id) || Boolean(customDeconstructions[word.id])) &&
                            'border-brand/40 text-brand hover:bg-brand-soft hover:text-brand',
                        )}
                        title={
                          curatedIds.has(word.id) || Boolean(customDeconstructions[word.id])
                            ? '檢視精選 7 層拆詞記憶卡'
                            : '以拆詞卡形式檢視與演練'
                        }
                      >
                        <BookMarked className="h-3.5 w-3.5" />
                        拆詞卡
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onPracticeWord(word)}
                    >
                      <Play className="h-3.5 w-3.5" />
                      練此詞
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}

          {remainingCount > 0 && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setLimit((n) => n + PAGE_SIZE)}
              >
                顯示更多詞條（尚餘 {remainingCount.toLocaleString()} 條）
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
