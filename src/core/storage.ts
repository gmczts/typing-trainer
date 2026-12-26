/**
 * Unified v2 persistence layer with automatic lossless v1 -> v2 migration
 * and schema-validated JSON backup export / import.
 */

import { DAILY_GOAL_OPTIONS, isDayActivity, todayKey } from './activity'
import { sanitizeDeconstructionCard } from './deconstruction'
import { MS_PER_DAY } from './srs'
import {
  ALL_LANGUAGE_IDS,
  WORDS_PER_LEVEL,
  defaultPreferences,
  emptyProgress,
  emptyStorageV2,
  type AppPreferences,
  type DayActivity,
  type LanguageId,
  type LanguageProgress,
  type LevelResult,
  type LinguaInboxItem,
  type ScaffoldMode,
  type StorageSchemaV2,
  type Theme,
  type WordDeconstruction,
  type WordSrsRecord,
} from './types'

export const STORAGE_V2_KEY = 'typing-trainer:v2'
const V1_PREFIX = 'typing-trainer'

export function detectSystemTheme(): Theme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

function normalizeTheme(raw: unknown, fallback: Theme): Theme {
  if (raw === 'dark') return 'dark'
  if (raw === 'light' || raw === 'memphis') return 'light'
  return fallback
}

function normalizeScaffoldMode(raw: unknown): ScaffoldMode {
  if (raw === 'guided' || raw === 'recall' || raw === 'meaning' || raw === 'dictation') return raw
  return 'guided'
}

function sanitizeFsrsState(raw: unknown): WordSrsRecord['fsrs'] | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const f = raw as Record<string, unknown>
  const s = typeof f.s === 'number' && Number.isFinite(f.s) ? Math.max(0, f.s) : null
  const d = typeof f.d === 'number' && Number.isFinite(f.d) ? Math.min(10, Math.max(1, f.d)) : null
  const st = f.st === 0 || f.st === 1 || f.st === 2 || f.st === 3 ? f.st : null
  if (s === null || d === null || st === null) return undefined
  return {
    s,
    d,
    el: typeof f.el === 'number' && Number.isFinite(f.el) ? Math.max(0, f.el) : 0,
    sd: typeof f.sd === 'number' && Number.isFinite(f.sd) ? Math.max(0, Math.floor(f.sd)) : 0,
    ls: typeof f.ls === 'number' && Number.isFinite(f.ls) ? Math.max(0, Math.floor(f.ls)) : 0,
    st,
  }
}

function sanitizeSrsRecord(raw: unknown, now: number): WordSrsRecord | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Partial<WordSrsRecord>
  const mastery = r.mastery === 0 || r.mastery === 1 || r.mastery === 2 || r.mastery === 3 ? r.mastery : 1
  const fsrs = sanitizeFsrsState(r.fsrs)
  return {
    ease: typeof r.ease === 'number' && Number.isFinite(r.ease) ? Math.max(1.3, r.ease) : 2.5,
    intervalDays: typeof r.intervalDays === 'number' && Number.isFinite(r.intervalDays) ? Math.max(0, r.intervalDays) : 0,
    reps: typeof r.reps === 'number' && Number.isFinite(r.reps) ? Math.max(0, Math.floor(r.reps)) : 0,
    lapses: typeof r.lapses === 'number' && Number.isFinite(r.lapses) ? Math.max(0, Math.floor(r.lapses)) : 0,
    dueAt: typeof r.dueAt === 'number' && Number.isFinite(r.dueAt) ? r.dueAt : now,
    lastReviewedAt: typeof r.lastReviewedAt === 'number' && Number.isFinite(r.lastReviewedAt) ? r.lastReviewedAt : undefined,
    mastery,
    ...(fsrs ? { fsrs } : {}),
  }
}

function sanitizeProgress(raw: unknown, now: number): LanguageProgress {
  const base = emptyProgress()
  if (typeof raw !== 'object' || raw === null) return base
  const p = raw as Partial<LanguageProgress>

  if (Array.isArray(p.completedLevels)) {
    base.completedLevels = Array.from(
      new Set(p.completedLevels.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1)),
    ).sort((a, b) => a - b)
  }

  if (typeof p.results === 'object' && p.results !== null) {
    const results: Record<number, LevelResult> = {}
    for (const [k, v] of Object.entries(p.results)) {
      const lvl = Number(k)
      if (!Number.isInteger(lvl) || lvl < 1 || typeof v !== 'object' || v === null) continue
      const r = v as Partial<LevelResult>
      results[lvl] = {
        level: lvl,
        accuracy: typeof r.accuracy === 'number' ? Math.min(1, Math.max(0, r.accuracy)) : 0,
        errors: typeof r.errors === 'number' ? Math.max(0, Math.floor(r.errors)) : 0,
        seconds: typeof r.seconds === 'number' ? Math.max(0, Math.floor(r.seconds)) : 0,
        wpm: typeof r.wpm === 'number' ? Math.max(0, Math.round(r.wpm)) : undefined,
        date: typeof r.date === 'string' ? r.date : new Date(now).toISOString(),
        wrongWordIds: Array.isArray(r.wrongWordIds)
          ? r.wrongWordIds.filter((id): id is string => typeof id === 'string')
          : [],
      }
    }
    base.results = results
  }

  if (typeof p.wrongWords === 'object' && p.wrongWords !== null) {
    const ww: Record<string, number> = {}
    for (const [id, count] of Object.entries(p.wrongWords)) {
      if (typeof count === 'number' && count > 0) ww[id] = Math.floor(count)
    }
    base.wrongWords = ww
  }

  base.totalAnswered = typeof p.totalAnswered === 'number' && p.totalAnswered >= 0 ? Math.floor(p.totalAnswered) : 0
  base.totalCorrect = typeof p.totalCorrect === 'number' && p.totalCorrect >= 0 ? Math.floor(p.totalCorrect) : 0
  base.totalSessions = typeof p.totalSessions === 'number' && p.totalSessions >= 0 ? Math.floor(p.totalSessions) : 0
  base.lastPlayed = typeof p.lastPlayed === 'string' ? p.lastPlayed : null

  if (Array.isArray(p.favorites)) {
    base.favorites = Array.from(new Set(p.favorites.filter((id): id is string => typeof id === 'string')))
  }

  if (typeof p.mastery === 'object' && p.mastery !== null) {
    const m: Record<string, number> = {}
    for (const [id, lvl] of Object.entries(p.mastery)) {
      if (typeof lvl === 'number' && lvl >= 0) m[id] = Math.min(3, Math.floor(lvl))
    }
    base.mastery = m
  }

  if (typeof p.srs === 'object' && p.srs !== null) {
    const srs: Record<string, WordSrsRecord> = {}
    for (const [id, rec] of Object.entries(p.srs)) {
      const clean = sanitizeSrsRecord(rec, now)
      if (clean) srs[id] = clean
    }
    base.srs = srs
  }

  // Ensure legacy mastery entries have corresponding SRS records
  for (const [wordId, masteryLevel] of Object.entries(base.mastery)) {
    if (masteryLevel > 0 && !base.srs[wordId]) {
      const clampedMastery = (masteryLevel >= 3 ? 3 : masteryLevel === 2 ? 2 : 1) as 1 | 2 | 3
      const intervalDays = clampedMastery === 3 ? 14 : clampedMastery === 2 ? 5 : 1
      base.srs[wordId] = {
        ease: 2.5,
        intervalDays,
        reps: clampedMastery,
        lapses: 0,
        dueAt: now + intervalDays * MS_PER_DAY,
        mastery: clampedMastery,
      }
    }
  }

  return base
}

function sanitizePreferences(raw: unknown, fallbackTheme: Theme): AppPreferences {
  const base = defaultPreferences(fallbackTheme)
  if (typeof raw !== 'object' || raw === null) return base
  const p = raw as Partial<AppPreferences>
  base.theme = normalizeTheme(p.theme, fallbackTheme)
  if (typeof p.dailyGoal === 'number' && (DAILY_GOAL_OPTIONS as readonly number[]).includes(p.dailyGoal)) {
    base.dailyGoal = p.dailyGoal
  }
  base.scaffoldMode = normalizeScaffoldMode(p.scaffoldMode)
  base.autoSpeak = typeof p.autoSpeak === 'boolean' ? p.autoSpeak : false
  base.speechRate =
    typeof p.speechRate === 'number' && Number.isFinite(p.speechRate)
      ? Math.min(1.5, Math.max(0.5, p.speechRate))
      : 1
  base.soundEffects = typeof p.soundEffects === 'boolean' ? p.soundEffects : false
  if (p.autoAdvanceMs === 80 || p.autoAdvanceMs === 220 || p.autoAdvanceMs === 450) {
    base.autoAdvanceMs = p.autoAdvanceMs
  }
  if (p.headwordScale === 'normal' || p.headwordScale === 'large' || p.headwordScale === 'xlarge') {
    base.headwordScale = p.headwordScale
  }
  base.showExamples = typeof p.showExamples === 'boolean' ? p.showExamples : true
  if (p.srsAlgorithm === 'fsrs' || p.srsAlgorithm === 'sm2') {
    base.srsAlgorithm = p.srsAlgorithm
  }
  base.showSecondaryPhonetics =
    typeof p.showSecondaryPhonetics === 'boolean' ? p.showSecondaryPhonetics : true
  base.autoExpandNotes = typeof p.autoExpandNotes === 'boolean' ? p.autoExpandNotes : false
  base.reduceMotion = typeof p.reduceMotion === 'boolean' ? p.reduceMotion : false

  if (typeof p.languageOptions === 'object' && p.languageOptions !== null) {
    const opts: Partial<Record<LanguageId, Record<string, string>>> = {}
    for (const lang of ALL_LANGUAGE_IDS) {
      const rawLangOpts = (p.languageOptions as Record<string, unknown>)[lang]
      if (typeof rawLangOpts === 'object' && rawLangOpts !== null) {
        const clean: Record<string, string> = {}
        for (const [k, v] of Object.entries(rawLangOpts)) {
          if (typeof v === 'string') clean[k] = v
        }
        opts[lang] = clean
      }
    }
    base.languageOptions = opts
  }

  if (typeof p.linguaSync === 'object' && p.linguaSync !== null) {
    const ls = p.linguaSync as Partial<{ baseUrl: unknown; token: unknown; autoWriteBack: unknown }>
    base.linguaSync = {
      baseUrl: typeof ls.baseUrl === 'string' && ls.baseUrl.trim() ? ls.baseUrl.trim() : 'https://lingua.prosorp.dpdns.org',
      token: typeof ls.token === 'string' ? ls.token.trim() : '',
      autoWriteBack: typeof ls.autoWriteBack === 'boolean' ? ls.autoWriteBack : true,
    }
  }

  return base
}

function sanitizeLinguaInbox(raw: unknown): Partial<Record<LanguageId, LinguaInboxItem[]>> {
  const out: Partial<Record<LanguageId, LinguaInboxItem[]>> = {}
  if (typeof raw !== 'object' || raw === null) return out
  for (const lang of ALL_LANGUAGE_IDS) {
    const arr = (raw as Record<string, unknown>)[lang]
    if (!Array.isArray(arr)) continue
    const clean: LinguaInboxItem[] = []
    for (const item of arr.slice(0, 80)) {
      if (typeof item !== 'object' || item === null) continue
      const it = item as Partial<LinguaInboxItem>
      if (typeof it.linguaId !== 'string' || typeof it.word !== 'string' || !it.word.trim()) continue
      clean.push({
        linguaId: it.linguaId.trim(),
        word: it.word.trim(),
        surface: typeof it.surface === 'string' && it.surface.trim() ? it.surface.trim() : undefined,
        reading: typeof it.reading === 'string' && it.reading.trim() ? it.reading.trim() : undefined,
        meaning: typeof it.meaning === 'string' ? it.meaning.trim() : '',
        context: typeof it.context === 'string' && it.context.trim() ? it.context.trim() : undefined,
        bookTitle: typeof it.bookTitle === 'string' && it.bookTitle.trim() ? it.bookTitle.trim() : undefined,
        matchedWordId: typeof it.matchedWordId === 'string' ? it.matchedWordId : undefined,
        importedAt: typeof it.importedAt === 'number' && Number.isFinite(it.importedAt) ? it.importedAt : Date.now(),
      })
    }
    if (clean.length > 0) out[lang] = clean
  }
  return out
}

function sanitizeStorageV2(raw: unknown, now = Date.now()): StorageSchemaV2 {
  const fallbackTheme = detectSystemTheme()
  const base = emptyStorageV2(fallbackTheme)
  if (typeof raw !== 'object' || raw === null) return base
  const obj = raw as Partial<StorageSchemaV2>

  base.updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date(now).toISOString()
  base.preferences = sanitizePreferences(obj.preferences, fallbackTheme)

  if (typeof obj.progress === 'object' && obj.progress !== null) {
    for (const lang of ALL_LANGUAGE_IDS) {
      base.progress[lang] = sanitizeProgress((obj.progress as Record<string, unknown>)[lang], now)
    }
  }

  if (Array.isArray(obj.activity)) {
    base.activity = obj.activity.filter(isDayActivity).sort((a, b) => a.date.localeCompare(b.date)).slice(-365)
  }

  if (typeof obj.customDeconstructions === 'object' && obj.customDeconstructions !== null) {
    const cleanCards: Record<string, WordDeconstruction> = {}
    for (const [id, rawCard] of Object.entries(obj.customDeconstructions)) {
      const clean = sanitizeDeconstructionCard(rawCard, id, 'custom')
      if (clean) cleanCards[clean.wordId] = clean
    }
    base.customDeconstructions = cleanCards
  }

  base.linguaInbox = sanitizeLinguaInbox(obj.linguaInbox)

  return base
}

/**
 * Migrate v1 localStorage keys (`typing-trainer:<lang>`, `typing-trainer:activity`,
 * `typing-trainer:daily-goal`, `typing-trainer:theme`) losslessly into StorageSchemaV2.
 * Note: v1 `theme === 'memphis'` is cleanly converted to `'light'`.
 */
export function migrateFromV1(storage: Pick<Storage, 'getItem'> = localStorage, now = Date.now()): StorageSchemaV2 {
  const fallbackTheme = detectSystemTheme()
  const data = emptyStorageV2(fallbackTheme)

  try {
    const v1Theme = storage.getItem(`${V1_PREFIX}:theme`)
    data.preferences.theme = normalizeTheme(v1Theme, fallbackTheme)

    const v1Goal = Number(storage.getItem(`${V1_PREFIX}:daily-goal`))
    if ((DAILY_GOAL_OPTIONS as readonly number[]).includes(v1Goal)) {
      data.preferences.dailyGoal = v1Goal
    }

    for (const lang of ALL_LANGUAGE_IDS) {
      const rawLang = storage.getItem(`${V1_PREFIX}:${lang}`)
      if (!rawLang) continue
      try {
        const parsed = JSON.parse(rawLang) as unknown
        data.progress[lang] = sanitizeProgress(parsed, now)
      } catch {
        // Ignore corrupt single-language record
      }
    }

    const rawActivity = storage.getItem(`${V1_PREFIX}:activity`)
    if (rawActivity) {
      try {
        const parsed = JSON.parse(rawActivity) as unknown
        if (Array.isArray(parsed)) {
          data.activity = parsed.filter(isDayActivity).sort((a, b) => a.date.localeCompare(b.date)).slice(-365)
        }
      } catch {
        // Ignore corrupt activity
      }
    }

    // If no activity log existed in v1, seed from completed level results
    if (data.activity.length === 0) {
      const byDate = new Map<string, DayActivity>()
      for (const lang of ALL_LANGUAGE_IDS) {
        const results = Object.values(data.progress[lang].results)
        for (const r of results) {
          const parsedDate = new Date(r.date)
          const dateStr = Number.isNaN(parsedDate.getTime()) ? todayKey(new Date(now)) : todayKey(parsedDate)
          const cur = byDate.get(dateStr) ?? { date: dateStr, words: 0, sessions: 0, byLang: {} }
          cur.words += WORDS_PER_LEVEL
          cur.sessions += 1
          cur.byLang[lang] = (cur.byLang[lang] ?? 0) + WORDS_PER_LEVEL
          byDate.set(dateStr, cur)
        }
      }
      if (byDate.size > 0) {
        data.activity = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-365)
      }
    }
  } catch {
    // Storage unavailable (e.g. private mode)
  }

  data.updatedAt = new Date(now).toISOString()
  return data
}

/** Load unified v2 storage (auto-migrating from v1 on first run). */
export function loadStorageV2(): StorageSchemaV2 {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return emptyStorageV2('light')
  }
  try {
    const raw = localStorage.getItem(STORAGE_V2_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { schemaVersion?: unknown }
      if (parsed && parsed.schemaVersion === 2) {
        return sanitizeStorageV2(parsed)
      }
    }
  } catch {
    // Fall through to migration
  }
  const migrated = migrateFromV1(localStorage)
  saveStorageV2(migrated)
  return migrated
}

/** Persist unified v2 storage to localStorage. */
export function saveStorageV2(data: StorageSchemaV2): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STORAGE_V2_KEY, JSON.stringify(data))
  } catch {
    // Storage quota exceeded or private browsing — keep running in memory
  }
}

/** Serialize storage to a pretty-printed JSON backup string (stripping sensitive sync tokens). */
export function exportBackupJson(data: StorageSchemaV2): string {
  const sanitized: StorageSchemaV2 = data.preferences.linguaSync?.token
    ? {
        ...data,
        preferences: {
          ...data.preferences,
          linguaSync: { ...data.preferences.linguaSync, token: '' },
        },
      }
    : data
  return JSON.stringify(sanitized, null, 2)
}

/** Parse and validate an imported JSON backup file. */
export function validateAndParseBackup(
  rawJson: string,
): { ok: true; data: StorageSchemaV2 } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return { ok: false, error: 'JSON 格式無效，無法解析備份檔案。' }
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: '備份檔案內容結構不正確。' }
  }
  const obj = parsed as Record<string, unknown>
  if (obj.schemaVersion !== 2) {
    return { ok: false, error: '不支援的備份版本（僅支援 schemaVersion: 2）。' }
  }
  if (typeof obj.progress !== 'object' || obj.progress === null) {
    return { ok: false, error: '備份檔案缺少學習進度資料。' }
  }
  return { ok: true, data: sanitizeStorageV2(parsed) }
}

/** Merge two StorageSchemaV2 snapshots without losing progress from either side. */
export function mergeStorageV2(current: StorageSchemaV2, incoming: StorageSchemaV2): StorageSchemaV2 {
  const merged = emptyStorageV2(current.preferences.theme)
  merged.updatedAt = new Date().toISOString()
  merged.preferences = {
    ...current.preferences,
    languageOptions: {
      ...incoming.preferences.languageOptions,
      ...current.preferences.languageOptions,
    },
  }

  for (const lang of ALL_LANGUAGE_IDS) {
    const a = current.progress[lang]
    const b = incoming.progress[lang]
    const completedLevels = Array.from(new Set([...a.completedLevels, ...b.completedLevels])).sort((x, y) => x - y)

    const results: Record<number, LevelResult> = { ...b.results }
    for (const [k, v] of Object.entries(a.results)) {
      const lvl = Number(k)
      const existing = results[lvl]
      if (!existing || v.date >= existing.date) results[lvl] = v
    }

    const wrongWords: Record<string, number> = { ...b.wrongWords }
    for (const [id, count] of Object.entries(a.wrongWords)) {
      wrongWords[id] = Math.max(wrongWords[id] ?? 0, count)
    }

    const favorites = Array.from(new Set([...a.favorites, ...b.favorites]))

    const srs: Record<string, WordSrsRecord> = { ...b.srs }
    for (const [id, rec] of Object.entries(a.srs)) {
      const other = srs[id]
      if (!other || (rec.lastReviewedAt ?? 0) >= (other.lastReviewedAt ?? 0)) {
        srs[id] = rec
      }
    }

    const mastery: Record<string, number> = { ...b.mastery }
    for (const [id, m] of Object.entries(a.mastery)) {
      mastery[id] = Math.max(mastery[id] ?? 0, m)
    }
    for (const [id, rec] of Object.entries(srs)) {
      mastery[id] = Math.max(mastery[id] ?? 0, rec.mastery)
    }

    const lastPlayed =
      a.lastPlayed && b.lastPlayed
        ? a.lastPlayed >= b.lastPlayed
          ? a.lastPlayed
          : b.lastPlayed
        : a.lastPlayed ?? b.lastPlayed

    merged.progress[lang] = {
      completedLevels,
      results,
      wrongWords,
      totalAnswered: Math.max(a.totalAnswered, b.totalAnswered),
      totalCorrect: Math.max(a.totalCorrect, b.totalCorrect),
      totalSessions: Math.max(a.totalSessions, b.totalSessions),
      lastPlayed,
      mastery,
      favorites,
      srs,
    }
  }

  // Merge activity by date taking the max per day
  const byDate = new Map<string, DayActivity>()
  for (const day of [...incoming.activity, ...current.activity]) {
    const existing = byDate.get(day.date)
    if (!existing) {
      byDate.set(day.date, { ...day, byLang: { ...day.byLang } })
    } else {
      const byLang: Partial<Record<LanguageId, number>> = { ...existing.byLang }
      for (const lang of ALL_LANGUAGE_IDS) {
        const val = Math.max(existing.byLang[lang] ?? 0, day.byLang[lang] ?? 0)
        if (val > 0) byLang[lang] = val
      }
      byDate.set(day.date, {
        date: day.date,
        words: Math.max(existing.words, day.words),
        sessions: Math.max(existing.sessions, day.sessions),
        byLang,
      })
    }
  }
  merged.activity = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-365)

  merged.customDeconstructions = {
    ...(incoming.customDeconstructions ?? {}),
    ...(current.customDeconstructions ?? {}),
  }

  return merged
}
