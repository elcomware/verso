// Margin and column guides belong to the workspace. Calculate their positions
// once in output pixels, then reuse normalized coordinates for paint and snap.
export type LayoutPreferences = {
  layout?: boolean
  margin?: number
  columns?: number
}

export const maxColumns = 12

function pixels(raw: unknown, fallback: number, min: number, max: number) {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : fallback
  return Math.min(max, Math.max(min, n))
}

export function layoutGuides(prefs: LayoutPreferences, width: number, height: number) {
  const maxMargin = Math.max(0, Math.floor((Math.min(width, height) - maxColumns) / 2))
  const margin = pixels(prefs.margin, 60, 0, maxMargin)
  const columns = pixels(prefs.columns, 1, 1, maxColumns)
  const shown = prefs.layout === true
  const x = margin / width
  const y = margin / height
  const divisions = Array.from({ length: columns - 1 }, (_, i) => (i + 1) / columns)
  return {
    shown, margin, columns, maxMargin, x, y, divisions,
    vertical: shown ? [x, ...divisions.map(f => x + f * (1 - 2 * x)), 1 - x] : [],
    horizontal: shown ? [y, 1 - y] : [],
  }
}
