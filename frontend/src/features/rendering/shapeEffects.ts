import type { Layer } from '../layers/layers.ts'
import { markerScale, textureColour } from '../layers/shape.ts'

type Context = CanvasRenderingContext2D

// Project the corners onto the gradient axis, even on wide or tall frames.
export function gradientFill(c: Context, l: Layer, w: number, h: number, ink: string) {
  const a = (l.gradientAngle ?? 0) * Math.PI / 180
  const x = Math.cos(a), y = Math.sin(a)
  const r = (Math.abs(x) * w + Math.abs(y) * h) / 2
  const g = c.createLinearGradient(w / 2 - x * r, h / 2 - y * r, w / 2 + x * r, h / 2 + y * r)
  g.addColorStop(0, ink)
  g.addColorStop(1, l.gradientInk!)
  return g
}

// Draw within the caller's clip. Cap the number of repeats even for a thin rule.
export function textureFill(c: Context, l: Layer, w: number, h: number, ink: string) {
  const pitch = Math.max(Math.min(w, h) / 16, Math.max(w, h) / 40)
  if (!pitch) return
  const tone = textureColour(l, ink)
  c.globalAlpha *= l.textureOpacity ?? .35
  c.beginPath()
  if (l.texture === 'dots') {
    const r = pitch * .105
    for (let x = Math.min(w, pitch) / 2; x < w; x += pitch) {
      for (let y = Math.min(h, pitch) / 2; y < h; y += pitch) {
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, Math.PI * 2)
      }
    }
    c.fillStyle = tone
    c.fill()
    return
  }
  c.strokeStyle = tone
  c.lineWidth = pitch * .055
  if (l.texture === 'diagonal' || l.texture === 'cross') {
    for (let x = -h; x <= w; x += pitch * Math.SQRT2) {
      c.moveTo(x, h)
      c.lineTo(x + h, 0)
      if (l.texture === 'cross') {
        c.moveTo(x, 0)
        c.lineTo(x + h, h)
      }
    }
  } else {
    for (let y = Math.min(h, pitch) / 2; y < h; y += pitch) {
      c.moveTo(0, y)
      c.lineTo(w, y)
    }
    if (l.texture === 'grid') {
      for (let x = Math.min(w, pitch) / 2; x < w; x += pitch) {
        c.moveTo(x, 0)
        c.lineTo(x, h)
      }
    }
  }
  c.stroke()
}

// A single clip assigns each side half of its two adjoining corners.
export function clipEdges(c: Context, mask: number, w: number, h: number) {
  const r = Math.min(w, h) / 2
  const corners = [[0, 0], [w, 0], [w, h], [0, h]]
  const inside = [[r, r], [w - r, r], [w - r, h - r], [r, h - r]]
  c.beginPath()
  for (let i = 0; i < 4; i++) {
    if (!(mask & (1 << i))) continue
    const j = (i + 1) % 4
    c.moveTo(corners[i][0], corners[i][1])
    c.lineTo(corners[j][0], corners[j][1])
    c.lineTo(inside[j][0], inside[j][1])
    c.lineTo(inside[i][0], inside[i][1])
    c.closePath()
  }
  c.clip()
}

export function strokePattern(c: Context, l: Layer, thickness: number, span: number) {
  const step = Math.max(thickness, span / 1000)
  const dotted = l.strokeStyle === 'dotted'
  c.lineWidth = thickness
  c.lineCap = dotted ? 'round' : 'butt'
  c.setLineDash(dotted ? [0, 2.4 * step] : l.strokeStyle === 'dashed' ? [3 * step, 2 * step] : [])
}

export function drawLine(c: Context, l: Layer, w: number, h: number, ink: string) {
  if (l.pen) {
    const {points,width}=l.pen
    c.save()
    c.strokeStyle=ink
    c.lineWidth=width*Math.min(w,h)
    c.lineCap='round'
    c.lineJoin='round'
    c.beginPath()
    c.moveTo(points[0]*w,points[1]*h)
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i]*w,points[i+1]*h)
    c.stroke()
    c.restore()
    return
  }
  const start = l.lineStart ?? 'flat', end = l.lineEnd ?? 'flat'
  const solid = !l.strokeStyle || l.strokeStyle === 'solid'
  if (solid && start === 'flat' && end === 'flat') return c.fillRect(0, 0, w, h)

  const thickness = h / markerScale(l)
  const cy = h / 2
  const reach = (cap: string) => thickness * (cap === 'arrow' ? 4 : cap === 'dot' ? 1.25 : cap === 'round' ? .5 : 0)
  const left = reach(start), right = reach(end)
  // Only narrow markers if both cannot fit at their natural aspect ratio.
  const scale = Math.min(1, w * .95 / (left + right || w))
  const a = left * scale, b = w - right * scale
  c.save()
  c.strokeStyle = ink
  c.fillStyle = ink
  strokePattern(c, l, thickness, w)
  const inset = l.strokeStyle === 'dotted' ? Math.min(thickness / 2, (b - a) / 2) : 0
  c.beginPath()
  c.rect(0, 0, w, h)
  c.clip()
  c.beginPath()
  c.moveTo(a + inset, cy)
  c.lineTo(b - inset, cy)
  c.stroke()

  function marker(cap: string, x: number, tip: number) {
    if (cap === 'flat') return
    c.beginPath()
    if (cap === 'arrow') {
      c.moveTo(tip, cy)
      c.lineTo(x, cy - 2 * thickness)
      c.lineTo(x, cy + 2 * thickness)
      c.closePath()
    } else {
      c.ellipse(x, cy, Math.abs(tip - x), reach(cap), 0, 0, Math.PI * 2)
    }
    c.fill()
  }
  marker(start, a, 0)
  marker(end, b, w)
  c.restore()
}
