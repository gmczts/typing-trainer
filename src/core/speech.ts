/**
 * Zero-dependency Web Speech API wrapper with best-voice locale matching
 * and graceful degradation when speech synthesis is unavailable.
 */

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null
  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) return null

  const normalized = lang.toLowerCase()
  const base = normalized.split('-')[0] ?? normalized

  // Exact locale match (prefer local service voices for low latency)
  const exact = voices.filter((v) => v.lang.toLowerCase() === normalized)
  if (exact.length > 0) {
    return exact.find((v) => v.localService) ?? exact[0] ?? null
  }

  // Prefix match (e.g. zh-HK -> zh-yue or zh)
  const prefix = voices.filter((v) => v.lang.toLowerCase().startsWith(`${base}-`) || v.lang.toLowerCase() === base)
  if (prefix.length > 0) {
    return prefix.find((v) => v.localService) ?? prefix[0] ?? null
  }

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
