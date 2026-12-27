/**
 * Lingua <-> Lexicon Press learning flywheel bridge.
 *
 * Supports two zero-friction paths:
 * 1. Zero-config URL hash payload (`#/:lang/practice/deck/lingua?payload=...`)
 * 2. Optional direct Bearer token sync (`GET /api/vocab/export` + `POST /api/review/batch`)
 */

import type {
  LanguageId,
  LanguagePlugin,
  Lexeme,
  LinguaInboxItem,
  LinguaSyncConfig,
  SrsQuality,
} from './types'

export const DEFAULT_LINGUA_URL = 'https://lingua.prosorp.dpdns.org'

export interface CompactLinguaPayloadItem {
  id: string
  w: string
  s?: string
  r?: string
  m?: string
  c?: string
  b?: string
}

export interface CompactLinguaPayload {
  v: 1
  lang?: string
  items: CompactLinguaPayloadItem[]
}

export function linguaLangToPlugin(raw: string): LanguageId {
  const s = raw.trim().toLowerCase()
  if (s === 'ko' || s === 'korean') return 'korean'
  if (s === 'ja' || s === 'jp' || s === 'japanese-vocab') return 'japanese-vocab'
  if (s === 'es' || s === 'spanish') return 'spanish'
  if (s === 'de' || s === 'german') return 'german'
  if (s === 'zh' || s === 'cmn' || s === 'chinese') return 'chinese'
  if (s === 'cantonese' || s === 'yue') return 'cantonese'
  if (s === 'wu' || s === 'wuu' || s === 'shanghai') return 'wu'
  return 'english'
}

export function pluginLangToLingua(lang: LanguageId): string {
  switch (lang) {
    case 'korean':
    case 'korean-grammar':
      return 'ko'
    case 'japanese':
    case 'japanese-vocab':
      return 'ja'
    case 'spanish':
    case 'spanish-grammar':
      return 'es'
    case 'german':
    case 'german-grammar':
      return 'de'
    case 'chinese':
    case 'cantonese':
    case 'wu':
    case 'poetry':
      return 'zh'
    default:
      return 'en'
  }
}

function toBase64Url(jsonStr: string): string {
  const bytes = new TextEncoder().encode(jsonStr)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export function encodeLinguaPayload(lang: LanguageId, items: readonly CompactLinguaPayloadItem[]): string {
  const payload: CompactLinguaPayload = {
    v: 1,
    lang,
    items: items.slice(0, 30),
  }
  return toBase64Url(JSON.stringify(payload))
}

export function decodeLinguaPayload(raw: string, now = Date.now()): LinguaInboxItem[] {
  if (!raw || raw.length > 24_000) return []
  try {
    const parsed = JSON.parse(fromBase64Url(raw)) as Partial<CompactLinguaPayload>
    if (!parsed || !Array.isArray(parsed.items)) return []
    const out: LinguaInboxItem[] = []
    const seen = new Set<string>()
    for (const item of parsed.items.slice(0, 40)) {
      if (!item || typeof item !== 'object') continue
      const id = typeof item.id === 'string' ? item.id.trim() : ''
      const word = typeof item.w === 'string' ? item.w.trim() : ''
      if (!word) continue
      const key = id || word.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push({
        linguaId: id || `url:${word.toLowerCase()}`,
        word,
        surface: typeof item.s === 'string' && item.s.trim() ? item.s.trim() : undefined,
        reading: typeof item.r === 'string' && item.r.trim() ? item.r.trim() : undefined,
        meaning: typeof item.m === 'string' ? item.m.trim() : '',
        context: typeof item.c === 'string' && item.c.trim() ? item.c.trim() : undefined,
        bookTitle: typeof item.b === 'string' && item.b.trim() ? item.b.trim() : undefined,
        importedAt: now,
      })
    }
    return out
  } catch {
    return []
  }
}

function normalizeLookupKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '')
}

function defaultScriptLang(lang: LanguageId): string {
  switch (lang) {
    case 'cantonese':
      return 'zh-HK'
    case 'wu':
      return 'zh-CN'
    case 'korean':
    case 'korean-grammar':
      return 'ko'
    case 'spanish':
    case 'spanish-grammar':
      return 'es'
    case 'german':
    case 'german-grammar':
      return 'de'
    case 'japanese':
    case 'japanese-vocab':
      return 'ja'
    case 'chinese':
      return 'zh-CN'
    case 'poetry':
      return 'zh-TW'
    default:
      return 'en'
  }
}

/**
 * Matches imported Lingua vocabulary against a plugin's built-in corpus where possible
 * (reusing native phonetics, keystrokes, and 7-layer deconstruction cards), and
 * synthesizes clean Lexeme objects for out-of-corpus words.
 */
export function buildLinguaDeckLexemes(
  items: readonly LinguaInboxItem[],
  plugin: LanguagePlugin,
): { lexemes: Lexeme[]; wordIdToLinguaId: Record<string, string> } {
  const byNormalized = new Map<string, Lexeme>()
  for (const w of plugin.words) {
    const key = normalizeLookupKey(w.script.text)
    if (key && !byNormalized.has(key)) byNormalized.set(key, w)
  }

  const lexemes: Lexeme[] = []
  const wordIdToLinguaId: Record<string, string> = {}
  const addedIds = new Set<string>()

  items.forEach((item, idx) => {
    const matched =
      byNormalized.get(normalizeLookupKey(item.word)) ??
      (item.surface ? byNormalized.get(normalizeLookupKey(item.surface)) : undefined)

    if (matched) {
      if (!addedIds.has(matched.id)) {
        addedIds.add(matched.id)
        lexemes.push(matched)
        if (!item.linguaId.startsWith('url:')) {
          wordIdToLinguaId[matched.id] = item.linguaId
        }
      }
      return
    }

    const syntheticId = `lingua:${item.linguaId}`
    if (addedIds.has(syntheticId)) return
    addedIds.add(syntheticId)

    const canonical = item.word.trim()
    const synthetic: Lexeme = {
      id: syntheticId,
      index: 100_000 + idx,
      level: 1,
      positionInLevel: idx + 1,
      unitId: 'lingua-inbox',
      script: {
        text: canonical,
        lang: defaultScriptLang(plugin.id),
      },
      phonetics: {
        primary: item.reading,
        primaryKind: item.reading ? '讀音' : undefined,
      },
      glosses: {
        primary: item.meaning || '（來自 Lingua 生字本）',
        secondary: item.bookTitle ? `出處：${item.bookTitle}` : undefined,
      },
      example: item.context ? { text: item.context } : undefined,
      typing: {
        canonical: plugin.id === 'english' || plugin.id === 'spanish' ? canonical.toLowerCase() : canonical,
        displayAnswer: canonical,
      },
      searchText: `${canonical} ${item.surface ?? ''} ${item.meaning} ${item.reading ?? ''}`.toLowerCase(),
    }
    lexemes.push(synthetic)
    if (!item.linguaId.startsWith('url:')) {
      wordIdToLinguaId[syntheticId] = item.linguaId
    }
  })

  return { lexemes, wordIdToLinguaId }
}

function cleanBaseUrl(raw: string): string {
  return (raw.trim() || DEFAULT_LINGUA_URL).replace(/\/+$/, '')
}

export async function testLinguaConnection(
  cfg: LinguaSyncConfig,
): Promise<{ ok: boolean; message: string; due?: number; total?: number }> {
  const base = cleanBaseUrl(cfg.baseUrl)
  try {
    const resp = await fetch(`${base}/api/review/stats`, {
      headers: cfg.token.trim() ? { Authorization: `Bearer ${cfg.token.trim()}` } : {},
    })
    if (resp.status === 401) {
      return { ok: false, message: '認證失敗（401）：請檢查 Lingua Sync Token 是否正確。' }
    }
    if (!resp.ok) {
      return { ok: false, message: `伺服器回應 HTTP ${resp.status}` }
    }
    const stats = (await resp.json()) as { due?: number; total?: number }
    return {
      ok: true,
      due: stats.due ?? 0,
      total: stats.total ?? 0,
      message: `連線成功：生字總數 ${stats.total ?? 0}，目前到期 ${stats.due ?? 0} 詞。`,
    }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : '網路連線失敗' }
  }
}

export async function fetchLinguaVocab(
  cfg: LinguaSyncConfig,
  lang?: LanguageId,
  opts?: { dueOnly?: boolean; limit?: number },
): Promise<{ ok: true; byLang: Partial<Record<LanguageId, LinguaInboxItem[]>>; total: number } | { ok: false; error: string }> {
  const base = cleanBaseUrl(cfg.baseUrl)
  const params = new URLSearchParams()
  if (lang) params.set('lang', pluginLangToLingua(lang))
  if (opts?.dueOnly) params.set('dueOnly', '1')
  params.set('limit', String(opts?.limit ?? 40))

  try {
    const resp = await fetch(`${base}/api/vocab/export?${params.toString()}`, {
      headers: cfg.token.trim() ? { Authorization: `Bearer ${cfg.token.trim()}` } : {},
    })
    if (!resp.ok) {
      return { ok: false, error: `拉取失敗（HTTP ${resp.status}）` }
    }
    const body = (await resp.json()) as {
      items?: Array<{
        id: string
        surface: string
        lemma: string
        lang: string
        reading: string | null
        phonetic: string | null
        meaning: string
        context: string
        bookTitle: string
      }>
    }
    const now = Date.now()
    const byLang: Partial<Record<LanguageId, LinguaInboxItem[]>> = {}
    const rawItems = Array.isArray(body.items) ? body.items : []
    for (const r of rawItems) {
      const targetLang = linguaLangToPlugin(r.lang)
      const bucket = byLang[targetLang] ?? []
      bucket.push({
        linguaId: r.id,
        word: r.lemma || r.surface,
        surface: r.surface !== r.lemma ? r.surface : undefined,
        reading: r.reading || r.phonetic || undefined,
        meaning: r.meaning || '',
        context: r.context || undefined,
        bookTitle: r.bookTitle || undefined,
        importedAt: now,
      })
      byLang[targetLang] = bucket
    }
    return { ok: true, byLang, total: rawItems.length }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '網路連線失敗' }
  }
}

export async function pushLinguaReviewGrades(
  cfg: LinguaSyncConfig,
  grades: ReadonlyArray<{ id: string; grade: SrsQuality }>,
): Promise<{ ok: boolean; updated: number }> {
  if (!cfg.token.trim() || grades.length === 0) return { ok: false, updated: 0 }
  const base = cleanBaseUrl(cfg.baseUrl)
  try {
    const resp = await fetch(`${base}/api/review/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.token.trim()}`,
      },
      body: JSON.stringify({ grades }),
    })
    if (!resp.ok) return { ok: false, updated: 0 }
    const data = (await resp.json()) as { updated?: number }
    return { ok: true, updated: data.updated ?? 0 }
  } catch {
    return { ok: false, updated: 0 }
  }
}
