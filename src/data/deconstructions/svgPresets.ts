/**
 * Curated minimalist line-art SVG schematic presets ("原始畫面" diagrams).
 *
 * Design rules (Lichen Warm Precision × Lexicon Press):
 * - viewBox="0 0 320 120"
 * - Ink lines: stroke="currentColor" (adapts cleanly to light archival paper & dark charcoal)
 * - Single semantic highlight: var(--brand, #c9381f) for the core motion vector / settled state
 * - Dashed lines (stroke-dasharray="4 3") indicate unrealized / in-progress / conceptual states
 */

export interface DiagramPresetOptions {
  label?: string
  contrastLabel?: string
}

const STROKE = 'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none"'
const BRAND_STROKE = 'stroke="var(--brand, #c9381f)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none"'
const BRAND_FILL = 'fill="var(--brand, #c9381f)"'
const MUTED_TEXT = 'fill="currentColor" opacity="0.65" font-size="10.5" font-family="ui-sans-serif, system-ui, sans-serif"'
const LABEL_TEXT = 'fill="currentColor" font-size="11.5" font-weight="600" font-family="ui-sans-serif, system-ui, sans-serif"'

function wrap(inner: string): string {
  return `<svg viewBox="0 0 320 120" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`
}

/**
 * Resolve a preset diagram ID into a clean inline SVG string.
 * Optional `label` and `contrastLabel` let non-English languages reuse the same
 * iconic image schema with native word annotations.
 */
export function renderDiagramPreset(
  presetId: string,
  options: DiagramPresetOptions = {},
): string {
  const lbl = escapeXml(options.label ?? '')
  const ref = escapeXml(options.contrastLabel ?? '')

  switch (presetId) {
    case 'make': {
      const top = lbl || 'make'
      return wrap(`
        <!-- Left: dashed cup (didn't exist) -->
        <g ${STROKE} stroke-dasharray="3.5 3">
          <ellipse cx="64" cy="48" rx="14" ry="4.5" />
          <path d="M50 48 L53 76 C53 80 75 80 75 76 L78 48" />
          <path d="M77 54 C85 54 85 68 76 68" />
        </g>
        <text x="95" y="59" ${MUTED_TEXT}>原本</text>
        <text x="95" y="72" ${MUTED_TEXT}>沒有</text>
        <!-- Center: vermilion vector -->
        <path d="M126 61 L194 61" ${BRAND_STROKE} />
        <path d="M187 55.5 L195 61 L187 66.5" ${BRAND_STROKE} />
        <text x="160" y="52" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Right: solid cup held by stick figure -->
        <g ${STROKE}>
          <ellipse cx="222" cy="48" rx="14" ry="4.5" />
          <path d="M208 48 L211 76 C211 80 233 80 233 76 L236 48" />
          <path d="M235 54 C243 54 243 68 234 68" />
          <!-- Stick figure -->
          <circle cx="266" cy="31" r="9.5" />
          <path d="M266 40.5 L266 78" />
          <path d="M266 51 L248 58 L237 58" />
          <path d="M266 56 L248 65 L237 64" />
          <path d="M266 78 L254 104" />
          <path d="M266 78 L279 104" />
        </g>
      `)
    }

    case 'know': {
      const top = lbl || 'know'
      const right = ref || 'think（還在轉）'
      return wrap(`
        <!-- Left: large stick figure with settled solid vermilion dot -->
        <g ${STROKE}>
          <circle cx="106" cy="44" r="24" />
          <path d="M106 68 L106 108" />
          <path d="M106 76 L88 94" />
          <path d="M106 76 L124 94" />
        </g>
        <circle cx="106" cy="44" r="14.5" ${BRAND_FILL} />
        <text x="137" y="47" ${LABEL_TEXT}>${top}</text>
        <!-- Right: smaller figure with dashed spinning spiral -->
        <g ${STROKE}>
          <circle cx="220" cy="54" r="16" />
          <path d="M220 70 L220 102" />
          <path d="M220 77 L207 92" />
          <path d="M220 77 L233 92" />
          <path d="M220 54 C220 50 225 50 225 54 C225 59 216 60 215 54 C214 47 224 44 228 49" stroke-dasharray="2.5 2.5" opacity="0.78" />
        </g>
        <text x="242" y="57" ${MUTED_TEXT}>${right}</text>
      `)
    }

    case 'take': {
      const top = lbl || 'take'
      const bottom = ref || 'give（遞出去）'
      return wrap(`
        <!-- Left: stick figure reaching out -->
        <g ${STROKE}>
          <circle cx="62" cy="29" r="9.5" />
          <path d="M62 38.5 L62 76" />
          <path d="M62 49 L46 66" />
          <path d="M62 49 L86 49" />
          <path d="M86 49 C90 47 93 48 93 51 C91 53 86 52 84 51" />
          <path d="M62 76 L51 102" />
          <path d="M62 76 L73 102" />
        </g>
        <!-- Vermilion arc pulling from right to left -->
        <path d="M236 48 Q166 30 98 47" ${BRAND_STROKE} />
        <path d="M106 41 L97 47 L107 52" ${BRAND_STROKE} />
        <text x="148" y="34" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Right: apple on table -->
        <g ${STROKE}>
          <path d="M244 50 C238 49 235 55 236 61 C237 66 241 68 245 67 C249 68 253 66 254 61 C255 55 252 49 246 50 Z" />
          <path d="M245 50 C245 45 248 43 250 43" />
          <rect x="218" y="68" width="54" height="7" rx="1.5" />
          <path d="M224 75 L224 103 M266 75 L266 103" />
          <path d="M224 84 L266 84" opacity="0.55" />
        </g>
        <!-- Bottom contrast arrow -->
        <text x="150" y="96" text-anchor="end" ${MUTED_TEXT}>${bottom}</text>
        <path d="M158 92 L192 92" ${STROKE} opacity="0.6" />
        <path d="M186 88 L193 92 L186 96" ${STROKE} opacity="0.6" />
      `)
    }

    case 'get': {
      const top = lbl || 'get'
      return wrap(`
        <!-- Ready-made box on left -->
        <g ${STROKE}>
          <rect x="52" y="45" width="32" height="28" rx="3" />
          <path d="M52 55 L84 55 M68 45 L68 73" opacity="0.45" />
        </g>
        <!-- Vermilion arrow landing into open hand -->
        <path d="M96 59 L186 59" ${BRAND_STROKE} />
        <path d="M179 53.5 L187 59 L179 64.5" ${BRAND_STROKE} />
        <text x="141" y="49" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Receiving figure -->
        <g ${STROKE}>
          <circle cx="242" cy="31" r="9.5" />
          <path d="M242 40.5 L242 78" />
          <path d="M242 52 L214 58 L200 58" />
          <path d="M242 56 L220 66 L202 65" />
          <path d="M242 78 L230 104 M242 78 L254 104" />
        </g>
        <circle cx="204" cy="59" r="5" ${BRAND_FILL} />
      `)
    }

    case 'give': {
      const top = lbl || 'give'
      return wrap(`
        <!-- Left figure handing outward -->
        <g ${STROKE}>
          <circle cx="68" cy="31" r="9.5" />
          <path d="M68 40.5 L68 78" />
          <path d="M68 51 L98 51" />
          <path d="M68 55 L52 70" />
          <path d="M68 78 L56 104 M68 78 L80 104" />
        </g>
        <!-- Vermilion outward arc -->
        <path d="M108 50 Q162 32 214 50" ${BRAND_STROKE} />
        <path d="M206 44 L215 50 L205 54" ${BRAND_STROKE} />
        <circle cx="162" cy="40" r="6" ${BRAND_FILL} />
        <text x="162" y="26" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Right recipient figure -->
        <g ${STROKE}>
          <circle cx="252" cy="31" r="9.5" />
          <path d="M252 40.5 L252 78" />
          <path d="M252 51 L224 54" />
          <path d="M252 55 L268 70" />
          <path d="M252 78 L240 104 M252 78 L264 104" />
        </g>
      `)
    }

    case 'do': {
      const top = lbl || 'do'
      return wrap(`
        <!-- Left: stick figure stepping in -->
        <g ${STROKE}>
          <circle cx="82" cy="31" r="9.5" />
          <path d="M82 40.5 L82 78" />
          <path d="M82 51 L114 54" />
          <path d="M82 56 L112 63" />
          <path d="M82 78 L70 104 M82 78 L96 104" />
        </g>
        <!-- Existing checklist task card -->
        <g ${STROKE}>
          <rect x="136" y="28" width="96" height="66" rx="6" />
          <path d="M166 48 L216 48 M166 64 L216 64 M166 80 L204 80" opacity="0.65" />
        </g>
        <!-- Vermilion checkmarks completing existing work -->
        <path d="M148 48 L153 53 L161 43" ${BRAND_STROKE} />
        <path d="M148 64 L153 69 L161 59" ${BRAND_STROKE} />
        <circle cx="154" cy="80" r="3" ${BRAND_FILL} />
        <text x="250" y="64" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'put': {
      const top = lbl || 'put'
      return wrap(`
        <!-- Object starting above -->
        <rect x="142" y="18" width="36" height="22" rx="4" ${STROKE} stroke-dasharray="3.5 3" />
        <!-- Vermilion downward placement arrow -->
        <path d="M160 44 L160 72" ${BRAND_STROKE} />
        <path d="M154 65 L160 73 L166 65" ${BRAND_STROKE} />
        <text x="176" y="62" ${LABEL_TEXT}>${top}</text>
        <!-- Solid resting object on flat surface -->
        <rect x="142" y="76" width="36" height="20" rx="4" ${STROKE} />
        <path d="M74 96 L246 96" ${STROKE} />
      `)
    }

    case 'set': {
      const top = lbl || 'set'
      return wrap(`
        <!-- Precision rail & notches -->
        <path d="M56 76 L264 76" ${STROKE} />
        <path d="M90 70 L90 82 M130 70 L130 82 M170 70 L170 82 M210 70 L210 82 M250 70 L250 82" ${STROKE} opacity="0.45" />
        <!-- Pin locked firmly onto a notch -->
        <path d="M170 28 L170 62" ${BRAND_STROKE} />
        <path d="M164 55 L170 63 L176 55" ${BRAND_STROKE} />
        <circle cx="170" cy="76" r="7.5" ${BRAND_FILL} />
        <rect x="150" y="18" width="40" height="16" rx="8" ${STROKE} />
        <text x="202" y="49" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'keep': {
      const top = lbl || 'keep'
      return wrap(`
        <!-- Protective enclosing brackets holding steady core -->
        <path d="M108 32 C84 36 84 86 108 90" ${STROKE} />
        <path d="M212 32 C236 36 236 86 212 90" ${STROKE} />
        <circle cx="160" cy="61" r="24" ${STROKE} stroke-dasharray="4 3" opacity="0.65" />
        <circle cx="160" cy="61" r="12" ${BRAND_FILL} />
        <!-- Steady inward hold ticks -->
        <path d="M116 61 L128 61 M192 61 L204 61" ${BRAND_STROKE} />
        <text x="160" y="108" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'hold': {
      const top = lbl || 'hold'
      return wrap(`
        <!-- Weighted sphere -->
        <circle cx="160" cy="46" r="18" ${STROKE} />
        <!-- Upward vermilion support vector -->
        <path d="M160 88 L160 69" ${BRAND_STROKE} />
        <path d="M154 75 L160 68 L166 75" ${BRAND_STROKE} />
        <!-- Cupped hand / cradle underneath -->
        <path d="M116 66 C122 86 140 94 160 94 C180 94 198 86 204 66" ${STROKE} />
        <text x="220" y="64" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'run': {
      const top = lbl || 'run'
      return wrap(`
        <!-- Track line -->
        <path d="M44 96 L276 96" ${STROKE} opacity="0.45" />
        <!-- Running stick figure -->
        <g ${STROKE}>
          <circle cx="122" cy="30" r="9" />
          <path d="M120 39 L112 68" />
          <path d="M117 48 L138 54" />
          <path d="M117 48 L96 58" />
          <path d="M112 68 L134 86 L126 95" />
          <path d="M112 68 L90 80 L80 92" />
        </g>
        <!-- Continuous forward vermilion flow lines -->
        <path d="M152 54 L252 54" ${BRAND_STROKE} />
        <path d="M244 48.5 L253 54 L244 59.5" ${BRAND_STROKE} />
        <path d="M152 68 L224 68" ${BRAND_STROKE} opacity="0.55" stroke-dasharray="6 4" />
        <text x="200" y="44" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'turn': {
      const top = lbl || 'turn'
      return wrap(`
        <!-- Pivot center dot -->
        <circle cx="164" cy="74" r="4.5" ${STROKE} />
        <!-- Incoming straight path -->
        <path d="M74 92 L134 92" ${STROKE} />
        <!-- Vermilion curved pivot into new direction -->
        <path d="M134 92 C164 92 184 74 184 44 L184 26" ${BRAND_STROKE} />
        <path d="M178 34 L184 25 L190 34" ${BRAND_STROKE} />
        <!-- Dashed original trajectory -->
        <path d="M142 92 L242 92" ${STROKE} stroke-dasharray="4 3.5" opacity="0.45" />
        <text x="206" y="48" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'break': {
      const top = lbl || 'break'
      return wrap(`
        <!-- Left snapped bar -->
        <path d="M56 54 L144 54 L138 64 L146 72 L56 72 Z" ${STROKE} />
        <!-- Right snapped bar angled slightly away -->
        <path d="M176 48 L262 36 L265 54 L179 66 L184 57 Z" ${STROKE} />
        <!-- Vermilion crack & burst lines -->
        <path d="M160 26 L160 40 M150 32 L155 42 M170 32 L165 42" ${BRAND_STROKE} />
        <path d="M158 76 L164 90" ${BRAND_STROKE} />
        <text x="160" y="107" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'bring': {
      const top = lbl || 'bring'
      return wrap(`
        <!-- Traveler carrying parcel toward anchor -->
        <g ${STROKE}>
          <circle cx="78" cy="31" r="9" />
          <path d="M78 40 L78 76" />
          <path d="M78 52 L102 56" />
          <path d="M78 76 L67 102 M78 76 L90 102" />
          <rect x="100" y="47" width="18" height="16" rx="2.5" />
        </g>
        <!-- Vermilion path toward speaker's spot -->
        <path d="M128 56 L222 56" ${BRAND_STROKE} />
        <path d="M214 50.5 L223 56 L214 61.5" ${BRAND_STROKE} />
        <text x="174" y="46" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Speaker's anchor circle ("here") -->
        <circle cx="246" cy="56" r="14" ${STROKE} />
        <circle cx="246" cy="56" r="5" ${BRAND_FILL} />
        <text x="246" y="88" text-anchor="middle" ${MUTED_TEXT}>這裡</text>
      `)
    }

    case 'come': {
      const top = lbl || 'come'
      return wrap(`
        <!-- Far figure walking toward here -->
        <g ${STROKE}>
          <circle cx="68" cy="34" r="8.5" />
          <path d="M68 42.5 L68 74" />
          <path d="M68 52 L82 62 M68 52 L54 62" />
          <path d="M68 74 L58 98 M68 74 L79 98" />
        </g>
        <!-- Vermilion vector arriving at anchor -->
        <path d="M96 60 L216 60" ${BRAND_STROKE} />
        <path d="M208 54.5 L217 60 L208 65.5" ${BRAND_STROKE} />
        <text x="156" y="50" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Anchor point ("here") -->
        <circle cx="244" cy="60" r="16" ${STROKE} />
        <circle cx="244" cy="60" r="6" ${BRAND_FILL} />
        <text x="244" y="92" text-anchor="middle" ${MUTED_TEXT}>話者所在</text>
      `)
    }

    case 'go': {
      const top = lbl || 'go'
      return wrap(`
        <!-- Starting origin ("here") -->
        <circle cx="76" cy="60" r="14" ${STROKE} />
        <circle cx="76" cy="60" r="4.5" fill="currentColor" opacity="0.6" />
        <text x="76" y="92" text-anchor="middle" ${MUTED_TEXT}>出發點</text>
        <!-- Vermilion vector leaving away -->
        <path d="M100 60 L226 60" ${BRAND_STROKE} />
        <path d="M218 54.5 L227 60 L218 65.5" ${BRAND_STROKE} />
        <text x="163" y="50" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Destination dashed circle -->
        <circle cx="252" cy="60" r="14" ${STROKE} stroke-dasharray="3.5 3" />
      `)
    }

    case 'see': {
      const top = lbl || 'see'
      return wrap(`
        <!-- Eye on left -->
        <g ${STROKE}>
          <path d="M56 60 Q82 38 108 60 Q82 82 56 60 Z" />
          <circle cx="82" cy="60" r="7.5" />
          <circle cx="82" cy="60" r="3" fill="currentColor" />
        </g>
        <!-- Light entering eye passively (right -> left) -->
        <path d="M218 60 L122 60" ${BRAND_STROKE} />
        <path d="M130 54.5 L121 60 L130 65.5" ${BRAND_STROKE} />
        <text x="170" y="50" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Scenery / sun on right -->
        <circle cx="244" cy="60" r="13" ${STROKE} />
        <path d="M244 39 L244 43 M244 77 L244 81 M223 60 L227 60 M261 60 L265 60" ${STROKE} opacity="0.6" />
      `)
    }

    case 'look': {
      const top = lbl || 'look'
      return wrap(`
        <!-- Eye on left -->
        <g ${STROKE}>
          <path d="M56 60 Q82 38 108 60 Q82 82 56 60 Z" />
          <circle cx="85" cy="60" r="7.5" />
          <circle cx="87" cy="60" r="3" fill="currentColor" />
        </g>
        <!-- Active gaze beam aiming right -->
        <path d="M118 60 L220 60" ${BRAND_STROKE} />
        <path d="M212 54.5 L221 60 L212 65.5" ${BRAND_STROKE} />
        <text x="169" y="50" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <!-- Target reticle on right -->
        <circle cx="246" cy="60" r="15" ${STROKE} />
        <circle cx="246" cy="60" r="5" ${BRAND_FILL} />
      `)
    }

    case 'feel': {
      const top = lbl || 'feel'
      return wrap(`
        <!-- Surface line -->
        <path d="M74 84 L246 84" ${STROKE} />
        <!-- Finger / hand touching surface -->
        <path d="M118 26 L154 78" ${STROKE} />
        <circle cx="156" cy="81" r="4" ${BRAND_FILL} />
        <!-- Expanding sensory ripples -->
        <path d="M138 76 C140 62 172 62 174 76" ${BRAND_STROKE} />
        <path d="M124 76 C128 50 184 50 188 76" ${BRAND_STROKE} stroke-dasharray="3.5 3" opacity="0.7" />
        <text x="206" y="64" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'let': {
      const top = lbl || 'let'
      return wrap(`
        <!-- Lifted gate / barrier -->
        <g ${STROKE}>
          <path d="M138 92 L138 66" />
          <path d="M138 66 L176 28" />
          <path d="M138 66 L196 66" stroke-dasharray="3.5 3" opacity="0.4" />
        </g>
        <!-- Unblocked vermilion pass-through arrow -->
        <path d="M68 78 L244 78" ${BRAND_STROKE} />
        <path d="M236 72.5 L245 78 L236 83.5" ${BRAND_STROKE} />
        <text x="208" y="50" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'grammar-state': {
      const top = lbl || 'ている'
      return wrap(`
        <!-- Completed action tick on left -->
        <path d="M62 64 L96 64" ${STROKE} stroke-dasharray="3.5 3" />
        <path d="M96 48 L96 80" ${STROKE} />
        <!-- Lingering glowing vermilion state bar -->
        <path d="M96 64 L242 64" ${BRAND_STROKE} />
        <circle cx="168" cy="64" r="10" ${BRAND_FILL} />
        <text x="168" y="42" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
        <text x="168" y="92" text-anchor="middle" ${MUTED_TEXT}>動作完成後的留存狀態</text>
      `)
    }

    case 'grammar-try': {
      const top = lbl || 'てみる'
      return wrap(`
        <!-- Figure taking one tentative step -->
        <g ${STROKE}>
          <circle cx="88" cy="32" r="9" />
          <path d="M88 41 L88 74" />
          <path d="M88 52 L110 56" />
          <path d="M88 74 L78 98 M88 74 L108 94" />
        </g>
        <!-- Tentative dashed arc -->
        <path d="M122 66 Q168 34 214 66" ${BRAND_STROKE} stroke-dasharray="4 3" />
        <path d="M206 66 L215 66 L212 57" ${BRAND_STROKE} />
        <!-- Eye / observe icon at landing -->
        <path d="M224 68 Q242 54 260 68 Q242 82 224 68 Z" ${STROKE} />
        <circle cx="242" cy="68" r="4.5" ${BRAND_FILL} />
        <text x="168" y="34" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
      `)
    }

    case 'grammar-origin': {
      const top = lbl || 'から'
      return wrap(`
        <!-- Origin dot -->
        <circle cx="82" cy="60" r="11" ${BRAND_FILL} />
        <text x="82" y="90" text-anchor="middle" ${MUTED_TEXT}>起點</text>
        <!-- Extending ray -->
        <path d="M98 60 L248 60" ${BRAND_STROKE} />
        <path d="M240 54.5 L249 60 L240 65.5" ${BRAND_STROKE} />
        <text x="172" y="48" text-anchor="middle" ${LABEL_TEXT}>${top}</text>
      `)
    }

    default: {
      const top = lbl || '核心意象'
      return wrap(`
        <circle cx="160" cy="58" r="30" ${STROKE} stroke-dasharray="4 3.5" opacity="0.55" />
        <circle cx="160" cy="58" r="16" ${STROKE} />
        <circle cx="160" cy="58" r="6" ${BRAND_FILL} />
        <path d="M108 58 L124 58 M196 58 L212 58" ${STROKE} opacity="0.45" />
        <text x="160" y="106" text-anchor="middle" ${MUTED_TEXT}>${top}</text>
      `)
    }
  }
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
