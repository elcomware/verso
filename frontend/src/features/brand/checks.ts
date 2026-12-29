import { contrast } from './brand.ts'
import type { Layer } from '../layers/layers.ts'
import type { Item, Scene } from '../rendering/scene.ts'

type Rect = { x: number; y: number; w: number; h: number }
type Point = { x: number; y: number }
export type Artwork = { width: number; height: number; visible: Rect | null }
type LogoRisk = {
  layer: Layer
  size: number
  minimum: number
  clearance: number
  edge: boolean
  neighbour?: Layer
}

// Work in source pixels to avoid counting transparent margins in uploaded PNGs.
export function visibleArtwork(width: number, height: number, pixels: Uint8ClampedArray): Artwork {
  let left = width,
    right = -1,
    top = height,
    bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[4 * (width * y + x) + 3] === 0) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  const visible = right < 0 ? null : { x: left, y: top, w: right + 1 - left, h: bottom + 1 - top }
  return { width, height, visible }
}

// Use the same left-aligned contain fit as drawScene. Legacy artwork already
// has an explicit source crop and fills its entire frame.
function logoBox(item: Item, source?: Artwork): Rect {
  if (!source?.visible) return { x: 0, y: 0, w: item.w, h: item.h }
  const { width, height, visible } = source
  const k = Math.min(item.w / width, item.h / height)
  return {
    x: visible.x * k,
    y: visible.y * k + (item.h - height * k) / 2,
    w: visible.w * k,
    h: visible.h * k,
  }
}

function corners(item: Item, box: Rect, margin = 0) {
  const angle = ((item.l.angle ?? 0) * Math.PI) / 180
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const rotate = (x: number, y: number) => {
    const dx = box.x + x - item.w / 2,
      dy = box.y + y - item.h / 2
    return {
      x: item.x + item.w / 2 + c * dx - s * dy,
      y: item.y + item.h / 2 + s * dx + c * dy,
    }
  }
  return [
    rotate(-margin, -margin),
    rotate(box.w + margin, -margin),
    rotate(box.w + margin, box.h + margin),
    rotate(-margin, box.h + margin),
  ]
}

const epsilon = 1e-6
// Separating axes for two rotated rectangles. Exactly touching the outside
// of the required clear space is allowed.
function overlaps(a: Point[], b: Point[], backing: boolean) {
  let inside = backing
  for (const frame of [a, b]) {
    for (const axis of [frame[1], frame[3]]) {
      const dx = axis.x - frame[0].x,
        dy = axis.y - frame[0].y
      const length = Math.hypot(dx, dy)
      if (!length) return false
      const project = (p: Point) => (p.x * dx + p.y * dy) / length
      const left = a.map(project),
        right = b.map(project)
      if (
        Math.max(...left) <= Math.min(...right) + epsilon ||
        Math.max(...right) <= Math.min(...left) + epsilon
      )
        return false
      if (
        frame === b &&
        (Math.min(...left) < Math.min(...right) - epsilon ||
          Math.max(...left) > Math.max(...right) + epsilon)
      )
        inside = false
    }
  }
  return !inside
}

function frames(item: Item, source?: Artwork) {
  if (item.l.kind === 'brand') return [logoBox(item, source)]
  if (item.l.kind !== 'text' || item.l.textBackground) return [{ x: 0, y: 0, w: item.w, h: item.h }]
  const anchor = item.align === 'right' ? 1 : item.align === 'center' ? 0.5 : 0
  const rows = item.rows.flatMap((row, n) =>
    row.parts.some((p) => p.value.trim())
      ? [
          {
            x: (item.w - row.width) * anchor,
            y: row.top ?? n * item.leading * item.size,
            w: row.width,
            h: row.size ?? item.size,
          },
        ]
      : [],
  )
  if (item.l.field === 'footer' && item.raw && item.x > 80)
    rows.push({ x: -68, y: item.size * 0.52, w: 50, h: item.size * 0.2 })
  return rows
}

export function logoRisks(
  scene: Scene,
  variant: 'none' | 'mark' | 'full',
  exportWidth: number,
  source?: Artwork,
) {
  const risks: LogoRisk[] = []
  if (variant === 'none' || source?.visible === null) return risks
  const visible = scene.items.filter((it) => !it.l.hidden && it.l.opacity !== 0)
  const scale = exportWidth / scene.w
  for (const [index, item] of visible.entries()) {
    if (item.l.kind !== 'brand') continue
    const rect = logoBox(item, source)
    const clear = rect.h * 0.25
    const zone = corners(item, rect, clear)
    const edge = zone.some(
      (p) => p.x < -epsilon || p.y < -epsilon || p.x > scene.w + epsilon || p.y > scene.h + epsilon,
    )
    const neighbour = visible.find((other, i) => {
      if (other === item) return false
      // A colour field or photograph entirely behind the reserved area is a backdrop.
      const backing = i < index && (other.l.kind === 'box' || other.l.kind === 'image')
      return frames(other, source).some((box) => overlaps(zone, corners(other, box), backing))
    })?.l
    const minimum = variant === 'mark' ? 16 : 140
    const size = rect.w * scale
    if (edge || neighbour || size < minimum - epsilon)
      risks.push({ layer: item.l, size, minimum, clearance: clear * scale, edge, neighbour })
  }
  return risks
}

// Prefer a backing that keeps every authored colour, including inline spans
// in the other language. A mixed light/dark layer may need an explicit reset.
export function contrastFix(item: Item, palette: string[], goal: number): Partial<Layer> | undefined {
  const { l } = item
  if (l.locked || l.kind !== 'text' || l.hidden || l.opacity === 0) return
  const colours = [
    item.ink,
    ...Object.values(l.runs ?? {}).flatMap(
      (spans) => spans?.flatMap((span) => (span.ink ? [span.ink] : [])) ?? [],
    ),
  ]
  const textBackground = [...palette, '#ffffff', '#000000'].find((bg) =>
    colours.every((ink) => contrast(ink, bg) >= goal),
  )
  const poorHighlight = Object.values(l.runs ?? {}).some(spans =>
    spans?.some(span => span.highlight && contrast(span.ink ?? item.ink, span.highlight) < goal),
  )
  if (textBackground && !poorHighlight) return { textBackground, opacity: 1 }
  // Preserve bold, italics, underline, text and positions in both languages.
  const runs: Layer['runs'] = {}
  for (const lang of ['en', 'fr'] as const) {
    const spans = l.runs?.[lang]
    if (spans) runs[lang] = spans.map(({ ink, highlight, ...style }) => {
      const fg = textBackground ? ink ?? item.ink : '#000000'
      return {
        ...style,
        ...(textBackground && ink ? { ink } : {}),
        ...(highlight && contrast(fg, highlight) >= goal ? { highlight } : {}),
      }
    })
  }
  if (textBackground) return { textBackground, opacity: 1, runs }
  return { textBackground: '#ffffff', ink: '#000000', opacity: 1, runs }
}
