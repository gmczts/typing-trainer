/**
 * Pure domain helpers for expanded learning modes:
 * - Context Cloze masking (works across Latin, CJK, Kana, Hangul, and Grammar patterns)
 * - Smart Mixed Daily Deck builder (due + wrong + frontier new words)
 * - Memory Pair Match round generator (unique gloss deduplication)
 */

import type { LanguagePlugin, LanguageProgress, Lexeme } from './types'
import { nextUnfinishedLevel, shuffle } from './utils'

export interface MaskedCloze {
  before: string
  blank: string
  after: string
  /** True if the literal headword/target was directly matched inside the example sentence. */
  matchedExact: boolean
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Derive candidate substrings from a Lexeme to mask inside `word.example.text`.
 * Ordered from most specific (exact headword/target) to stem fallback.
 */
function clozeCandidatesFor(word: Lexeme): string[] {
  const raw = [
    word.script.text,
    word.typing.canonical,
    word.typing.displayAnswer.split(/[（(]/)[0]?.trim() ?? '',
  ]
  const out: string[] = []
  const seen = new Set<string>()

  const push = (s: string) => {
    const clean = s.trim()
    if (!clean || clean.length < 1) return
    const key = clean.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(clean)
    }
  }

  for (const r of raw) {
    if (!r) continue
    // Strip grammar formula annotations like `weil + ... + Verb（句尾）`
    const stripped = r
      .replace(/[（(][^）)]*[）)]/g, '')
      .replace(/\s*\+.*$/, '')
      .replace(/\.\.\./g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    push(r)
    if (stripped && stripped !== r) push(stripped)
  }

  // Stem fallback for Korean verbs/adjectives (`하다` -> `하`, `먹다` -> `먹`) and German/Spanish infinitives
  const head = word.script.text.trim()
  if (/^[\uac00-\ud7a3]{1,}다$/.test(head)) {
    push(head.slice(0, -1))
  } else if (/^[A-Za-zÄÖÜäöüß]{5,}(?:en|ern|eln)$/.test(head)) {
    push(head.slice(0, -2))
  } else if (/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{5,}(?:ar|er|ir)$/.test(head)) {
    push(head.slice(0, -2))
  } else if (head.length >= 2 && /[ぁ-んァ-ン一-龯]/.test(head)) {
    // Japanese verb stem fallback (drop last okurigana kana if >= 2 chars)
    const last = head[head.length - 1] ?? ''
    if (last >= '\u3040' && last <= '\u309f' && head.length >= 2) {
      push(head.slice(0, -1))
    }
  }

  return out
}

const LATIN_WORD_RE = /^[A-Za-zÄÖÜäöüßÁÉÍÓÚÜÑáéíóúüñ'-]+$/

/**
 * Mask the target word/pattern inside `word.example.text` for Context Cloze & Meaning Recall.
 * Returns null if the word has no example sentence.
 */
export function maskExampleCloze(word: Lexeme): MaskedCloze | null {
  const ex = word.example?.text?.trim()
  if (!ex) return null

  const cands = clozeCandidatesFor(word)
  for (let i = 0; i < cands.length; i++) {
    const cand = cands[i]!
    if (!cand) continue
    const isLatin = LATIN_WORD_RE.test(cand)
    // For short Latin tokens (<= 2 chars), require word boundaries to avoid masking inside unrelated words
    const pattern =
      isLatin && cand.length <= 3
        ? new RegExp(`(?<![A-Za-zÄÖÜäöüßÁÉÍÓÚÜÑáéíóúüñ])(${escapeRegExp(cand)})(?![A-Za-zÄÖÜäöüßÁÉÍÓÚÜÑáéíóúüñ])`, 'i')
        : isLatin
          ? new RegExp(`(?<![A-Za-zÄÖÜäöüßÁÉÍÓÚÜÑáéíóúüñ])(${escapeRegExp(cand)}[A-Za-zÄÖÜäöüßÁÉÍÓÚÜÑáéíóúüñ]{0,4})`, 'i')
          : new RegExp(`(${escapeRegExp(cand)})`)

    const match = pattern.exec(ex)
    if (match && typeof match.index === 'number') {
      const matchedText = match[1] ?? match[0]
      return {
        before: ex.slice(0, match.index),
        blank: matchedText,
        after: ex.slice(match.index + matchedText.length),
        matchedExact: i <= 1,
      }
    }
  }

  return null
}

/**
 * Build a balanced 15-word "Smart Mixed" daily workout deck:
 * - Up to 6 due SRS words (review retention)
 * - Up to 4 high-error wrong words (weak-spot reinforcement)
 * - Remaining slots filled with upcoming frontier words from nextUnfinishedLevel
 */
export function buildSmartMixedDeck(
  plugin: LanguagePlugin,
  dueIds: readonly string[],
  progress: LanguageProgress,
  targetSize = 15,
): Lexeme[] {
  const byId = new Map<string, Lexeme>()
  for (const w of plugin.words) byId.set(w.id, w)

  const picked: Lexeme[] = []
  const seen = new Set<string>()
  const add = (w: Lexeme | undefined): boolean => {
    if (!w || seen.has(w.id) || picked.length >= targetSize) return false
    seen.add(w.id)
    picked.push(w)
    return true
  }

  // 1. Due SRS words (up to 6)
  const dueQuota = Math.min(6, Math.ceil(targetSize * 0.4))
  let dueAdded = 0
  for (const id of dueIds) {
    if (dueAdded >= dueQuota) break
    if (add(byId.get(id))) dueAdded++
  }

  // 2. Weakest wrong words (up to 4)
  const wrongQuota = Math.min(4, Math.ceil(targetSize * 0.27))
  let wrongAdded = 0
  const sortedWrong = Object.entries(progress.wrongWords)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
  for (const [id] of sortedWrong) {
    if (wrongAdded >= wrongQuota) break
    if (add(byId.get(id))) wrongAdded++
  }

  // 3. Frontier new words starting from nextUnfinishedLevel
  const totalLevels = Math.max(1, Math.ceil(plugin.words.length / 10))
  const frontierLevel = nextUnfinishedLevel(progress.completedLevels, totalLevels)
  const startIdx = Math.max(0, (frontierLevel - 1) * 10)
  for (let i = startIdx; i < plugin.words.length && picked.length < targetSize; i++) {
    add(plugin.words[i])
  }

  // 4. Wrap-around fallback if user is near the end of the corpus
  for (let i = 0; i < startIdx && picked.length < targetSize; i++) {
    add(plugin.words[i])
  }

  return shuffle(picked)
}

/**
 * Filter words that have maskable context-cloze examples; if fewer than `minNeeded`,
 * top up from `fallbackPool` so Cloze Drill is always immediately playable.
 */
export function pickClozeDeck(
  primaryWords: readonly Lexeme[],
  fallbackPool: readonly Lexeme[],
  limit = 15,
): { word: Lexeme; cloze: MaskedCloze }[] {
  const out: { word: Lexeme; cloze: MaskedCloze }[] = []
  const seen = new Set<string>()

  const collect = (list: readonly Lexeme[]) => {
    for (const w of list) {
      if (out.length >= limit) break
      if (seen.has(w.id)) continue
      const cloze = maskExampleCloze(w)
      if (!cloze) continue
      seen.add(w.id)
      out.push({ word: w, cloze })
    }
  }

  collect(primaryWords)
  if (out.length < limit) {
    collect(fallbackPool)
  }

  return out
}

export interface MatchPairItem {
  word: Lexeme
  gloss: string
}

/**
 * Build a clean round of `pairCount` (default 6) pairs with guaranteed distinct
 * headwords AND distinct glosses so no ambiguous pairs appear on the match board.
 */
export function buildMatchRound(
  primaryWords: readonly Lexeme[],
  fallbackPool: readonly Lexeme[],
  pairCount = 6,
): MatchPairItem[] {
  const picked: MatchPairItem[] = []
  const seenIds = new Set<string>()
  const seenHead = new Set<string>()
  const seenGloss = new Set<string>()

  const collect = (list: readonly Lexeme[]) => {
    for (const w of list) {
      if (picked.length >= pairCount) break
      if (seenIds.has(w.id)) continue
      const headKey = w.script.text.trim().toLowerCase()
      const gloss = (w.glosses.primary || w.phonetics.primary || '').trim()
      if (!gloss) continue
      const glossKey = gloss.toLowerCase()
      if (seenHead.has(headKey) || seenGloss.has(glossKey)) continue
      seenIds.add(w.id)
      seenHead.add(headKey)
      seenGloss.add(glossKey)
      picked.push({ word: w, gloss })
    }
  }

  collect(shuffle(primaryWords))
  if (picked.length < pairCount) {
    collect(shuffle(fallbackPool))
  }
  return picked
}
