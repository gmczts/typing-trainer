import { useMemo, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Keyboard,
  Layers,
  RotateCcw,
  Shuffle,
  X,
  Zap,
} from 'lucide-react'
import type { KeyCard, KeyInfo, LanguagePlugin } from '../core/types'
import { shuffle } from '../core/utils'
import { useAppStore } from '../state/appStore'
import { InteractiveKeyboard } from './InteractiveKeyboard'
import { extractDrillTargets, KeymapDrill } from './KeymapDrill'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { cn } from '../lib/utils'
import { pluginFontClass } from '../lib/scriptFont'

export interface KeymapLabViewProps {
  plugin: LanguagePlugin
}

export function KeymapLabView({ plugin }: KeymapLabViewProps) {
  const { preferences, getLanguageOptions, setLanguageOption } = useAppStore()
  const typingOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )

  const activeKeyboardProfile = useMemo(
    () => plugin.resolveKeyboardProfile?.(typingOptions) ?? plugin.keyboardProfile,
    [plugin, typingOptions],
  )
  const activeKeymapGroups = useMemo(
    () => plugin.resolveKeymapGroups?.(typingOptions) ?? plugin.keymapGroups,
    [plugin, typingOptions],
  )
  const activeKeyCards = useMemo(
    () => plugin.resolveKeyCards?.(typingOptions) ?? plugin.keyCards,
    [plugin, typingOptions],
  )

  const drillTargetCount = useMemo(
    () => extractDrillTargets(activeKeyboardProfile, activeKeymapGroups).length,
    [activeKeyboardProfile, activeKeymapGroups],
  )
  const hasDrillTargets = drillTargetCount > 0

  const [mode, setMode] = useState<'overview' | 'drill'>('overview')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  // Key-memory flashcards state (null = follow activeKeyCards in natural order)
  const [shuffledCards, setShuffledCards] = useState<KeyCard[] | null>(null)
  const [cardIndex, setCardIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)

  const cards = shuffledCards ?? activeKeyCards

  // Map key -> KeyInfo for instant inspection when clicking the InteractiveKeyboard
  const keyInfoMap = useMemo(() => {
    const map = new Map<string, KeyInfo>()
    for (const group of activeKeymapGroups) {
      for (const info of group.keys) {
        map.set(info.key.toLowerCase(), info)
      }
    }
    return map
  }, [activeKeymapGroups])

  const selectedKeyInfo = selectedKey ? keyInfoMap.get(selectedKey.toLowerCase()) ?? null : null
  const hasKeyboard = activeKeyboardProfile.kind !== 'none'
  const hasReferenceImage = Boolean(activeKeyboardProfile.referenceImageUrl)
  const currentCard = cards[cardIndex] ?? null

  const handlePrevCard = () => {
    if (cards.length === 0) return
    setFlipped(false)
    setCardIndex((i) => (i - 1 + cards.length) % cards.length)
  }

  const handleNextCard = () => {
    if (cards.length === 0) return
    setFlipped(false)
    setCardIndex((i) => (i + 1) % cards.length)
  }

  const handleShuffleCards = () => {
    setShuffledCards(shuffle(activeKeyCards))
    setCardIndex(0)
    setFlipped(false)
  }

  const handleResetCards = () => {
    setShuffledCards(null)
    setCardIndex(0)
    setFlipped(false)
  }

  const schemeOption = plugin.resolveKeyboardProfile
    ? plugin.options?.find((opt) => opt.id === 'inputScheme')
    : undefined
  const activeSchemeValue = schemeOption
    ? (typingOptions[schemeOption.id] ?? schemeOption.defaultValue)
    : 'default'
  const effectiveMode = hasDrillTargets ? mode : 'overview'

  return (
    <div className="space-y-6">
      {/* Option-aware scheme selector (e.g. Chinese Quanpin vs 4 Shuangpin schemes) */}
      {schemeOption && (
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-foreground">{schemeOption.label}</div>
              <p className="text-sm text-muted-foreground">
                切換方案將同步套用至練習舞台、鍵位圖與認鍵記憶卡
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={schemeOption.label}>
              {schemeOption.choices.map((choice) => {
                const active = activeSchemeValue === choice.value
                return (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setLanguageOption(plugin.id, schemeOption.id, choice.value)
                      setShuffledCards(null)
                      setCardIndex(0)
                      setFlipped(false)
                      setSelectedKey(null)
                    }}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-border bg-surface-raised text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {choice.label}
                  </button>
                )
              })}
            </div>
          </div>
        </Card>
      )}

      {/* 2-Tab Mode Switcher (Overview & Flashcards vs Blind-Typing Reaction Drill) */}
      {hasDrillTargets && (
        <div
          className="inline-flex rounded-xl border border-border bg-surface-raised p-1"
          role="tablist"
          aria-label="鍵位圖模式切換"
        >
          <button
            type="button"
            role="tab"
            aria-selected={effectiveMode === 'overview'}
            onClick={() => setMode('overview')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
              effectiveMode === 'overview'
                ? 'bg-surface text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            鍵位總覽與記憶卡
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveMode === 'drill'}
            onClick={() => setMode('drill')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer',
              effectiveMode === 'drill'
                ? 'bg-brand text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Zap className="h-3.5 w-3.5" />
            鍵位反應盲打
          </button>
        </div>
      )}

      {effectiveMode === 'drill' ? (
        <KeymapDrill
          key={`${plugin.id}:${activeSchemeValue}`}
          plugin={plugin}
          keyboardProfile={activeKeyboardProfile}
          keymapGroups={activeKeymapGroups}
          soundEffects={preferences.soundEffects}
        />
      ) : (
        <>
          {/* Interactive Keyboard Section */}
      {hasKeyboard && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <Keyboard className="h-4 w-4 text-brand" />
                互動鍵盤與鍵位總覽
              </h2>
              {activeKeyboardProfile.legend && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {activeKeyboardProfile.legend}
                </p>
              )}
            </div>

            {hasReferenceImage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLightboxOpen(true)}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                檢視完整鍵位原圖
              </Button>
            )}
          </div>

          <InteractiveKeyboard
            profile={activeKeyboardProfile}
            expectedKeys={selectedKey ? [{ key: selectedKey }] : undefined}
            onKeyClick={(k) => setSelectedKey((prev) => (prev === k ? null : k))}
          />

          {selectedKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-soft px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-brand px-2 font-mono text-xs font-bold text-white uppercase">
                  {selectedKey}
                </span>
                {selectedKeyInfo ? (
                  <>
                    <span className="font-semibold text-foreground">{selectedKeyInfo.label}</span>
                    {selectedKeyInfo.sounds.length > 0 && (
                      <span className="font-mono text-muted-foreground">
                        {selectedKeyInfo.sounds.join(' · ')}
                      </span>
                    )}
                    {selectedKeyInfo.note && (
                      <span className="text-muted-foreground">（{selectedKeyInfo.note}）</span>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">已選取按鍵「{selectedKey}」</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedKey(null)}
                className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              >
                清除選取
              </button>
            </div>
          )}
        </Card>
      )}

      {/* Reference Image Lightbox */}
      {hasReferenceImage && (
        <Dialog.Root open={lightboxOpen} onOpenChange={setLightboxOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/70 backdrop-blur-[2px]" />
            <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(95vw,980px)] max-h-[90vh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="mb-3 flex items-center justify-between gap-3">
                <Dialog.Title className="font-display text-base font-bold">
                  {activeKeyboardProfile.referenceImageAlt ?? `${plugin.name} 完整鍵位原圖`}
                </Dialog.Title>
                <Dialog.Close asChild>
                  <Button variant="ghost" size="icon" aria-label="關閉鍵位原圖">
                    <X className="h-4 w-4" />
                  </Button>
                </Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">
                完整高解析度鍵位參考圖
              </Dialog.Description>
              <div className="overflow-hidden rounded-xl border border-border bg-background">
                <img
                  src={activeKeyboardProfile.referenceImageUrl}
                  alt={activeKeyboardProfile.referenceImageAlt ?? `${plugin.name} 鍵位參考圖`}
                  className="h-auto w-full object-contain"
                />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {/* Interactive Key-Memory Flashcards */}
      {cards.length > 0 && currentCard && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold">音系與鍵位記憶卡</h2>
              <p className="text-sm text-muted-foreground">
                點擊卡片翻面檢視記憶說明與代表詞例（共 {cards.length} 張）
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" onClick={handleShuffleCards}>
                <Shuffle className="h-3.5 w-3.5" />
                洗牌
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={handleResetCards}>
                <RotateCcw className="h-3.5 w-3.5" />
                重設
              </Button>
            </div>
          </div>

          <div className="flip-scene mx-auto max-w-xl">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-2xl"
              aria-label={flipped ? '翻回正面' : '翻看背面解釋'}
            >
              <div className={cn('flip-card h-56 sm:h-60', flipped && 'flipped')}>
                {/* Front Face */}
                <div className="flip-face flex flex-col items-center justify-center rounded-2xl border border-border bg-surface-raised/70 p-6 text-center">
                  <span
                    lang={plugin.inputProps.lang}
                    className={cn(
                      'inline-flex min-w-14 items-center justify-center rounded-xl bg-brand-soft px-4 py-2 text-2xl font-bold text-brand',
                      pluginFontClass(plugin.inputProps.lang),
                    )}
                  >
                    {currentCard.key}
                  </span>
                  <div
                    lang={plugin.inputProps.lang}
                    className={cn('mt-4 text-xl font-bold', pluginFontClass(plugin.inputProps.lang))}
                  >
                    {currentCard.title}
                  </div>
                  <div className="mt-3 text-xs text-muted-foreground">點擊卡片翻面查看規則與例詞</div>
                </div>

                {/* Back Face */}
                <div className="flip-face back flex flex-col justify-between rounded-2xl border border-brand/30 bg-surface p-5 sm:p-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="brand"
                        lang={plugin.inputProps.lang}
                        className={pluginFontClass(plugin.inputProps.lang)}
                      >
                        {currentCard.key}
                      </Badge>
                      <span
                        lang={plugin.inputProps.lang}
                        className={cn(
                          'text-base font-bold',
                          pluginFontClass(plugin.inputProps.lang),
                        )}
                      >
                        {currentCard.title}
                      </span>
                    </div>
                    <p
                      lang={plugin.inputProps.lang}
                      className={cn(
                        'mt-2.5 text-sm leading-relaxed text-foreground',
                        pluginFontClass(plugin.inputProps.lang),
                      )}
                    >
                      {currentCard.body}
                    </p>
                  </div>

                  {currentCard.examples.length > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                      {currentCard.examples.map((ex, i) => (
                        <span
                          key={`${ex.word}-${i}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-surface-raised px-2.5 py-1 text-xs"
                        >
                          <span
                            lang={plugin.inputProps.lang}
                            className={cn(
                              'font-semibold text-foreground',
                              pluginFontClass(plugin.inputProps.lang),
                            )}
                          >
                            {ex.word}
                          </span>
                          <span className="font-mono text-brand">{ex.code}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </button>
          </div>

          <div className="mx-auto flex max-w-xl items-center justify-between">
            <Button type="button" variant="outline" size="sm" onClick={handlePrevCard}>
              <ChevronLeft className="h-4 w-4" />
              上一張
            </Button>
            <span className="font-mono text-xs text-muted-foreground">
              {cardIndex + 1} / {cards.length}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleNextCard}>
              下一張
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* Accent Guide (e.g. Spanish) */}
      {plugin.accentGuide && plugin.accentGuide.length > 0 && (
        <Card className="p-5 space-y-3">
          <div>
            <h2 className="font-display text-lg font-bold">重音與附加符號指南</h2>
            <p className="text-sm text-muted-foreground">
              辨析重音符號與正字法規則，練習時可切換寬鬆或嚴格重音模式
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {plugin.accentGuide.map((entry) => (
              <div
                key={entry.plain}
                className="flex items-start gap-3 rounded-xl border border-border bg-surface-raised/50 p-3"
              >
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface font-mono text-sm font-bold">
                    {entry.plain}
                  </span>
                  <span className="text-xs text-muted-foreground">→</span>
                  <div className="flex gap-1">
                    {entry.accented.map((ch) => (
                      <span
                        key={ch}
                        className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-brand-soft px-2 font-mono text-sm font-bold text-brand"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{entry.note}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Keymap Reference Groups */}
      {activeKeymapGroups.length > 0 && (
        <div className="space-y-4">
          {activeKeymapGroups.map((group) => (
            <Card key={group.title} className="p-5 space-y-3">
              <div>
                <h3 className="font-display text-base font-bold">{group.title}</h3>
                {group.subtitle && (
                  <p className="mt-0.5 text-sm text-muted-foreground">{group.subtitle}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {group.keys.map((item) => (
                  <div
                    key={`${group.title}-${item.key}-${item.label}`}
                    className="rounded-xl border border-border bg-surface-raised/50 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-7 items-center justify-center rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-xs font-bold text-brand">
                        {item.key}
                      </span>
                      <span
                        lang={plugin.inputProps.lang}
                        className={cn(
                          'truncate text-xs font-semibold text-foreground',
                          pluginFontClass(plugin.inputProps.lang),
                        )}
                      >
                        {item.label}
                      </span>
                    </div>
                    {item.sounds.length > 0 && (
                      <div className="mt-1.5 font-mono text-xs text-muted-foreground">
                        {item.sounds.join(' · ')}
                      </div>
                    )}
                    {item.note && (
                      <div className="mt-1 text-xs text-muted-foreground">{item.note}</div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  )
}
