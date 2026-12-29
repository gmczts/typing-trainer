/**
 * Shared core linguistic & application domain types for Lexicon Typing Trainer.
 *
 * Every language is a self-contained plugin conforming to `LanguagePlugin`.
 * UI components consume only these domain interfaces — zero language-id hardcoding.
 */

export type LanguageId =
  | 'english'
  | 'cantonese'
  | 'wu'
  | 'korean'
  | 'korean-grammar'
  | 'spanish'
  | 'spanish-grammar'
  | 'german'
  | 'german-grammar'
  | 'japanese'
  | 'japanese-vocab'
  | 'chinese'
  | 'poetry'

export const ALL_LANGUAGE_IDS: readonly LanguageId[] = [
  'english',
  'cantonese',
  'wu',
  'korean',
  'korean-grammar',
  'spanish',
  'spanish-grammar',
  'german',
  'german-grammar',
  'japanese',
  'japanese-vocab',
  'chinese',
  'poetry',
] as const

export const WORDS_PER_LEVEL = 10

export function levelCountFor(wordCount: number): number {
  return Math.ceil(wordCount / WORDS_PER_LEVEL)
}

export type Theme = 'light' | 'dark'

/** Practice scaffolding mode:
 *  - guided: shows phonetics & breakdown/keyboard highlight (never leaks full answer in placeholder)
 *  - recall: hides phonetics/breakdown until revealed
 *  - meaning: hides headword & phonetics; prompts by Chinese gloss (+ masked example) for silent L1->L2 production
 *  - dictation: audio-first; hides headword & phonetics until answered or revealed
 */
export type ScaffoldMode = 'guided' | 'recall' | 'meaning' | 'dictation'

/** One typing segment (e.g. one syllable's code & keys). */
export interface TypingSegment {
  label: string
  code: string
  keys?: string[]
}

/** Structured linguistic annotation (contrastive note, minimal pair, usage, tone). */
export interface LinguisticNote {
  kind: 'contrastive' | 'usage' | 'minimal-pair' | 'tone'
  badge: string
  title?: string
  body: string
}

/** One interactive cloze-typing prompt inside a WordDeconstruction card. */
export interface DeconstructionClozeItem {
  /** Short situational cue, e.g. "早餐", "通勤", "決定" */
  scene: string
  /** Text before the blank */
  before: string
  /** Expected target word/phrase to type */
  blank: string
  /** Text after the blank */
  after: string
  /** Optional phonetic reading hint for non-Latin scripts */
  reading?: string
  /** Optional Traditional Chinese translation of the full sentence */
  translation?: string
}

/** Minimalist schematic diagram rendered at the top of a deconstruction card. */
export interface DeconstructionDiagram {
  /** Built-in hand-drawn-style schematic SVG preset ID */
  presetId?: string
  /** Sanitized minimalist line-art inline SVG (used for AI-imported cards) */
  svg?: string
  /** Contrastive caption underneath the diagram, e.g. "get（拿現成的）" */
  caption?: string
}

/** Deep semantic explanation following the 7-layer word-deconstruction method. */
export interface DeconstructionExplanation {
  /** Etymology & cognate roots */
  etymology?: string
  /** Reference-word contrastive anchor */
  contrast?: {
    refWord: string
    /** Core contrastive thesis rendered with a vermilion proofreader underline */
    lead: string
    /** High-frequency collocation walk-throughs derived from the core image */
    body: string
  }
  /** Practical nuance or boundary reminder */
  reminder?: {
    /** Key rule rendered with a vermilion proofreader underline */
    lead: string
    body?: string
  }
}

/**
 * 7-layer semantic word-deconstruction card ("拆詞記憶卡").
 * Links directly to a Lexeme via `wordId` (`${languageId}:${index}`).
 */
export interface WordDeconstruction {
  wordId: string
  /** Optional raw headword for portable JSON imports across devices */
  word?: string
  /** Optional language id hint for portable JSON imports */
  languageId?: LanguageId
  /** Layer 1: One-line core image formula, e.g. "make = 無中生有，造出來" */
  tagline: string
  /** Layer 2: Minimalist visual schema */
  diagram: DeconstructionDiagram
  /** Layer 3: Compressed mental-model equation */
  formula: {
    parts: string[]
    result: string
  }
  /** Layer 4: Primitive physical scene narration */
  primitiveScene: string
  /** Layer 5: Etymology, contrastive anchor, collocations & usage reminder */
  explanation: DeconstructionExplanation
  /** Layer 6: 3 situational fill-in-the-blank typing prompts */
  clozeItems: DeconstructionClozeItem[]
  /** Layer 7: Bilingual punchline hook */
  punchline: {
    target: string
    native: string
  }
  source?: 'builtin' | 'custom' | 'synthesized'
}

/**
 * Semantic representation of a single vocabulary item or grammar pattern.
 * Precomputed by each language plugin from its raw JSON corpus.
 */
export interface Lexeme {
  /** Stable id: `${languageId}:${index}` */
  id: string
  /** 0-based index in the language's word list */
  index: number
  /** 1-based level number */
  level: number
  /** 1-based position within the level */
  positionInLevel: number
  /** Semantic curriculum unit id (e.g. 'n5', 'hsk-1', 'core-500') */
  unitId: string
  /** Written form & script metadata */
  script: {
    text: string
    /** BCP-47 language tag for proper font glyph selection (e.g. zh-HK, ko, ja, es, zh-CN) */
    lang: string
    /** Disambiguation tag for homographs (e.g. Japanese grammar senses) */
    senseTag?: string
  }
  /** Phonetic transcriptions */
  phonetics: {
    primary?: string
    primaryKind?: string
    secondary?: string
    secondaryKind?: string
  }
  /** Semantic glosses & part of speech */
  glosses: {
    primary?: string
    secondary?: string
    pos?: { raw: string; label: string }
  }
  /** Optional contextual example sentence */
  example?: {
    text: string
    reading?: string
    translation?: string
  }
  /** Optional linguistic note (contrastive, minimal pair, usage, tone) */
  linguisticNote?: LinguisticNote
  /** Typing evaluation & display metadata */
  typing: {
    /** Canonical normalized target string */
    canonical: string
    /** Human-readable expected answer shown when revealing or reviewing */
    displayAnswer: string
    /** Optional strict target (e.g. toned SGPB, strict accents, numbered pinyin) */
    strictAnswer?: string
    /** Human-readable keystroke/phoneme breakdown (e.g. "G+A Z+B" or "ㄱ ㅗ ㅏ [R H K]") */
    breakdown?: string
    /** Optional per-syllable/per-character segments for live alignment */
    segments?: TypingSegment[]
  }
  /** Lower-cased concatenated text for fast single-pass dictionary search */
  searchText: string
}

/** Semantic grouping of levels (e.g. JLPT N5–N1, HSK 1–7, frequency tiers). */
export interface CurriculumUnit {
  id: string
  title: string
  subtitle?: string
  levelStart: number
  levelEnd: number
  count: number
}

/** Next physical key hint for the interactive keyboard. */
export interface KeyStrokeHint {
  key: string
  shift?: boolean
  label?: string
}

/** Live evaluation result for a user's current typing input. */
export interface EvaluationResult {
  status: 'match' | 'prefix' | 'mismatch'
  matchedLength: number
  targetLength: number
  expectedKeys?: KeyStrokeHint[]
  /** Non-blocking orthographic reminder (e.g. Spanish relaxed accent mode) */
  softNotice?: string
}

/** Declarative per-language practice option choice. */
export interface LanguageOptionChoice {
  value: string
  label: string
  description?: string
}

/** Declarative per-language practice option (eliminates adapter.id checks in UI). */
export interface LanguageOptionDef {
  id: string
  label: string
  choices: LanguageOptionChoice[]
  defaultValue: string
}

/** One key cap label set on an interactive QWERTY keyboard. */
export interface KeyboardKeyCap {
  top?: string
  bottom?: string
  /** Optional explicit 1–2 line final layout for per-final color-coded keycaps (e.g. ["yun un", "yut ut"]). */
  bottomLines?: string[]
  shift?: string
}

/** Declarative keyboard capability profile for a language plugin. */
export interface KeyboardProfile {
  kind: 'qwerty-dual' | 'qwerty-jamo' | 'accent-bar' | 'none'
  caps?: Record<string, KeyboardKeyCap>
  /** When set on `qwerty-dual`, colors each final by usage tier with adjacent anti-collision. */
  finalColorFamily?: 'cantonese' | 'mandarin'
  accentKeys?: string[]
  referenceImageUrl?: string
  referenceImageAlt?: string
  legend?: string
}

/** One key entry in the language's reference keymap table. */
export interface KeyInfo {
  key: string
  label: string
  sounds: string[]
  note?: string
}

export interface KeymapGroup {
  title: string
  subtitle?: string
  keys: KeyInfo[]
}

/** One key-memory / phonology flashcard. */
export interface KeyCard {
  key: string
  title: string
  body: string
  examples: { word: string; code: string }[]
}

/** Diacritic / accent guide entry (e.g. Spanish). */
export interface AccentGuideEntry {
  plain: string
  accented: string[]
  note: string
}

/** Full language plugin interface. */
export interface LanguagePlugin {
  id: LanguageId
  name: string
  /** Single native character/glyph emblem for cards & headers (e.g. 粵, 한, Ñ, あ, 拼) */
  nativeEmblem: string
  englishName: string
  tagline: string
  color: string
  /** BCP-47 speech synthesis locale (e.g. zh-HK, ko-KR, es-ES, ja-JP, zh-CN) */
  speechLang: string
  isStub: boolean
  words: Lexeme[]
  units: CurriculumUnit[]
  inputProps: {
    inputMode?: 'text' | 'search'
    autoCapitalize?: 'off' | 'none' | 'sentences'
    autoCorrect?: 'off' | 'on'
    spellCheck?: boolean
    lang?: string
  }
  options?: LanguageOptionDef[]
  defaultOptions?: Record<string, string>
  evaluate(input: string, word: Lexeme, options?: Record<string, string>): EvaluationResult
  matches(input: string, word: Lexeme, options?: Record<string, string>): boolean
  keyboardProfile: KeyboardProfile
  keymapGroups: KeymapGroup[]
  keyCards: KeyCard[]
  accentGuide?: AccentGuideEntry[]
  /** Optional option-aware resolvers for plugins whose encoding or keyboard changes with options. */
  resolveTyping?(word: Lexeme, options?: Record<string, string>): Lexeme['typing']
  resolveSpeechLang?(options?: Record<string, string>): string
  resolveKeyboardProfile?(options?: Record<string, string>): KeyboardProfile
  resolveKeymapGroups?(options?: Record<string, string>): KeymapGroup[]
  resolveKeyCards?(options?: Record<string, string>): KeyCard[]
}

/** Compatibility alias for `LanguagePlugin`. */
export type LanguageAdapter = LanguagePlugin

/** Spaced repetition review rating. */
export type SrsQuality = 'again' | 'hard' | 'good' | 'easy'

/** Supported spaced repetition scheduling algorithms. */
export type SrsAlgorithm = 'fsrs' | 'sm2'

/** Compact serialized FSRS-6 card state (stored alongside legacy SM-2 fields for lossless switching). */
export interface FsrsCardState {
  /** Stability in days */
  s: number
  /** Difficulty (1..10) */
  d: number
  /** Elapsed days since previous review */
  el: number
  /** Scheduled days for current interval */
  sd: number
  /** Current learning step index */
  ls: number
  /** FSRS card state: 0 New, 1 Learning, 2 Review, 3 Relearning */
  st: 0 | 1 | 2 | 3
}

/** Per-word spaced repetition scheduling record. */
export interface WordSrsRecord {
  ease: number
  intervalDays: number
  reps: number
  lapses: number
  /** Epoch milliseconds when this word is next due for review */
  dueAt: number
  /** Epoch milliseconds of the last review */
  lastReviewedAt?: number
  /** 0 unseen, 1 learning, 2 familiar, 3 mastered */
  mastery: 0 | 1 | 2 | 3
  /** Optional FSRS-6 scheduling state */
  fsrs?: FsrsCardState
}

/** Stored summary of a completed level. */
export interface LevelResult {
  level: number
  accuracy: number // 0..1
  errors: number
  seconds: number
  wpm?: number
  date: string // ISO timestamp
  wrongWordIds: string[]
}

/** Per-language persisted learning progress. */
export interface LanguageProgress {
  completedLevels: number[]
  results: Record<number, LevelResult>
  wrongWords: Record<string, number>
  totalAnswered: number
  totalCorrect: number
  totalSessions: number
  lastPlayed: string | null
  /** Mirrors mastery level (0..3) for quick lookup alongside SRS */
  mastery: Record<string, number>
  favorites: string[]
  srs: Record<string, WordSrsRecord>
}

/** Daily practice log entry. */
export interface DayActivity {
  /** Local date, yyyy-mm-dd */
  date: string
  words: number
  sessions: number
  byLang: Partial<Record<LanguageId, number>>
}

/** Headword font scale in PracticeScreen. */
export type HeadwordScale = 'normal' | 'large' | 'xlarge'

/** Optional Lingua flywheel sync settings (token is stripped on JSON export). */
export interface LinguaSyncConfig {
  baseUrl: string
  token: string
  autoWriteBack: boolean
}

/** One vocabulary item imported from Lingua into Lexicon Press. */
export interface LinguaInboxItem {
  /** Lingua vocab.id for SM-2 write-back */
  linguaId: string
  /** Headword / lemma */
  word: string
  /** Optional surface form if different from lemma */
  surface?: string
  /** Reading or phonetic transcription */
  reading?: string
  /** Traditional Chinese or brief meaning */
  meaning: string
  /** Original context sentence from the book */
  context?: string
  /** Source book title */
  bookTitle?: string
  /** Matched Lexicon Press wordId (if found in built-in corpus) */
  matchedWordId?: string
  importedAt: number
}

/** Global user preferences. */
export interface AppPreferences {
  theme: Theme
  dailyGoal: number
  scaffoldMode: ScaffoldMode
  autoSpeak: boolean
  speechRate: number
  /** Play subtle Web Audio chimes on correct / error / level complete */
  soundEffects: boolean
  /** Auto-advance delay after a correct answer in milliseconds (80 | 220 | 450) */
  autoAdvanceMs: number
  /** Headword typography scale on practice cards */
  headwordScale: HeadwordScale
  /** Show contextual example sentences on practice cards */
  showExamples: boolean
  /** Show secondary phonetics (e.g. Mandarin pinyin on Cantonese cards, HSK badge) */
  showSecondaryPhonetics: boolean
  /** Expand linguistic notes (koNote, minimal pairs) by default */
  autoExpandNotes: boolean
  /** Disable shake/pop/flip animations regardless of OS setting */
  reduceMotion: boolean
  /** Spaced repetition scheduler algorithm (default: FSRS-6) */
  srsAlgorithm?: SrsAlgorithm
  languageOptions: Partial<Record<LanguageId, Record<string, string>>>
  /** Optional Lingua cross-app sync configuration */
  linguaSync?: LinguaSyncConfig
}

/** Unified v2 persistence schema stored in localStorage and exported as JSON backup. */
export interface StorageSchemaV2 {
  schemaVersion: 2
  updatedAt: string
  preferences: AppPreferences
  progress: Record<LanguageId, LanguageProgress>
  activity: DayActivity[]
  /** User-imported or customized 7-layer word deconstruction cards keyed by Lexeme.id */
  customDeconstructions?: Record<string, WordDeconstruction>
  /** Vocabulary inbox synced from Lingua per language */
  linguaInbox?: Partial<Record<LanguageId, LinguaInboxItem[]>>
}

export function emptyProgress(): LanguageProgress {
  return {
    completedLevels: [],
    results: {},
    wrongWords: {},
    totalAnswered: 0,
    totalCorrect: 0,
    totalSessions: 0,
    lastPlayed: null,
    mastery: {},
    favorites: [],
    srs: {},
  }
}

export function defaultPreferences(theme: Theme = 'light'): AppPreferences {
  return {
    theme,
    dailyGoal: 20,
    scaffoldMode: 'guided',
    autoSpeak: false,
    speechRate: 1,
    soundEffects: false,
    autoAdvanceMs: 220,
    headwordScale: 'normal',
    showExamples: true,
    showSecondaryPhonetics: true,
    autoExpandNotes: false,
    reduceMotion: false,
    srsAlgorithm: 'fsrs',
    languageOptions: {},
  }
}

export function emptyStorageV2(theme: Theme = 'light'): StorageSchemaV2 {
  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    preferences: defaultPreferences(theme),
    progress: {
      english: emptyProgress(),
      cantonese: emptyProgress(),
      wu: emptyProgress(),
      korean: emptyProgress(),
      'korean-grammar': emptyProgress(),
      spanish: emptyProgress(),
      'spanish-grammar': emptyProgress(),
      german: emptyProgress(),
      'german-grammar': emptyProgress(),
      japanese: emptyProgress(),
      'japanese-vocab': emptyProgress(),
      chinese: emptyProgress(),
      poetry: emptyProgress(),
    },
    activity: [],
    customDeconstructions: {},
    linguaInbox: {},
  }
}
