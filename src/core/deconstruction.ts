/**
 * Core engine for 7-layer word deconstruction cards ("拆詞記憶卡"):
 * - Whitelist SVG sanitizer (safe for AI-generated inline SVGs in both browser & Node)
 * - Schema validator & portable JSON importer (supports wordId or headword lookup)
 * - Graceful auto-synthesizer for any Lexeme without a curated card
 * - Curated Traditional Chinese AI prompt generator
 */

import type {
  DeconstructionClozeItem,
  LanguagePlugin,
  Lexeme,
  WordDeconstruction,
} from './types'

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'marker',
])

const ALLOWED_SVG_ATTRS = new Set([
  'viewbox',
  'width',
  'height',
  'xmlns',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'fill-opacity',
  'opacity',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'transform',
  'text-anchor',
  'dominant-baseline',
  'font-size',
  'font-family',
  'font-weight',
  'font-style',
  'letter-spacing',
  'id',
  'marker-end',
  'marker-start',
  'markerwidth',
  'markerheight',
  'refx',
  'refy',
  'orient',
  'markerunits',
])

const DARK_INK_VALUES = new Set([
  '#000',
  '#000000',
  '#111',
  '#111111',
  '#1a1a1a',
  '#1f1b16',
  '#222',
  '#222222',
  '#333',
  '#333333',
  'black',
])

const BRAND_RED_VALUES = new Set([
  '#c9381f',
  '#d9381e',
  '#d63842',
  '#c0392b',
  '#e03c31',
  '#b83814',
  '#ed5126',
  '#cc3322',
  'red',
])

function normalizeColorAttr(attrName: string, rawVal: string): string {
  const val = rawVal.trim()
  if (attrName !== 'stroke' && attrName !== 'fill') return val
  const lower = val.toLowerCase()
  if (DARK_INK_VALUES.has(lower)) return 'currentColor'
  if (BRAND_RED_VALUES.has(lower)) return 'var(--brand, #c9381f)'
  return val
}

function isSafeAttrValue(attrName: string, rawVal: string): boolean {
  const lower = rawVal.trim().toLowerCase()
  if (!lower) return true
  if (lower.includes('javascript:') || lower.includes('data:') || lower.includes('expression(')) {
    return false
  }
  // Allow internal marker references like url(#arrow) only; block external URLs
  if (lower.includes('url(')) {
    return /^url\(#[-a-z0-9_]+\)$/i.test(lower)
  }
  if (attrName === 'id') {
    return /^[a-zA-Z_][-a-zA-Z0-9_]*$/.test(rawVal.trim())
  }
  return true
}

/**
 * Strictly sanitize an inline SVG string using a tag & attribute whitelist.
 * Works identically in browser and Node (Vitest) without relying on DOMParser.
 * Returns null if the input does not contain a valid `<svg>...</svg>` root.
 */
export function sanitizeDeconstructionSvg(raw: string): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  const svgMatch = trimmed.match(/<svg[\s\S]*<\/svg>/i)
  if (!svgMatch) return null

  let source = svgMatch[0]
  // Strip comments and dangerous container blocks with their contents first
  source = source.replace(/<!--[\s\S]*?-->/g, '')
  source = source.replace(
    /<(script|style|foreignObject|iframe|object|embed|image|use|animate|set)[\s\S]*?<\/\1>/gi,
    '',
  )
  source = source.replace(
    /<(script|style|foreignObject|iframe|object|embed|image|use|animate|set)\b[^>]*\/?>/gi,
    '',
  )

  // Rebuild tokens tag-by-tag against whitelist
  let hasRootSvg = false
  const out = source.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (full, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase()
    if (!ALLOWED_SVG_TAGS.has(tag)) return ''
    if (slash) return `</${tag}>`

    const selfClosing = /\/\s*$/.test(rawAttrs)
    const attrSource = selfClosing ? rawAttrs.replace(/\/\s*$/, '') : rawAttrs
    const cleanAttrs: string[] = []
    let hasViewBox = false

    const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_.:]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
    let m: RegExpExecArray | null
    while ((m = attrRegex.exec(attrSource)) !== null) {
      const attrNameRaw = m[1]
      const attrName = attrNameRaw.toLowerCase()
      const attrVal = m[2] ?? m[3] ?? ''
      if (attrName.startsWith('on')) continue
      if (!ALLOWED_SVG_ATTRS.has(attrName)) continue
      if (!isSafeAttrValue(attrName, attrVal)) continue

      const canonicalName =
        attrName === 'viewbox'
          ? 'viewBox'
          : attrName === 'markerwidth'
            ? 'markerWidth'
            : attrName === 'markerheight'
              ? 'markerHeight'
              : attrName === 'refx'
                ? 'refX'
                : attrName === 'refy'
                  ? 'refY'
                  : attrName === 'markerunits'
                    ? 'markerUnits'
                    : attrName

      if (canonicalName === 'viewBox') hasViewBox = true
      const finalVal = normalizeColorAttr(attrName, attrVal).replace(/"/g, '&quot;')
      cleanAttrs.push(`${canonicalName}="${finalVal}"`)
    }

    if (tag === 'svg') {
      hasRootSvg = true
      if (!hasViewBox) {
        cleanAttrs.push('viewBox="0 0 320 120"')
      }
      if (!cleanAttrs.some((a) => a.startsWith('xmlns='))) {
        cleanAttrs.push('xmlns="http://www.w3.org/2000/svg"')
      }
    }

    void full
    const attrStr = cleanAttrs.length > 0 ? ` ${cleanAttrs.join(' ')}` : ''
    return selfClosing ? `<${tag}${attrStr} />` : `<${tag}${attrStr}>`
  })

  if (!hasRootSvg || !out.includes('<svg') || !out.includes('</svg>')) {
    return null
  }
  return out.trim()
}

function asTrimmedString(v: unknown, maxLen = 600): string | undefined {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  if (!s) return undefined
  return s.slice(0, maxLen)
}

function sanitizeClozeItems(raw: unknown): DeconstructionClozeItem[] {
  if (!Array.isArray(raw)) return []
  const items: DeconstructionClozeItem[] = []
  for (const entry of raw.slice(0, 6)) {
    if (typeof entry !== 'object' || entry === null) continue
    const e = entry as Record<string, unknown>
    const scene = asTrimmedString(e.scene, 40) ?? '情境'
    const blank = asTrimmedString(e.blank, 80)
    if (!blank) continue
    const before = typeof e.before === 'string' ? e.before.slice(0, 200) : ''
    const after = typeof e.after === 'string' ? e.after.slice(0, 200) : ''
    const reading = asTrimmedString(e.reading, 120)
    const translation = asTrimmedString(e.translation, 200)
    items.push({
      scene,
      before,
      blank,
      after,
      ...(reading ? { reading } : {}),
      ...(translation ? { translation } : {}),
    })
  }
  return items
}

/** Validate and sanitize a single WordDeconstruction object. */
export function sanitizeDeconstructionCard(
  raw: unknown,
  fallbackWordId?: string,
  sourceOverride?: WordDeconstruction['source'],
): WordDeconstruction | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>

  const wordId = asTrimmedString(r.wordId, 120) ?? fallbackWordId
  if (!wordId) return null

  const tagline = asTrimmedString(r.tagline, 120)
  const primitiveScene = asTrimmedString(r.primitiveScene, 600)
  if (!tagline || !primitiveScene) return null

  // Formula
  const rawFormula = (typeof r.formula === 'object' && r.formula !== null
    ? r.formula
    : {}) as Record<string, unknown>
  const parts = Array.isArray(rawFormula.parts)
    ? rawFormula.parts
        .map((p) => asTrimmedString(p, 60))
        .filter((p): p is string => Boolean(p))
        .slice(0, 5)
    : []
  const result = asTrimmedString(rawFormula.result, 80) ?? tagline

  // Diagram
  const rawDiagram = (typeof r.diagram === 'object' && r.diagram !== null
    ? r.diagram
    : {}) as Record<string, unknown>
  const presetId = asTrimmedString(rawDiagram.presetId, 64)
  const rawSvg = typeof rawDiagram.svg === 'string' ? sanitizeDeconstructionSvg(rawDiagram.svg) : null
  const caption = asTrimmedString(rawDiagram.caption, 80)

  // Explanation
  const rawExpl = (typeof r.explanation === 'object' && r.explanation !== null
    ? r.explanation
    : {}) as Record<string, unknown>
  const etymology = asTrimmedString(rawExpl.etymology, 500)

  let contrast: WordDeconstruction['explanation']['contrast']
  if (typeof rawExpl.contrast === 'object' && rawExpl.contrast !== null) {
    const c = rawExpl.contrast as Record<string, unknown>
    const refWord = asTrimmedString(c.refWord, 60)
    const lead = asTrimmedString(c.lead, 240)
    const body = asTrimmedString(c.body, 600)
    if (refWord && lead) {
      contrast = { refWord, lead, body: body ?? '' }
    }
  }

  let reminder: WordDeconstruction['explanation']['reminder']
  if (typeof rawExpl.reminder === 'object' && rawExpl.reminder !== null) {
    const rem = rawExpl.reminder as Record<string, unknown>
    const lead = asTrimmedString(rem.lead, 240)
    const body = asTrimmedString(rem.body, 400)
    if (lead) {
      reminder = { lead, ...(body ? { body } : {}) }
    }
  }

  // Cloze items
  const clozeItems = sanitizeClozeItems(r.clozeItems)
  if (clozeItems.length === 0) return null

  // Punchline
  const rawPunch = (typeof r.punchline === 'object' && r.punchline !== null
    ? r.punchline
    : {}) as Record<string, unknown>
  const target = asTrimmedString(rawPunch.target, 240)
  const native = asTrimmedString(rawPunch.native, 240)
  if (!target && !native) return null

  const word = asTrimmedString(r.word, 80)
  const source =
    sourceOverride ??
    (r.source === 'builtin' || r.source === 'custom' || r.source === 'synthesized'
      ? r.source
      : 'custom')

  return {
    wordId,
    ...(word ? { word } : {}),
    tagline,
    diagram: {
      ...(presetId ? { presetId } : {}),
      ...(rawSvg ? { svg: rawSvg } : {}),
      ...(caption ? { caption } : {}),
    },
    formula: {
      parts: parts.length > 0 ? parts : [tagline],
      result,
    },
    primitiveScene,
    explanation: {
      ...(etymology ? { etymology } : {}),
      ...(contrast ? { contrast } : {}),
      ...(reminder ? { reminder } : {}),
    },
    clozeItems,
    punchline: {
      target: target ?? native ?? '',
      native: native ?? target ?? '',
    },
    source,
  }
}

export interface ParseDeconstructionsResult {
  ok: true
  cards: WordDeconstruction[]
  warnings: string[]
}

export interface ParseDeconstructionsError {
  ok: false
  error: string
}

/**
 * Parse and validate user-pasted JSON (single card object or array of cards).
 * Automatically resolves `word` -> `wordId` against the active language plugin when `wordId` is omitted.
 */
export function validateAndParseDeconstructions(
  rawJson: string,
  plugin: LanguagePlugin,
): ParseDeconstructionsResult | ParseDeconstructionsError {
  let parsed: unknown
  try {
    // Strip optional markdown code fences (```json ... ```) for smooth paste from AI chats
    const cleaned = rawJson
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
    parsed = JSON.parse(cleaned)
  } catch {
    return { ok: false, error: 'JSON 格式無效，請確認已完整複製 AI 輸出的 JSON 內容。' }
  }

  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { cards?: unknown }).cards)
      ? ((parsed as { cards: unknown[] }).cards)
      : [parsed]

  if (list.length === 0) {
    return { ok: false, error: 'JSON 陣列為空，找不到可匯入的拆詞卡。' }
  }

  const byId = new Map<string, Lexeme>()
  const byHeadword = new Map<string, Lexeme>()
  for (const w of plugin.words) {
    byId.set(w.id, w)
    const norm = w.script.text.trim().toLowerCase()
    if (!byHeadword.has(norm)) byHeadword.set(norm, w)
  }

  const cards: WordDeconstruction[] = []
  const warnings: string[] = []

  list.forEach((entry, idx) => {
    if (typeof entry !== 'object' || entry === null) {
      warnings.push(`第 ${idx + 1} 筆不是有效物件，已略過。`)
      return
    }
    const obj = entry as Record<string, unknown>
    let resolvedId = typeof obj.wordId === 'string' ? obj.wordId.trim() : ''

    if (!resolvedId || !byId.has(resolvedId)) {
      const headword = typeof obj.word === 'string' ? obj.word.trim().toLowerCase() : ''
      const matched = headword ? byHeadword.get(headword) : undefined
      if (matched) {
        resolvedId = matched.id
      }
    }

    if (!resolvedId) {
      warnings.push(`第 ${idx + 1} 筆缺少有效的 wordId 或對應詞頭（word），已略過。`)
      return
    }

    const clean = sanitizeDeconstructionCard(obj, resolvedId, 'custom')
    if (!clean) {
      warnings.push(`第 ${idx + 1} 筆缺少必要欄位（tagline、primitiveScene、clozeItems 或 punchline），已略過。`)
      return
    }

    if (!byId.has(clean.wordId)) {
      warnings.push(`「${clean.word ?? clean.wordId}」不在目前語言（${plugin.name}）詞庫中，仍已保留 wordId。`)
    }

    cards.push(clean)
  })

  if (cards.length === 0) {
    return {
      ok: false,
      error: warnings[0] ?? '沒有任何項目通過拆詞卡格式檢查。',
    }
  }

  return { ok: true, cards, warnings }
}

/**
 * Automatically split a Lexeme's example sentence into a fill-in-the-blank cloze item
 * when no curated deconstruction card exists.
 */
function buildFallbackCloze(word: Lexeme): DeconstructionClozeItem[] {
  const target = word.script.text.trim()
  const exampleText = word.example?.text?.trim()
  if (exampleText && target) {
    const lowerEx = exampleText.toLowerCase()
    const lowerTarget = target.toLowerCase()
    const pos = lowerEx.indexOf(lowerTarget)
    if (pos >= 0) {
      return [
        {
          scene: '例句實戰',
          before: exampleText.slice(0, pos),
          blank: exampleText.slice(pos, pos + target.length),
          after: exampleText.slice(pos + target.length),
          reading: word.example?.reading,
          translation: word.example?.translation,
        },
      ]
    }
  }

  return [
    {
      scene: '詞條拼寫',
      before: word.glosses.primary ? `「${word.glosses.primary}」→ ` : '輸入詞條：',
      blank: target,
      after: '',
      reading: word.phonetics.primary,
      translation: word.glosses.secondary,
    },
  ]
}

/**
 * Gracefully synthesize a 7-layer card from any existing Lexeme so every one of
 * the 34,855+ words in Lexicon Press has a consistent, interactive deconstruction view.
 */
export function synthesizeDeconstruction(word: Lexeme, plugin: LanguagePlugin): WordDeconstruction {
  const gloss = word.glosses.primary || word.glosses.secondary || word.typing.displayAnswer
  const posLabel = word.glosses.pos?.label
  const phonetic = word.phonetics.primary

  const parts: string[] = []
  if (posLabel) parts.push(posLabel)
  if (phonetic) parts.push(phonetic)
  if (parts.length === 0) parts.push(plugin.name)

  const sceneText = word.example?.text
    ? `在真實語境「${word.example.text}」中感受 ${word.script.text} 的核心位置${
        word.example.translation ? `（${word.example.translation}）` : ''
      }。尚未建立手繪意象拆詞卡，可點擊右上角「擴充詞卡」一鍵複製專屬 AI Prompt 補完。`
    : `此詞目前由 ${plugin.name} 辭典資料自動合成。核心釋義為「${gloss}」，可先透過下方互動填空鞏固拼寫，再隨時用 AI 拆詞 Prompt 補完專屬意象圖。`

  return {
    wordId: word.id,
    word: word.script.text,
    languageId: plugin.id,
    tagline: `${word.script.text} = ${gloss}`,
    diagram: {
      presetId: 'generic-focus',
      caption: posLabel ? `${plugin.name} · ${posLabel}` : plugin.name,
    },
    formula: {
      parts,
      result: `${gloss} → ${word.script.text}`,
    },
    primitiveScene: sceneText,
    explanation: {
      ...(word.linguisticNote
        ? {
            reminder: {
              lead: `${word.linguisticNote.badge}${word.linguisticNote.title ? `：${word.linguisticNote.title}` : ''}`,
              body: word.linguisticNote.body,
            },
          }
        : {}),
      ...(word.glosses.secondary && word.glosses.secondary !== gloss
        ? {
            etymology: `延伸釋義：${word.glosses.secondary}`,
          }
        : {}),
    },
    clozeItems: buildFallbackCloze(word),
    punchline: {
      target: word.example?.text || `${word.script.text} (${word.typing.displayAnswer})`,
      native: `${word.script.text}，核心意思是「${gloss}」。`,
    },
    source: 'synthesized',
  }
}

/**
 * Generate a ready-to-paste Traditional Chinese AI prompt for producing new
 * 7-layer word deconstruction cards with minimalist line-art SVGs.
 */
export function buildDeconstructionPrompt(params: {
  plugin: LanguagePlugin
  words: string[]
  focusLexeme?: Lexeme
}): string {
  const { plugin, words, focusLexeme } = params
  const wordList =
    words.length > 0
      ? words.join('、')
      : focusLexeme
        ? `${focusLexeme.script.text}（wordId: ${focusLexeme.id}，讀音：${focusLexeme.phonetics.primary ?? '—'}，釋義：${focusLexeme.glosses.primary ?? '—'}）`
        : 'make、know、take'

  const exampleWordId = focusLexeme?.id ?? `${plugin.id}:0`
  const exampleHeadword = focusLexeme?.script.text ?? 'make'

  return `請為以下【${plugin.name}（${plugin.englishName}）】詞彙製作「7 層意象拆詞記憶卡」，全程使用**繁體中文（臺灣用語）**，並嚴格只輸出合法的 JSON 陣列（不要加上多餘解說文字）。

目標詞彙：${wordList}

### 內容心法要求
1. **tagline**：一句白話核心意象，例如「make = 無中生有，造出來」。
2. **formula**：把詞義壓縮成「條件 A + 條件 B = 結果」的心智公式。
3. **primitiveScene**（原始畫面）：2–4 句極具畫面感的物理空間描寫（不要背字典條列）。
4. **explanation**：
   - \`etymology\`：簡短詞源或同根字脈絡。
   - \`contrast\`：選一個最容易混淆或方向相反的參照詞（如 make vs get、know vs think、take vs give）；\`lead\` 是一句直擊本質的對比句（介面會畫上朱紅細底線），\`body\` 用同一個核心意象串起 3–4 個高頻片語。
   - \`reminder\`：一句最關鍵的辨析提醒（\`lead\` 會畫上朱紅細底線）。
5. **clozeItems**（生活填空）：3 題不同日常場景的極簡填空句，\`blank\` 必須精準填目標詞本身（方便打字判定）。
6. **punchline**（一語道破）：一句極白話目標語金句 ＋ 一句繁體中文翻譯。
7. **diagram.svg**（極簡火柴人／幾何意象圖）：
   - 嚴格使用 \`<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg">...</svg>\`。
   - **僅限極簡線條**（\`stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"\`）。
   - **單一強調色**：僅核心動作箭頭或關鍵狀態點用 \`#c9381f\`（校對朱紅）；用 \`stroke-dasharray="4 3"\` 表示未成形／思考中。
   - 禁止使用 \`<script>\`、\`<style>\`、\`<foreignObject>\` 或任何外連圖片。

### 輸出 JSON 格式範本
\`\`\`json
[
  {
    "wordId": "${exampleWordId}",
    "word": "${exampleHeadword}",
    "tagline": "一句話核心意象",
    "diagram": {
      "svg": "<svg viewBox=\\"0 0 320 120\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>",
      "caption": "參照詞（對比說明）"
    },
    "formula": {
      "parts": ["要素一", "要素二"],
      "result": "核心結果"
    },
    "primitiveScene": "2–4 句原始物理畫面描寫。",
    "explanation": {
      "etymology": "詞源與同源脈絡。",
      "contrast": {
        "refWord": "參照詞",
        "lead": "用一句話劃清目標詞與參照詞的界線。",
        "body": "用同一個核心意象解釋 3–4 個高頻片語。"
      },
      "reminder": {
        "lead": "一句關鍵使用提醒。",
        "body": "補充辨析。"
      }
    },
    "clozeItems": [
      { "scene": "場景一", "before": "前文 ", "blank": "${exampleHeadword}", "after": " 後文。", "translation": "繁中句意" },
      { "scene": "場景二", "before": "前文 ", "blank": "${exampleHeadword}", "after": " 後文。", "translation": "繁中句意" },
      { "scene": "場景三", "before": "前文 ", "blank": "${exampleHeadword}", "after": " 後文。", "translation": "繁中句意" }
    ],
    "punchline": {
      "target": "Simple target-language core definition.",
      "native": "一句道破的繁體中文核心意象。"
    }
  }
]
\`\`\`
`
}
