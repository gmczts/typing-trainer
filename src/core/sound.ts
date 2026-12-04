/**
 * Lightweight zero-dependency Web Audio synthesizer for subtle typing feedback.
 * Gracefully no-ops in headless/SSR environments or when AudioContext is unavailable.
 */

let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!audioCtx) {
    try {
      audioCtx = new Ctor()
    } catch {
      return null
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined)
  }
  return audioCtx
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.06,
  delaySec = 0,
): void {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime + delaySec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + durationSec + 0.01)
  } catch {
    // Ignore audio errors
  }
}

export function playCorrectSound(): void {
  playTone(660, 0.08, 'sine', 0.055, 0)
  playTone(880, 0.11, 'sine', 0.045, 0.055)
}

export function playErrorSound(): void {
  playTone(195, 0.12, 'triangle', 0.07, 0)
}

export function playCompleteSound(): void {
  playTone(523.25, 0.12, 'sine', 0.055, 0)
  playTone(659.25, 0.12, 'sine', 0.055, 0.09)
  playTone(783.99, 0.18, 'sine', 0.06, 0.18)
}
