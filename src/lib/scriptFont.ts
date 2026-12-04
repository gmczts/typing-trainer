/**
 * Map a BCP-47 language tag to the CSS helper class that selects a font stack
 * with correct CJK glyph shapes. Without this, Japanese kana rendered with a
 * Traditional-Chinese stack can display subtly wrong forms (e.g. う vs ラ-ish
 * glyphs, 直 vs 直) because the font falls back to a Chinese typeface.
 */
export function scriptFontClass(lang: string | undefined): string {
  const lower = (lang ?? '').toLowerCase()
  if (lower.startsWith('ko')) return 'font-ko'
  if (lower.startsWith('ja')) return 'font-ja'
  return 'font-display'
}

/** Convenience: font class for a plugin's primary script. */
export function pluginFontClass(lang: string | undefined): string {
  return scriptFontClass(lang)
}
