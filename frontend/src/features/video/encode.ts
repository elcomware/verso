import { encoderQueue } from './encoderQueue'
import { maxVideoScenes, maxVideoSeconds } from '../plans/plans'
import { mp4Parts } from './mp4Parts'
import { alternatives, avcMetadata, probeH264 } from './h264.ts'
import type { Mix, Slot } from './audioMix'
import type { PaintMark } from '../export/watermark'
import { frameClock, layersAt } from '../animation/timing'
import { captionProblem, drawCaptions } from '../animation/captions'
import { formatInfo, type Project } from '../projects/model'
import { paint, renderBlob } from '../rendering/render'
import { desktop, desktopVideoAvailable, encodeDesktopVideo } from '../../adapters/platform'

const messages = {
  en: {
    unavailable: 'This device cannot encode this video. Keep your project and export it on a device with H.264 support.',
    captions: ' Check Text → Timed captions.',
    incomplete: 'Video encoding was incomplete. The file was not saved. Close other apps and retry, or choose a smaller canvas.',
    audio: 'Encoding audio',
    rendering: 'Rendering scene',
    of: 'of',
    adjust: 'Adjust the text in scene',
    desktopAudio: 'Could not export the video with sound. Check your local FFmpeg installation for H.264 and AAC support and the available disk space.',
  },
  fr: {
    unavailable: 'Cet appareil ne peut pas encoder cette vidéo. Conservez le projet et exportez-le sur un appareil compatible H.264.',
    captions: ' Vérifiez Texte → Sous-titres synchronisés.',
    incomplete: 'Encodage vidéo incomplet. Le fichier n’a pas été enregistré. Fermez les autres applications et réessayez ou choisissez un format plus petit.',
    audio: 'Encodage du son',
    rendering: 'Rendu de la scène',
    of: 'sur',
    adjust: 'Ajustez le texte de la scène',
    desktopAudio: 'Impossible d’exporter la vidéo avec le son. Vérifiez que FFmpeg prend en charge H.264 et AAC et que l’espace disque est suffisant.',
  },
}

type TrackInfo = Pick<Mix, 'gain' | 'muted' | 'start' | 'trimStart' | 'trimEnd'> & { duration: number; name: string }
export type VideoPreflight = {
  width: number; height: number; rate: number; constant: boolean; duration: number; frames: number
  encoder: 'browser' | 'desktop'; audio: 'AAC' | 'Opus' | null; bitrate?: number
  tracks: Partial<Record<Slot, TrackInfo>>
}

async function unsupported(p: Project, width: number, height: number, rate: number, signal?: AbortSignal) {
  const fr = p.locale === 'fr'
  const size = (w: number, h: number, r: number) => w + ' × ' + h + ' · ' + r + (fr ? ' i/s' : ' fps')
  for (const [w, h, fps] of alternatives(width, height, rate)) {
    if (await probeH264(w, h, fps, signal)) {
      return Error(fr
        ? 'H.264 indisponible pour ' + size(width, height, rate) + '. Cet appareil a encodé une image à ' + size(w, h, fps) + '. Modifiez le format ou la cadence de vos scènes.'
        : 'H.264 unavailable at ' + size(width, height, rate) + '. This device encoded a test frame at ' + size(w, h, fps) + '. Change the canvas size or scene frame rate and retry.')
    }
  }
  return Error(messages[p.locale].unavailable)
}

export type RenderOptions = { includeAudio: boolean; quality: 'high' | 'standard' | 'compact' }

async function videoPlan(p: Project, signal?: AbortSignal, scale = 1, options?: RenderOptions) {
  signal?.throwIfAborted()
  const text = messages[p.locale]
  const [w, h] = formatInfo(p.format)
  const width = w * scale, height = h * scale
  if (scale !== 1 && (!(scale > 0 && scale < 1) || [width, height].some(side => side < 128 || side % 2 !== 0)))
    throw Error(text.unavailable)
  const clock = frameClock(p.pages)
  if (clock.duration > maxVideoSeconds || p.pages.length > maxVideoScenes)
    throw Error(p.locale === 'fr'
      ? 'Une vidéo peut contenir jusqu’à 150 scènes et durer 20 minutes.'
      : 'A video can contain up to 150 scenes and run for 20 minutes.')
  const rate = Math.max(...clock.cuts.map((cut) => cut.fps))
  const constant = clock.cuts.every((cut, i) =>
    cut.fps === rate && Math.abs(cut.count - p.pages[i].duration * rate) < 1e-8,
  )
  const captions = p.locale === 'fr' ? p.captionsFr : p.captions
  if (captions?.burn) {
    const seconds = clock.duration
    const error = captionProblem(captions.cues, seconds, width, height, captions.style)
    if (error) throw Error(error + text.captions)
  }
  const nativeVideo = desktop && constant && width % 2 === 0 && height % 2 === 0
  // WebKitGTK can pass the keyframe probe then lose frames in a full render.
  // Prefer the host for constant-rate Linux video when its encoder is installed.
  const host = nativeVideo && /linux/i.test(navigator.platform) && await desktopVideoAvailable()
  signal?.throwIfAborted()
  const config = host ? undefined : await probeH264(width, height, rate, signal, options?.quality)
  if (!config && !nativeVideo) throw await unsupported(p, width, height, rate, signal)
  const { prepareTrack, encodeTrack } = await import('./motionAudio')
  const tracks: VideoPreflight['tracks'] = {}
  const audio = options?.includeAudio === false ? undefined : await prepareTrack(p.id, p.pages, p.locale === 'fr', { web: !!config, desktop: nativeVideo },
    (slot, { start, trimStart, trimEnd, muted, gain, buffer, file }) => {
      tracks[slot] = { start, trimStart, trimEnd, muted, gain, duration: buffer.duration, name: file.name }
    }, p.masterGain??1, p.musicDuckDb??0, !!p.masterLimiter,p.masterEq,p.masterLimiterMode,
  )
  signal?.throwIfAborted()
  const useWeb = !!config && audio?.kind !== 'desktop'
  const summary: VideoPreflight = {
    width, height, rate, constant, duration: clock.duration, frames: clock.frames, tracks,
    encoder: useWeb ? 'browser' : 'desktop',
    audio: !audio ? null : audio.kind === 'web' && audio.audio.codec === 'opus' ? 'Opus' : 'AAC',
    bitrate: useWeb ? config?.bitrate : undefined,
  }
  return { clock, config, captions, audio, summary, encodeTrack }
}

// Do not retain decoded audio or the PCM generator in the export dialog.
export async function videoPreflight(p: Project, signal?: AbortSignal, scale = 1, options?: RenderOptions): Promise<VideoPreflight> {
  return (await videoPlan(p, signal, scale, options)).summary
}

export async function video(p: Project, progress: (t: string) => void, filename: string, mark: PaintMark, signal?: AbortSignal, scale = 1, onFrame?: (frames:number,scene:number,firstFrame?:HTMLCanvasElement)=>void, options?: RenderOptions) {
  const { clock, config, captions, audio, summary, encodeTrack } = await videoPlan(p, signal, scale, options)
  const { width, height, rate, constant } = summary
  const text = messages[p.locale]
  async function render(send: (canvas: HTMLCanvasElement, index: number, timestamp: number, keyFrame: boolean) => Promise<void>) {
    const { renderer, retrieve } = await import('./motion')
    const motion = renderer(true)
    try {
      const canvas = document.createElement('canvas')
      let lastUpdate = -Infinity
      for (const [i, page] of p.pages.entries()) {
        const settings = retrieve(p.id, page)
        const { fps, count, first } = clock.cuts[i]
        for (let j = 0; j < count; j++) {
          signal?.throwIfAborted()
          if (j % fps === 0)
            progress([text.rendering, i + 1, '·', j / fps + 1, text.of, page.duration, 's'].join(' '))
          if (
            settings
              ? await motion.draw(canvas, p, page, j / fps, settings, scale)
              : await paint(canvas, layersAt(page, j / fps, p), p.format, p.locale, scale, j / (fps * page.duration))
          )
            throw Error(text.adjust + ' ' + (i + 1))
          const at = clock.timeAt(first + j)
          const timestamp = Math.round(at * 1e6)
          if (!settings) drawCaptions(canvas, captions, at)
          mark(canvas)
          await send(canvas, first + j, timestamp, j % (2 * fps) === 0)
          if (onFrame && (!j || j + 1 === count || performance.now() - lastUpdate >= 100)) {
            lastUpdate = performance.now()
            onFrame(first + j + 1, i + 1, first + j === 0 ? canvas : undefined)
          }
        }
      }
    } finally {
      motion.dispose()
    }
  }
  if (!config || audio?.kind === 'desktop') {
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
  const { Muxer, StreamTarget } = await import('mp4-muxer')
  const file = mp4Parts()
  const target = new StreamTarget(file.output)
  const mux = new Muxer({
    target,
    ...(audio ? { audio: audio.audio } : {}),
    // Variable-rate cuts need a finer timescale than a single nominal fps.
    video: { codec: 'avc', width, height, ...(constant ? { frameRate: rate } : {}) },
    // Standard MP4 with a reserved front index. Allow 10 ms audio packets
    // and codec priming, well above the usual AAC / Opus packet counts.
    fastStart: {
      expectedVideoChunks: clock.frames,
      ...(audio ? { expectedAudioChunks: Math.ceil(clock.duration * 100) + 32 } : {}),
    },
  })
  // Verify every frame reached the muxer before reporting a successful save.
  let received = 0
  const queue = encoderQueue(width, height, text.incomplete, signal)
  const acknowledged = () => received
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      if (queue.failed || signal?.aborted) return
      try {
        if (!chunk.byteLength || chunk.timestamp !== Math.round(clock.timeAt(received) * 1e6)) {
          queue.fail()
          return
        }
        mux.addVideoChunk(chunk, avcMetadata(meta, config))
        received++
      } catch {
        queue.fail()
      }
    },
    error() { queue.fail() },
  })
  try {
    if (audio) {
      progress(text.audio + ' · ' + summary.audio)
      await encodeTrack(
        audio,
        clock.duration,
        mux,
        signal,
      )
    }
    signal?.throwIfAborted()
    encoder.configure(config)
    await render(async (canvas, index, timestamp, keyFrame) => {
      signal?.throwIfAborted()
      if (queue.failed) throw Error(text.incomplete)
      const vf = new VideoFrame(canvas, {
        timestamp,
        duration: Math.round(clock.timeAt(index + 1) * 1e6) - timestamp,
      })
      try {
        encoder.encode(vf, { keyFrame })
      } finally {
        vf.close()
      }
      if (index + 1 < clock.frames) await queue.wait(encoder, index + 1, acknowledged)
    })
    await queue.wait(encoder, clock.frames, acknowledged, true)
    signal?.throwIfAborted()
    if (queue.failed || received !== clock.frames) throw Error(text.incomplete)
    mux.finalize()
    return file.finish()
  } catch (error) {
    signal?.throwIfAborted()
    if (queue.failed) throw Error(text.incomplete)
    throw error
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}
