import type { RenderOptions } from '../video/encode'
import { prepareWatermark, type PaintMark } from './watermark'
import type { Plan } from '../plans/plans'
import { channelFor, channels } from '../publishing/copy'
import { copyForSize } from '../projects/copyVariants'
import { ruleFor, targetOf } from '../publishing/placement'
import { features } from '../../app/release'
import { prepareMarks } from '../brand/legacyMarks'
import { paintSize } from '../rendering/fitArtwork'
import { formatInfo,type Project,type Format } from '../projects/model'
import { renderBlob } from '../rendering/render'
import { saveBlob } from '../../adapters/platform'

export type ImageSettings = {scale: number;transparent:boolean}
export function allowedScale(format:Format,scale:number){
  const [w,h]=formatInfo(format)
  return [.5,1,2].includes(scale)&&w*h*scale*scale<=16777216&&Math.max(w,h)*scale<=8192
}
async function frame(project: Project, i: number, mark: PaintMark, fitFrom?: Format, settings?:ImageSettings) {
  const canvas = document.createElement('canvas')
  if (await paintSize(canvas, project.pages[i], project.format, project.locale, settings?.scale??1, fitFrom, settings?.transparent))
    throw Error('Adjust text size or position on page ' + (i + 1) + ' before exporting.')
  mark(canvas)
  return canvas
}
export async function jpeg(p: Project, i: number, plan: Plan = 'Free') {
  return (await frame(await prepareMarks(p, i), i, await prepareWatermark(plan, p.id))).toDataURL('image/jpeg', 0.9)
}
export function fileStem(p: Project) {
  const title = p.name.trim().replace(/[^a-z0-9-]+/gi, '-').slice(0, 65) || 'verso'
  return [title, p.locale, p.platform?.toLowerCase(), p.format].filter(Boolean).join('-')
}

export async function imageFile(p: Project, selected: number, kind: string, plan: Plan = 'Free', fitFrom?: Format, settings?:ImageSettings) {
  if (!['png', 'jpg', 'webp'].includes(kind)) throw Error('Unsupported image format.')
  if(settings&&(!allowedScale(p.format,settings.scale)||(settings.transparent&&(!!fitFrom||kind==='jpg'))))
    throw Error('Unsupported size or transparency.')
  const cv = await frame(await prepareMarks(p, selected), selected, await prepareWatermark(plan, p.id), fitFrom,settings)
  const blob = await renderBlob(cv, 'image/' + (kind === 'jpg' ? 'jpeg' : kind))
  const filename = fileStem(p) + '-' + String(selected + 1).padStart(2, '0') + '.' + kind
  return { blob, filename }
}

type PageDelivery = {
  descriptions: boolean
  save?: typeof saveBlob
}

export async function deliver(
  p: Project,
  selected: number,
  kind: string,
  progress: (t: string) => void,
  plan: Plan = 'Free',
  signal?: AbortSignal,
  movie?: {options?: RenderOptions; filename:string; scale:number; frame:(frames:number,scene:number,firstFrame?:HTMLCanvasElement)=>void; encoded:(blob:Blob)=>void},
  delivery?: PageDelivery,
) {
  if (!['zip', 'pdf', 'mp4'].includes(kind)) {
    const file = await imageFile(p, selected, kind, plan)
    return saveBlob(file.blob, file.filename)
  }
  const mark = await prepareWatermark(plan, p.id)
  p = await prepareMarks(p)
  const stem = fileStem(p)
  let blob: Blob
  const filename = kind === 'mp4' && movie ? movie.filename : stem + '.' + kind
  if (kind === 'zip') {
    const { zipSync, strToU8 } = await import('fflate')
    const files: Record<string, Uint8Array> = {}
    const pages = []
    for (let i = 0; i < p.pages.length; i++) {
      signal?.throwIfAborted()
      progress('Preparing page ' + (i + 1) + ' of ' + p.pages.length)
      const item = copyForSize(p.pages[i], p.format, p.locale),
        name = String(i + 1).padStart(2, '0')
      const canvas = await frame(p, i, mark)
      const jpeg = name + '.jpg',
        png = name + '.png',
        copy = name + '.txt'
      files[jpeg] = new Uint8Array(await (await renderBlob(canvas, 'image/jpeg')).arrayBuffer())
      files[png] = new Uint8Array(await (await renderBlob(canvas, 'image/png')).arrayBuffer())
      const channelCaptions = p.pages[i].channelCaptions?.[p.locale]
      const destination = channelFor(p.platform)
      const caption = (destination && channelCaptions?.[destination.id]) ?? item.caption
      const textFile = (body: string) => strToU8(delivery?.descriptions === false ? body : body + '\n\nAlt text\n' + item.alt)
      files[copy] = textFile(caption)
      const channelCopies: Record<string, string> = {}
      for (const { id } of channels) {
        const text = channelCaptions?.[id]
        if (text === undefined) continue
        const file = name + '-' + id + '.txt'
        channelCopies[id] = file
        files[file] = textFile(text)
      }
      pages.push({
        number: i + 1,
        id: p.pages[i].id,
        width: canvas.width,
        height: canvas.height,
        jpeg,
        png,
        copy,
        jpegBytes: files[jpeg].length,
        pngBytes: files[png].length,
        caption,
        ...(channelCaptions && { pageCaption: item.caption, channelCaptions, channelCopies }),
        ...(delivery?.descriptions !== false && { alt: item.alt }),
      })
    }
    files['manifest.json'] = strToU8(
      JSON.stringify({ version: 1, locale: p.locale, platform: p.platform, format: p.format,
        guide: ruleFor(targetOf(p), p.format, p.pages.length), pages }, null, 2),
    )
    blob = new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' })
  } else if (kind === 'pdf') {
    const { PDFDocument } = await import('pdf-lib')
    const doc = await PDFDocument.create()
    for (let i = 0; i < p.pages.length; i++) {
      signal?.throwIfAborted()
      progress('Preparing page ' + (i + 1) + ' of ' + p.pages.length)
      const cv = await frame(p, i, mark)
      const page = doc.addPage([cv.width, cv.height])
      const image = await doc.embedJpg(await (await renderBlob(cv, 'image/jpeg', 0.96)).arrayBuffer())
      page.drawImage(image, { x: 0, y: 0, width: cv.width, height: cv.height })
    }
    if (delivery?.descriptions) {
      const descriptions = p.pages.map((item, i) =>
        'Page ' + (i + 1) + '\n' + copyForSize(item, p.format, p.locale).alt)
      await doc.attach(new TextEncoder().encode(descriptions.join('\n\n')), 'descriptions.txt', {
        mimeType: 'text/plain',
      })
    }
    blob = new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
  } else {
    if (!features.video) throw Error('Video export is unavailable.')
    const { video } = await import('../video/encode')
    const output = await video(p, progress, filename, mark, signal, movie?.scale, movie?.frame, movie?.options)
    if (typeof output === 'string') return output
    if (signal?.aborted) return 'cancelled'
    blob = output
    movie?.encoded(blob)
  }
  signal?.throwIfAborted()
  return (delivery?.save ?? saveBlob)(blob, filename)
}
