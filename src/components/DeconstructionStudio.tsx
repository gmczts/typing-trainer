import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { synthesizeDeconstruction } from '../core/deconstruction'
import { isSpeechSupported, speakText } from '../core/speech'
import type { LanguagePlugin, Lexeme, SrsQuality, WordDeconstruction } from '../core/types'
import { loadBuiltinDeconstructions } from '../data/deconstructions'
import { useAppStore } from '../state/appStore'
import { DeconstructionImportModal } from './DeconstructionImportModal'
import { WordDeconstructionCard } from './WordDeconstructionCard'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Input } from './ui/input'
import { cn } from '../lib/utils'

type CardDeckFilter = 'curated' | 'due' | 'favorites' | 'custom' | 'all'

export interface DeconstructionStudioProps {
  plugin: LanguagePlugin
  initialWordId?: string
  onPracticeWord: (word: Lexeme) => void
}

function masteryDotClass(level: number): string {
  if (level >= 3) return 'bg-teal'
  if (level === 2) return 'bg-indigo'
  if (level === 1) return 'bg-amber'
  return 'bg-fill border border-border-strong'
}

export function DeconstructionStudio({
  plugin,
  initialWordId,
  onPracticeWord,
}: DeconstructionStudioProps) {
  const {
    preferences,
    customDeconstructions,
    getProgress,
    getDueIds,
    toggleFavorite,
    recordDeconstructionPractice,
    upsertCustomDeconstructions,
    deleteCustomDeconstruction,
  } = useAppStore()

  const progress = getProgress(plugin.id)
  const dueIds = getDueIds(plugin.id)
  const dueSet = useMemo(() => new Set(dueIds), [dueIds])
  const favoriteSet = useMemo(() => new Set(progress.favorites), [progress.favorites])

  const [builtinMap, setBuiltinMap] = useState<Map<string, WordDeconstruction> | null>(null)
  const [filter, setFilter] = useState<CardDeckFilter>('curated')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [listLimit, setListLimit] = useState(120)
  const [selectedWordId, setSelectedWordId] = useState<string | null>(initialWordId ?? null)
  const [mobileListOpen, setMobileListOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importFocusWord, setImportFocusWord] = useState<Lexeme | undefined>(undefined)

  useEffect(() => {
    let active = true
    loadBuiltinDeconstructions(plugin.id).then((map) => {
      if (active) setBuiltinMap(map)
    })
    return () => {
      active = false
    }
  }, [plugin.id])

  const wordById = useMemo(() => {
    const map = new Map<string, Lexeme>()
    for (const w of plugin.words) map.set(w.id, w)
    return map
  }, [plugin.words])

  const customIdsForLang = useMemo(() => {
    const ids: string[] = []
    for (const [id, card] of Object.entries(customDeconstructions)) {
      if (wordById.has(id) || card.languageId === plugin.id) {
        if (wordById.has(id)) ids.push(id)
      }
    }
    return ids
  }, [customDeconstructions, wordById, plugin.id])

  const curatedIds = useMemo(() => {
    const set = new Set<string>(customIdsForLang)
    if (builtinMap) {
      for (const id of builtinMap.keys()) {
        if (wordById.has(id)) set.add(id)
      }
    }
    return [...set]
  }, [builtinMap, customIdsForLang, wordById])

  const effectiveFilter: CardDeckFilter = useMemo(() => {
    if (
      filter === 'curated' &&
      initialWordId &&
      selectedWordId === initialWordId &&
      wordById.has(initialWordId) &&
      builtinMap &&
      !builtinMap.has(initialWordId) &&
      !customDeconstructions[initialWordId]
    ) {
      return 'all'
    }
    return filter
  }, [filter, initialWordId, selectedWordId, wordById, builtinMap, customDeconstructions])

  const { visibleWords, totalMatchCount } = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    let pool: Lexeme[]

    if (q) {
      pool = plugin.words.filter((w) => w.searchText.includes(q))
    } else if (effectiveFilter === 'curated') {
      pool = curatedIds
        .map((id) => wordById.get(id))
        .filter((w): w is Lexeme => w !== undefined)
    } else if (effectiveFilter === 'due') {
      pool = dueIds
        .map((id) => wordById.get(id))
        .filter((w): w is Lexeme => w !== undefined)
    } else if (effectiveFilter === 'favorites') {
      pool = progress.favorites
        .map((id) => wordById.get(id))
        .filter((w): w is Lexeme => w !== undefined)
    } else if (effectiveFilter === 'custom') {
      pool = customIdsForLang
        .map((id) => wordById.get(id))
        .filter((w): w is Lexeme => w !== undefined)
    } else {
      pool = plugin.words
    }

    return {
      visibleWords: pool.slice(0, listLimit),
      totalMatchCount: pool.length,
    }
  }, [
    deferredQuery,
    effectiveFilter,
    curatedIds,
    dueIds,
    progress.favorites,
    customIdsForLang,
    plugin.words,
    wordById,
    listLimit,
  ])

  const activeWord = useMemo(() => {
    if (selectedWordId && wordById.has(selectedWordId)) {
      return wordById.get(selectedWordId) ?? null
    }
    return visibleWords[0] ?? plugin.words[0] ?? null
  }, [selectedWordId, wordById, visibleWords, plugin.words])

  const activeIndex = useMemo(() => {
    if (!activeWord) return -1
    return visibleWords.findIndex((w) => w.id === activeWord.id)
  }, [activeWord, visibleWords])

  const activeCard = useMemo<WordDeconstruction | null>(() => {
    if (!activeWord) return null
    const custom = customDeconstructions[activeWord.id]
    if (custom) return custom
    const builtin = builtinMap?.get(activeWord.id)
    if (builtin) return builtin
    return synthesizeDeconstruction(activeWord, plugin)
  }, [activeWord, customDeconstructions, builtinMap, plugin])

  const goPrev = useCallback(() => {
    if (visibleWords.length === 0) return
    const nextIdx = activeIndex <= 0 ? visibleWords.length - 1 : activeIndex - 1
    setSelectedWordId(visibleWords[nextIdx]?.id ?? null)
  }, [visibleWords, activeIndex])

  const goNext = useCallback(() => {
    if (visibleWords.length === 0) return
    const nextIdx = activeIndex < 0 || activeIndex >= visibleWords.length - 1 ? 0 : activeIndex + 1
    setSelectedWordId(visibleWords[nextIdx]?.id ?? null)
  }, [visibleWords, activeIndex])

  // Keyboard navigation when not typing inside an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return
      }
      if (importOpen) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goPrev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        goNext()
      } else if (e.code === 'Space' && activeWord && isSpeechSupported()) {
        e.preventDefault()
        speakText(activeWord.script.text, plugin.speechLang, preferences.speechRate)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goPrev, goNext, importOpen, activeWord, plugin.speechLang, preferences.speechRate])

  const handleRateSrs = (quality: SrsQuality, hadMistake: boolean) => {
    if (!activeWord) return
    recordDeconstructionPractice(plugin.id, activeWord.id, quality, hadMistake)
  }

  const handleImportCards = (cards: WordDeconstruction[]) => {
    upsertCustomDeconstructions(cards)
    const firstValid = cards.find((c) => wordById.has(c.wordId))
    if (firstValid) {
      setSelectedWordId(firstValid.wordId)
      setFilter('curated')
    }
  }

  const filterChips: { id: CardDeckFilter; label: string; count: number }[] = [
    { id: 'curated', label: '精選拆詞', count: curatedIds.length },
    { id: 'due', label: '到期', count: dueIds.length },
    { id: 'favorites', label: '收藏', count: progress.favorites.length },
    { id: 'custom', label: '匯入', count: customIdsForLang.length },
    { id: 'all', label: '全庫', count: plugin.words.length },
  ]

  if (builtinMap === null) {
    return (
      <Card className="flex min-h-[320px] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        正在載入 {plugin.name} 拆詞記憶包…
      </Card>
    )
  }

  const renderWordList = () => (
    <div className="flex flex-col gap-3">
      {/* Search Box */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setListLimit(120)
          }}
          placeholder="搜尋詞頭或釋義…"
          className="h-9 pl-8 pr-8 text-xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="清除搜尋"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Filter Pills */}
      {!query && (
        <div className="flex flex-wrap gap-1.5">
          {filterChips.map((chip) => {
            const active = effectiveFilter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setFilter(chip.id)
                  setListLimit(120)
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground',
                )}
              >
                <span>{chip.label}</span>
                <span className="font-mono text-[10px] opacity-75">{chip.count}</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Word List */}
      <div className="thin-scroll max-h-[520px] space-y-1 overflow-y-auto pr-1">
        {visibleWords.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
            目前篩選條件下尚無詞卡。
          </div>
        ) : (
          visibleWords.map((w) => {
            const isSelected = activeWord?.id === w.id
            const isCustom = Boolean(customDeconstructions[w.id])
            const isBuiltin = builtinMap.has(w.id)
            const cardPreview = customDeconstructions[w.id] ?? builtinMap.get(w.id)
            const mastery = progress.mastery[w.id] ?? 0
            const isDue = dueSet.has(w.id)

            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  setSelectedWordId(w.id)
                  setMobileListOpen(false)
                }}
                className={cn(
                  'flex w-full items-start justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer',
                  isSelected
                    ? 'border-brand/45 bg-surface shadow-xs'
                    : 'border-transparent hover:border-border hover:bg-surface/70',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', masteryDotClass(mastery))}
                      title={`熟練度 Lv.${mastery}`}
                    />
                    <span
                      lang={w.script.lang}
                      className="truncate font-display text-[15px] font-bold text-foreground"
                    >
                      {w.script.text}
                    </span>
                    {isDue && (
                      <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                        到期
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                    {cardPreview ? cardPreview.tagline : w.glosses.primary || w.phonetics.primary}
                  </p>
                </div>

                {(isCustom || isBuiltin) && (
                  <Badge
                    variant={isCustom ? 'brand' : 'secondary'}
                    className="shrink-0 px-1.5 py-0 text-[10px]"
                  >
                    {isCustom ? '匯入' : '精選'}
                  </Badge>
                )}
              </button>
            )
          })
        )}
        {totalMatchCount > visibleWords.length && (
          <div className="pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setListLimit((n) => n + 120)}
              className="h-8 w-full text-xs"
            >
              顯示更多（尚餘 {(totalMatchCount - visibleWords.length).toLocaleString()} 條）
            </Button>
          </div>
        )}
      </div>

      {/* Expand / Import CTA */}
      <div className="border-t border-border pt-3">
        <Button
          type="button"
          onClick={() => {
            setImportFocusWord(activeWord ?? undefined)
            setImportOpen(true)
          }}
          className="lichen-solid-cta h-10 w-full border-0 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          擴充詞卡（AI Prompt / JSON）
        </Button>
      </div>
    </div>
  )

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[296px_1fr]">
      {/* Desktop Left Sidebar: List-Detail Navigation */}
      <aside className="hidden lg:block">
        <Card className="sticky top-20 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-foreground">拆詞卡清單</h2>
            <span className="font-mono text-[11px] text-muted-foreground">
              精選 {curatedIds.length} 張
            </span>
          </div>
          {renderWordList()}
        </Card>
      </aside>

      {/* Mobile Collapsible Deck Bar */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setMobileListOpen((v) => !v)}
        >
          <ListFilter className="h-3.5 w-3.5" />
          詞卡清單（{visibleWords.length}）
        </Button>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setImportFocusWord(activeWord ?? undefined)
            setImportOpen(true)
          }}
          className="lichen-solid-cta h-8 border-0 px-3 text-xs"
        >
          <Sparkles className="h-3.5 w-3.5" />
          擴充詞卡
        </Button>
      </div>

      {mobileListOpen && (
        <Card className="p-4 lg:hidden">{renderWordList()}</Card>
      )}

      {/* Right Main Stage: Focused Archival Card + Navigation */}
      <section className="min-w-0">
        {visibleWords.length > 1 && (
          <div className="mx-auto mb-3 flex max-w-[560px] items-center justify-between gap-2 text-xs text-muted-foreground">
            <Button type="button" variant="outline" size="sm" onClick={goPrev}>
              <ChevronLeft className="h-3.5 w-3.5" />
              上一張
            </Button>
            <span className="font-mono">
              {activeIndex >= 0 ? activeIndex + 1 : 1} / {visibleWords.length}
              <span className="ml-2 hidden sm:inline opacity-70">（← / → 切換 · Space 發音）</span>
            </span>
            <Button type="button" variant="outline" size="sm" onClick={goNext}>
              下一張
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}

        {activeWord && activeCard ? (
          <WordDeconstructionCard
            key={`${activeCard.wordId}:${activeCard.source ?? 'card'}`}
            plugin={plugin}
            word={activeWord}
            card={activeCard}
            mastery={progress.mastery[activeWord.id] ?? 0}
            isFavorite={favoriteSet.has(activeWord.id)}
            onToggleFavorite={() => toggleFavorite(plugin.id, activeWord.id)}
            onRateSrs={handleRateSrs}
            onPracticeWord={() => onPracticeWord(activeWord)}
            onOpenImportForWord={() => {
              setImportFocusWord(activeWord)
              setImportOpen(true)
            }}
            onDeleteCustom={
              activeCard.source === 'custom'
                ? () => deleteCustomDeconstruction(activeWord.id)
                : undefined
            }
          />
        ) : (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            請從左側選擇任一詞條開始拆詞記憶。
          </Card>
        )}
      </section>

      <DeconstructionImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        plugin={plugin}
        focusLexeme={importFocusWord}
        onImportCards={handleImportCards}
      />
    </div>
  )
}
