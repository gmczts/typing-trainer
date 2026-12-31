import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Globe,
  Moon,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { DAILY_GOAL_OPTIONS, todayKey } from '../core/activity'
import {
  DEFAULT_LINGUA_URL,
  fetchLinguaVocab,
  testLinguaConnection,
} from '../core/linguaBridge'
import { playCorrectSound } from '../core/sound'
import { isSpeechSupported } from '../core/speech'
import type { HeadwordScale, LanguageId, ScaffoldMode } from '../core/types'
import { LANGUAGE_META } from '../languages'
import { useAppStore } from '../state/appStore'
import { Button } from './ui/button'
import { cn } from '../lib/utils'

type SettingsTab = 'display' | 'practice' | 'languages' | 'backup'

const SPEECH_RATES = [
  { value: 0.7, label: '0.7x 慢速' },
  { value: 0.85, label: '0.85x 較慢' },
  { value: 1, label: '1.0x 標準' },
  { value: 1.2, label: '1.2x 較快' },
] as const

const ADVANCE_DELAYS = [
  { value: 80, label: '極速 80ms' },
  { value: 220, label: '標準 220ms' },
  { value: 450, label: '從容 450ms' },
] as const

const HEADWORD_SCALES: { value: HeadwordScale; label: string }[] = [
  { value: 'normal', label: '標準' },
  { value: 'large', label: '較大' },
  { value: 'xlarge', label: '特大' },
]

const SCAFFOLD_MODES: { value: ScaffoldMode; label: string; desc: string }[] = [
  { value: 'guided', label: '學習', desc: '顯示讀音、音素拆解與鍵盤提示' },
  { value: 'recall', label: '記憶', desc: '隱藏讀音與拆解，主動提取記憶' },
  { value: 'meaning', label: '默寫', desc: '隱藏詞頭與讀音，依中文釋義主動產出' },
  { value: 'dictation', label: '聽寫', desc: '先聽語音後作答，隱藏詞頭' },
]

interface LangDefaultOptionSpec {
  lang: LanguageId
  optionId: string
  label: string
  defaultValue: string
  choices: { value: string; label: string }[]
}

const LANGUAGE_DEFAULT_SPECS: LangDefaultOptionSpec[] = [
  {
    lang: 'chinese',
    optionId: 'inputScheme',
    label: '輸入方案',
    defaultValue: 'quanpin',
    choices: [
      { value: 'quanpin', label: '全拼' },
      { value: 'flypy', label: '小鶴雙拼' },
      { value: 'zrm', label: '自然碼' },
      { value: 'mspy', label: '微軟雙拼' },
      { value: 'sogou', label: '搜狗雙拼' },
    ],
  },
  {
    lang: 'chinese',
    optionId: 'toneMode',
    label: '聲調模式',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無聲調' },
      { value: 'numbered', label: '數字聲調 (1–4)' },
    ],
  },
  {
    lang: 'cantonese',
    optionId: 'inputScheme',
    label: '粵語粵拼／雙拼方案',
    defaultValue: 'lichen',
    choices: [
      { value: 'lichen', label: '粵雙經典' },
      { value: 'lichen-v2-int', label: '粵雙1・穩健' },
      { value: 'lichen-v2-low', label: '粵雙2・低重碼' },
      { value: 'lichen-v2-erg', label: '粵雙3・工學' },
      { value: 'jyutping', label: '粵拼全拼' },
      { value: 'sgpb', label: 'SGPB 雙拼' },
    ],
  },
  {
    lang: 'cantonese',
    optionId: 'toneMode',
    label: '粵語雙拼聲調',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無調' },
      { value: 'toned', label: '帶調（1–6 / 1–9）' },
    ],
  },
  {
    lang: 'korean',
    optionId: 'inputMode',
    label: '韓文輸入方式',
    defaultValue: 'os-ime',
    choices: [
      { value: 'os-ime', label: '系統韓文輸入法' },
      { value: 'builtin-2bulsik', label: '內建兩套式直打' },
    ],
  },
  {
    lang: 'korean-grammar',
    optionId: 'inputMode',
    label: '韓文文法輸入方式',
    defaultValue: 'os-ime',
    choices: [
      { value: 'os-ime', label: '系統韓文輸入法' },
      { value: 'builtin-2bulsik', label: '內建兩套式直打' },
    ],
  },
  {
    lang: 'spanish',
    optionId: 'accentMode',
    label: '西文重音判定',
    defaultValue: 'relaxed',
    choices: [
      { value: 'relaxed', label: '寬鬆（免重音）' },
      { value: 'strict', label: '嚴格（須含重音／ñ）' },
    ],
  },
  {
    lang: 'spanish-grammar',
    optionId: 'accentMode',
    label: '西文文法重音判定',
    defaultValue: 'relaxed',
    choices: [
      { value: 'relaxed', label: '寬鬆（免重音）' },
      { value: 'strict', label: '嚴格（須含重音／ñ）' },
    ],
  },
  {
    lang: 'german',
    optionId: 'umlautMode',
    label: '德語拼寫判定',
    defaultValue: 'relaxed',
    choices: [
      { value: 'relaxed', label: '寬鬆（支援 ae/oe/ue/ss）' },
      { value: 'strict', label: '嚴格（變音／ß／名詞大寫）' },
    ],
  },
  {
    lang: 'german-grammar',
    optionId: 'umlautMode',
    label: '德語文法拼寫判定',
    defaultValue: 'relaxed',
    choices: [
      { value: 'relaxed', label: '寬鬆（支援 ae/oe/ue/ss）' },
      { value: 'strict', label: '嚴格（須含變音／ß）' },
    ],
  },
  {
    lang: 'wu',
    optionId: 'enteringMode',
    label: '吳語入聲 -q 判定',
    defaultValue: 'strict-q',
    choices: [
      { value: 'strict-q', label: '標準（含入聲 -q）' },
      { value: 'relaxed-q', label: '寬鬆（可省 -q）' },
    ],
  },
  {
    lang: 'poetry',
    optionId: 'pronunciation',
    label: '古典詩詞注音與朗誦',
    defaultValue: 'mandarin',
    choices: [
      { value: 'mandarin', label: '國語拼音（國語朗誦）' },
      { value: 'cantonese', label: '粵音粵拼（粵語朗誦）' },
      { value: 'both', label: '普粵雙註（入聲高亮）' },
    ],
  },
  {
    lang: 'poetry',
    optionId: 'inputScheme',
    label: '古典詩詞輸入方案',
    defaultValue: 'hanzi',
    choices: [
      { value: 'hanzi', label: '漢字直打' },
      { value: 'jyutping', label: '粵拼全拼' },
      { value: 'lichen-yue', label: '粵雙經典' },
      { value: 'lichen-yue-v2-int', label: '粵雙1・穩健' },
      { value: 'lichen-yue-v2-low', label: '粵雙2・低重碼' },
      { value: 'lichen-yue-v2-erg', label: '粵雙3・工學' },
      { value: 'quanpin', label: '國語全拼' },
      { value: 'flypy', label: '小鶴雙拼' },
      { value: 'zrm', label: '自然碼' },
      { value: 'mspy', label: '微軟雙拼' },
      { value: 'sogou', label: '搜狗雙拼' },
    ],
  },
  {
    lang: 'poetry',
    optionId: 'toneMode',
    label: '古典詩詞拼音／粵拼聲調',
    defaultValue: 'toneless',
    choices: [
      { value: 'toneless', label: '無聲調' },
      { value: 'numbered', label: '數字聲調（國 1–4 / 粵 1–6）' },
    ],
  },
]

function ToggleRow({
  title,
  description,
  checked,
  disabled,
  onToggle,
}: {
  title: string
  description: string
  checked: boolean
  disabled?: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-raised/50 px-3.5 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-foreground">{title}</div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-40',
          checked ? 'border-brand bg-brand' : 'border-border-strong bg-surface',
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 rounded-full bg-knob shadow-xs transition-transform',
            checked ? 'translate-x-5.5' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  )
}

export interface SettingsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsModal({ open, onOpenChange }: SettingsModalProps) {
  const {
    preferences,
    setTheme,
    setDailyGoal,
    setScaffoldMode,
    setAutoSpeak,
    setSpeechRate,
    updatePreferences,
    resetPreferences,
    getLanguageOptions,
    setLanguageOption,
    exportBackup,
    importBackup,
    resetLanguageProgress,
    getProgress,
    upsertLinguaInbox,
  } = useAppStore()

  const [activeTab, setActiveTab] = useState<SettingsTab>('display')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pendingJson, setPendingJson] = useState<{ name: string; raw: string } | null>(null)
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null)
  const [confirmResetLang, setConfirmResetLang] = useState<LanguageId | null>(null)
  const [linguaBusy, setLinguaBusy] = useState(false)

  const linguaCfg = preferences.linguaSync ?? {
    baseUrl: DEFAULT_LINGUA_URL,
    token: '',
    autoWriteBack: true,
  }

  const updateLinguaSync = (patch: Partial<typeof linguaCfg>) => {
    updatePreferences({
      linguaSync: { ...linguaCfg, ...patch },
    })
  }

  const handleTestLingua = async () => {
    setLinguaBusy(true)
    const res = await testLinguaConnection(linguaCfg)
    setFeedback({ kind: res.ok ? 'ok' : 'error', message: res.message })
    setLinguaBusy(false)
  }

  const handlePullLingua = async () => {
    setLinguaBusy(true)
    const res = await fetchLinguaVocab(linguaCfg, undefined, { dueOnly: true, limit: 60 })
    if (!res.ok) {
      setFeedback({ kind: 'error', message: res.error })
    } else {
      let langCount = 0
      for (const [langKey, items] of Object.entries(res.byLang)) {
        if (items && items.length > 0) {
          upsertLinguaInbox(langKey as LanguageId, items, true)
          langCount += 1
        }
      }
      setFeedback({
        kind: 'ok',
        message:
          res.total > 0
            ? `已從 Lingua 同步 ${res.total} 個到期生詞（涵蓋 ${langCount} 個語系），可進入各語言練習或拆詞匯入。`
            : '目前 Lingua 沒有到期生詞。',
      })
    }
    setLinguaBusy(false)
  }

  const speechAvailable = isSpeechSupported()

  const handleExport = () => {
    const json = exportBackup()
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `typing-trainer-backup-${todayKey()}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setFeedback({ kind: 'ok', message: `已匯出備份檔 typing-trainer-backup-${todayKey()}.json` })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : ''
      if (!raw.trim()) {
        setFeedback({ kind: 'error', message: '所選檔案內容為空，請確認是否為有效的 JSON 備份檔。' })
        return
      }
      setFeedback(null)
      setPendingJson({ name: file.name, raw })
    }
    reader.onerror = () => {
      setFeedback({ kind: 'error', message: '讀取檔案失敗，請重試。' })
    }
    reader.readAsText(file, 'utf-8')
  }

  const applyImport = (mode: 'merge' | 'replace') => {
    if (!pendingJson) return
    const res = importBackup(pendingJson.raw, mode)
    if (res.ok) {
      setFeedback({
        kind: 'ok',
        message:
          mode === 'merge'
            ? `已合併匯入「${pendingJson.name}」的學習紀錄。`
            : `已以「${pendingJson.name}」完整覆蓋本地紀錄。`,
      })
      setPendingJson(null)
    } else {
      setFeedback({ kind: 'error', message: `匯入失敗：${res.error}` })
    }
  }

  const handleConfirmReset = (lang: LanguageId) => {
    resetLanguageProgress(lang)
    setConfirmResetLang(null)
    const meta = LANGUAGE_META.find((m) => m.id === lang)
    setFeedback({ kind: 'ok', message: `已重設「${meta?.name ?? lang}」的課程進度與複習紀錄。` })
  }

  const tabs: { id: SettingsTab; label: string; icon: typeof Palette }[] = [
    { id: 'display', label: '外觀與顯示', icon: Palette },
    { id: 'practice', label: '練習與音效', icon: SlidersHorizontal },
    { id: 'languages', label: '語言預設', icon: Globe },
    { id: 'backup', label: '備份與重設', icon: Database },
  ]

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setPendingJson(null)
          setConfirmResetLang(null)
        }
        onOpenChange(next)
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/45 backdrop-blur-[2px] animate-pop" />
        <Dialog.Content className="fixed left-1/2 top-[calc(var(--vv)/2)] z-50 flex max-h-[calc(var(--vv)-1.5rem)] w-[min(95vw,600px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-surface text-foreground shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 pb-4 pt-5">
            <div>
              <Dialog.Title className="font-display text-xl font-bold">設定與備份</Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-muted-foreground">
                個人化外觀、打字反饋、各語言輸入方案與本地資料備份。快捷鍵：
                <span className="font-mono font-semibold text-foreground">Ctrl / ⌘ + ,</span>
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="關閉設定視窗">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          {/* Section Tabs */}
          <div className="border-b border-border bg-surface-raised/40 px-6 py-2.5">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="tablist">
              {tabs.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(id)}
                    className={cn(
                      'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'bg-surface text-foreground shadow-xs border border-border'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="thin-scroll flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {feedback && (
              <div
                role="status"
                className={cn(
                  'flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
                  feedback.kind === 'ok'
                    ? 'border-teal/30 bg-teal-soft text-teal'
                    : 'border-danger/30 bg-danger-soft text-danger',
                )}
              >
                {feedback.kind === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span className="leading-relaxed">{feedback.message}</span>
              </div>
            )}

            {/* Tab 1: Appearance & Display */}
            {activeTab === 'display' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-muted-foreground">主題外觀（Alt+D）</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTheme('light')}
                      aria-pressed={preferences.theme === 'light'}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors cursor-pointer',
                        preferences.theme === 'light'
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-border bg-surface-raised/50 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Sun className="h-4 w-4" />
                      辭書暖紙（淺色）
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme('dark')}
                      aria-pressed={preferences.theme === 'dark'}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors cursor-pointer',
                        preferences.theme === 'dark'
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-border bg-surface-raised/50 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Moon className="h-4 w-4" />
                      暖炭墨（深色）
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/50 px-3.5 py-2.5">
                  <div>
                    <div className="text-sm font-medium">練習主詞頭字級</div>
                    <div className="text-xs text-muted-foreground">調整練習卡片中央目標字詞的顯示大小</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {HEADWORD_SCALES.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => updatePreferences({ headwordScale: s.value })}
                        className={cn(
                          'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                          preferences.headwordScale === s.value
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-surface text-muted-foreground hover:text-foreground border border-border',
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <ToggleRow
                    title="顯示例句"
                    description="在非緊湊模式下的練習卡片顯示詞條語境例句"
                    checked={preferences.showExamples}
                    onToggle={() => updatePreferences({ showExamples: !preferences.showExamples })}
                  />
                  <ToggleRow
                    title="顯示輔助讀音與級別"
                    description="例如粵語卡片的普通話對照拼音、中文 HSK 級別標記"
                    checked={preferences.showSecondaryPhonetics}
                    onToggle={() =>
                      updatePreferences({
                        showSecondaryPhonetics: !preferences.showSecondaryPhonetics,
                      })
                    }
                  />
                  <ToggleRow
                    title="預設展開語言學筆記"
                    description="自動展開日韓對比（koNote）、西文最小對立對等深度註釋"
                    checked={preferences.autoExpandNotes}
                    onToggle={() =>
                      updatePreferences({ autoExpandNotes: !preferences.autoExpandNotes })
                    }
                  />
                  <ToggleRow
                    title="簡化動態效果"
                    description="關閉答錯震動、卡片彈跳與翻轉動畫，適合高速專注訓練"
                    checked={preferences.reduceMotion}
                    onToggle={() => updatePreferences({ reduceMotion: !preferences.reduceMotion })}
                  />
                </div>
              </div>
            )}

            {/* Tab 2: Practice, Timing, Sound & Speech */}
            {activeTab === 'practice' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-muted-foreground">預設練習模式（Alt+M 循環切換）</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SCAFFOLD_MODES.map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setScaffoldMode(m.value)}
                        className={cn(
                          'rounded-xl border p-3 text-left transition-colors cursor-pointer',
                          preferences.scaffoldMode === m.value
                            ? 'border-brand bg-brand-soft'
                            : 'border-border bg-surface-raised/50 hover:bg-surface-raised',
                        )}
                      >
                        <div className="text-sm font-semibold text-foreground">{m.label}</div>
                        <div className="mt-0.5 text-xs leading-snug text-muted-foreground">
                          {m.desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/50 px-3.5 py-2.5">
                  <div>
                    <div className="text-sm font-medium">每日學習目標</div>
                    <div className="text-xs text-muted-foreground">顯示於首頁進度環</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DAILY_GOAL_OPTIONS.map((goal) => (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => setDailyGoal(goal)}
                        className={cn(
                          'rounded-lg px-2.5 py-1 font-mono text-xs font-medium transition-colors cursor-pointer',
                          preferences.dailyGoal === goal
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-surface text-muted-foreground hover:text-foreground border border-border',
                        )}
                      >
                        {goal} 詞
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/50 px-3.5 py-2.5">
                  <div>
                    <div className="text-sm font-medium">記憶排程演算法（SRS）</div>
                    <div className="text-xs text-muted-foreground">
                      FSRS-6 依個人遺忘曲線動態調整間隔；既有 SM-2 進度切換時自動平滑保留
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { value: 'fsrs' as const, label: 'FSRS-6（推薦）' },
                        { value: 'sm2' as const, label: 'SM-2（經典）' },
                      ]
                    ).map((opt) => {
                      const active = (preferences.srsAlgorithm ?? 'fsrs') === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updatePreferences({ srsAlgorithm: opt.value })}
                          className={cn(
                            'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                            active
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-surface text-muted-foreground hover:text-foreground border border-border',
                          )}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/50 px-3.5 py-2.5">
                  <div>
                    <div className="text-sm font-medium">答對自動跳題速度</div>
                    <div className="text-xs text-muted-foreground">控制輸入正確後停留綠光回饋的時間</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ADVANCE_DELAYS.map((d) => (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => updatePreferences({ autoAdvanceMs: d.value })}
                        className={cn(
                          'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                          preferences.autoAdvanceMs === d.value
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-surface text-muted-foreground hover:text-foreground border border-border',
                        )}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <ToggleRow
                  title="打字回饋音效"
                  description="答對、答錯與通關時播放輕量合成提示音（純本地 Web Audio）"
                  checked={preferences.soundEffects}
                  onToggle={() => {
                    const next = !preferences.soundEffects
                    updatePreferences({ soundEffects: next })
                    if (next) playCorrectSound()
                  }}
                />

                <div className="space-y-2.5 rounded-xl border border-border bg-surface-raised/50 p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium">語音朗讀（TTS · Alt+R）</div>
                      <p className="text-sm text-muted-foreground">
                        {speechAvailable
                          ? '切換新題目時自動朗讀目標詞條'
                          : '此瀏覽器不支援 Web Speech 語音合成'}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant={preferences.autoSpeak ? 'default' : 'outline'}
                      size="sm"
                      disabled={!speechAvailable}
                      onClick={() => setAutoSpeak(!preferences.autoSpeak)}
                      aria-pressed={preferences.autoSpeak}
                    >
                      {preferences.autoSpeak ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5" /> 自動：開
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-3.5 w-3.5" /> 自動：關
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
                    <span className="text-xs font-medium text-muted-foreground">朗讀語速</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SPEECH_RATES.map((r) => {
                        const active = Math.abs(preferences.speechRate - r.value) < 0.04
                        return (
                          <button
                            key={r.value}
                            type="button"
                            disabled={!speechAvailable}
                            onClick={() => setSpeechRate(r.value)}
                            className={cn(
                              'rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50',
                              active
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-surface text-muted-foreground hover:text-foreground border border-border',
                            )}
                          >
                            {r.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Per-Language Input Defaults */}
            {activeTab === 'languages' && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  在此統一調整各語言的預設輸入方案與判定規則，所有變更會即時同步至練習舞台與鍵盤檢視。
                </p>
                {LANGUAGE_DEFAULT_SPECS.map((spec) => {
                  const meta = LANGUAGE_META.find((m) => m.id === spec.lang)
                  const currentOpts = getLanguageOptions(spec.lang, {
                    [spec.optionId]: spec.defaultValue,
                  })
                  const currentVal = currentOpts[spec.optionId] ?? spec.defaultValue
                  return (
                    <div
                      key={`${spec.lang}-${spec.optionId}`}
                      className="rounded-xl border border-border bg-surface-raised/50 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        {meta && (
                          <span
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold text-white"
                            style={{ backgroundColor: meta.color }}
                          >
                            {meta.nativeEmblem}
                          </span>
                        )}
                        <span className="text-sm font-semibold">{meta?.name ?? spec.lang}</span>
                        <span className="text-xs text-muted-foreground">· {spec.label}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {spec.choices.map((c) => {
                          const active = currentVal === c.value
                          return (
                            <button
                              key={c.value}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setLanguageOption(spec.lang, spec.optionId, c.value)}
                              className={cn(
                                'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                                active
                                  ? 'border-brand bg-brand text-white'
                                  : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {c.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Tab 4: Backup & Reset */}
            {activeTab === 'backup' && (
              <div className="space-y-5">
                <section className="space-y-3 rounded-xl border border-border bg-surface-raised/50 p-4">
                  <div>
                    <h3 className="text-sm font-semibold">Lingua 學習飛輪雙向同步</h3>
                    <p className="text-sm text-muted-foreground">
                      填入 Lingua 伺服器網址與 Sync Token（僅存於本機瀏覽器，匯出 JSON 時會自動剝離），即可直接拉取到期生詞並將打字／拆詞 SRS 評級寫回 Lingua。
                    </p>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-foreground">Lingua 伺服器網址</span>
                      <input
                        type="url"
                        value={linguaCfg.baseUrl}
                        onChange={(e) => updateLinguaSync({ baseUrl: e.target.value })}
                        placeholder={DEFAULT_LINGUA_URL}
                        className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-foreground"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-medium text-foreground">Sync Token（Bearer）</span>
                      <input
                        type="password"
                        value={linguaCfg.token}
                        onChange={(e) => updateLinguaSync({ token: e.target.value })}
                        placeholder="留空則僅使用 URL 單向匯入"
                        className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-foreground"
                      />
                    </label>
                  </div>
                  <ToggleRow
                    title="自動雙向回寫 Lingua SM-2"
                    description="完成來自 Lingua 的生詞評級時，自動更新 Lingua 伺服器的下次複習時間。"
                    checked={linguaCfg.autoWriteBack}
                    onToggle={() => updateLinguaSync({ autoWriteBack: !linguaCfg.autoWriteBack })}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={linguaBusy}
                      onClick={() => void handleTestLingua()}
                    >
                      測試連線
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={linguaBusy || !linguaCfg.token.trim()}
                      onClick={() => void handlePullLingua()}
                    >
                      拉取 Lingua 到期生詞
                    </Button>
                  </div>
                </section>

                <section className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold">資料備份與還原（JSON）</h3>
                    <p className="text-sm text-muted-foreground">
                      匯出所有語言的進度、間隔重複（SRS）紀錄、收藏與偏好設定，跨裝置或重裝瀏覽器皆可還原。
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={handleExport}>
                      <Download className="h-3.5 w-3.5" />
                      匯出 JSON 備份
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      匯入 JSON 備份
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </div>

                  {pendingJson && (
                    <div className="rounded-xl border border-brand/30 bg-brand-soft p-3.5 space-y-2.5">
                      <div className="text-xs font-medium text-foreground">
                        已載入備份檔：<span className="font-mono">{pendingJson.name}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        「合併」保留雙方已完成課程與最新複習紀錄；「覆蓋」將以備份檔完全取代現有資料。
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={() => applyImport('merge')}>
                          合併匯入（推薦）
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => applyImport('replace')}
                        >
                          完整覆蓋
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setPendingJson(null)}
                        >
                          取消
                        </Button>
                      </div>
                    </div>
                  )}
                </section>

                <section className="space-y-2 border-t border-border pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">恢復預設偏好設定</h3>
                      <p className="text-sm text-muted-foreground">
                        僅重設外觀、音效、語速與各語言輸入選項，保留所有學習進度。
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        resetPreferences()
                        setFeedback({ kind: 'ok', message: '已將全部偏好設定恢復為預設值。' })
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      恢復預設
                    </Button>
                  </div>
                </section>

                <section className="space-y-3 border-t border-border pt-4">
                  <div>
                    <h3 className="text-sm font-semibold">重設單一語言進度</h3>
                    <p className="text-sm text-muted-foreground">
                      僅清除該語言的課程完成紀錄、收藏、錯詞與間隔重複排程，不影響其他語言。
                    </p>
                  </div>

                  <div className="space-y-2">
                    {LANGUAGE_META.map((meta) => {
                      const prog = getProgress(meta.id)
                      const hasData =
                        prog.completedLevels.length > 0 ||
                        prog.totalAnswered > 0 ||
                        prog.favorites.length > 0 ||
                        Object.keys(prog.srs).length > 0
                      const confirming = confirmResetLang === meta.id

                      return (
                        <div
                          key={meta.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-raised/60 px-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                              style={{ backgroundColor: meta.color }}
                            >
                              {meta.nativeEmblem}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-medium">{meta.name}</div>
                              <div className="text-xs text-muted-foreground font-mono">
                                已完成 {prog.completedLevels.length} 課 · 累計 {prog.totalAnswered} 詞
                              </div>
                            </div>
                          </div>

                          {confirming ? (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => handleConfirmReset(meta.id)}
                              >
                                確認清除
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmResetLang(null)}
                              >
                                取消
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={!hasData}
                              onClick={() => setConfirmResetLang(meta.id)}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              重設
                            </Button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
