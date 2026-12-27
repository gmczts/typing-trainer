/**
 * Zero-dependency Web Speech API wrapper with:
 * - Eager `voiceschanged` warmup & reactive subscription
 * - Dialect-aware Cantonese (`zh-HK` / `yue`) voice ranking (Sinji, HiuGaai, HiuMaan, Google 粵語, etc.)
 *   that never silently reads Cantonese poetry in Mandarin when voices are enumerated
 * - Sequential line-by-line recitation (`speakSequence`) with live line index callbacks,
 *   eliminating Chrome's 15-second long-utterance freeze bug on multi-stanza poems
 */

let cachedVoices: SpeechSynthesisVoice[] = []
let warmupBound = false
let activeSequenceToken = 0
let activePauseTimer: ReturnType<typeof setTimeout> | null = null
const voiceListeners = new Set<() => void>()

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

function loadVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return []
  try {
    const list = window.speechSynthesis.getVoices()
    if (list.length > 0) {
      cachedVoices = list
    }
    if (!warmupBound && typeof window.speechSynthesis.addEventListener === 'function') {
      warmupBound = true
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        try {
          const updated = window.speechSynthesis.getVoices()
          if (updated.length > 0) {
            cachedVoices = updated
            for (const fn of voiceListeners) fn()
          }
        } catch {
          // ignore
        }
      })
    }
  } catch {
    // ignore
  }
  return cachedVoices
}

// Eagerly trigger async voice enumeration on browser startup
if (typeof window !== 'undefined' && isSpeechSupported()) {
  loadVoices()
}

export function subscribeVoicesChanged(listener: () => void): () => void {
  loadVoices()
  voiceListeners.add(listener)
  return () => {
    voiceListeners.delete(listener)
  }
}

export function isCantoneseLang(lang: string): boolean {
  const n = lang.toLowerCase().replace(/_/g, '-')
  return n === 'zh-hk' || n === 'yue' || n.startsWith('yue-') || n.startsWith('zh-yue')
}

function isCantoneseVoice(v: SpeechSynthesisVoice): boolean {
  const vl = v.lang.toLowerCase().replace(/_/g, '-')
  const vn = v.name.toLowerCase()
  return (
    vl === 'zh-hk' ||
    vl === 'yue' ||
    vl.startsWith('yue-') ||
    vl.startsWith('zh-yue') ||
    vn.includes('cantonese') ||
    vn.includes('hong kong') ||
    vn.includes('sinji') ||
    vn.includes('sin-ji') ||
    vn.includes('hiumaan') ||
    vn.includes('hiugaai') ||
    vn.includes('wanlung') ||
    vn.includes('粵') ||
    vn.includes('粤') ||
    vn.includes('廣東話') ||
    vn.includes('香港')
  )
}

function scoreCantoneseVoice(v: SpeechSynthesisVoice): number {
  const vn = v.name.toLowerCase()
  let score = 0
  if (vn.includes('natural') || vn.includes('enhanced') || vn.includes('premium')) score += 40
  if (vn.includes('sinji') || vn.includes('sin-ji') || vn.includes('hiumaan') || vn.includes('hiugaai')) {
    score += 30
  }
  if (vn.includes('google') && (vn.includes('粵') || vn.includes('cantonese') || vn.includes('hk'))) {
    score += 25
  }
  if (v.localService) score += 15
  if (v.lang.toLowerCase().replace(/_/g, '-') === 'zh-hk') score += 10
  return score
}

function preferLocal(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return voices.find((v) => v.localService) ?? voices[0] ?? null
}

export function listVoicesForLang(lang: string): SpeechSynthesisVoice[] {
  const voices = loadVoices()
  if (voices.length === 0) return []

  const normalized = lang.toLowerCase().replace(/_/g, '-')
  const base = normalized.split('-')[0] ?? normalized

  if (isCantoneseLang(normalized)) {
    return voices.filter(isCantoneseVoice).sort((a, b) => scoreCantoneseVoice(b) - scoreCantoneseVoice(a))
  }

  const exact = voices.filter((v) => v.lang.toLowerCase().replace(/_/g, '-') === normalized)
  if (exact.length > 0) return exact

  return voices.filter((v) => {
    const vl = v.lang.toLowerCase().replace(/_/g, '-')
    return vl === base || vl.startsWith(`${base}-`)
  })
}

export function pickVoice(lang: string, preferredVoiceURI?: string): SpeechSynthesisVoice | null {
  const voices = loadVoices()
  if (voices.length === 0) return null

  if (preferredVoiceURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredVoiceURI)
    if (chosen) return chosen
  }

  const normalized = lang.toLowerCase().replace(/_/g, '-')
  const base = normalized.split('-')[0] ?? normalized

  // Cantonese: rank dedicated HK / yue voices; never silently fall back to Mandarin
  if (isCantoneseLang(normalized)) {
    const canto = voices
      .filter(isCantoneseVoice)
      .sort((a, b) => scoreCantoneseVoice(b) - scoreCantoneseVoice(a))
    return canto[0] ?? null
  }

  // 1. Exact locale match (e.g. zh-tw, de-de, en-us)
  const exact = voices.filter((v) => v.lang.toLowerCase().replace(/_/g, '-') === normalized)
  if (exact.length > 0) return preferLocal(exact)

  // 2. Same base language prefix (e.g. zh-TW -> zh-CN, de-DE -> de-AT)
  const prefix = voices.filter((v) => {
    const vl = v.lang.toLowerCase().replace(/_/g, '-')
    return vl === base || vl.startsWith(`${base}-`)
  })
  if (prefix.length > 0) return preferLocal(prefix)

  return null
}

export interface VoiceAvailability {
  supported: boolean
  /** True when voices have been enumerated and at least one matches (or before enumeration finishes on iOS/Android) */
  ready: boolean
  /** True specifically when the browser enumerated voices AND none supports this locale */
  missingExplicitVoice: boolean
  voiceName?: string
  voices: SpeechSynthesisVoice[]
}

export function getVoiceAvailability(lang: string): VoiceAvailability {
  if (!isSpeechSupported()) {
    return { supported: false, ready: false, missingExplicitVoice: false, voices: [] }
  }
  const allVoices = loadVoices()
  const matched = listVoicesForLang(lang)
  if (allVoices.length === 0) {
    // Mobile Safari / Android Chrome sometimes expose voices lazily while still honoring utterance.lang
    return { supported: true, ready: true, missingExplicitVoice: false, voices: [] }
  }
  const primary = matched[0]
  return {
    supported: true,
    ready: Boolean(primary),
    missingExplicitVoice: !primary,
    voiceName: primary?.name,
    voices: matched,
  }
}

export function stopSpeaking(): void {
  activeSequenceToken += 1
  if (activePauseTimer !== null) {
    clearTimeout(activePauseTimer)
    activePauseTimer = null
  }
  if (!isSpeechSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // ignore
  }
}

/** Speak text in the given BCP-47 locale. Cancels any in-flight utterance or sequence first. */
export function speakText(
  text: string,
  lang: string,
  rate = 1,
  preferredVoiceURI?: string,
): boolean {
  if (!isSpeechSupported()) return false
  const clean = text.trim()
  if (!clean) return false

  try {
    stopSpeaking()
    const allVoices = loadVoices()
    const voice = pickVoice(lang, preferredVoiceURI)
    // If browser has enumerated voices and explicitly lacks Cantonese, avoid silently speaking Mandarin
    if (isCantoneseLang(lang) && allVoices.length > 0 && !voice) {
      return false
    }
    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.lang = voice?.lang ?? lang
    utterance.rate = Math.min(1.5, Math.max(0.5, rate))
    if (voice) utterance.voice = voice
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}

export interface SpeakSequenceOptions {
  rate?: number
  voiceURI?: string
  pauseMs?: number
  onLineStart?: (index: number) => void
  onComplete?: () => void
  onUnavailable?: () => void
}

/**
 * Recite an ordered list of lines one by one (e.g. a full poem), highlighting each active line
 * and avoiding Chrome's 15-second long-utterance SpeechSynthesis stall.
 * Returns a cancellation function.
 */
export function speakSequence(
  lines: readonly string[],
  lang: string,
  opts: SpeakSequenceOptions = {},
): () => void {
  if (!isSpeechSupported() || lines.length === 0) {
    opts.onUnavailable?.()
    return () => undefined
  }

  stopSpeaking()
  const allVoices = loadVoices()
  const voice = pickVoice(lang, opts.voiceURI)
  if (isCantoneseLang(lang) && allVoices.length > 0 && !voice) {
    opts.onUnavailable?.()
    return () => undefined
  }

  const token = ++activeSequenceToken
  const rate = Math.min(1.5, Math.max(0.5, opts.rate ?? 0.9))
  const pauseMs = opts.pauseMs ?? 320

  const speakAt = (idx: number) => {
    if (token !== activeSequenceToken) return
    if (idx >= lines.length) {
      opts.onComplete?.()
      return
    }
    const text = lines[idx]?.trim() ?? ''
    if (!text) {
      speakAt(idx + 1)
      return
    }

    opts.onLineStart?.(idx)
    try {
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = voice?.lang ?? lang
      utterance.rate = rate
      if (voice) utterance.voice = voice

      const nextStep = () => {
        if (token !== activeSequenceToken) return
        if (idx + 1 >= lines.length) {
          opts.onComplete?.()
          return
        }
        activePauseTimer = setTimeout(() => {
          activePauseTimer = null
          speakAt(idx + 1)
        }, pauseMs)
      }

      utterance.onend = nextStep
      utterance.onerror = () => {
        if (token === activeSequenceToken) opts.onComplete?.()
      }
      window.speechSynthesis.speak(utterance)
    } catch {
      if (token === activeSequenceToken) opts.onComplete?.()
    }
  }

  speakAt(0)

  return () => {
    if (token === activeSequenceToken) {
      stopSpeaking()
    }
  }
}
