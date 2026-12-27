// Migrate the shared editor's existing light-only CSS to semantic tokens
// without changing any authored light colour. The app supplies these tokens
// only in dark mode. No DOM scanning or filters touch a user's work.
const colour = /#[a-f0-9]{6}\b|#[a-f0-9]{3}\b|\bwhite\b|\bblack\b/gi
const decorative = /\.ssart\b|\.art-|\.particle\b|\.grip-frame|\.crop-frame|\.artboard|\.direct-copy|\.paint-chip|\.photo-focus|\.resize-anchor|\.smark\b|\.pe-kit |\.lucide-instagram|\bcanvas\b|\.pm-|\.google-sign-in|\.provider-mark|\.wm-|\.studio-help-/
const keep = /(?:displayMode|motion(?:Audio|Cuts|Studio)?|providerMark|watermarks?|studioHelp|helpCenter)\.css$/i

function token(value, kind) {
  if (!kind) return value
  return 'var(--dm-' + kind + ',' + value + ')'
}

function role(value, property, background) {
  const code = { white: 'ffffff', black: '000000' }[value] || value.slice(1)
  const pairs = code.length === 3 ? Array.from(code, (v) => v + v) : code.match(/../g)
  const [r, g, b] = pairs.map((pair) => parseInt(pair, 16))
  const low = Math.min(r, g, b)
  const high = Math.max(r, g, b)
  const neutral = high - low < 15
  if (property.startsWith('border')) return low > 140 ? 'line' : undefined
  const hue = b === high ? 'blue' : g === high ? 'green' : g > b + 17 ? 'amber' : 'red'
  if (property === 'color') {
    if (low > 195) return /^var\(--(?:ink|navy|ep-ink)\)/.test(background) ? 'panel' : undefined
    if (neutral) return high < 75 ? 'ink' : 'muted'
    return hue
  }
  // Keep deep accent fills and their contrasting white labels together.
  if (low < 160) return
  if (neutral) return low > 249 ? 'panel' : low > 238 ? 'soft' : 'raised'
  return hue + '-soft'
}

export default {
  plugins: [{
    postcssPlugin: 'studio-palette',
    Once(root) {
      if (keep.test(root.source?.input.file ?? '')) return
      root.walkRules((rule) => {
        if (decorative.test(rule.selector)) return
        const surface = rule.nodes.find((d) => d.prop === 'background' || d.prop === 'background-color')
        rule.each((decl) => {
          if (decl.type !== 'decl') return
          const property = decl.prop
          if (!/^(?:color|background(?:-color)?|border(?:-(?:top|bottom|left|right))?(?:-color)?)$/.test(property)) return
          if (/url\(|var\(|gradient\(/.test(decl.value)) return
          decl.value = decl.value.replace(colour, (value) =>
            token(value, role(value, property, surface?.value ?? '')),
          )
        })
      })
    },
  }],
}
