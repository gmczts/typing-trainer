import { useMemo, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import {
  buildDeconstructionPrompt,
  validateAndParseDeconstructions,
} from '../core/deconstruction'
import type { LanguagePlugin, Lexeme, WordDeconstruction } from '../core/types'
import { renderDiagramPreset } from '../data/deconstructions/svgPresets'
import { useAppStore } from '../state/appStore'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { cn } from '../lib/utils'

type ImportTab = 'prompt' | 'import'

export interface DeconstructionImportModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  plugin: LanguagePlugin
  focusLexeme?: Lexeme
  onImportCards: (cards: WordDeconstruction[]) => void
}

export function DeconstructionImportModal({
  open,
  onOpenChange,
  plugin,
  focusLexeme,
  onImportCards,
}: DeconstructionImportModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {open && (
        <DeconstructionImportModalBody
          key={focusLexeme?.id ?? plugin.id}
          onOpenChange={onOpenChange}
          plugin={plugin}
          focusLexeme={focusLexeme}
          onImportCards={onImportCards}
        />
      )}
    </Dialog.Root>
  )
}

function DeconstructionImportModalBody({
  onOpenChange,
  plugin,
  focusLexeme,
  onImportCards,
}: Omit<DeconstructionImportModalProps, 'open'>) {
  const { getLinguaInbox } = useAppStore()
  const linguaInbox = getLinguaInbox(plugin.id)
  const [tab, setTab] = useState<ImportTab>('prompt')
  const [wordInput, setWordInput] = useState(() => focusLexeme?.script.text ?? '')
  const [copied, setCopied] = useState(false)
  const [rawJson, setRawJson] = useState('')
  const [importedCount, setImportedCount] = useState<number | null>(null)

  const parsedWords = useMemo(
    () =>
      wordInput
        .split(/[,，、\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [wordInput],
  )

  const promptText = useMemo(
    () =>
      buildDeconstructionPrompt({
        plugin,
        words: parsedWords,
        focusLexeme: parsedWords.length === 0 ? focusLexeme : undefined,
      }),
    [plugin, parsedWords, focusLexeme],
  )

  const previewParse = useMemo(() => {
    if (!rawJson.trim()) return null
    return validateAndParseDeconstructions(rawJson, plugin)
  }, [rawJson, plugin])

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Fallback for non-secure contexts
      const ta = document.createElement('textarea')
      ta.value = promptText
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  const handleConfirmImport = () => {
    if (!previewParse || !previewParse.ok) return
    onImportCards(previewParse.cards)
    setImportedCount(previewParse.cards.length)
    setRawJson('')
    setTimeout(() => {
      onOpenChange(false)
    }, 650)
  }

  return (
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/45 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[88dvh] w-[calc(100vw-24px)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <Dialog.Title className="font-display text-lg font-bold text-foreground">
                擴充拆詞記憶卡（{plugin.name}）
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-muted-foreground">
                複製專屬繁中拆詞 Prompt 給任意 AI 生成，再將 JSON 貼回匯入（自動淨化 SVG 並存於本機）。
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="outline" size="icon" aria-label="關閉視窗">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1 border-b border-border bg-surface-raised/60 p-1.5">
            <button
              type="button"
              onClick={() => setTab('prompt')}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                tab === 'prompt'
                  ? 'bg-surface text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              1. 取得 AI Prompt
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer',
                tab === 'import'
                  ? 'bg-surface text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <FileJson className="h-3.5 w-3.5" />
              2. 貼上 JSON 匯入
            </button>
          </div>

          {/* Body */}
          <div className="thin-scroll flex-1 overflow-y-auto p-5">
            {tab === 'prompt' ? (
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="decon-prompt-words"
                      className="block text-xs font-semibold text-foreground"
                    >
                      想拆解的單字（可用逗號或換行分隔）
                    </label>
                    {linguaInbox.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() =>
                          setWordInput(
                            linguaInbox
                              .slice(0, 12)
                              .map((it) => it.word)
                              .join(', '),
                          )
                        }
                      >
                        帶入 Lingua 生詞（{linguaInbox.length}）
                      </Button>
                    )}
                  </div>
                  <Input
                    id="decon-prompt-words"
                    value={wordInput}
                    onChange={(e) => setWordInput(e.target.value)}
                    placeholder={`輸入 ${plugin.name} 詞彙，例如：${focusLexeme?.script.text ?? 'make, know, take'}`}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      專屬繁中拆詞 ＋ 極簡 SVG Prompt
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCopyPrompt}
                      className="lichen-solid-cta h-8 border-0 px-3 text-xs"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          已複製
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          一鍵複製 Prompt
                        </>
                      )}
                    </Button>
                  </div>
                  <pre className="thin-scroll max-h-[300px] overflow-auto rounded-xl border border-border bg-surface-raised/70 p-3.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                    {promptText}
                  </pre>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-surface-raised/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <span>拿到 AI 產出的 JSON 後，切換至右頁籤貼上即可自動預覽與匯入。</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTab('import')}
                  >
                    前往匯入
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="decon-json-input"
                    className="mb-1.5 block text-xs font-semibold text-foreground"
                  >
                    貼上單張或陣列 JSON（支援自動去除 Markdown 程式碼區塊標記）
                  </label>
                  <textarea
                    id="decon-json-input"
                    rows={8}
                    value={rawJson}
                    onChange={(e) => setRawJson(e.target.value)}
                    placeholder='[{"word": "make", "tagline": "make = 無中生有，造出來", ...}]'
                    className="thin-scroll w-full rounded-xl border border-input bg-surface-raised/50 p-3 font-mono text-xs leading-relaxed text-foreground outline-none transition-colors focus:border-brand focus:bg-surface"
                  />
                </div>

                {importedCount !== null && (
                  <div className="flex items-center gap-2 rounded-xl border border-success/35 bg-success-soft px-3.5 py-2.5 text-xs font-medium text-success">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    已成功匯入 {importedCount} 張拆詞記憶卡並存入本機！
                  </div>
                )}

                {previewParse && !previewParse.ok && (
                  <div className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{previewParse.error}</span>
                  </div>
                )}

                {previewParse && previewParse.ok && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal/35 bg-teal-soft px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-teal">
                        通過驗證：{previewParse.cards.length} 張卡片已就緒（SVG 已完成安全白名單淨化）
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleConfirmImport}
                        className="lichen-solid-cta h-8 border-0 px-3 text-xs"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        確認匯入（{previewParse.cards.length} 張）
                      </Button>
                    </div>

                    {previewParse.warnings.length > 0 && (
                      <ul className="space-y-1 rounded-xl border border-amber/35 bg-amber-soft px-3.5 py-2 text-xs text-amber">
                        {previewParse.warnings.map((w, i) => (
                          <li key={i}>• {w}</li>
                        ))}
                      </ul>
                    )}

                    {/* Instant Card + Sanitized SVG Previews */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {previewParse.cards.slice(0, 6).map((c) => {
                        const svg =
                          c.diagram.svg ??
                          renderDiagramPreset(c.diagram.presetId ?? 'generic-focus', {
                            label: c.word ?? c.wordId,
                          })
                        return (
                          <div
                            key={c.wordId}
                            className="lichen-paper-card rounded-xl p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-sm font-bold text-foreground">
                                {c.word ?? c.wordId}
                              </span>
                              <Badge variant="outline" className="font-mono text-xs">
                                {c.clozeItems.length} 題填空
                              </Badge>
                            </div>
                            <div className="mt-1 truncate text-xs text-muted-foreground">
                              {c.tagline}
                            </div>
                            <div
                              className="decon-svg-frame mt-2 text-foreground"
                              dangerouslySetInnerHTML={{ __html: svg }}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
  )
}
