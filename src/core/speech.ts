/**
 * Zero-dependency Web Speech API wrapper with eager `voiceschanged` warmup,
 * dialect-aware BCP-47 voice matching (never silently confusing Cantonese
 * with Mandarin when a Cantonese voice exists), and graceful degradation.
 */

let cachedVoices: SpeechSynthesisVoice[] = []
let warmupBound = false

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
          if (updated.length > 0) cachedVoices = updated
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

function preferLocal(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return voices.find((v) => v.localService) ?? voices[0] ?? null
}

export function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = loadVoices()
  if (voices.length === 0) return null

  const normalized = lang.toLowerCase().replace(/_/g, '-')
  const base = normalized.split('-')[0] ?? normalized

  // 1. Exact locale match (e.g. zh-hk, de-de, en-us)
  const exact = voices.filter((v) => v.lang.toLowerCase().replace(/_/g, '-') === normalized)
  if (exact.length > 0) return preferLocal(exact)

  // 2. Cantonese-specific aliases (zh-HK <-> yue / zh-yue / Cantonese)
  //    Never silently fall back to zh-CN Mandarin if a yue/HK voice exists.
  if (normalized === 'zh-hk' || normalized === 'yue' || normalized === 'zh-yue') {
    const canto = voices.filter((v) => {
      const vl = v.lang.toLowerCase().replace(/_/g, '-')
      const vn = v.name.toLowerCase()
      return (
        vl === 'zh-hk' ||
        vl.startsWith('yue') ||
        vl.startsWith('zh-yue') ||
        vn.includes('cantonese') ||
        vn.includes('hong kong') ||
        vn.includes('粵')
      )
    })
    if (canto.length > 0) return preferLocal(canto)
    // Explicitly return null rather than reading Cantonese text in Mandarin
    return null
  }

  // 3. Same base language prefix (e.g. de-DE -> de-AT, es-ES -> es-MX, en-US -> en-GB)
  const prefix = voices.filter((v) => {
    const vl = v.lang.toLowerCase().replace(/_/g, '-')
    return vl === base || vl.startsWith(`${base}-`)
  })
  if (prefix.length > 0) return preferLocal(prefix)

  return null
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // ignore
  }
}

/** Speak text in the given BCP-47 locale. Cancels any in-flight utterance first. */
export function speakText(text: string, lang: string, rate = 1): boolean {
  if (!isSpeechSupported()) return false
  const clean = text.trim()
  if (!clean) return false

  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.lang = lang
    utterance.rate = Math.min(1.5, Math.max(0.5, rate))
    const voice = pickVoice(lang)
    if (voice) utterance.voice = voice
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}
