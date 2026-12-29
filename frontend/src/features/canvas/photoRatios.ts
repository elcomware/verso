import type { Item, Scene } from '../rendering/scene'

// These choices set the visible frame. The source, mask, trim and focus are
// independent of its size, so a preset and a free resize use the same model.
export const photoRatios = [
  [1, 1], [4, 3], [3, 2], [16, 9], [21, 9], [4, 5], [3, 4], [2, 3], [9, 16],
] as const

export function photoRatioPatch(
  item: Pick<Item, 'x' | 'y' | 'w' | 'h'>, scene: Pick<Scene, 'w' | 'h'>, ratio: number,
) {
  if (!Number.isFinite(ratio) || ratio <= 0) return
  // Keep the longest side so repeated portrait/landscape changes don't shrink
  // the photo. Size it in design pixels before converting to page fractions.
  const { w, h } = scene
  const minWidth = Math.max(.01 * w, .001 * h * ratio)
  const maxWidth = Math.min(w, h * ratio)
  if (minWidth > maxWidth) return
  const ideal = Math.max(item.w, item.h) * Math.min(1, ratio)
  const width = Math.min(maxWidth, Math.max(minWidth, ideal))
  const fw = Math.max(.01, Math.min(1, width / w))
  const fh = Math.max(.001, Math.min(1, width / ratio / h))
  return {
    x: Math.max(0, Math.min(1 - fw, (item.x + item.w / 2) / w - fw / 2)),
    y: Math.max(0, Math.min(1 - fh, (item.y + item.h / 2) / h - fh / 2)),
    w: fw,
    h: fh,
  }
}
