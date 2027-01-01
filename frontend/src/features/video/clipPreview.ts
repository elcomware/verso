import { frameCount } from '../animation/timing'
import type { Locale } from '../projects/model'

function waitFor(
  video: HTMLVideoElement,
  event: 'loadeddata' | 'seeked',
  locale: Locale,
  signal?: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    signal?.throwIfAborted()
    function cleanup() {
      clearTimeout(timer)
      video.removeEventListener(event, ready)
      video.removeEventListener('error', failed)
      video.removeEventListener('abort', failed)
      video.removeEventListener('emptied', failed)
      signal?.removeEventListener('abort', cancel)
    }
    function ready() {
      cleanup()
      resolve()
    }
    function failed() {
      cleanup()
      reject(decodeError(locale))
    }
    function cancel() {
      cleanup()
      reject(signal?.reason)
    }
    const timer = setTimeout(failed, 10000)
    video.addEventListener(event, ready)
    video.addEventListener('error', failed)
    video.addEventListener('abort', failed)
    video.addEventListener('emptied', failed)
    signal?.addEventListener('abort', cancel, { once: true })
  })
}

const decodeError = (locale: Locale) =>
  Error(
    locale === 'fr'
      ? 'Vidéo illisible sur cet appareil. Essayez un MP4 en H.264 ou un WebM en VP8.'
      : 'This device could not decode this clip. Try an H.264 MP4 or a VP8 WebM.',
  )

export function releaseVideo(video: HTMLVideoElement) {
  URL.revokeObjectURL(video.src)
  video.removeAttribute('src')
  video.load()
}

// A seek can finish before drawImage has a decoded frame, especially
// when several exports run in parallel. Probe one pixel on a disposable
// canvas once per decoder. The 'copy' operation also accepts a legitimately
// transparent frame. Two different sentinels distinguish a skipped draw
// from real black, transparent or single-colour footage.
async function firstDrawable(video: HTMLVideoElement, locale: Locale, signal?: AbortSignal) {
  const probe = document.createElement('canvas')
  probe.width = probe.height = 1
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw decodeError(locale)
  ctx.globalCompositeOperation = 'copy'
  const deadline = performance.now() + 5000
  for (;;) {
    signal?.throwIfAborted()
    if (video.error || performance.now() > deadline) throw decodeError(locale)
    if (video.readyState >= 2 && !video.seeking) {
      for (const red of [0, 255]) {
        ctx.fillStyle = red ? '#ff00ff' : '#00ff00'
        ctx.fillRect(0, 0, 1, 1)
        ctx.drawImage(video, 0, 0, 1, 1)
        const sample = ctx.getImageData(0, 0, 1, 1).data
        if (sample[0] !== red || sample[1] !== 255 - red || sample[2] !== red || sample[3] !== 255) return
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 16))
  }
}

export async function localVideo(file: File, locale: Locale = 'en', signal?: AbortSignal) {
  signal?.throwIfAborted()
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.preload = 'auto'
  try {
    const url = URL.createObjectURL(file)
    const loaded = waitFor(video, 'loadeddata', locale, signal)
    video.src = url
    await loaded
    if (!video.videoWidth || !video.videoHeight) throw decodeError(locale)
    if (!Number.isFinite(video.duration) || video.duration <= 0)
      throw Error(
        locale === 'fr' ? 'Utilisez une vidéo de durée connue.' : 'Use a video with a known duration.',
      )
    // Some decoders announce loadeddata before a drawable first frame exists.
    // Seek explicitly, even at zero. The browser applies MP4 display matrices
    // to both videoWidth/videoHeight and drawImage, including portrait clips.
    const first = waitFor(video, 'seeked', locale, signal)
    video.currentTime = 0
    await first
    await firstDrawable(video, locale, signal)
    return video
  } catch (e) {
    releaseVideo(video)
    throw e
  }
}

// A decoded sample can still belong to the preceding seek when the
// 'seeked' event fires. Reading the presentation timestamp avoids guessing
// from the picture (black and repeated frames are valid media).
function presented(video: HTMLVideoElement) {
  if (typeof VideoFrame === 'undefined' || video.readyState < 2) return
  try {
    const sample = new VideoFrame(video)
    const pts = sample.timestamp
    sample.close()
    return pts
  } catch {
    // Some WebViews expose VideoFrame but cannot construct it from a video.
    return
  }
}

export async function seekVideo(video: HTMLVideoElement, time: number, locale: Locale, signal?: AbortSignal) {
  signal?.throwIfAborted()
  // MP4 and WebM may round frame starts to different time bases. Sample
  // just inside the requested interval, leaving the output clock untouched.
  const target = Math.max(0, Math.min(video.duration - 0.001, time > 0 ? time + 0.0005 : 0))
  if (Math.abs(video.currentTime - target) <= 0.000001) return
  const previous = presented(video)
  const frame = waitFor(video, 'seeked', locale, signal)
  video.currentTime = target
  await frame
  // A slow source may legitimately span several timeline frames. Bound
  // the wait in that case and never seek ahead to force a new sample.
  const until = performance.now() + 32
  while (previous !== undefined && Math.abs(previous - time * 1e6) > 1000 &&
         presented(video) === previous && performance.now() < until) {
    signal?.throwIfAborted()
    await new Promise((resolve) => setTimeout(resolve, 4))
  }
  signal?.throwIfAborted()
}

export type PreviewCut = { start: number; speed: number; duration: number; fps: number }

// Generate only the active cut, at its actual frame cadence. The disposable
// silent proxy never enters a project, a backup, the audio path or an export.
export async function makePreview(file: File, cut: PreviewCut, signal: AbortSignal) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return
  const original = await localVideo(file, 'en', signal)
  let encoder: VideoEncoder | undefined
  try {
    const longest = Math.max(original.videoWidth, original.videoHeight)
    if (longest <= 480 || cut.start + cut.duration * cut.speed > original.duration + 1e-6) return
    const even = (size: number) => Math.max(2, 2 * Math.round((240 * size) / longest))
    const width = even(original.videoWidth)
    const height = even(original.videoHeight)
    const config: VideoEncoderConfig = {
      codec: 'avc1.42001f',
      width,
      height,
      framerate: cut.fps,
      bitrate: 1_200_000,
      latencyMode: 'realtime',
    }
    if (!(await VideoEncoder.isConfigSupported(config)).supported) return
    const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
    signal.throwIfAborted()
    const n = frameCount(cut.duration, cut.fps)
    const constant = Math.abs(n - cut.duration * cut.fps) < 1e-8
    const timeAt = (i: number) => Math.round((i === n ? cut.duration : i / cut.fps) * 1e6)
    const target = new ArrayBufferTarget()
    const mux = new Muxer({
      target,
      // A partial final frame needs a finer timescale than one tick per frame.
      video: { codec: 'avc', width, height, ...(constant ? { frameRate: cut.fps } : {}) },
      fastStart: 'in-memory',
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { alpha: false })!
    let received = 0
    let bytes = 0
    let failed = false
    encoder = new VideoEncoder({
      output(chunk, meta) {
        bytes += chunk.byteLength
        if (failed || signal.aborted || bytes > 8 * 1024 * 1024) {
          failed = true
          return
        }
        try {
          mux.addVideoChunk(chunk, meta)
          received++
        } catch {
          failed = true
        }
      },
      error() {
        failed = true
      },
    })
    encoder.configure(config)
    for (let i = 0; i < n; i++) {
      if (failed) return
      await seekVideo(original, cut.start + (i / cut.fps) * cut.speed, 'en', signal)
      signal.throwIfAborted()
      ctx.drawImage(original, 0, 0, width, height)
      // WebCodecs can emit a null chunk duration unless the input supplies it.
      // The MP4 muxer requires a duration, including on the last sample.
      const timestamp = timeAt(i)
      const frame = new VideoFrame(canvas, { timestamp, duration: timeAt(i + 1) - timestamp })
      try {
        // Independent frames for backwards scrubbing. Keep the queue bounded.
        encoder.encode(frame, { keyFrame: true })
      } finally {
        frame.close()
      }
      if (encoder.encodeQueueSize >= 4) await encoder.flush()
    }
    await encoder.flush()
    signal.throwIfAborted()
    if (failed || received !== n) return
    mux.finalize()
    return new File([target.buffer], 'preview.mp4', { type: 'video/mp4' })
  } finally {
    if (encoder && encoder.state !== 'closed') encoder.close()
    releaseVideo(original)
  }
}

// Sample the centres of equal time intervals, without stretching portrait footage.
export async function sampleStrip(
  video: HTMLVideoElement, canvas: HTMLCanvasElement, start: number, length: number,
  cells: number, locale: Locale, signal: AbortSignal, frameDividers = false,
) {
  const context = canvas.getContext('2d')
  if (!context) return
  const w = canvas.width / cells, h = canvas.height
  const scale = Math.max(w / video.videoWidth, h / video.videoHeight)
  const sw = w / scale, sh = h / scale
  for (let i = 0; i < cells; i++) {
    await seekVideo(video, start + length * (i + .5) / cells, locale, signal)
    if (signal.aborted) return
    context.drawImage(video, (video.videoWidth - sw) / 2, (video.videoHeight - sh) / 2,
      sw, sh, i * w, 0, w, h)
  }
  if (frameDividers && cells > 1) {
    // A quiet seam between actual sampled frames, never a repeated poster.
    context.fillStyle = '#0b171b99'
    for (let i = 1; i < cells; i++) context.fillRect(i * w - 1, 0, 2, h)
  }
  canvas.dataset.frameCount = String(cells)
  canvas.dataset.ready = 'true'
}
