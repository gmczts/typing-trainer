/**
 * High-DPI archival poster exporter (PNG) for 7-layer WordDeconstruction cards.
 *
 * Renders the complete card onto an offscreen 2x Canvas in pure client-side JS
 * (zero third-party dependencies, offline-ready), faithfully reproducing the
 * Lichen Warm Precision × Lexicon Press aesthetic:
 * - Warm archival paper or dark charcoal ground
 * - Minimalist vector SVG schematic rasterized crisply at 2x DPI
 * - Serif headword, formula, IPA/phonetics, vermilion rule, primitive scene,
 *   etymology & underlined contrastive prose, cloze examples, and bilingual punchline.
 */

import type { LanguagePlugin, Lexeme, Theme, WordDeconstruction } from './types'
import { renderDiagramPreset } from '../data/deconstructions/svgPresets'

interface PosterPalette {
  bg: string
  ink: string
  muted: string
  subtle: string
  brand: string
  brandLine: string
  divider: string
}

const LIGHT_PALETTE: PosterPalette = {
  bg: '#faf6ee',
  ink: '#1f1b16',
  muted: '#5c5348',
  subtle: '#8b8174',
  brand: '#c9381f',
  brandLine: 'rgba(201, 56, 31, 0.52)',
  divider: 'rgba(31, 27, 22, 0.10)',
}

const DARK_PALETTE: PosterPalette = {
  bg: '#181613',
  ink: '#f0eae0',
  muted: '#b5ada0',
  subtle: '#877f73',
  brand: '#ff7052',
  brandLine: 'rgba(255, 112, 82, 0.55)',
  divider: 'rgba(240, 234, 224, 0.12)',
}

const FONT_SERIF = '"Noto Serif TC", "Songti TC", Georgia, serif'
const FONT_SANS = '"Atkinson Hyperlegible", "Noto Sans TC", "PingFang TC", system-ui, sans-serif'
const FONT_MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace'

/** Wrap mixed CJK + Latin text accurately using canvas `measureText`. */
function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  const paragraphs = text.split('\n')

  for (const para of paragraphs) {
    if (!para) {
      lines.push('')
      continue
    }
    let current = ''
    // Split into Latin words (keeping trailing space) or individual CJK/punctuation chars
    const tokens = para.match(/[A-Za-z0-9'’-]+(?:\s+|[.,!?;:]?)|\s+|./gu) ?? [para]
    for (const token of tokens) {
      const candidate = current + token
      if (current && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current.trimEnd())
        current = token.trimStart()
      } else {
        current = candidate
      }
    }
    if (current.trimEnd()) {
      lines.push(current.trimEnd())
    }
  }
  return lines
}

function resolveSvgMarkup(card: WordDeconstruction, word: Lexeme, palette: PosterPalette): string {
  const raw =
    card.diagram.svg ??
    renderDiagramPreset(card.diagram.presetId ?? 'generic-focus', {
      label: word.script.text,
      contrastLabel: card.diagram.caption,
    })

  return raw
    .replace(/var\(--brand,\s*#[0-9a-fA-F]{3,8}\)/g, palette.brand)
    .replace(/var\(--brand\)/g, palette.brand)
    .replace(/currentColor/g, palette.ink)
}

function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const encoded = encodeURIComponent(svgMarkup)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = `data:image/svg+xml;charset=utf-8,${encoded}`
  })
}

export interface ExportPosterOptions {
  card: WordDeconstruction
  word: Lexeme
  plugin: LanguagePlugin
  theme: Theme
}

/**
 * Render the card to a crisp 2x Retina PNG Blob suitable for downloading or sharing.
 */
export async function renderDeconstructionPosterBlob({
  card,
  word,
  plugin,
  theme,
}: ExportPosterOptions): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready.catch(() => undefined)
  }

  const palette = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE
  const width = 580
  const padX = 52
  const contentW = width - padX * 2
  const dpr = 2

  const svgMarkup = resolveSvgMarkup(card, word, palette)
  const svgImg = await loadSvgImage(svgMarkup)

  // Use a temporary measurement context to compute exact vertical height
  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) {
    throw new Error('瀏覽器不支援 Canvas 2D 繪圖，無法匯出圖片。')
  }

  interface DrawOp {
    run: (ctx: CanvasRenderingContext2D) => void
  }
  const ops: DrawOp[] = []
  let y = 52

  const drawWrapped = (
    text: string,
    font: string,
    color: string,
    lineHeight: number,
    options?: { underline?: boolean; align?: CanvasTextAlign; x?: number },
  ) => {
    mctx.font = font
    const lines = wrapTextLines(mctx, text, contentW)
    const startY = y
    const align = options?.align ?? 'left'
    const drawX = options?.x ?? (align === 'center' ? width / 2 : padX)
    ops.push({
      run: (ctx) => {
        ctx.font = font
        ctx.fillStyle = color
        ctx.textAlign = align
        ctx.textBaseline = 'alphabetic'
        lines.forEach((line, i) => {
          const ly = startY + i * lineHeight
          ctx.fillText(line, drawX, ly)
          if (options?.underline && line.trim()) {
            const w = ctx.measureText(line).width
            const ux = align === 'center' ? drawX - w / 2 : drawX
            ctx.strokeStyle = palette.brandLine
            ctx.lineWidth = 1.4
            ctx.beginPath()
            ctx.moveTo(ux, ly + 5)
            ctx.lineTo(ux + w, ly + 5)
            ctx.stroke()
          }
        })
      },
    })
    y += lines.length * lineHeight
  }

  // 1. Top tagline (centered)
  drawWrapped(card.tagline, `600 17px ${FONT_SANS}`, palette.ink, 26, { align: 'center' })
  y += 14

  // 2. Minimalist SVG illustration
  if (svgImg) {
    const drawW = 360
    const drawH = 135
    const imgY = y
    ops.push({
      run: (ctx) => {
        ctx.drawImage(svgImg, (width - drawW) / 2, imgY, drawW, drawH)
      },
    })
    y += drawH + 8
  }

  if (card.diagram.caption) {
    drawWrapped(card.diagram.caption, `400 13px ${FONT_SANS}`, palette.muted, 20, { align: 'center' })
    y += 10
  }

  y += 22

  // 3. Large headword + formula + phonetics & glosses
  const headwordDisplay =
    word.script.lang === 'en'
      ? word.script.text.charAt(0).toUpperCase() + word.script.text.slice(1)
      : word.script.text
  drawWrapped(headwordDisplay, `700 46px ${FONT_SERIF}`, palette.ink, 54)
  y += 4

  const formulaText = `${card.formula.parts.join(' + ')} = ${card.formula.result}`
  drawWrapped(formulaText, `500 17px ${FONT_SANS}`, palette.ink, 26)
  y += 4

  const metaLine = [word.phonetics.primary, word.glosses.primary].filter(Boolean).join('  ')
  if (metaLine) {
    drawWrapped(metaLine, `400 13.5px ${FONT_MONO}`, palette.subtle, 22)
  }

  // Short vermilion proofreader rule
  y += 10
  const ruleY = y
  ops.push({
    run: (ctx) => {
      ctx.strokeStyle = palette.brand
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.moveTo(padX, ruleY)
      ctx.lineTo(padX + 26, ruleY)
      ctx.stroke()
    },
  })
  y += 28

  // Section heading helper
  const drawSectionLabel = (label: string) => {
    drawWrapped(label, `600 12px ${FONT_SANS}`, palette.subtle, 20)
    y += 4
  }

  // 4. Primitive scene
  drawSectionLabel('原始畫面')
  drawWrapped(card.primitiveScene, `400 15.5px ${FONT_SERIF}`, palette.ink, 28)
  y += 18

  // 5. Explanation
  const { etymology, contrast, reminder } = card.explanation
  if (etymology || contrast || reminder) {
    drawSectionLabel('解釋')
    if (etymology) {
      drawWrapped(etymology, `400 15px ${FONT_SERIF}`, palette.ink, 27)
      y += 12
    }
    if (contrast) {
      drawWrapped(`最好的參照是 ${contrast.refWord}：`, `500 15px ${FONT_SERIF}`, palette.ink, 26)
      drawWrapped(contrast.lead, `500 15px ${FONT_SERIF}`, palette.ink, 27, { underline: true })
      if (contrast.body) {
        y += 4
        drawWrapped(contrast.body, `400 15px ${FONT_SERIF}`, palette.ink, 27)
      }
      y += 12
    }
    if (reminder) {
      drawWrapped(reminder.lead, `500 15px ${FONT_SERIF}`, palette.ink, 27, { underline: true })
      if (reminder.body) {
        y += 4
        drawWrapped(reminder.body, `400 15px ${FONT_SERIF}`, palette.ink, 27)
      }
      y += 10
    }
    y += 10
  }

  // 6. Cloze items
  if (card.clozeItems.length > 0) {
    drawSectionLabel('生活填空')
    for (const item of card.clozeItems) {
      const sentence = `${item.scene}：${item.before}____${item.after}`
      drawWrapped(sentence, `400 15.5px ${FONT_SERIF}`, palette.ink, 28)
    }
    const uniqueBlanks = Array.from(new Set(card.clozeItems.map((c) => c.blank)))
    const hint =
      uniqueBlanks.length === 1
        ? `（都填 ${uniqueBlanks[0]}）`
        : `（依序填 ${uniqueBlanks.join(' / ')}）`
    drawWrapped(hint, `400 12.5px ${FONT_SANS}`, palette.subtle, 22)
    y += 18
  }

  // 7. Punchline
  drawSectionLabel('一語道破')
  if (card.punchline.target) {
    drawWrapped(card.punchline.target, `500 16px ${FONT_MONO}`, palette.ink, 26)
    y += 6
  }
  if (card.punchline.native) {
    drawWrapped(card.punchline.native, `600 16px ${FONT_SERIF}`, palette.ink, 27)
  }

  // Footer
  y += 30
  const footerDividerY = y
  ops.push({
    run: (ctx) => {
      ctx.strokeStyle = palette.divider
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(padX, footerDividerY)
      ctx.lineTo(width - padX, footerDividerY)
      ctx.stroke()

      ctx.font = `600 12px ${FONT_SANS}`
      ctx.fillStyle = palette.muted
      ctx.textAlign = 'left'
      ctx.fillText('Lexicon Press · 拆詞記憶卡', padX, footerDividerY + 26)

      ctx.font = `400 12px ${FONT_SANS}`
      ctx.fillStyle = palette.subtle
      ctx.textAlign = 'right'
      ctx.fillText(`${plugin.name} · ${word.script.text}`, width - padX, footerDividerY + 26)
    },
  })

  const totalHeight = Math.ceil(footerDividerY + 52)

  // Paint final high-DPI canvas
  const canvas = document.createElement('canvas')
  canvas.width = width * dpr
  canvas.height = totalHeight * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('無法建立 Canvas 繪圖環境。')
  }
  ctx.scale(dpr, dpr)

  // Warm archival ground
  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, width, totalHeight)

  for (const op of ops) {
    op.run(ctx)
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('PNG 轉換失敗。'))
    }, 'image/png')
  })
}

/** Trigger browser download of the rendered PNG poster. */
export async function downloadDeconstructionPoster(options: ExportPosterOptions): Promise<void> {
  const blob = await renderDeconstructionPosterBlob(options)
  const url = URL.createObjectURL(blob)
  try {
    const safeName = options.word.script.text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af_-]+/g, '-')
    const a = document.createElement('a')
    a.href = url
    a.download = `lexicon-card-${options.plugin.id}-${safeName || 'word'}.png`
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}
