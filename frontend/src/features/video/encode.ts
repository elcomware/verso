import type { PaintMark } from '../export/watermark'
import { frameClock, layersAt } from '../animation/timing'
import { captionProblem, drawCaptions } from '../animation/captions'
import { formatInfo, type Project } from '../projects/model'
import { paint, renderBlob } from '../rendering/render'
import { desktop, encodeDesktopVideo } from '../../adapters/platform'

const messages = {
  en: {
    unavailable: 'This device cannot encode this video. Keep your project and export it on a device with H.264 support.',
    captions: ' Check Text → Timed captions.',
    audio: 'Encoding audio',
    rendering: 'Rendering page',
    of: 'of',
    adjust: 'Adjust the text on page',
    desktopAudio: 'Could not export the video with sound. Check your local FFmpeg installation for H.264 and AAC support and the available disk space.',
  },
  fr: {
    unavailable: 'Cet appareil ne peut pas encoder cette vidéo. Conservez le projet et exportez-le sur un appareil compatible H.264.',
    captions: ' Vérifiez Texte → Sous-titres synchronisés.',
    audio: 'Encodage du son',
    rendering: 'Rendu de la page',
    of: 'sur',
    adjust: 'Ajustez le texte de la page',
    desktopAudio: 'Impossible d’exporter la vidéo avec le son. Vérifiez que FFmpeg prend en charge H.264 et AAC et que l’espace disque est suffisant.',
  },
}

export async function video(p: Project, progress: (t: string) => void, filename: string, mark: PaintMark, signal?: AbortSignal) {
  const text = messages[p.locale]
  const [width, height] = formatInfo(p.format)
  const clock = frameClock(p.pages)
  const rate = Math.max(...clock.cuts.map((cut) => cut.fps))
  const constant = clock.cuts.every((cut, i) =>
    cut.fps === rate && Math.abs(cut.count - p.pages[i].duration * rate) < 1e-8,
  )
  const captions = p.locale === 'fr' ? p.captionsFr : p.captions
  if (captions?.burn) {
    const seconds = clock.duration
    const error = captionProblem(captions.cues, seconds, width, height)
    if (error) throw Error(error + text.captions)
  }
  const config = { codec: 'avc1.42002a', width, height, bitrate: 5_000_000, framerate: rate }
  const supported = typeof VideoEncoder !== 'undefined' &&
    await VideoEncoder.isConfigSupported(config).then(r => r.supported === true, () => false)
  const nativeVideo = desktop && constant
  if (!supported && !nativeVideo) throw Error(text.unavailable)
  const { prepareTrack, encodeTrack } = await import('./motionAudio')
  const audio = await prepareTrack(p.id, p.pages, p.locale === 'fr', { web: supported, desktop: nativeVideo })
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
            progress([text.rendering, i + 1, '·', j / fps + 1, text.of, page.duration, 's'].join(' '))
          if (
            settings
              ? await motion.draw(canvas, p, page, j / fps, settings)
              : await paint(canvas, layersAt(page, j / fps), p.format, p.locale, 1, j / (fps * page.duration))
          )
            throw Error(text.adjust + ' ' + (i + 1))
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
  if (!supported || audio?.kind === 'desktop') {
    const mix = audio?.kind === 'desktop' ? audio : undefined
    if (mix) progress(text.audio + ' · AAC')
    try {
      return await encodeDesktopVideo(filename, width, height, clock.frames, rate, send =>
        render(async (canvas, index) => send(index, await renderBlob(canvas))), signal, mix)
    } catch (error) {
      if (mix && /FFmpeg/i.test(String(error))) throw Error(text.desktopAudio)
      throw error
    }
  }
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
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
      progress(text.audio + ' · ' + audio.audio.codec.toUpperCase())
      await encodeTrack(
        audio,
        clock.duration,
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
