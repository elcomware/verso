import { peoplePaths } from './people.ts'
import { elements } from './catalog.ts'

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
  ctx.strokeStyle = ctx.fillStyle = ink
  for (const [i, path] of asset.paths.entries()) {
    if (path.stroke) {
      ctx.lineWidth = path.stroke
      ctx.setLineDash(path.dash ?? [])
      ctx.stroke(shapes[i])
    } else ctx.fill(shapes[i])
  }
}
