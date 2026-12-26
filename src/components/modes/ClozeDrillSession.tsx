import { useCallback, useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronRight,
  Eye,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react'
import { playCompleteSound, playCorrectSound, playErrorSound } from '../../core/sound'
import { speakText } from '../../core/speech'
import { pickClozeDeck, type MaskedCloze } from '../../core/studyModes'
import type { LanguagePlugin, Lexeme, SrsQuality } from '../../core/types'
import { shuffle } from '../../core/utils'
import { cn } from '../../lib/utils'
import { scriptFontClass } from '../../lib/scriptFont'
import { useAppStore } from '../../state/appStore'
import { InteractiveKeyboard } from '../InteractiveKeyboard'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button'
import { Card } from '../ui/card'
import { Input } from '../ui/input'
import { Progress } from '../ui/progress'

export interface ClozeDrillSessionProps {
  plugin: LanguagePlugin
  initialWords: Lexeme[]
  speechAvailable: boolean
  speechRate: number
  onRate: (wordId: string, quality: SrsQuality) => void
}

interface ClozeEntry {
  word: Lexeme
  cloze: MaskedCloze
}

export function ClozeDrillSession({
  plugin,
  initialWords,
  speechAvailable,
  speechRate,
  onRate,
}: ClozeDrillSessionProps) {
  const { preferences, getLanguageOptions } = useAppStore()
  const typingOptions = useMemo(
    () => getLanguageOptions(plugin.id, plugin.defaultOptions),
    [getLanguageOptions, plugin.id, plugin.defaultOptions],
  )

  const [sessionKey, setSessionKey] = useState(0)
  const [deck, setDeck] = useState<ClozeEntry[]>(() =>
    shuffle(pickClozeDeck(initialWords, plugin.words, 15)),
  )
  const [index, setIndex] = useState(0)
  const [value, setValue] = useState('')
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0)
  const [solved, setSolved] = useState(false)
  const [hadMistake, setHadMistake] = useState(false)
  const [softNotice, setSoftNotice] = useState<string | null>(null)
  const [shakeKey, setShakeKey] = useState(0)
  const [correctFirstTry, setCorrectFirstTry] = useState(0)
  const [done, setDone] = useState(false)
  const [composing, setComposing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const current = deck[index] ?? null
  const activeTyping = useMemo(
    () => (current ? (plugin.resolveTyping?.(current.word, typingOptions) ?? current.word.typing) : null),
    [plugin, current, typingOptions],
  )
  const activeKeyboardProfile = useMemo(
    () => plugin.resolveKeyboardProfile?.(typingOptions) ?? plugin.keyboardProfile,
    [plugin, typingOptions],
  )

  const evaluation = useMemo(() => {
    if (!current) return null
    return plugin.evaluate(value, current.word, typingOptions)
  }, [plugin, current, value, typingOptions])

  const advanceNext = useCallback(() => {
    if (index + 1 >= deck.length) {
      setDone(true)
      if (preferences.soundEffects) playCompleteSound()
    } else {
      setIndex((i) => i + 1)
      setValue('')
      setHintLevel(0)
      setSolved(false)
      setHadMistake(false)
      setSoftNotice(null)
    }
  }, [index, deck.length, preferences.soundEffects])

  const handleSolve = useCallback(
    (notice?: string) => {
      if (!current || solved) return
      setSolved(true)
      setSoftNotice(notice ?? null)
      const cleanFirst = !hadMistake && hintLevel < 2
      if (cleanFirst) {
        setCorrectFirstTry((c) => c + 1)
        onRate(current.word.id, 'good')
      } else {
        onRate(current.word.id, 'again')
      }
      if (preferences.soundEffects) playCorrectSound()
    },
    [current, solved, hadMistake, hintLevel, onRate, preferences.soundEffects],
  )

  const handleInputChange = (nextVal: string) => {
    if (!current || solved) return
    setValue(nextVal)
    if (composing) return

    const res = plugin.evaluate(nextVal, current.word, typingOptions)
    if (res.status === 'match') {
      handleSolve(res.softNotice)
    } else if (
      nextVal.trim().toLowerCase() === current.cloze.blank.trim().toLowerCase() &&
      current.cloze.blank.trim().length > 0
    ) {
      // Also accept the exact inflected surface form appearing inside the sentence
      handleSolve()
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!current) return
    if (e.key === 'Tab') {
      e.preventDefault()
      setHintLevel((h) => (h === 0 ? 1 : 2))
      return
    }
    if (e.altKey && e.code === 'KeyR' && speechAvailable) {
      e.preventDefault()
      speakText(current.word.example?.text ?? current.word.script.text, plugin.speechLang, speechRate)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (solved) {
        advanceNext()
        return
      }
      if (value.trim().length > 0) {
        const res = plugin.evaluate(value, current.word, typingOptions)
        if (res.status === 'match') {
          handleSolve(res.softNotice)
        } else {
          setHadMistake(true)
          setShakeKey((k) => k + 1)
          if (preferences.soundEffects) playErrorSound()
        }
      }
    }
  }

  const handleAccentClick = (ch: string) => {
    if (solved) return
    const next = value + ch
    handleInputChange(next)
    inputRef.current?.focus()
  }

  const restart = () => {
    setSessionKey((k) => k + 1)
    setDeck(shuffle(pickClozeDeck(initialWords, plugin.words, 15)))
    setIndex(0)
    setValue('')
    setHintLevel(0)
    setSolved(false)
    setHadMistake(false)
    setSoftNotice(null)
    setCorrectFirstTry(0)
    setDone(false)
  }

  if (deck.length === 0) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-sm font-medium text-foreground">此詞庫目前尚無可挖空的例句</p>
        <p className="text-xs text-muted-foreground">
          建議切換為「雙語配對」或「三向測驗」模式進行複習。
        </p>
      </Card>
    )
  }

  if (done) {
    const pct = Math.round((correctFirstTry / deck.length) * 100)
    return (
      <Card className="mx-auto max-w-lg p-6 text-center space-y-5">
        <div className="space-y-1">
          <Badge variant="brand">語境完形填空完成</Badge>
          <h3 className="font-display text-2xl font-bold">
            首次答對 {correctFirstTry} / {deck.length}（{pct}%）
          </h3>
          <p className="text-xs text-muted-foreground">
            所有作答紀錄已自動同步至 FSRS 間隔重複排程。
          </p>
        </div>
        <Button type="button" onClick={restart}>
          <RotateCcw className="h-4 w-4" />
          再來一輪語境填空
        </Button>
      </Card>
    )
  }

  if (!current) return null
  const { word, cloze } = current
  const headwordFont = scriptFontClass(word.script.lang)
  const pct = ((index + (solved ? 1 : 0)) / deck.length) * 100
  const answerHint = activeTyping?.displayAnswer ?? word.typing.displayAnswer

  return (
    <Card className="p-5 sm:p-6 space-y-5">
      {/* Header Progress */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-mono font-medium">
            語境填空 · 第 {index + 1} / {deck.length} 題 · 首次答對 {correctFirstTry}
          </span>
          <div className="flex items-center gap-2">
            {word.glosses.pos && <Badge variant="indigo">{word.glosses.pos.label}</Badge>}
            <span>按 Tab 提示 · Enter 下一題</span>
          </div>
        </div>
        <Progress value={pct} className="h-1.5" />
      </div>

      {/* Masked Context Sentence */}
      <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface-raised/55 p-5 sm:p-6 text-center space-y-3">
        <div
          lang={word.script.lang}
          className={cn(headwordFont, 'text-xl sm:text-2xl font-semibold leading-relaxed text-foreground')}
        >
          <span>{cloze.before}</span>
          <span
            className={cn(
              'mx-1.5 inline-flex min-w-[4.5rem] items-center justify-center rounded-lg border-b-2 px-2.5 py-0.5 font-mono text-base sm:text-lg font-bold transition-colors',
              solved
                ? 'border-success bg-success-soft text-success'
                : 'border-brand bg-brand-soft/80 text-brand',
            )}
          >
            {solved ? cloze.blank : hintLevel >= 2 ? word.script.text : '______'}
          </span>
          <span>{cloze.after}</span>
        </div>

        {/* Translation & Core Meaning Cue */}
        <div className="space-y-1 text-sm">
          {word.example?.translation && (
            <p className="text-muted-foreground">{word.example.translation}</p>
          )}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-lg bg-surface px-3 py-1 text-xs font-medium text-foreground border border-border">
            <span className="text-muted-foreground">目標釋義：</span>
            <span>{word.glosses.primary}</span>
            {word.glosses.secondary && (
              <span className="text-muted-foreground">· {word.glosses.secondary}</span>
            )}
          </div>
        </div>

        {/* Progressive Hint Strip */}
        {(hintLevel >= 1 || solved) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
            {hintLevel === 1 && !solved && (
              <Badge variant="amber">
                首鍵提示：{answerHint.slice(0, Math.min(2, answerHint.length))}…
                {word.phonetics.primary ? `（${word.phonetics.primary.slice(0, 3)}…）` : ''}
              </Badge>
            )}
            {(hintLevel >= 2 || solved) && (
              <Badge variant={solved ? 'teal' : 'brand'}>
                {word.script.text}
                {word.phonetics.primary ? ` · ${word.phonetics.primary}` : ''}
                {answerHint !== word.script.text ? ` · 輸入：${answerHint}` : ''}
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Accent Bar for German / Spanish */}
      {activeKeyboardProfile.kind === 'accent-bar' && !solved && (
        <InteractiveKeyboard
          profile={activeKeyboardProfile}
          expectedKeys={evaluation?.expectedKeys}
          onKeyClick={handleAccentClick}
          compact
        />
      )}

      {/* Input & Action Row */}
      <div className="mx-auto max-w-xl space-y-2.5">
        {softNotice && (
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-amber/30 bg-amber-soft px-3 py-1 text-xs font-semibold text-amber">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{softNotice}</span>
          </div>
        )}

        <div key={shakeKey} className={cn(shakeKey > 0 && !solved && 'animate-shake')}>
          <Input
            key={`${word.id}:${index}:${sessionKey}`}
            ref={inputRef}
            type="text"
            autoComplete="off"
            autoCapitalize={plugin.inputProps.autoCapitalize}
            autoCorrect="off"
            spellCheck={false}
            disabled={solved}
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(e) => {
              setComposing(false)
              handleInputChange(e.currentTarget.value)
            }}
            placeholder={
              solved
                ? '已答對，按 Enter 進入下一題'
                : '輸入目標詞彙或拼音（支援當前輸入方案）…'
            }
            className={cn(
              'h-12 text-center font-mono text-base',
              solved && 'border-success bg-success-soft/40 text-success font-bold',
            )}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {speechAvailable && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  speakText(word.example?.text ?? word.script.text, plugin.speechLang, speechRate)
                }
              >
                <Volume2 className="h-3.5 w-3.5" />
                朗讀例句
              </Button>
            )}
            {!solved && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setHintLevel((h) => (h === 0 ? 1 : 2))}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  {hintLevel === 0 ? '提示' : '顯示答案'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setHintLevel(2)
                    setHadMistake(true)
                    onRate(word.id, 'again')
                    setSolved(true)
                  }}
                >
                  <Eye className="h-3.5 w-3.5" />
                  揭曉並略過
                </Button>
              </>
            )}
          </div>

          {solved && (
            <Button type="button" size="sm" onClick={advanceNext}>
              <Check className="h-3.5 w-3.5" />
              {index + 1 >= deck.length ? '查看結算' : '下一題'}
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
