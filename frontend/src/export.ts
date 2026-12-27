import { prepareWatermark, type PaintMark } from './watermark'
import type { Plan } from './features/plans/plans'
import { channelFor, channels } from './postCopy'
import { copyForSize } from './copyVariants'
import { ruleFor, targetOf } from './placement'
import { frameClock, layersAt } from './timing'
import { prepareMarks } from './legacyMarks'
import { captionProblem, drawCaptions } from './captions'
import { formatInfo, type Project } from './model'
import { paint, renderBlob } from './render'
import { saveBlob, native, desktop, encodeDesktopVideo } from './platform'

async function frame(project: Project, i: number, mark: PaintMark) {
  const canvas = document.createElement('canvas')
  if (await paint(canvas, project.pages[i], project.format, project.locale))
    throw Error('Adjust text size or position on page ' + (i + 1) + ' before exporting.')
  mark(canvas)
  return canvas
}
export async function jpeg(p: Project, i: number, plan: Plan = 'Free') {
  return (await frame(await prepareMarks(p, i), i, await prepareWatermark(plan, p.id))).toDataURL('image/jpeg', 0.9)
}
async function video(p: Project, progress: (t: string) => void, filename: string, mark: PaintMark, signal?: AbortSignal) {
  const unavailable = () => Error(p.locale === 'fr'
    ? 'Cet appareil ne peut pas encoder cette vidéo. Conservez le projet et exportez-le sur un appareil compatible H.264.'
    : 'This device cannot encode this video. Keep your project and export it on a device with H.264 support.')
  if (!desktop && typeof VideoEncoder === 'undefined') {
    if (native && !desktop) throw unavailable()
    throw Error('MP4 requires a device with WebCodecs and an H.264 encoder. Try the web build in Chrome.')
  }
  const [width, height] = formatInfo(p.format)
  const clock = frameClock(p.pages)
  const rate = Math.max(...clock.cuts.map((cut) => cut.fps))
  const constant = clock.cuts.every((cut, i) =>
    cut.fps === rate && Math.abs(cut.count - p.pages[i].duration * rate) < 1e-8,
  )
  const captions = p.locale==='fr' ? p.captionsFr : p.captions
  if (captions?.burn) {
    const seconds = clock.duration
    const error = captionProblem(captions.cues,seconds,width,height)
    if(error) throw Error(error+' Check Text → Timed captions.')
  }
  const config = { codec: 'avc1.42002a', width, height, bitrate: 5_000_000, framerate: rate }
  const supported = typeof VideoEncoder !== 'undefined' &&
    await VideoEncoder.isConfigSupported(config).then(r => r.supported, () => false)
  if (!desktop && !supported)
    throw native && !desktop ? unavailable() : Error('H.264 encoding is unavailable at this size on your device.')
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
  const { prepareTrack, encodeTrack } = await import('./features/video/motionAudio')
  const audio = await prepareTrack(p.id, p.pages, p.locale === 'fr')
  async function render(send: (canvas: HTMLCanvasElement, index: number, timestamp: number, keyFrame: boolean) => Promise<void>) {
    const { renderer, retrieve } = await import('./features/video/motion')
    const motion = renderer()
    try {
      const canvas = document.createElement('canvas')
      for (const [i, page] of p.pages.entries()) {
        const settings = retrieve(p.id, page)
        const { fps, count, first } = clock.cuts[i]
        for (let j = 0; j < count; j++) {
          signal?.throwIfAborted()
          if (j % fps === 0)
            progress('Rendering page ' + (i + 1) + ' · ' + (j / fps + 1) + ' of ' + page.duration + ' s')
          if (
            settings
              ? await motion.draw(canvas, p, page, j / fps, settings)
              : await paint(canvas, layersAt(page, j / fps), p.format, p.locale, 1, j / (fps * page.duration))
          )
            throw Error('Adjust the text on page ' + (i + 1))
          const at = clock.timeAt(first + j)
          const timestamp = Math.round(at * 1e6)
          if (!settings) drawCaptions(canvas, captions, at)
          mark(canvas)
          await send(canvas, first + j, timestamp, j % (2 * fps) === 0)
        }
      }
    } finally {
      motion.dispose()
    }
  }
  if (!supported) {
    if (!constant || audio) throw unavailable()
    return encodeDesktopVideo(filename, width, height, clock.frames, rate, send =>
      render(async (canvas, index) => send(index, await renderBlob(canvas))), signal)
  }
  const target = new ArrayBufferTarget()
  const mux = new Muxer({
    target,
    ...(audio ? { audio: audio.audio } : {}),
    // Variable-rate cuts need a finer timescale than a single nominal fps.
    video: { codec: 'avc', width, height, ...(constant ? { frameRate: rate } : {}) },
    fastStart: 'in-memory',
  })
  let err: Error | undefined
  const encoder = new VideoEncoder({
    output: (chunk, meta) => mux.addVideoChunk(chunk, meta),
    error: (e) => (err = e),
  })
  try {
    if (audio) {
      progress('Encoding audio · ' + audio.audio.codec.toUpperCase())
      await encodeTrack(
        audio,
        p.pages.reduce((sum, g) => sum + g.duration, 0),
        mux,
      )
    }
    encoder.configure(config)
    await render(async (canvas, index, timestamp, keyFrame) => {
      if (err) throw err
      const vf = new VideoFrame(canvas, {
        timestamp,
        duration: Math.round(clock.timeAt(index + 1) * 1e6) - timestamp,
      })
      try {
        encoder.encode(vf, { keyFrame })
      } finally {
        vf.close()
      }
      if (encoder.encodeQueueSize >= 3) await encoder.flush()
    })
    await encoder.flush()
    if (err) throw err
    mux.finalize()
    return new Blob([target.buffer], { type: 'video/mp4' })
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}
function fileStem(p: Project) {
  const title = p.name.trim().replace(/[^a-z0-9-]+/gi, '-').slice(0, 65) || 'studio'
  return [title, p.locale, p.platform?.toLowerCase(), p.format].filter(Boolean).join('-')
}

export async function imageFile(p: Project, selected: number, kind: string, plan: Plan = 'Free') {
  if (!['png', 'jpg', 'webp'].includes(kind)) throw Error('Unsupported image format.')
  const cv = await frame(await prepareMarks(p, selected), selected, await prepareWatermark(plan, p.id))
  const blob = await renderBlob(cv, 'image/' + (kind === 'jpg' ? 'jpeg' : kind))
  const filename = fileStem(p) + '-' + String(selected + 1).padStart(2, '0') + '.' + kind
  return { blob, filename }
}

export async function deliver(
  p: Project,
  selected: number,
  kind: string,
  progress: (t: string) => void,
  plan: Plan = 'Free',
  signal?: AbortSignal,
) {
  if (!['zip', 'pdf', 'mp4', 'json'].includes(kind)) {
    const file = await imageFile(p, selected, kind, plan)
    return saveBlob(file.blob, file.filename)
  }
  const mark = kind === 'json' ? () => {} : await prepareWatermark(plan, p.id)
  if (kind !== 'json') p = await prepareMarks(p)
  const stem = fileStem(p)
  let blob: Blob
  const filename = stem + '.' + kind
  if (kind === 'json') blob = new Blob([JSON.stringify(p)], { type: 'application/json' })
  else if (kind === 'zip') {
    const { zipSync, strToU8 } = await import('fflate')
    const files: Record<string, Uint8Array> = {}
    const pages = []
    for (let i = 0; i < p.pages.length; i++) {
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
      const textFile = (body: string) => strToU8(body + '\n\nAlt text\n' + item.alt)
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
        alt: item.alt,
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
      const cv = await frame(p, i, mark)
      const page = doc.addPage([cv.width, cv.height])
      const image = await doc.embedJpg(await (await renderBlob(cv, 'image/jpeg', 0.96)).arrayBuffer())
      page.drawImage(image, { x: 0, y: 0, width: cv.width, height: cv.height })
    }
    blob = new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' })
  } else {
    const output = await video(p, progress, filename, mark, signal)
    if (typeof output === 'string') return output
    if (signal?.aborted) return 'cancelled'
    blob = output
  }
  return saveBlob(blob, filename)
}
