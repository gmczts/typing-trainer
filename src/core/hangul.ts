/**
 * Hangul syllable decomposition, physical KS X 5002 2-bulsik keystroke mapping,
 * and a pure functional 2-bulsik composition automaton (HangulAutomaton).
 *
 * Unicode Hangul Syllables: U+AC00..U+D7A3
 *   S = code - 0xAC00
 *   cho  = Math.floor(S / 588)
 *   jung = Math.floor((S % 588) / 28)
 *   jong = S % 28
 */

export const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ',
  'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const

export const JUNGSEONG = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ',
  'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
] as const

export const JONGSEONG = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ',
  'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ',
  'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const

/** All 7 compound vowels expanded into their 2 physical 2-bulsik jamo keys. */
export const COMPOUND_VOWEL_PARTS: Record<string, readonly [string, string]> = {
  'ㅘ': ['ㅗ', 'ㅏ'],
  'ㅙ': ['ㅗ', 'ㅐ'],
  'ㅚ': ['ㅗ', 'ㅣ'],
  'ㅝ': ['ㅜ', 'ㅓ'],
  'ㅞ': ['ㅜ', 'ㅔ'],
  'ㅟ': ['ㅜ', 'ㅣ'],
  'ㅢ': ['ㅡ', 'ㅣ'],
}

/** Reverse lookup: two vowels -> compound vowel. */
const COMPOUND_VOWEL_COMBINE: Record<string, string> = {
  'ㅗㅏ': 'ㅘ',
  'ㅗㅐ': 'ㅙ',
  'ㅗㅣ': 'ㅚ',
  'ㅜㅓ': 'ㅝ',
  'ㅜㅔ': 'ㅞ',
  'ㅜㅣ': 'ㅟ',
  'ㅡㅣ': 'ㅢ',
}

/** All 11 compound codas (겹받침) expanded into their 2 physical 2-bulsik jamo keys. */
export const COMPOUND_CODA_PARTS: Record<string, readonly [string, string]> = {
  'ㄳ': ['ㄱ', 'ㅅ'],
  'ㄵ': ['ㄴ', 'ㅈ'],
  'ㄶ': ['ㄴ', 'ㅎ'],
  'ㄺ': ['ㄹ', 'ㄱ'],
  'ㄻ': ['ㄹ', 'ㅁ'],
  'ㄼ': ['ㄹ', 'ㅂ'],
  'ㄽ': ['ㄹ', 'ㅅ'],
  'ㄾ': ['ㄹ', 'ㅌ'],
  'ㄿ': ['ㄹ', 'ㅍ'],
  'ㅀ': ['ㄹ', 'ㅎ'],
  'ㅄ': ['ㅂ', 'ㅅ'],
}

/** Reverse lookup: two consonants -> compound coda. */
const COMPOUND_CODA_COMBINE: Record<string, string> = {
  'ㄱㅅ': 'ㄳ',
  'ㄴㅈ': 'ㄵ',
  'ㄴㅎ': 'ㄶ',
  'ㄹㄱ': 'ㄺ',
  'ㄹㅁ': 'ㄻ',
  'ㄹㅂ': 'ㄼ',
  'ㄹㅅ': 'ㄽ',
  'ㄹㅌ': 'ㄾ',
  'ㄹㅍ': 'ㄿ',
  'ㄹㅎ': 'ㅀ',
  'ㅂㅅ': 'ㅄ',
}

/** Physical KS X 5002 2-bulsik mapping from basic jamo to QWERTY key + shift. */
export const JAMO_TO_KEY: Record<string, { key: string; shift: boolean }> = {
  // Consonants (left hand)
  'ㅂ': { key: 'q', shift: false },
  'ㅃ': { key: 'q', shift: true },
  'ㅈ': { key: 'w', shift: false },
  'ㅉ': { key: 'w', shift: true },
  'ㄷ': { key: 'e', shift: false },
  'ㄸ': { key: 'e', shift: true },
  'ㄱ': { key: 'r', shift: false },
  'ㄲ': { key: 'r', shift: true },
  'ㅅ': { key: 't', shift: false },
  'ㅆ': { key: 't', shift: true },
  'ㅁ': { key: 'a', shift: false },
  'ㄴ': { key: 's', shift: false },
  'ㅇ': { key: 'd', shift: false },
  'ㄹ': { key: 'f', shift: false },
  'ㅎ': { key: 'g', shift: false },
  'ㅋ': { key: 'z', shift: false },
  'ㅌ': { key: 'x', shift: false },
  'ㅊ': { key: 'c', shift: false },
  'ㅍ': { key: 'v', shift: false },
  // Vowels (right hand)
  'ㅛ': { key: 'y', shift: false },
  'ㅕ': { key: 'u', shift: false },
  'ㅑ': { key: 'i', shift: false },
  'ㅐ': { key: 'o', shift: false },
  'ㅒ': { key: 'o', shift: true },
  'ㅔ': { key: 'p', shift: false },
  'ㅖ': { key: 'p', shift: true },
  'ㅗ': { key: 'h', shift: false },
  'ㅓ': { key: 'j', shift: false },
  'ㅏ': { key: 'k', shift: false },
  'ㅣ': { key: 'l', shift: false },
  'ㅠ': { key: 'b', shift: false },
  'ㅜ': { key: 'n', shift: false },
  'ㅡ': { key: 'm', shift: false },
}

/** Reverse map from lower-case QWERTY key to base / shifted KS X 5002 jamo. */
const KEY_TO_JAMO: Record<string, { base: string; shift?: string }> = {
  q: { base: 'ㅂ', shift: 'ㅃ' },
  w: { base: 'ㅈ', shift: 'ㅉ' },
  e: { base: 'ㄷ', shift: 'ㄸ' },
  r: { base: 'ㄱ', shift: 'ㄲ' },
  t: { base: 'ㅅ', shift: 'ㅆ' },
  y: { base: 'ㅛ' },
  u: { base: 'ㅕ' },
  i: { base: 'ㅑ' },
  o: { base: 'ㅐ', shift: 'ㅒ' },
  p: { base: 'ㅔ', shift: 'ㅖ' },
  a: { base: 'ㅁ' },
  s: { base: 'ㄴ' },
  d: { base: 'ㅇ' },
  f: { base: 'ㄹ' },
  g: { base: 'ㅎ' },
  h: { base: 'ㅗ' },
  j: { base: 'ㅓ' },
  k: { base: 'ㅏ' },
  l: { base: 'ㅣ' },
  z: { base: 'ㅋ' },
  x: { base: 'ㅌ' },
  c: { base: 'ㅊ' },
  v: { base: 'ㅍ' },
  b: { base: 'ㅠ' },
  n: { base: 'ㅜ' },
  m: { base: 'ㅡ' },
}

export interface HangulKeystroke {
  jamo: string
  key: string
  shift: boolean
}

/** Split one Hangul syllable into its logical jamo letters (2 or 3). Non-Hangul chars pass through. */
export function decomposeSyllable(ch: string): string[] {
  const code = ch.codePointAt(0)
  if (code === undefined || code < 0xac00 || code > 0xd7a3) return [ch]
  const s = code - 0xac00
  const cho = Math.floor(s / (21 * 28))
  const jung = Math.floor((s % (21 * 28)) / 28)
  const jong = s % 28
  const out: string[] = [CHOSEONG[cho] ?? '', JUNGSEONG[jung] ?? '']
  const tail = JONGSEONG[jong]
  if (tail) out.push(tail)
  return out
}

/**
 * Expand a Hangul word into physical KS X 5002 2-bulsik keystrokes.
 * Expands all 7 compound vowels and 11 compound codas into 2 physical keys each.
 */
export function decomposeToKeystrokes(word: string): HangulKeystroke[] {
  const out: HangulKeystroke[] = []
  for (const ch of word) {
    const logicalJamo = decomposeSyllable(ch)
    for (const jamo of logicalJamo) {
      const vowelParts = COMPOUND_VOWEL_PARTS[jamo]
      if (vowelParts) {
        for (const p of vowelParts) {
          const m = JAMO_TO_KEY[p]
          if (m) out.push({ jamo: p, key: m.key, shift: m.shift })
        }
        continue
      }
      const codaParts = COMPOUND_CODA_PARTS[jamo]
      if (codaParts) {
        for (const p of codaParts) {
          const m = JAMO_TO_KEY[p]
          if (m) out.push({ jamo: p, key: m.key, shift: m.shift })
        }
        continue
      }
      const mapped = JAMO_TO_KEY[jamo]
      if (mapped) {
        out.push({ jamo, key: mapped.key, shift: mapped.shift })
      } else {
        out.push({ jamo, key: jamo, shift: false })
      }
    }
  }
  return out
}

/**
 * Letter-by-letter jamo prompt for a whole word, e.g. "하다" -> "ㅎ ㅏ ㄷ ㅏ".
 * Syllables are separated with a wider gap marker (" · ").
 */
export function jamoPrompt(word: string): string {
  return [...word]
    .map((ch) => decomposeSyllable(ch).join(' '))
    .join('  ·  ')
}

/* -------------------------------------------------------------------------- */
/* Pure Functional KS X 5002 2-Bulsik Virtual Composer (HangulAutomaton)      */
/* -------------------------------------------------------------------------- */

const CHO_INDEX = new Map<string, number>(CHOSEONG.map((c, i) => [c, i]))
const JUNG_INDEX = new Map<string, number>(JUNGSEONG.map((v, i) => [v, i]))
const JONG_INDEX = new Map<string, number>(
  JONGSEONG.map((c, i) => [c, i] as const).filter(([c]) => c !== ''),
)

export interface HangulAutomatonState {
  committed: string
  cho: number | null
  jung: number | null
  jong: number | null
}

function composeCurrent(state: HangulAutomatonState): string {
  if (state.cho === null && state.jung === null) return ''
  if (state.cho !== null && state.jung === null) {
    return CHOSEONG[state.cho] ?? ''
  }
  if (state.cho !== null && state.jung !== null) {
    const jong = state.jong ?? 0
    return String.fromCharCode(0xac00 + (state.cho * 21 + state.jung) * 28 + jong)
  }
  return state.jung !== null ? (JUNGSEONG[state.jung] ?? '') : ''
}

export function createAutomatonState(initialText = ''): HangulAutomatonState {
  return { committed: initialText, cho: null, jung: null, jong: null }
}

export function flushAutomaton(state: HangulAutomatonState): HangulAutomatonState {
  const cur = composeCurrent(state)
  if (!cur) return state
  return { committed: state.committed + cur, cho: null, jung: null, jong: null }
}

export function toAutomatonText(state: HangulAutomatonState): string {
  return state.committed + composeCurrent(state)
}

/** Feed a physical QWERTY key (with optional shift) into the 2-bulsik automaton. */
export function feedKey(
  state: HangulAutomatonState,
  qwertyKey: string,
  shift = false,
): HangulAutomatonState {
  const lower = qwertyKey.toLowerCase()
  const isUpper = qwertyKey.length === 1 && qwertyKey >= 'A' && qwertyKey <= 'Z'
  const effectiveShift = shift || isUpper
  const mapping = KEY_TO_JAMO[lower]

  if (!mapping) {
    // Non-Hangul key (space, punctuation, digit): flush and append literally
    const flushed = flushAutomaton(state)
    return { ...flushed, committed: flushed.committed + qwertyKey }
  }

  const jamo = effectiveShift && mapping.shift ? mapping.shift : mapping.base
  const choIdx = CHO_INDEX.get(jamo)
  const jungIdx = JUNG_INDEX.get(jamo)

  // Consonant branch
  if (choIdx !== undefined) {
    if (state.cho === null) {
      return { ...state, cho: choIdx, jung: null, jong: null }
    }
    if (state.jung === null) {
      // Previous consonant has no vowel — commit it and start a new initial
      const flushed = flushAutomaton(state)
      return { ...flushed, cho: choIdx, jung: null, jong: null }
    }
    if (state.jong === null) {
      const jongIdx = JONG_INDEX.get(jamo)
      if (jongIdx !== undefined) {
        return { ...state, jong: jongIdx }
      }
      // Consonant cannot be a coda (ㄸ, ㅃ, ㅉ) — flush syllable & start new initial
      const flushed = flushAutomaton(state)
      return { ...flushed, cho: choIdx, jung: null, jong: null }
    }
    // Already have a coda — try forming a compound coda (겹받침)
    const curJongChar = JONGSEONG[state.jong] ?? ''
    const combinedCoda = COMPOUND_CODA_COMBINE[curJongChar + jamo]
    if (combinedCoda) {
      const combinedIdx = JONG_INDEX.get(combinedCoda)
      if (combinedIdx !== undefined) {
        return { ...state, jong: combinedIdx }
      }
    }
    // Otherwise flush syllable and start new initial
    const flushed = flushAutomaton(state)
    return { ...flushed, cho: choIdx, jung: null, jong: null }
  }

  // Vowel branch
  if (jungIdx !== undefined) {
    if (state.cho === null) {
      // Standalone vowel
      const flushed = flushAutomaton(state)
      return { ...flushed, committed: flushed.committed + jamo }
    }
    if (state.jung === null) {
      return { ...state, jung: jungIdx }
    }
    if (state.jong === null) {
      // Try combining into compound vowel (e.g. ㅗ + ㅏ -> ㅘ)
      const curJungChar = JUNGSEONG[state.jung] ?? ''
      const combinedVowel = COMPOUND_VOWEL_COMBINE[curJungChar + jamo]
      if (combinedVowel) {
        const combinedIdx = JUNG_INDEX.get(combinedVowel)
        if (combinedIdx !== undefined) {
          return { ...state, jung: combinedIdx }
        }
      }
      // Cannot combine: flush syllable and commit standalone vowel
      const flushed = flushAutomaton(state)
      return { ...flushed, committed: flushed.committed + jamo }
    }
    // Syllable has a coda and a vowel arrives -> split coda into next syllable's initial (연음)
    const curJongChar = JONGSEONG[state.jong] ?? ''
    const compoundParts = COMPOUND_CODA_PARTS[curJongChar]
    if (compoundParts) {
      const [firstCoda, secondCoda] = compoundParts
      const firstJongIdx = JONG_INDEX.get(firstCoda) ?? null
      const nextChoIdx = CHO_INDEX.get(secondCoda) ?? null
      const prevSyllable = composeCurrent({
        committed: '',
        cho: state.cho,
        jung: state.jung,
        jong: firstJongIdx,
      })
      return {
        committed: state.committed + prevSyllable,
        cho: nextChoIdx,
        jung: jungIdx,
        jong: null,
      }
    }
    // Single coda moves to next syllable's initial
    const nextChoIdx = CHO_INDEX.get(curJongChar) ?? null
    const prevSyllable = composeCurrent({
      committed: '',
      cho: state.cho,
      jung: state.jung,
      jong: null,
    })
    return {
      committed: state.committed + prevSyllable,
      cho: nextChoIdx,
      jung: jungIdx,
      jong: null,
    }
  }

  return state
}

/** Backspace one physical jamo step from the composing syllable, or delete the last committed character. */
export function backspaceAutomaton(state: HangulAutomatonState): HangulAutomatonState {
  if (state.jong !== null) {
    const curJongChar = JONGSEONG[state.jong] ?? ''
    const compoundParts = COMPOUND_CODA_PARTS[curJongChar]
    if (compoundParts) {
      const firstIdx = JONG_INDEX.get(compoundParts[0]) ?? null
      return { ...state, jong: firstIdx }
    }
    return { ...state, jong: null }
  }
  if (state.jung !== null) {
    const curJungChar = JUNGSEONG[state.jung] ?? ''
    const compoundParts = COMPOUND_VOWEL_PARTS[curJungChar]
    if (compoundParts) {
      const firstIdx = JUNG_INDEX.get(compoundParts[0]) ?? null
      return { ...state, jung: firstIdx }
    }
    return { ...state, jung: null }
  }
  if (state.cho !== null) {
    return { ...state, cho: null }
  }
  if (state.committed.length > 0) {
    const chars = [...state.committed]
    chars.pop()
    return { ...state, committed: chars.join('') }
  }
  return state
}

export const HangulAutomaton = {
  create: createAutomatonState,
  feedKey,
  backspace: backspaceAutomaton,
  flush: flushAutomaton,
  toText: toAutomatonText,
} as const
