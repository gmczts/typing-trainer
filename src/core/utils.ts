/**
 * Shared pure utility helpers.
 */

/** Fisher-Yates shuffle returning a new array without mutating the input. */
export function shuffle<T>(arr: readonly T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = out[i] as T
    out[i] = out[j] as T
    out[j] = tmp
  }
  return out
}

/** Format elapsed seconds as `M:SS` (e.g. `1:05`). */
export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

/** Return the smallest 1-based level in `[1, totalLevels]` not in `completedLevels`, or `totalLevels` if all done. */
export function nextUnfinishedLevel(completedLevels: readonly number[], totalLevels: number): number {
  if (totalLevels <= 1) return 1
  const done = new Set(completedLevels)
  for (let lvl = 1; lvl <= totalLevels; lvl++) {
    if (!done.has(lvl)) return lvl
  }
  return totalLevels
}

/** Clamp a numeric value into `[min, max]`. */
export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min
  if (value > max) return max
  return value
}
