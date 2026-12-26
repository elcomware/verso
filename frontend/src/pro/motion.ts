import type { Page, Project } from '../model'
import { formats } from '../model'
import { paint } from '../render'
import { compose, drawScene } from '../scene'
export interface Motion {
  effect: 'None' | 'Fade' | 'Rise' | 'Zoom'
  phase: 'In' | 'Out' | 'Loop'
  seconds: number
  scale: number
  ease: 'Linear' | 'Ease in' | 'Ease out' | 'Ease in-out'
  contrast: number
  brightness: number
  saturation: number
  speed: number
  video?: string
  start: number
  keys: { time: number; scale: number }[]
}
export const defaults: Motion = {
  effect: 'Zoom',
  phase: 'In',
  seconds: 0.8,
  scale: 110,
  ease: 'Ease in-out',
  brightness: 100,
  saturation: 100,
  contrast: 100,
  speed: 1,
  start: 0,
  keys: [],
}
const key = (project: string, page: string) => 'studio:motion:v1:' + project + ':' + page
export function retrieve(proj: string, id: string): Motion | undefined {
  try {
    const s = localStorage.getItem(key(proj, id))
    if (s) return { ...defaults, ...JSON.parse(s) }
  } catch {}
}
export function record(project: string, page: string, options: Motion) {
  localStorage.setItem(key(project, page), JSON.stringify(options))
}
export function saveClip(id: string, file?: File): Promise<File | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('social-studio-local-clips', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('clips')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('clips', file ? 'readwrite' : 'readonly'),
        s = tx.objectStore('clips')
      let result: File | undefined
      if (file) s.put(file, id)
      else {
        const get = s.get(id)
        get.onsuccess = () => {
          result = get.result
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve(result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}
const ready = (v: HTMLVideoElement, event: string) =>
  new Promise<void>((resolve, reject) => {
    const release = () => {
      clearTimeout(timer)
      v.removeEventListener(event, ok)
      v.removeEventListener('error', fail)
    }
    const ok = () => {
      release()
      resolve()
    }
    const fail = () => {
      release()
      reject(Error('Could not decode video. Try another MP4 or WebM.'))
    }
    const timer = setTimeout(fail, 10000)
    v.addEventListener(event, ok)
    v.addEventListener('error', fail)
  })
export async function localVideo(file: File) {
  const v = document.createElement('video')
  v.playsInline = true
  v.muted = true
  v.preload = 'auto'
  const wait = ready(v, 'loadeddata')
  v.src = URL.createObjectURL(file)
  try {
    await wait
    if (!isFinite(v.duration) || v.duration <= 0) throw Error('Use a video with a known duration.')
    return v
  } catch (e) {
    URL.revokeObjectURL(v.src)
    throw e
  }
}
export function effectAt(m: Motion, time: number, d: number) {
  const phase =
    m.phase === 'Loop'
      ? 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / m.seconds)
      : m.phase === 'Out'
        ? (d - time) / m.seconds
        : time / m.seconds
  const t = Math.min(1, Math.max(0, phase))
  const v =
    m.ease === 'Ease in'
      ? t * t
      : m.ease === 'Ease out'
        ? t * (2 - t)
        : m.ease === 'Ease in-out'
          ? t * t * (3 - 2 * t)
          : t
  let scale = m.effect === 'Zoom' ? 1 + (m.scale / 100 - 1) * (1 - v) : 1
  if (m.keys.length) {
    const l = m.keys.filter((k) => k.time <= time).at(-1) || { time: 0, scale: 100 },
      r = m.keys.find((k) => k.time > time)
    scale = r ? (l.scale + ((r.scale - l.scale) * (time - l.time)) / (r.time - l.time)) / 100 : l.scale / 100
  }
  return { opacity: m.effect === 'Fade' ? v : 1, rise: m.effect === 'Rise' ? 0.12 * (1 - v) : 0, scale }
}

// The same frame operation is used for scrubbing, playback and MP4 encoding.
export function renderer() {
  const raw = document.createElement('canvas')
  const videos = new Map<string, Promise<HTMLVideoElement>>()
  const images = new Map<string, Promise<HTMLImageElement>>()
  function load(src: string) {
    if (!images.has(src)) {
      const img = new Image()
      img.src = src
      images.set(
        src,
        img.decode().then(() => img),
      )
    }
    return images.get(src)!
  }
  async function draw(dst: HTMLCanvasElement, p: Project, g: Page, time: number, m: Motion, factor = 1) {
    let overflow = false
    if (m.video) {
      if (!videos.has(m.video))
        videos.set(
          m.video,
          saveClip(m.video).then((f) => {
            if (!f) throw Error('Re-import the original video on this device.')
            return localVideo(f)
          }),
        )
      const v = await videos.get(m.video)!
      const sought = Math.min(v.duration - 0.001, Math.max(0, m.start + time * m.speed))
      if (Math.abs(v.currentTime - sought) > 0.001) {
        const wait = ready(v, 'seeked')
        v.currentTime = sought
        await wait
      }
      const [w, h] = formats[p.format]
      raw.width = w * factor
      raw.height = h * factor
      const ctx = raw.getContext('2d')!,
        k = Math.max(raw.width / v.videoWidth, raw.height / v.videoHeight)
      ctx.drawImage(
        v,
        (raw.width - v.videoWidth * k) / 2,
        (raw.height - v.videoHeight * k) / 2,
        v.videoWidth * k,
        v.videoHeight * k,
      )
      const scene = compose(g, p.format, p.locale)
      ctx.scale(raw.width / scene.w, raw.height / scene.h)
      const logo = g.brand?.logo ? await load(g.brand.logo) : null
      await drawScene(ctx, scene, g, logo, load, '')
      overflow = scene.overflow
    } else overflow = await paint(raw, g, p.format, p.locale, factor)
    dst.width = raw.width
    dst.height = raw.height
    const c = dst.getContext('2d')!,
      w = dst.width,
      h = dst.height
    const e = effectAt(m, time, g.duration)
    c.fillStyle = '#111'
    c.fillRect(0, 0, w, h)
    c.filter = 'brightness(' + m.brightness + '%) saturate(' + m.saturation + '%) contrast(' + m.contrast + '%)'
    c.globalAlpha = e.opacity
    c.drawImage(raw, (w * (1 - e.scale)) / 2, h * ((1 - e.scale) / 2 + e.rise), w * e.scale, h * e.scale)
    return overflow
  }
  return {
    draw,
    dispose() {
      videos.forEach(
        (v) =>
          void v.then(
            (el) => URL.revokeObjectURL(el.src),
            () => {},
          ),
      )
      videos.clear()
      images.clear()
    },
  }
}
