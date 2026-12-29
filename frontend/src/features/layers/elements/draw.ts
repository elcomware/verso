import { compiledPath, pigment, type ElementPalette } from './elementPalette.ts'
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

// The caller has already isolated the layer's opacity, transform and clip.
// Only bundled paths are compiled, once per element used in this session.
export function drawElement(ctx: CanvasRenderingContext2D, id: number, w: number, h: number,
  ink: string, paper?: string, palette?:ElementPalette) {
  const asset = assets.get(id)
  if (!asset) throw Error('Unknown element')
  if (paper) {
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
  }
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  ctx.scale(w / asset.width, h / asset.height)
  ctx.lineCap = ctx.lineJoin = 'round'
  for(const fill of asset.fills??[]){
    ctx.fillStyle=paint(ctx,ink,fill)
    ctx.fill(compiledPath(fill))
  }
  const alpha = ctx.globalAlpha
  for (const path of asset.paths) {
    ctx.globalAlpha = alpha * (path.opacity ?? 1)
    if (path.fillPaint || !path.stroke) {
      ctx.fillStyle = path.fillPaint ? pigment(path.fillPaint,ink,palette) : paint(ctx, ink, path)
      ctx.fill(compiledPath(path))
    }
    if (path.stroke) {
      ctx.strokeStyle = path.linePaint ? pigment(path.linePaint,ink,palette) : paint(ctx, ink, path)
      ctx.lineWidth = path.stroke
      ctx.setLineDash(path.dash ?? [])
      ctx.stroke(compiledPath(path))
    }
  }
}
