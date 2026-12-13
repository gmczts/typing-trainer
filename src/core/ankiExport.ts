/**
 * Zero-dependency Anki UTF-8 CSV deck exporter (RFC 4180 + BOM for Excel / Anki Desktop / AnkiMobile).
 *
 * Exports studied, bookmarked, or mistyped lexemes from any Lexicon Press language plugin,
 * enriching cards with phonetic reading, keystroke breakdown, example sentence, and
 * 7-layer word deconstruction tagline when available.
 */

import type { LanguagePlugin, LanguageProgress, Lexeme, WordDeconstruction } from './types'

export type AnkiExportScope = 'all-active' | 'favorites' | 'wrong' | 'learning'

export interface AnkiExportResult {
  csv: string
  count: number
  filename: string
}

/** RFC 4180 CSV escaping. */
export function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function statusLabel(mastery: number, isFav: boolean): string {
  if (mastery >= 3) return '已掌握'
  if (mastery === 2) return '熟悉中'
  if (mastery === 1) return '學習中'
  return isFav ? '已收藏' : '未學'
}

export function exportAnkiCsv(
  plugin: LanguagePlugin,
  progress: LanguageProgress,
  opts?: {
    scope?: AnkiExportScope
    deconstructions?: ReadonlyMap<string, WordDeconstruction> | Record<string, WordDeconstruction>
    dateTag?: string
  },
): AnkiExportResult {
  const scope = opts?.scope ?? 'all-active'
  const favSet = new Set(progress.favorites)
  const wrongMap = progress.wrongWords

  const wordById = new Map<string, Lexeme>()
  for (const w of plugin.words) wordById.set(w.id, w)

  const unitById = new Map<string, string>()
  for (const u of plugin.units) unitById.set(u.id, u.title)

  const idSet = new Set<string>()
  if (scope === 'favorites') {
    for (const id of progress.favorites) idSet.add(id)
  } else if (scope === 'wrong') {
    for (const [id, c] of Object.entries(wrongMap)) {
      if (c > 0) idSet.add(id)
    }
  } else if (scope === 'learning') {
    for (const [id, m] of Object.entries(progress.mastery)) {
      if (m === 1) idSet.add(id)
    }
  } else {
    for (const id of Object.keys(progress.srs)) idSet.add(id)
    for (const id of progress.favorites) idSet.add(id)
    for (const [id, c] of Object.entries(wrongMap)) {
      if (c > 0) idSet.add(id)
    }
  }

  const words = Array.from(idSet)
    .map((id) => wordById.get(id))
    .filter((w): w is Lexeme => w !== undefined)
    .sort((a, b) => a.index - b.index)

  const lookupCard = (id: string): WordDeconstruction | undefined => {
    const src = opts?.deconstructions
    if (!src) return undefined
    if (src instanceof Map) return src.get(id)
    return (src as Record<string, WordDeconstruction>)[id]
  }

  const header = [
    'Word',
    'Phonetic',
    'Meaning',
    'Breakdown',
    'Example',
    'ExampleTranslation',
    'CoreImage',
    'Unit',
    'Status',
    'Tags',
  ].join(',')

  const rows = words.map((w) => {
    const rec = progress.srs[w.id]
    const mastery = rec?.mastery ?? progress.mastery[w.id] ?? 0
    const isFav = favSet.has(w.id)
    const isMistake = (wrongMap[w.id] ?? 0) > 0
    const phonetic = [w.phonetics.primary, w.phonetics.secondary].filter(Boolean).join(' · ')
    const meaning = [
      w.glosses.pos?.label ? `[${w.glosses.pos.label}]` : '',
      w.glosses.primary ?? '',
      w.glosses.secondary ? `（${w.glosses.secondary}）` : '',
    ]
      .filter(Boolean)
      .join(' ')
    const breakdown = w.typing.breakdown ?? w.typing.displayAnswer
    const example = w.example?.text ?? ''
    const exampleTrans = w.example?.translation ?? ''
    const coreImage = lookupCard(w.id)?.tagline ?? ''
    const unitTitle = unitById.get(w.unitId) ?? w.unitId
    const status = statusLabel(mastery, isFav)

    const safeUnitTag = w.unitId.replace(/\s+/g, '-')
    const tags = [
      'lexicon-press',
      plugin.id,
      safeUnitTag,
      mastery >= 3 ? 'mastered' : mastery >= 1 ? 'learning' : '',
      isFav ? 'bookmarked' : '',
      isMistake ? 'mistake' : '',
    ]
      .filter(Boolean)
      .join(' ')

    return [
      w.script.text,
      phonetic,
      meaning,
      breakdown,
      example,
      exampleTrans,
      coreImage,
      unitTitle,
      status,
      tags,
    ]
      .map(csvEscape)
      .join(',')
  })

  const dateTag = opts?.dateTag ?? new Date().toISOString().slice(0, 10)
  return {
    csv: `\uFEFF${[header, ...rows].join('\r\n')}\r\n`,
    count: words.length,
    filename: `lexicon-press-${plugin.id}-anki-${dateTag}.csv`,
  }
}
