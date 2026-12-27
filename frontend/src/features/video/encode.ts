import type { PaintMark } from '../../watermark'
import { frameClock, layersAt } from '../../timing'
import { captionProblem, drawCaptions } from '../../captions'
import { formatInfo, type Project } from '../../model'
import { paint, renderBlob } from '../../render'
import { native, desktop, encodeDesktopVideo } from '../../platform'

export async function video(p: Project, progress: (t: string) => void, filename: string, mark: PaintMark, signal?: AbortSignal) {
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
  const { prepareTrack, encodeTrack } = await import('./motionAudio')
  const audio = await prepareTrack(p.id, p.pages, p.locale === 'fr')
  async function render(send: (canvas: HTMLCanvasElement, index: number, timestamp: number, keyFrame: boolean) => Promise<void>) {
    const { renderer, retrieve } = await import('./motion')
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
