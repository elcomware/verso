import { peoplePaths } from './people.ts'
import { elements } from './catalog.ts'
import { elementTone, type ElementPath } from './elements.ts'

function paint(ctx: CanvasRenderingContext2D, ink: string, path: ElementPath) {
  if (!path.gradient) return elementTone(ink, path.tone)
  const [x1, y1, x2, y2, from, to] = path.gradient
  const gradient = ctx.createLinearGradient(x1, y1, x2, y2)
  gradient.addColorStop(0, elementTone(ink, from))
  gradient.addColorStop(1, elementTone(ink, to))
  return gradient
}

const assets = new Map([...elements,...peoplePaths].map(item => [item.id, item]))
const cache = new Map<number, Path2D[]>()

// The caller has already isolated the layer's opacity, transform and clip.
// Only bundled paths are compiled, once per element used in this session.
export function drawElement(ctx: CanvasRenderingContext2D, id: number, w: number, h: number,
  ink: string, paper?: string) {
  const asset = assets.get(id)
  if (!asset) throw Error('Unknown element')
  let shapes = cache.get(id)
  if (!shapes) {
    shapes = asset.paths.map(path => new Path2D(path.d))
    cache.set(id, shapes)
  }
  if (paper) {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
  }
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  ctx.scale(w / asset.width, h / asset.height)
  ctx.lineCap = ctx.lineJoin = 'round'
  const alpha = ctx.globalAlpha
  for (const [i, path] of asset.paths.entries()) {
    ctx.globalAlpha = alpha * (path.opacity ?? 1)
    if (path.stroke) {
      ctx.strokeStyle = paint(ctx, ink, path)
      ctx.lineWidth = path.stroke
      ctx.setLineDash(path.dash ?? [])
      ctx.stroke(shapes[i])
    } else {
      ctx.fillStyle = paint(ctx, ink, path)
      ctx.fill(shapes[i])
    }
  }
}
