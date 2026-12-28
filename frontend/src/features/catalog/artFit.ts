import { compose } from '../rendering/scene'
import type { Page, Format } from '../projects/model'

function words(text: string) {
  return text.trim().replace(/\s+/gu, ' ')
}

// Measure both languages against the editor's actual layout. Rejoining the
// measured lines detects mid-word breaks without mistaking a hard return
// for an overflow, even when a word appears more than once.
export function fitArtwork(page: Page, format: Format, limits: Record<string, number>) {
  for (let pass = 0; pass < 20; pass++) {
    let changed = false
    for (const lang of ['en', 'fr'] as const) {
      const scene = compose(page, format, lang)
      for (const item of scene.items) {
        const max = limits[item.l.id]
        if (!max || !item.raw) continue
        if (item.tracking < -item.size * .065) {
          item.l.tracking = -item.size * .065
          changed = true
          continue
        }
        if (item.nominal <= 8) continue
        const split = item.rows.length > 1 &&
          words(item.rows.map(r => r.parts.map(p => p.value).join('')).join(' ')) !== words(item.raw)
        if (item.h <= max * scene.h + .1 && !split) continue
        item.l.size = Math.max(8, Math.floor(item.nominal * .93))
        changed = true
      }
    }
    if (!changed) break
  }
  return page
}
