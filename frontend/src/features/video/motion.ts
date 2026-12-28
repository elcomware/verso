import {applyCamera} from '../animation/engine'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { localVideo, releaseVideo, seekVideo } from './clipPreview'
import { isPreset, progress } from '../animation/brandMotion'
import { legacyMark } from '../brand/legacyMarks'
import { drawCaptions } from '../animation/captions'
import type { Page, Project } from '../projects/model'
import { formatInfo } from '../projects/model'
import { fonts, paint } from '../rendering/render'
import { imageCache } from '../rendering/imageCache'
import { compose, drawScene } from '../rendering/scene'
import { localNamespace } from '../../adapters/platform'
import { defaults, frameCount, layersAt, validTiming, type Timing } from '../animation/timing'
export { defaults, localVideo }
export type Motion = Timing

// The asset ID associates cuts. Storage remains scoped to a device profile
// and project, even when a portable copy retains the same logical asset.
export const clipKey = (project: string, asset: string) =>
  localNamespace() + ':video:' + project + ':' + asset
export class MissingClip extends Error {}
export function retrieve(proj: string, page: Page): Motion | undefined {
  if (page.timing) return page.timing
  const frameSettings = page.layers?.some(l=>l.motion) ? defaults : undefined
  if (localNamespace() !== profileKeys.device) return frameSettings
  try {
    const raw = localStorage.getItem('studio:motion:v1:' + proj + ':' + page.id)
    if (raw) {
      const settings = { ...defaults, ...JSON.parse(raw) }
      if (validTiming(settings, page.duration)) return settings
    }
  } catch {}
  return frameSettings
}
export function saveClip(id: string, file?: File | null, onlyIfMissing = false): Promise<File | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(profileKeys.clips, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('clips')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('clips', file === undefined ? 'readonly' : 'readwrite'),
        s = tx.objectStore('clips')
      let result: File | undefined
      if (file === null) s.delete(id)
      else if (file) {
        if (onlyIfMissing) s.add(file, id)
        else s.put(file, id)
      } else {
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
export function effectAt(m: Motion, time: number, d: number) {
  // Keep legacy keyframes for switching back to whole-frame effects.
  if (isPreset(m.effect)) return { opacity: 1, rise: 0, scale: 1 }
  const v = progress(m, time, d)
  let scale = m.effect === 'Zoom' ? 1 + (m.scale / 100 - 1) * (1 - v) : 1
  if (m.keys.length) {
    const l = m.keys.filter((k) => k.time <= time).at(-1) || { time: 0, scale: 100 },
      r = m.keys.find((k) => k.time > time)
    scale = r
      ? (l.scale + ((r.scale - l.scale) * (time - l.time)) / (r.time - l.time)) / 100
      : l.scale / 100
  }
  return { opacity: m.effect === 'Fade' ? v : 1, rise: m.effect === 'Rise' ? 0.12 * (1 - v) : 0, scale }
}

// The same frame operation is used for scrubbing, playback and MP4 encoding.
export function renderer() {
  const raw = document.createElement('canvas')
  const videos = new Map<string, Promise<HTMLVideoElement>>()
  const images = imageCache()
  const { load } = images
  async function videoFrame(
    dst: HTMLCanvasElement,
    p: Project,
    g: Page,
    time: number,
    m: Motion,
    factor: number,
    preview?: HTMLVideoElement,
  ) {
    if (!m.source) throw new MissingClip('Select a video before choosing a cover.')
    const address = clipKey(p.id, m.source.asset)
    if (!videos.has(address))
      videos.set(
        address,
        saveClip(address).then((f) => {
          if (!f) throw new MissingClip('Relink the original video in Video settings on this device.')
          return localVideo(f, p.locale)
        }),
      )
    const v = await videos.get(address)!
    if (m.start + g.duration * m.speed > v.duration + 1e-6)
      throw new MissingClip('Relink the source video. Its duration does not cover this cut.')
    // The optional proxy already has trim and speed baked into its local clock.
    // Crop against the original aspect ratio to prevent rounding drift.
    let frame = v
    if (preview?.readyState && !preview.error) {
      try {
        await seekVideo(preview, time, p.locale)
        if (preview.readyState >= 2) frame = preview
      } catch {
        // A released or undecodable proxy falls back to the original.
      }
    }
    if (frame === v) await seekVideo(v, m.start + time * m.speed, p.locale)
    const [w, h] = formatInfo(p.format)
    dst.width = w * factor
    dst.height = h * factor
    const ctx = dst.getContext('2d')!,
      k = Math.max(dst.width / v.videoWidth, dst.height / v.videoHeight) * (m.crop?.zoom ?? 1)
    ctx.drawImage(
      frame,
      (dst.width - v.videoWidth * k) * (m.crop?.x ?? 0.5),
      (dst.height - v.videoHeight * k) * (m.crop?.y ?? 0.5),
      v.videoWidth * k,
      v.videoHeight * k,
    )
  }
  async function poster(p: Project, g: Page, time: number, m: Motion) {
    // The canvas editor draws the live layers above this still. Never bake them in twice.
    const cover = document.createElement('canvas')
    await videoFrame(
      cover,
      p,
      g,
      time,
      m,
      Math.min(1, 1280 / Math.max(formatInfo(p.format)[0], formatInfo(p.format)[1])),
    )
    return cover.toDataURL('image/jpeg', 0.84)
  }
  async function drawCut(
    dst: HTMLCanvasElement,
    p: Project,
    g: Page,
    time: number,
    m: Motion,
    factor: number,
    preview?: HTMLVideoElement,
  ) {
    let overflow = false
    const title = isPreset(m.effect) && m.effect !== 'Still'
      ? { timing: m, time, duration: g.duration }
      : undefined
    g = layersAt(g, time, p)
    if (m.source) {
      await Promise.all([videoFrame(raw, p, g, time, m, factor, preview), fonts])
      if (!m.overlay || (time >= m.overlay.start && time < m.overlay.end)) {
        const scene = compose(g, p.format, p.locale),
          ctx = raw.getContext('2d')!
        ctx.scale(raw.width / scene.w, raw.height / scene.h)
        applyCamera(ctx,scene.items,scene.w,scene.h)
        const logo = g.brand?.logo ? await load(g.brand.logo) : await legacyMark(g)
        await drawScene(ctx, scene, g, logo, load, '', title)
        overflow = scene.overflow
      }
    } else overflow = await paint(raw, g, p.format, p.locale, factor, 0, '', false, title)
    dst.width = raw.width
    dst.height = raw.height
    const c = dst.getContext('2d')!,
      w = dst.width,
      h = dst.height
    const e = effectAt(m, time, g.duration)
    c.fillStyle = '#111'
    c.fillRect(0, 0, w, h)
    if (m.brightness!==100 || m.saturation!==100 || m.contrast!==100)
      c.filter = 'brightness(' + m.brightness + '%) saturate(' + m.saturation + '%) contrast(' + m.contrast + '%)'
    c.globalAlpha = e.opacity
    c.drawImage(raw, (w * (1 - e.scale)) / 2, h * ((1 - e.scale) / 2 + e.rise), w * e.scale, h * e.scale)
    return overflow
  }
  // Cross-dissolve from the last frame of the preceding cut, without changing
  // scene lengths or the audio clock. Cache the outgoing still while scrubbing.
  const outgoing = document.createElement('canvas')
  let cached: { page: Page; format: string; locale: string; factor: number } | undefined
  async function draw(
    dst: HTMLCanvasElement,
    p: Project,
    g: Page,
    time: number,
    m: Motion,
    factor = 1,
    preview?: HTMLVideoElement,
  ) {
    const fps = m.fps ?? 30
    const frame = Math.max(0, Math.min(frameCount(g.duration, fps) - 1, Math.floor(time * fps + 1e-8))) / fps
    const prev = m.dissolve && frame < m.dissolve ? p.pages[p.pages.findIndex(page=>page.id===g.id) - 1] : undefined
    if (prev && m.dissolve) {
      if (
        cached?.page !== prev ||
        cached.format !== p.format ||
        cached.locale !== p.locale ||
        cached.factor !== factor
      ) {
        try {
          const prior = retrieve(p.id, prev) || defaults
          const rate = prior.fps ?? 30
          await drawCut(
            outgoing,
            p,
            prev,
            (frameCount(prev.duration, rate) - 1) / rate,
            prior,
            factor,
          )
        } catch (error) {
          if (error instanceof MissingClip)
            throw Error('Relink the preceding video to preview the dissolve.')
          throw error
        }
        cached = prev.layers?.some(l=>l.motion?.voiceoverAnchorId)?undefined:{ page: prev, format: p.format, locale: p.locale, factor }
      }
    }
    const overflow = await drawCut(dst, p, g, frame, m, factor, preview)
    if (prev && m.dissolve) {
      const ctx = dst.getContext('2d')!
      ctx.filter = 'none'
      ctx.globalAlpha = 1 - frame / m.dissolve
      ctx.drawImage(outgoing, 0, 0)
    }
    const track = p.locale === 'fr' ? p.captionsFr : p.captions
    if (track?.burn) {
      const start =
        p.pages.slice(0, p.pages.findIndex(page=>page.id===g.id)).reduce((t, page) => t + Math.round(page.duration * 10), 0) /
        10
      drawCaptions(dst, track, start + frame)
    }
    return overflow
  }
  return {
    draw,
    poster,
    dispose() {
      videos.forEach((v) => void v.then(releaseVideo, () => {}))
      videos.clear()
      images.clear()
      cached = undefined
      raw.width = outgoing.width = 0
    },
  }
}
