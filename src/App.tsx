import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Database, Keyboard, Loader2, Moon, Sun } from 'lucide-react'
import { buildLinguaDeckLexemes, decodeLinguaPayload } from './core/linguaBridge'
import { useHashRoute, type DeckKind, type WorkspaceTab } from './core/router'
import { buildSmartMixedDeck } from './core/studyModes'
import type { LanguageId, LanguagePlugin, LanguageProgress, Lexeme, LinguaInboxItem } from './core/types'
import { shuffle } from './core/utils'
import { getCachedAdapter, LANGUAGE_META, loadAdapter, META_BY_ID } from './languages'
import { useVisualViewport } from './hooks/useVisualViewport'
import { useAppStore } from './state/appStore'
import { HomeScreen } from './components/HomeScreen'
import { LanguageHome } from './components/LanguageHome'
import { PracticeScreen } from './components/PracticeScreen'
import { SettingsModal } from './components/SettingsModal'
import { ShortcutsModal } from './components/ShortcutsModal'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'

const DECK_TITLES: Record<DeckKind, string> = {
  due: '今日到期複習（SRS）',
  wrong: '曾答錯詞條重練',
  favorites: '已收藏詞條練習',
  sprint: '60 秒衝刺模式',
  smart: '每日智慧混練（15 詞）',
  lingua: 'Lingua 閱讀生詞牌組',
}

function buildCustomDeck(
  plugin: LanguagePlugin,
  deckKind: DeckKind,
  dueIds: readonly string[],
  progress: LanguageProgress,
  linguaInbox: readonly LinguaInboxItem[],
): Lexeme[] {
  if (deckKind === 'lingua') {
    return buildLinguaDeckLexemes(linguaInbox, plugin).lexemes
  }
  if (deckKind === 'smart') {
    return buildSmartMixedDeck(plugin, dueIds, progress, 15)
  }
  const byId = new Map<string, Lexeme>()
  for (const w of plugin.words) byId.set(w.id, w)

  if (deckKind === 'sprint') {
    const completedSet = new Set(progress.completedLevels)
    const srsIds = new Set(Object.keys(progress.srs))
    const learned: Lexeme[] = []
    const unseen: Lexeme[] = []
    for (const w of plugin.words) {
      if (srsIds.has(w.id) || completedSet.has(w.level)) {
        learned.push(w)
      } else {
        unseen.push(w)
      }
    }
    const shuffledLearned = shuffle(learned)
    if (shuffledLearned.length >= 120) {
      return shuffledLearned.slice(0, 120)
    }
    const padding = shuffle(unseen).slice(0, 120 - shuffledLearned.length)
    if (shuffledLearned.length >= 60) {
      return [...shuffledLearned, ...padding]
    }
    return shuffle([...shuffledLearned, ...padding])
  }

  if (deckKind === 'due') {
    return dueIds.map((id) => byId.get(id)).filter((w): w is Lexeme => w !== undefined)
  }
  if (deckKind === 'wrong') {
    return Object.entries(progress.wrongWords)
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => byId.get(id))
      .filter((w): w is Lexeme => w !== undefined)
  }
  return progress.favorites.map((id) => byId.get(id)).filter((w): w is Lexeme => w !== undefined)
}

export default function App() {
  useVisualViewport()

  const { route, navigate } = useHashRoute()
  const { preferences, toggleTheme, getProgress, getDueIds, getLinguaInbox, upsertLinguaInbox } = useAppStore()

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [random, setRandom] = useState(false)

  // Global keyboard shortcuts (never hijack plain keys when typing inside an input)
  useEffect(() => {
    const WORKSPACE_TABS: WorkspaceTab[] = ['learn', 'cards', 'review', 'lexicon', 'lab']

    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false
      const tag = target.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
    }

    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl/Cmd + , -> toggle Settings
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        setShortcutsOpen(false)
        setSettingsOpen((v) => !v)
        return
      }
      // Ctrl/Cmd + / -> toggle Shortcuts Cheatsheet
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        setSettingsOpen(false)
        setShortcutsOpen((v) => !v)
        return
      }
      // Alt + D -> toggle light/dark theme
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyD') {
        e.preventDefault()
        toggleTheme()
        return
      }
      // Alt + H -> return Home
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyH') {
        e.preventDefault()
        setSettingsOpen(false)
        setShortcutsOpen(false)
        navigate({ kind: 'home' })
        return
      }

      if (isEditable(e.target) || e.ctrlKey || e.metaKey || e.altKey) return

      // ? -> toggle Shortcuts Cheatsheet
      if (e.key === '?') {
        e.preventDefault()
        setSettingsOpen(false)
        setShortcutsOpen((v) => !v)
        return
      }

      if (settingsOpen || shortcutsOpen) return

      // Home: 1-9 and 0 (10th) opens the corresponding language
      if (route.kind === 'home' && ((e.key >= '1' && e.key <= '9') || e.key === '0')) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1
        const meta = LANGUAGE_META[idx]
        if (meta) {
          e.preventDefault()
          navigate({ kind: 'workspace', lang: meta.id, tab: 'learn' })
        }
        return
      }

      // Workspace (except Review where 1-4 answers 4-choice Quiz): 1-5 switches tabs
      if (
        route.kind === 'workspace' &&
        route.tab !== 'review' &&
        e.key >= '1' &&
        e.key <= '5'
      ) {
        const tab = WORKSPACE_TABS[Number(e.key) - 1]
        if (tab) {
          e.preventDefault()
          navigate({ kind: 'workspace', lang: route.lang, tab })
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate, route, settingsOpen, shortcutsOpen, toggleTheme])

  const activeLang: LanguageId | null = route.kind === 'home' ? null : route.lang
  const [plugin, setPlugin] = useState<LanguagePlugin | null>(() =>
    activeLang ? (getCachedAdapter(activeLang) ?? null) : null,
  )
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!activeLang) {
      setPlugin(null)
      setLoadError(null)
      return
    }
    const cached = getCachedAdapter(activeLang)
    if (cached) {
      setPlugin(cached)
      setLoadError(null)
      return
    }
    let cancelled = false
    setPlugin(null)
    setLoadError(null)
    loadAdapter(activeLang)
      .then((loaded) => {
        if (!cancelled) setPlugin(loaded)
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : '詞庫載入失敗，請重新整理後再試。')
        }
      })
    return () => {
      cancelled = true
    }
  }, [activeLang])

  // Ingest URL-encoded Lingua payload when arriving via `#/:lang/practice/deck/lingua?payload=...`
  useEffect(() => {
    if (route.kind !== 'practice-deck' || route.deckKind !== 'lingua' || !route.payload) return
    const items = decodeLinguaPayload(route.payload)
    if (items.length > 0) {
      upsertLinguaInbox(route.lang, items, true)
    }
    navigate({ kind: 'practice-deck', lang: route.lang, deckKind: 'lingua' }, { replace: true })
  }, [route, upsertLinguaInbox, navigate])

  // Snapshot custom deck words upon entering a deck route so SRS updates during practice
  // do not shrink or shift the active session mid-way.
  const linguaInboxForRoute =
    route.kind === 'practice-deck' && route.deckKind === 'lingua' ? getLinguaInbox(route.lang) : []
  const deckRouteKey =
    route.kind === 'practice-deck' && plugin?.id === route.lang
      ? `${route.lang}:${route.deckKind}:${route.deckKind === 'lingua' ? linguaInboxForRoute.map((i) => i.linguaId).join(',') : ''}`
      : null

  const customDeckWords = useMemo(() => {
    if (!deckRouteKey || route.kind !== 'practice-deck' || !plugin || plugin.id !== route.lang) {
      return null
    }
    const prog = getProgress(route.lang)
    const dueIds = getDueIds(route.lang)
    return buildCustomDeck(plugin, route.deckKind, dueIds, prog, linguaInboxForRoute)
    // Intentionally keyed on deckRouteKey + plugin so the deck stays stable for the session
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [deckRouteKey, plugin])

  const isDark = preferences.theme === 'dark'
  const activeMeta = activeLang ? META_BY_ID[activeLang] : null
  const pluginReady = Boolean(plugin && activeLang && plugin.id === activeLang)
  const isPracticeRoute = route.kind === 'practice-level' || route.kind === 'practice-deck'

  return (
    <div className="min-h-[var(--vv)] bg-background text-foreground flex flex-col">
      {/* 48px Sticky Editorial Header — hidden on mobile during active practice to maximize space above OS keyboard */}
      <header
        className={
          isPracticeRoute
            ? 'sticky top-0 z-20 hidden h-12 border-b border-border bg-surface/92 backdrop-blur-md md:block'
            : 'sticky top-0 z-20 h-12 border-b border-border bg-surface/92 backdrop-blur-md'
        }
      >
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate({ kind: 'home' })}
            className="flex items-baseline gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <span className="font-display text-base font-bold tracking-wide text-foreground">
              辭書打字練習
            </span>
            <span className="hidden text-xs font-medium tracking-wider text-muted-foreground sm:inline">
              {activeMeta
                ? `${activeMeta.name} · ${activeMeta.englishName}`
                : 'LEXICON TYPING TRAINER · 多語音系輸入與拆詞記憶'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShortcutsOpen(true)}
              aria-label="鍵盤快捷鍵總覽 (?)"
              title="快捷鍵總覽 (?)"
              className="h-8 w-8"
            >
              <Keyboard className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSettingsOpen(true)}
              title="設定與備份 (Ctrl/⌘ + ,)"
              className="h-8 text-xs"
            >
              <Database className="h-3.5 w-3.5" />
              <span>設定與備份</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={isDark ? '切換為淺色辭書暖紙主題 (Alt+D)' : '切換為深色暖炭墨主題 (Alt+D)'}
              title="切換深淺主題 (Alt+D)"
              className="h-8 w-8"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1">
        {route.kind === 'home' ? (
          <HomeScreen
            onSelect={(id) => navigate({ kind: 'workspace', lang: id, tab: 'learn' })}
            onQuickReview={(id) => navigate({ kind: 'practice-deck', lang: id, deckKind: 'due' })}
          />
        ) : loadError ? (
          <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
            <Card className="w-full p-6 space-y-4">
              <h1 className="font-display text-lg font-bold">詞庫載入失敗</h1>
              <p className="text-sm text-muted-foreground">{loadError}</p>
              <Button type="button" onClick={() => navigate({ kind: 'home' })}>
                <ArrowLeft className="h-4 w-4" />
                返回首頁
              </Button>
            </Card>
          </main>
        ) : !pluginReady || !plugin ? (
          <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-brand" />
            <p className="text-sm text-muted-foreground">
              正在載入{activeMeta ? ` ${activeMeta.name}` : ''}詞庫…
            </p>
          </main>
        ) : route.kind === 'workspace' ? (
          <LanguageHome
            key={plugin.id}
            plugin={plugin}
            activeTab={route.tab}
            focusWordId={route.focusWordId}
            random={random}
            onTabChange={(tab, focusWordId) =>
              navigate(
                focusWordId
                  ? { kind: 'workspace', lang: plugin.id, tab, focusWordId }
                  : { kind: 'workspace', lang: plugin.id, tab },
              )
            }
            onRandomChange={setRandom}
            onBack={() => navigate({ kind: 'home' })}
            onStartLevel={(level, focusWordId) =>
              navigate({ kind: 'practice-level', lang: plugin.id, level, focusWordId })
            }
            onStartDeck={(deckKind) =>
              navigate({ kind: 'practice-deck', lang: plugin.id, deckKind })
            }
          />
        ) : route.kind === 'practice-level' ? (
          <PracticeScreen
            key={`${plugin.id}:level:${route.level}:${route.focusWordId ?? ''}`}
            plugin={plugin}
            level={route.level}
            random={random}
            focusWordId={route.focusWordId ?? null}
            onRandomChange={setRandom}
            onExit={() => navigate({ kind: 'workspace', lang: plugin.id, tab: 'learn' })}
            onGoLevel={(lvl) =>
              navigate({ kind: 'practice-level', lang: plugin.id, level: lvl })
            }
          />
        ) : customDeckWords && customDeckWords.length > 0 ? (
          <PracticeScreen
            key={`${plugin.id}:deck:${route.deckKind}`}
            plugin={plugin}
            customWords={customDeckWords}
            deckTitle={DECK_TITLES[route.deckKind]}
            sprintSeconds={route.deckKind === 'sprint' ? 60 : undefined}
            random={random}
            onRandomChange={setRandom}
            onExit={() =>
              navigate({
                kind: 'workspace',
                lang: plugin.id,
                tab: route.deckKind === 'sprint' || route.deckKind === 'smart' ? 'learn' : 'review',
              })
            }
          />
        ) : (
          <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
            <Card className="w-full p-6 space-y-4">
              <h1 className="font-display text-lg font-bold">
                {DECK_TITLES[route.deckKind]}目前為空
              </h1>
              <p className="text-sm text-muted-foreground">
                此分類尚無待練習的詞條，您可以返回複習工坊或先完成新課程累積紀錄。
              </p>
              <div className="flex justify-center gap-2">
                <Button
                  type="button"
                  onClick={() => navigate({ kind: 'workspace', lang: plugin.id, tab: 'review' })}
                >
                  <ArrowLeft className="h-4 w-4" />
                  返回複習工坊
                </Button>
              </div>
            </Card>
          </main>
        )}
      </div>

      <SettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </div>
  )
}
