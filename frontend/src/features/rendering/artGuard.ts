import { contrast, mix } from '../brand/brand'
import type { Page } from '../projects/model'
import type { Item, Scene } from './scene'

// Protect the measured copy, not a fixed rectangle from the original format.
// A soft ellipse follows each layer, including rotated and centred type.
export function protectCopy(c: CanvasRenderingContext2D, scene: Scene, page: Page, strength: number) {
  if (!strength) return
  const paper = page.brand?.paper ?? '#FAF9F6',
    ink = page.brand?.ink ?? '#202226'
  for (const it of scene.items) {
    const { l, x, y, w, h } = it
    if (l.hidden || l.textBackground || l.opacity === 0) continue
    if (
      l.kind === 'brand'
        ? page.logo === 'none' || (page.brand && !page.brand.logo)
        : l.kind !== 'text' || !it.raw.trim()
    )
      continue
    const width = l.kind === 'brand' ? w : Math.max(...it.rows.map((row) => row.width))
    const dx = it.align === 'center' ? 0 : ((it.align === 'right' ? 1 : -1) * (w - width)) / 2
    const colour =
      l.kind === 'brand'
        ? page.light
          ? paper
          : ink
        : contrast(it.ink, paper) >= contrast(it.ink, ink)
          ? paper
          : ink
    c.save()
    c.translate(x + w / 2, y + h / 2)
    c.rotate(((l.angle ?? 0) * Math.PI) / 180)
    c.translate(dx, 0)
    // A flat centre covers the corners of the text frame. Feather only outside.
    c.scale(width * 0.94 + 52, h * 0.94 + 46)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, colour)
    g.addColorStop(0.67, colour)
    g.addColorStop(1, colour + '00')
    c.globalAlpha = strength / 100
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
}

function sampleItem(item: Item, width: number, height: number, scene: Scene, pixels: Uint8ClampedArray) {
  const { l, x, y, w, h, size, align, rows } = item,
    theta = ((l.angle ?? 0) * Math.PI) / 180
  const sin = Math.sin(theta),
    cos = Math.cos(theta)
  let worst = Infinity
  for (const [index, row] of rows.entries()) {
    let left = align === 'right' ? w - row.width : align === 'center' ? (w - row.width) / 2 : 0
    for (const part of row.parts) {
      const samples = Math.min(12, Math.max(1, Math.ceil(part.width / 30)))
      // Most text sits on a solid fill. Within one run, sampling the same
      // RGB twice cannot change its minimum contrast.
      let last = -1
      if (part.value.trim())
        for (let j = 0; j < samples; j++) {
          const u = left + ((j + 0.5) * part.width) / samples - w / 2
          for (const line of [0.25, 0.55, 0.8]) {
            const v = (row.top ?? index * item.leading * size) + (part.offset ?? 0) + line * (part.size ?? size) - h / 2
            const px = Math.floor(((x + w / 2 + cos * u - sin * v) * width) / scene.w)
            const py = Math.floor(((y + h / 2 + sin * u + cos * v) * height) / scene.h)
            if (px < 0 || px >= width || py < 0 || py >= height) continue
            const off = (px + py * width) * 4
            const rgb=(pixels[off]<<16)|(pixels[off+1]<<8)|pixels[off+2]
            if(rgb===last)continue
            last=rgb
            const bg='#'+rgb.toString(16).padStart(6,'0')
            const alpha = l.opacity ?? 1
            const frame = l.textBackground ? mix(bg, l.textBackground, alpha) : bg
            const behind = part.highlight ? mix(frame, part.highlight, alpha) : frame
            const colour = part.ink ?? item.ink
            worst = Math.min(worst, contrast(behind, alpha === 1 ? colour : mix(behind, colour, alpha)))
          }
        }
      left += part.width
    }
  }
  return worst
}

// Sample the actual artwork under each line. This is a legibility warning,
// not certification. Decorative glyphs and antialiasing differ by platform.
export function measureCopy(canvas: HTMLCanvasElement, scene: Scene, samples?: Uint8ClampedArray) {
  const { width, height } = canvas
  const pixels = samples ?? canvas.getContext('2d')!.getImageData(0, 0, width, height).data
  return scene.items
    .filter(({ l, raw }) => l.kind === 'text' && !l.hidden && l.opacity !== 0 && raw.trim())
    .map((item) => ({
      id: item.l.id,
      name: item.l.name || item.l.field || 'Text',
      ratio: sampleItem(item, width, height, scene, pixels),
      goal: item.size >= 66 && item.rows.every(row => row.parts.every(part => (part.size ?? item.size) >= 66)) ? 3 : 4.5,
    }))
    .filter((r) => isFinite(r.ratio))
}
