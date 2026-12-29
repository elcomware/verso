import type { Layer } from './layers.ts'
import { contrast } from '../brand/brand.ts'

export function radiusOf(l: Layer) {
  return l.cornerRadius ?? (l.kind === 'ellipse' ? 50 : 0)
}

export function strokeColour(l: Layer, ink: string) {
  return l.strokeInk ?? (l.outlineOnly ? ink : contrast(ink, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#111722')
}

// Square and circle presets operate in design pixels. Equal fractions would
// stretch on portrait or landscape pages. Retain the centre wherever possible.
export function equalSides(
  item: { x: number; y: number; w: number; h: number },
  w: number, h: number, cornerRadius: 0 | 50,
): Partial<Layer> {
  const side = Math.min(w, h, Math.max(.01 * w, .001 * h, Math.min(item.w, item.h)))
  return {
    x: Math.max(0, Math.min(w - side, item.x + (item.w - side) / 2)) / w,
    y: Math.max(0, Math.min(h - side, item.y + (item.h - side) / 2)) / h,
    w: Math.max(.01, side / w),
    h: Math.max(.001, side / h),
    cornerRadius,
  }
}

// Width and outline-only are linked. Stepping down to zero restores the fill,
// and enabling a hollow frame adds a visible border in the same undo step.
export function shapePatch(l: Layer, patch: Partial<Layer>): Partial<Layer> {
  if (l.kind === 'line' && ('lineStart' in patch || 'lineEnd' in patch) &&
      l.h !== undefined && l.y !== undefined && !('h' in patch || 'y' in patch))
    return linePatch({l, y:l.y, h:l.h}, 1, patch)
  if ('strokeWidth' in patch && !patch.strokeWidth && l.outlineOnly)
    return { ...patch, outlineOnly: undefined }
  if (patch.outlineOnly && !patch.strokeWidth && !l.strokeWidth) return { ...patch, strokeWidth: 2 }
  return patch
}

// Clockwise from the top. The first click isolates an edge, subsequent clicks
// combine sides. A missing mask is the full perimeter.
export function toggleEdge(edges: number | undefined, bit: number) {
  const next = !edges || edges === 15 ? bit : edges ^ bit
  return next && next !== 15 ? next : undefined
}

export function textureColour(l: Layer, ink: string) {
  return l.textureInk ?? (contrast(ink, '#FFFFFF') >= 3 ? '#FFFFFF' : '#111722')
}

// Frame height includes both markers. Editing ends holds the axis and shaft
// thickness constant. Layout still resizes the whole object proportionally.
export function markerScale(l: Pick<Layer, 'lineStart' | 'lineEnd'>) {
  const scale = (v: Layer['lineEnd']) => v === 'arrow' ? 4 : v === 'dot' ? 2.5 : 1
  return Math.max(scale(l.lineStart), scale(l.lineEnd))
}

export function linePatch(
  item: { l: Layer; y: number; h: number }, height: number,
  ends: Pick<Layer, 'lineStart' | 'lineEnd'>, thickness = item.h / markerScale(item.l),
): Partial<Layer> {
  const h = Math.max(.001, Math.min(1, thickness * markerScale({ ...item.l, ...ends }) / height))
  if (Math.abs(h - item.h / height) < 1e-9) return ends
  const y = Math.max(0, Math.min(1 - h, (item.y + item.h / 2) / height - h / 2))
  return { ...ends, y, h }
}
