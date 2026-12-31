import type { MaskPoint } from '../animation/maskStroke'

export const presets = [
  { name: 'Fine pen', fr: 'Stylo fin', size: 4, opacity: 1, smoothing: 10 },
  { name: 'Soft pencil', fr: 'Crayon doux', size: 12, opacity: 0.75, smoothing: 40 },
  { name: 'Marker', fr: 'Marqueur', size: 32, opacity: 0.65, smoothing: 25 },
  { name: 'Calligraphy', fr: 'Calligraphie', size: 18, opacity: 1, smoothing: 85 },
] as const
export const initialPen = { ...presets[1], ink: '#14624f', pressure: false }
export type Pen = {
  name: string
  ink: string
  size: number
  opacity: number
  smoothing: number
  pressure: boolean
}

// A symmetric three-point filter preserves the first and last pointer positions.
export function smoothStroke(points: MaskPoint[], percent: number) {
  if (!percent || points.length < 3) return points
  const a = percent / 400
  return points.map((p, i) => {
    if (!i || i === points.length - 1) return p
    const before = points[i - 1],
      after = points[i + 1]
    return { x: p.x + a * (before.x + after.x - 2 * p.x), y: p.y + a * (before.y + after.y - 2 * p.y) }
  })
}

// The shared editable line model stores one width for the whole stroke.
export function pressureWidth(size: number, average: number) {
  return average > 0 ? size * (0.25 + 0.75 * Math.min(1, average)) : size
}
