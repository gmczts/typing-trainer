import * as Dialog from '@radix-ui/react-dialog'
import { Keyboard, X } from 'lucide-react'
import { Button } from './ui/button'

export interface ShortcutsModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface ShortcutRow {
  keys: string[]
  desc: string
}

interface ShortcutGroup {
  title: string
  subtitle?: string
  items: ShortcutRow[]
}

const GROUPS: ShortcutGroup[] = [
  {
    title: '全域導覽',
    items: [
      { keys: ['?'], desc: '開啟／關閉快捷鍵總覽（或 Ctrl / ⌘ + /）' },
      { keys: ['Ctrl / ⌘', ','], desc: '開啟／關閉設定與備份視窗' },
      { keys: ['Alt', 'D'], desc: '切換淺色（辭書暖紙）／深色（暖炭墨）主題' },
      { keys: ['Alt', 'H'], desc: '快速返回首頁' },
      { keys: ['1', '–', '9', '/', '0'], desc: '在首頁快速進入對應語言／文法模組（前 10 項）' },
      { keys: ['1', '–', '5'], desc: '在語言工作區切換分頁（課程 / 拆詞 / 複習 / 辭典 / 鍵盤）' },
      { keys: ['/'], desc: '在辭典分頁快速聚焦搜尋框' },
    ],
  },
  {
    title: '練習舞台（打字時雙手不離鍵盤）',
    subtitle: '輸入框聚焦時亦可使用 Alt 組合鍵、Tab 與 Esc',
    items: [
      { keys: ['Tab'], desc: '漸進提示（首鍵提示 → 揭曉完整答案）' },
      { keys: ['Alt', 'R'], desc: '朗讀當前詞條（TTS）' },
      { keys: ['Alt', 'E'], desc: '直接揭曉完整答案' },
      { keys: ['Alt', '→'], desc: '略過當前詞條（標記為需複習並跳至下一題）' },
      { keys: ['Alt', 'K'], desc: '展開／收起互動鍵盤（或開啟鍵位原圖）' },
      { keys: ['Alt', 'N'], desc: '展開／收起語言學筆記（日韓對比／最小對立對）' },
      { keys: ['Alt', 'M'], desc: '循環切換練習模式（學習 → 記憶 → 默寫 → 聽寫）' },
      { keys: ['Alt', 'S'], desc: '收藏／取消收藏當前詞條' },
      { keys: ['Alt', 'Shift', 'R'], desc: '重新開始本課' },
      { keys: ['Esc'], desc: '先清空輸入框；輸入框已空時返回語言主頁' },
    ],
  },
  {
    title: '練習總結、閃卡、測驗與配對',
    items: [
      { keys: ['Enter'], desc: '總結畫面進入下一課；測驗與填空答題後前往下一題' },
      { keys: ['R'], desc: '總結畫面再練一次；閃卡與聽音測驗重播發音' },
      { keys: ['W'], desc: '總結畫面立即重練本課錯詞' },
      { keys: ['Space'], desc: '閃卡翻面；拆詞工坊播放發音' },
      { keys: ['←', '→'], desc: '閃卡與拆詞工坊切換上一張／下一張' },
      { keys: ['1', '–', '4'], desc: '多向測驗快速作答；閃卡評分（重來／困難／記得／簡單）' },
      { keys: ['1', '–', '6'], desc: '雙語配對選取左側目標詞（搭配 A–F 選取右側釋義）' },
    ],
  },
]

function KeyCap({ label }: { label: string }) {
  if (label === '–') {
    return <span className="px-0.5 text-xs text-muted-foreground">–</span>
  }
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-border-strong bg-surface-raised px-1.5 font-mono text-xs font-semibold text-foreground shadow-[0_1px_0_var(--border)]">
      {label}
    </kbd>
  )
}

export function ShortcutsModal({ open, onOpenChange }: ShortcutsModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-scrim/45 backdrop-blur-[2px] animate-pop" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[86vh] w-[min(94vw,600px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto thin-scroll rounded-2xl border border-border bg-surface p-6 text-foreground shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="flex items-center gap-2 font-display text-xl font-bold">
                <Keyboard className="h-5 w-5 text-brand" />
                鍵盤快捷鍵總覽
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-muted-foreground">
                在任何頁面按 <span className="font-mono font-semibold text-foreground">?</span> 或{' '}
                <span className="font-mono font-semibold text-foreground">Ctrl / ⌘ + /</span> 即可隨時開啟此視窗。
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="關閉快捷鍵總覽">
                <X className="h-4 w-4" />
              </Button>
            </Dialog.Close>
          </div>

          <div className="mt-5 space-y-5">
            {GROUPS.map((group) => (
              <section key={group.title} className="space-y-2 border-t border-border pt-4 first:border-t-0 first:pt-0">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">{group.title}</h3>
                  {group.subtitle && (
                    <p className="text-sm text-muted-foreground">{group.subtitle}</p>
                  )}
                </div>
                <ul className="divide-y divide-border/60 rounded-xl border border-border bg-surface-raised/40">
                  {group.items.map((item) => (
                    <li
                      key={`${group.title}-${item.desc}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                    >
                      <span className="text-foreground/90">{item.desc}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        {item.keys.map((k, idx) => (
                          <KeyCap key={`${k}-${idx}`} label={k} />
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
