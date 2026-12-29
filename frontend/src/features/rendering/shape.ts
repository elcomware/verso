import { clipEdges, drawLine, gradientFill, strokePattern, textureFill } from './shapeEffects.ts'
import { drawDecoration } from './decoration.ts'
import type { Layer } from '../layers/layers.ts'
import { radiusOf, strokeColour } from '../layers/shape.ts'

// All coordinates stay within the layer bounds. A hollow frame consumes one
// layer and leaves the underlying artwork intact. No erase compositing is used.
export function drawShape(c: CanvasRenderingContext2D, l: Layer, w: number, h: number, ink: string) {
  if (l.kind === 'line') return drawLine(c, l, w, h, ink)
  if (l.decoration) return drawDecoration(c, l, w, h, ink, l.decoration)
  if (l.kind === 'box' && l.photoShade) {
    const gradient = c.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, ink)
    gradient.addColorStop(0.115, ink + 'ed')
    gradient.addColorStop(0.285, ink + '29')
    gradient.addColorStop(0.435, ink + 'ad')
    gradient.addColorStop(0.59, ink + 'da')
    gradient.addColorStop(1, ink)
    c.fillStyle = gradient
  } else if (l.kind === 'box' && l.id === 'wash') {
    const gradient = c.createLinearGradient(0, h, 0, h * 0.46)
    gradient.addColorStop(0, ink)
    gradient.addColorStop(1, ink + '00')
    c.fillStyle = gradient
  } else if (l.gradientInk) c.fillStyle = gradientFill(c, l, w, h, ink)
  const short = Math.min(w, h)
  const radius = radiusOf(l) / 100
  const stroke = short * ((l.strokeWidth ?? 0) / 100)
  if (!radius && !stroke && !l.texture) return c.fillRect(0, 0, w, h)
  function path(inset: number) {
    const width = w - 2 * inset, height = h - 2 * inset
    if (radius === .5 && (l.kind === 'ellipse' || w === h)) {
      c.moveTo(w - inset, h / 2)
      c.ellipse(w / 2, h / 2, width / 2, height / 2, 0, 0, Math.PI * 2)
    } else {
      // Boxes become capsules at 50%. The two axes of an ellipse follow its
      // frame, so dragging its radius down to zero also works on wide ovals.
      const x = radius * (l.kind === 'ellipse' ? w : short) - inset
      const y = radius * (l.kind === 'ellipse' ? h : short) - inset
      if (x > 0 && y > 0) c.roundRect(inset, inset, width, height, {x, y})
      else c.rect(inset, inset, width, height)
    }
  }
  const partial = l.strokeEdges && l.strokeEdges !== 15
  const patterned = l.strokeStyle === 'dashed' || l.strokeStyle === 'dotted'
  if (l.texture || partial || patterned) {
    c.beginPath()
    path(0)
    if (!l.outlineOnly) c.fill()
    c.save()
    c.clip()
    if (l.texture && !l.outlineOnly && l.textureOpacity !== 0) {
      c.save()
      textureFill(c, l, w, h, ink)
      c.restore()
    }
    if (stroke) {
      if (partial) clipEdges(c, l.strokeEdges!, w, h)
      c.beginPath()
      path(stroke / 2)
      c.strokeStyle = strokeColour(l, ink)
      strokePattern(c, l, stroke, Math.max(w, h))
      c.stroke()
    }
    c.restore()
    return
  }
  c.beginPath()
  if (!stroke) {
    path(0)
    return c.fill()
  }
  if (stroke < short / 2) {
    path(stroke)
    if (!l.outlineOnly) c.fill()
  }
  path(0)
  c.fillStyle = strokeColour(l, ink)
  c.fill('evenodd')
}
