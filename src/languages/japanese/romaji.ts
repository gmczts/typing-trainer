/**
 * Multi-system Japanese romaji + native kana equivalence engine.
 *
 * Accepts:
 * - Hepburn: shi, chi, tsu, fu, ji, sha, shu, sho, cha, chu, cho, ja, ju, jo
 * - Kunrei / Nihon-shiki / IME: si, ti, tu, hu, zi, sya, syu, syo, tya, tyu,
 *   tyo, cya, cyu, cyo, zya, zyu, zyo, jya, jyu, jyo, di, du, dya, dyu, dyo
 * - Syllabic nasal ん: n, nn, n'
 * - Particle を: wo, o
 * - Sokuon っ: geminate consonant (tt, kk, ss, pp, …) or xtu / ltu / xtsu / ltsu
 * - Direct Hiragana / Katakana input matching formClean (stripped of ～ / ~ / spaces)
 */
import type { EvaluationResult, KeyStrokeHint } from '../../core/types'

export interface RomajiToken {
  canonical: string
  /** Offset in the canonical romaji string */
  offset: number
  /** Accepted spellings for this mora/token (canonical first) */
  variants: string[]
}

const THREE_CHAR_VARIANTS: Record<string, string[]> = {
  sha: ['sha', 'sya'],
  shu: ['shu', 'syu'],
  sho: ['sho', 'syo'],
  cha: ['cha', 'tya', 'cya'],
  chu: ['chu', 'tyu', 'cyu'],
  cho: ['cho', 'tyo', 'cyo'],
  shi: ['shi', 'si'],
  chi: ['chi', 'ti'],
  tsu: ['tsu', 'tu'],
}

const TWO_CHAR_VARIANTS: Record<string, string[]> = {
  fu: ['fu', 'hu'],
  ji: ['ji', 'zi', 'di'],
  zu: ['zu', 'du'],
  ja: ['ja', 'zya', 'jya', 'dya'],
  ju: ['ju', 'zyu', 'jyu', 'dyu'],
  jo: ['jo', 'zyo', 'jyo', 'dyo'],
  wo: ['wo', 'o'],
}

const PLAIN_THREE_CHAR = new Set([
  'kya', 'kyu', 'kyo',
  'nya', 'nyu', 'nyo',
  'hya', 'hyu', 'hyo',
  'mya', 'myu', 'myo',
  'rya', 'ryu', 'ryo',
  'gya', 'gyu', 'gyo',
  'bya', 'byu', 'byo',
  'pya', 'pyu', 'pyo',
])

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o'])

const SOKUON_CONSONANTS = new Set([
  'k', 's', 't', 'p', 'c', 'g', 'z', 'd', 'b', 'h', 'f', 'j', 'w', 'r',
])

/**
 * Tokenize a canonical Hepburn romaji string into mora tokens with all
 * equivalent Kunrei/IME/sokuon/nasal variants.
 */
export function tokenizeRomaji(canonical: string, formClean?: string): RomajiToken[] {
  const s = canonical.toLowerCase()
  const tokens: RomajiToken[] = []
  let i = 0

  while (i < s.length) {
    const ch = s[i]
    const next = s[i + 1]

    // 1. Sokuon: double consonant (except 'nn') or 'tch'
    if (
      next &&
      ((ch === next && ch !== 'n' && SOKUON_CONSONANTS.has(ch)) ||
        (ch === 't' && s.slice(i, i + 3) === 'tch'))
    ) {
      const baseVariants =
        ch === 't' && s.slice(i, i + 3) === 'tch'
          ? ['t', 'c', 'xtu', 'ltu', 'xtsu', 'ltsu']
          : [ch, 'xtu', 'ltu', 'xtsu', 'ltsu']
      // Also allow Kunrei double-consonant when followed by chi->ti or tsu->tu or shi->si
      tokens.push({
        canonical: ch,
        offset: i,
        variants: baseVariants,
      })
      i += 1
      continue
    }

    // 2. Special case: ん + y/vowel (e.g. いわんや -> iwanya, also allow iwannya / iwan'ya)
    if (ch === 'n' && next === 'y' && formClean && /ん[やゆよ]/.test(formClean)) {
      tokens.push({
        canonical: 'n',
        offset: i,
        variants: ['n', 'nn', "n'"],
      })
      i += 1
      continue
    }

    // 3. Three-character syllables with variants (sha, chi, tsu, shi, ...)
    const tri = s.slice(i, i + 3)
    if (tri.length === 3 && THREE_CHAR_VARIANTS[tri]) {
      tokens.push({
        canonical: tri,
        offset: i,
        variants: THREE_CHAR_VARIANTS[tri],
      })
      i += 3
      continue
    }

    // 4. Plain three-character youon (kya, nyu, ryo, ...)
    if (tri.length === 3 && PLAIN_THREE_CHAR.has(tri)) {
      tokens.push({
        canonical: tri,
        offset: i,
        variants: [tri],
      })
      i += 3
      continue
    }

    // 5. Two-character syllables with variants (fu, ji, zu, ja, ju, jo, wo)
    const bi = s.slice(i, i + 2)
    if (bi.length === 2 && TWO_CHAR_VARIANTS[bi]) {
      tokens.push({
        canonical: bi,
        offset: i,
        variants: TWO_CHAR_VARIANTS[bi],
      })
      i += 2
      continue
    }

    // 6. Syllabic nasal ん: 'n' at end of string, or 'n' before non-vowel (and not 'y')
    if (ch === 'n' && (!next || (!VOWELS.has(next) && next !== 'y'))) {
      tokens.push({
        canonical: 'n',
        offset: i,
        variants: ['n', 'nn', "n'"],
      })
      i += 1
      continue
    }

    // 7. Plain two-character CV syllable
    if (bi.length === 2 && !VOWELS.has(ch) && VOWELS.has(next)) {
      tokens.push({
        canonical: bi,
        offset: i,
        variants: [bi],
      })
      i += 2
      continue
    }

    // 8. Single vowel or fallback character
    tokens.push({
      canonical: ch,
      offset: i,
      variants: [ch],
    })
    i += 1
  }

  return tokens
}

/* ------------------------------------------------------------------ */
/* Native Kana / Japanese script normalization                         */
/* ------------------------------------------------------------------ */

const JAPANESE_SCRIPT_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/

export function hasJapaneseScript(s: string): boolean {
  return JAPANESE_SCRIPT_RE.test(s)
}

/** Normalize kana/kanji form: strip ～ / ~ / ・ / spaces and fold Katakana -> Hiragana. */
export function normalizeKanaForm(s: string): string {
  const cleaned = s.replace(/[～~・／/\s\-－]/g, '')
  let out = ''
  for (const ch of cleaned) {
    const code = ch.charCodeAt(0)
    // Katakana ァ(0x30A1)..ヶ(0x30F6) -> Hiragana ぁ(0x3041)..ゖ(0x3096)
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60)
    } else {
      out += ch
    }
  }
  return out
}

function normalizeRomajiInput(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s\-－]/g, '')
    .replace(/’/g, "'")
}

/* ------------------------------------------------------------------ */
/* Evaluator — real-time prefix/match/mismatch + expectedKeys          */
/* ------------------------------------------------------------------ */

function collectHints(chars: Set<string>): KeyStrokeHint[] | undefined {
  if (chars.size === 0) return undefined
  return [...chars].map((key) => ({ key }))
}

function evaluateKana(input: string, formClean: string): EvaluationResult {
  const normIn = normalizeKanaForm(input)
  const normTarget = normalizeKanaForm(formClean)
  if (normIn.length === 0) {
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: normTarget.length,
    }
  }
  if (normTarget.startsWith(normIn)) {
    return {
      status: normIn.length === normTarget.length ? 'match' : 'prefix',
      matchedLength: normIn.length,
      targetLength: normTarget.length,
    }
  }
  let lcp = 0
  const minLen = Math.min(normIn.length, normTarget.length)
  while (lcp < minLen && normIn[lcp] === normTarget[lcp]) lcp++
  return {
    status: 'mismatch',
    matchedLength: lcp,
    targetLength: normTarget.length,
  }
}

/**
 * Evaluate user input against pre-tokenized canonical romaji (and optional native formClean).
 */
export function evaluateJapaneseInput(
  input: string,
  canonical: string,
  tokens: RomajiToken[],
  formClean?: string,
): EvaluationResult {
  // Native Hiragana / Katakana / Kanji input path
  if (formClean && hasJapaneseScript(input)) {
    return evaluateKana(input, formClean)
  }

  const v = normalizeRomajiInput(input)
  const targetLen = canonical.length

  if (v.length === 0) {
    const firstKey = tokens[0]?.canonical[0]
    return {
      status: 'prefix',
      matchedLength: 0,
      targetLength: targetLen,
      expectedKeys: firstKey ? [{ key: firstKey }] : undefined,
    }
  }

  // DP: reachable[pos] = Set of token indices reachable after consuming v[0..pos)
  const n = v.length
  const reachable: Set<number>[] = Array.from({ length: n + 1 }, () => new Set<number>())
  reachable[0].add(0)

  // Track partial matches ending at v.length (valid prefix) and best frontier for mismatches
  let isExactMatch = false
  let bestPrefixCanonicalLen = -1
  const prefixExpectedKeys = new Set<string>()

  let furthestValidInputPos = 0
  let furthestCanonicalLen = 0
  let furthestExpectedKeys = new Set<string>()

  const updateFurthest = (inputPos: number, canonLen: number, nextKey?: string) => {
    if (inputPos > furthestValidInputPos) {
      furthestValidInputPos = inputPos
      furthestCanonicalLen = canonLen
      furthestExpectedKeys = new Set<string>()
      if (nextKey) furthestExpectedKeys.add(nextKey)
    } else if (inputPos === furthestValidInputPos) {
      if (canonLen > furthestCanonicalLen) furthestCanonicalLen = canonLen
      if (nextKey) furthestExpectedKeys.add(nextKey)
    }
  }

  for (let pos = 0; pos <= n; pos++) {
    const states = reachable[pos]
    if (states.size === 0) continue

    for (const tIdx of states) {
      if (tIdx === tokens.length) {
        if (pos === n) {
          isExactMatch = true
        }
        continue
      }

      const token = tokens[tIdx]
      const rem = v.slice(pos)

      // Record boundary as a valid frontier
      updateFurthest(pos, token.offset, token.canonical[0])

      if (pos === n) {
        // Input ended cleanly at a token boundary
        if (token.offset > bestPrefixCanonicalLen) {
          bestPrefixCanonicalLen = token.offset
        }
        prefixExpectedKeys.add(token.canonical[0])
        continue
      }

      for (const variant of token.variants) {
        if (rem.startsWith(variant)) {
          // Full variant matched — advance to next token
          reachable[pos + variant.length].add(tIdx + 1)
          const nextCanonLen = token.offset + token.canonical.length
          const nextTok = tokens[tIdx + 1]
          updateFurthest(pos + variant.length, nextCanonLen, nextTok?.canonical[0])
        } else if (variant.startsWith(rem)) {
          // Input ends as a strict prefix of this variant!
          const nextChar = variant[rem.length]
          const approxLen = Math.min(
            token.offset + rem.length,
            token.offset + token.canonical.length - 1,
          )
          if (approxLen > bestPrefixCanonicalLen) {
            bestPrefixCanonicalLen = Math.max(token.offset, approxLen)
          }
          prefixExpectedKeys.add(nextChar)
          updateFurthest(n, Math.max(token.offset, approxLen), nextChar)
        } else {
          // Compute partial common prefix between rem and variant for mismatch frontier
          let k = 0
          const lim = Math.min(rem.length, variant.length)
          while (k < lim && rem[k] === variant[k]) k++
          if (k > 0) {
            const approxLen = Math.min(
              token.offset + k,
              token.offset + token.canonical.length - 1,
            )
            updateFurthest(pos + k, Math.max(token.offset, approxLen), variant[k])
          }
        }
      }
    }
  }

  if (isExactMatch) {
    return {
      status: 'match',
      matchedLength: targetLen,
      targetLength: targetLen,
    }
  }

  if (bestPrefixCanonicalLen >= 0) {
    return {
      status: 'prefix',
      matchedLength: Math.min(bestPrefixCanonicalLen, targetLen),
      targetLength: targetLen,
      expectedKeys: collectHints(prefixExpectedKeys),
    }
  }

  return {
    status: 'mismatch',
    matchedLength: Math.min(furthestCanonicalLen, targetLen),
    targetLength: targetLen,
    expectedKeys: collectHints(furthestExpectedKeys),
  }
}
