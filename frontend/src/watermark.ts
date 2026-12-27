import { localNamespace } from './platform'
import { chooseMark, emptyMark, hasMark, markRules, parseMark, type Mark } from './watermarkPolicy'
import type { Plan } from './features/plans/plans'

const config = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env ?? {}
export const rulesForMark = (plan: Plan) =>
  markRules(plan, config.VITE_STUDIO_WATERMARK, config.VITE_STUDIO_WATERMARK_OPT_OUT)
const key = (id?: string) => localNamespace() + '.watermark.v1.' + (id ? 'project.' + id : 'default')
export function markPreferences(id?: string) {
  const read = (project?: string) => {
    try {
      const item = localStorage.getItem(key(project))
      if (item) {
        const raw = JSON.parse(item)
        return { mark: parseMark(raw.mark), hidden: raw.hidden === true }
      }
    } catch { /* Invalid or inaccessible preferences never remove a mandatory badge. */ }
  }
  const saved = read()
  const own = saved?.mark ?? emptyMark
  const selected = id ? read(id)?.mark : undefined
  return { mark: chooseMark(own, selected), hidden: !!saved?.hidden, inherit: !!id && !selected, own }
}
export function saveMark(mark: Mark, hidden: boolean, id?: string, inherit = false) {
  if (id && inherit) localStorage.removeItem(key(id))
  else localStorage.setItem(key(id), JSON.stringify({ mark: parseMark(mark), hidden: !id && hidden }))
}
export type PaintMark = (canvas: HTMLCanvasElement) => void
export async function prepareWatermark(plan: Plan, project?: string, override?: {mark: Mark; hidden: boolean}): Promise<PaintMark> {
  const { mark, hidden } = override ?? markPreferences(project)
  const badges: {name: string; corner: Mark['corner']; image?: HTMLImageElement; app: boolean}[] = []
  async function add(name: string, logo: string, corner: Mark['corner'], app: boolean) {
    const image = logo ? new Image() : undefined
    if (image) {
      image.src = logo
      await image.decode()
      if (!image.naturalWidth || !image.naturalHeight) throw Error('Cannot open the watermark logo.')
    }
    badges.push({ name, corner, image, app })
  }
  if (hasMark(mark)) await add(mark.name, mark.logo, mark.corner, false)
  if (rulesForMark(plan).visible(hidden))
    await add('Social Studio', '/studio.svg', hasMark(mark) && mark.corner === 'br' ? 'bl' : 'br', true)
  // Resolve assets and settings once for the whole carousel or film.
  return canvas => {
    if (!badges.length) return
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Cannot render watermarks.')
    const { width: w, height: h } = canvas
    const unit = Math.min(w, h) / 1000
    const margin = unit * 26
    ctx.save()
    try {
      ctx.resetTransform()
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.filter = 'none'
      ctx.shadowColor = 'transparent'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      for (const { name, corner, image, app } of badges) {
        const size = (app ? 32 : 45) * unit
        const logoWidth = image ? Math.min(3 * size, size * image.naturalWidth / image.naturalHeight) : 0
        const logoHeight = image ? logoWidth * image.naturalHeight / image.naturalWidth : 0
        const pad = 10 * unit
        const gap = image && name ? pad : 0
        const fontSize = (app ? 20 : 23) * unit
        ctx.font = '600 ' + fontSize + 'px Inter, sans-serif'
        const textWidth = Math.min(ctx.measureText(name).width, w * 0.44 - logoWidth - pad * 2 - gap)
        const bw = logoWidth + gap + textWidth + pad * 2
        const bh = size + pad * 1.6
        const x = corner.endsWith('r') ? w - bw - margin : margin
        const y = corner.startsWith('b') ? h - bh - margin : margin
        ctx.fillStyle = app ? 'rgba(255,255,255,0.90)' : 'rgba(17,24,26,0.82)'
        ctx.beginPath()
        ctx.roundRect(x, y, bw, bh, 11 * unit)
        ctx.fill()
        if (image) ctx.drawImage(image, x + pad, y + (bh - logoHeight) / 2, logoWidth, logoHeight)
        ctx.fillStyle = app ? '#202226' : '#fff'
        if (name) ctx.fillText(name, x + pad + logoWidth + gap, y + bh / 2 + unit, textWidth)
      }
    } finally { ctx.restore() }
  }
}
