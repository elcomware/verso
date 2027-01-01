import { footageTransform } from './footageTransform'
import {applyCamera} from '../animation/engine'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { localVideo, releaseVideo, seekVideo } from './clipPreview'
import { sequentialDecoder } from './decoder'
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
// Reuse full-resolution backing surfaces throughout a long export. Assigning
// width and height on every frame can allocate multiple 8 MB surfaces per pass.
function resetFrame(canvas: HTMLCanvasElement, width: number, height: number) {
  const w=Math.round(width),h=Math.round(height)
  if(canvas.width!==w || canvas.height!==h) {
    canvas.width=w
    canvas.height=h
  } else {
    const context=canvas.getContext('2d')!
    if (typeof context.reset==='function') context.reset()
    else canvas.width=w
  }
}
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
export function saveClip(id: string, file?: File | null, onlyIfMissing = false, guard:()=>void=()=>{}): Promise<File | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(profileKeys.clips, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('clips')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('clips', file === undefined ? 'readonly' : 'readwrite'),
        s = tx.objectStore('clips')
      let result: File | undefined
      try{guard()}catch(e){tx.abort();db.close();reject(e);return}
      if (file === null) s.delete(id)
      else if (file) {
        if (onlyIfMissing) s.add(file, id).onsuccess=()=>{try{guard()}catch{tx.abort()}}
        else s.put(file, id).onsuccess=()=>{try{guard()}catch{tx.abort()}}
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
export function renderer(sequential = false) {
  let models: ReturnType<typeof import('./models/render').modelPlayer> | undefined
  let panel: HTMLCanvasElement | undefined
  const raw = document.createElement('canvas')
  const videos = new Map<string, Promise<HTMLVideoElement>>()
  const originals = new WeakMap<HTMLVideoElement, File>()
  type Decoder = Awaited<ReturnType<typeof sequentialDecoder>>
  let active: { video: HTMLVideoElement; decoder?: Decoder } | undefined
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
    if (!videos.has(address) && videos.size>=3) {
      const oldest=videos.keys().next().value!
      void videos.get(oldest)?.then(releaseVideo,()=>{})
      videos.delete(oldest)
    }
    if (!videos.has(address))
      videos.set(
        address,
        saveClip(address).then(async (f) => {
          if (!f) throw new MissingClip('Relink the original video in Video settings on this device.')
          const video = await localVideo(f, p.locale)
          if (sequential) originals.set(video, f)
          return video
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
    const [w, h] = formatInfo(p.format)
    resetFrame(dst, w * factor, h * factor)
    const ctx=dst.getContext('2d')!, framing=footageTransform(dst.width,dst.height,v.videoWidth,v.videoHeight,m.crop)
    const paintFrame=(source:HTMLVideoElement|VideoFrame)=>{
      if(framing.contain){
        // A real fit/letterbox, not transparent preview-only CSS. The cover
        // and both native/browser frame encoders see the same neutral fill.
        ctx.save();ctx.fillStyle='#111';ctx.fillRect(0,0,dst.width,dst.height);ctx.restore()
      }
      if(!framing.angle){
        ctx.drawImage(source,framing.left,framing.top,framing.width,framing.height)
        return
      }
      ctx.save()
      ctx.translate(framing.cx,framing.cy)
      ctx.rotate(framing.angle)
      ctx.drawImage(source,-framing.width/2,-framing.height/2,framing.width,framing.height)
      ctx.restore()
    }
    const sourceTime = m.start + time * m.speed
    // Only exports are monotone. Retain at most one full-resolution decoder,
    // including during dissolves. Seeking remains available for every cut.
    if (frame === v && sequential) {
      if (active?.video !== v) {
        active?.decoder?.close()
        active = { video: v, decoder: await sequentialDecoder(originals.get(v)!, v) }
      }
      if (active.decoder) {
        try {
          const decoded = await active.decoder.at(sourceTime)
          if (decoded) return paintFrame(decoded)
        } catch {
          // Some WebViews expose VideoFrame but cannot draw it to a canvas.
        }
        active.decoder.close()
        active.decoder = undefined
      }
    }
    if (frame === v) await seekVideo(v, sourceTime, p.locale)
    paintFrame(frame)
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
    stageScale = factor,
    cpuPreview = false,
  ) {
    let overflow = false
    const title = isPreset(m.effect) && m.effect !== 'Still'
      ? { timing: m, time, duration: g.duration }
      : undefined
    let modelFrame
    if(m.model){
      models??=(await import('./models/render')).modelPlayer()
      const address=clipKey(p.id,m.model.asset)
      modelFrame=await models.frame(address,()=>saveClip(address),m.model,time,stageScale,cpuPreview)
    }
    g = layersAt(g, time, p)
    const e = effectAt(m, time, g.duration)
    // An opaque 3D export without a whole-frame transform can be composed in
    // place. Keep the intermediate surface for filters, fades and zooms.
    const direct = sequential && m.stage && e.scale===1 && e.opacity===1 && e.rise===0 &&
      m.brightness===100 && m.contrast===100 && m.saturation===100
    const target = direct ? dst : raw
    if (m.source || m.stage) {
      if(m.stage){
        await fonts
        const [width,height]=formatInfo(p.format)
        resetFrame(target,width*factor,height*factor)
        const frame=m.stage.frame
        const surface=frame?(panel??=document.createElement('canvas')):target
        if(frame)resetFrame(surface,target.width/2,target.height)
        if (m.stage.castStyle==='body'||m.stage.pipLook?.edition) {
          const {renderPremium}=await import('./premium/render')
          await renderPremium(surface.getContext('2d')!,surface.width,surface.height,m.stage,time,g.duration,
            false,Math.min(1,stageScale/factor),cpuPreview)
        } else if (m.stage.setting==='illustrated') {
          const {drawCast}=await import('./guide/drawCast')
          drawCast(surface.getContext('2d')!,surface.width,surface.height,m.stage,time,g.duration)
        } else {
          const {renderStage}=await import('./stage3d')
          renderStage(surface.getContext('2d')!,surface.width,surface.height,m.stage,time,g.duration,Math.min(1,stageScale/factor),cpuPreview)
        }
        if(frame){
          const ctx=target.getContext('2d')!
          ctx.save()
          ctx.fillStyle=g.fill??'#ffffff'
          ctx.fillRect(0,0,target.width,target.height)
          ctx.drawImage(surface,frame==='left'?0:target.width-surface.width,0)
          ctx.restore()
        }
      }else await Promise.all([videoFrame(raw, p, g, time, m, factor, preview), fonts])
      if(modelFrame){
        const ctx=target.getContext('2d')!,w=1080,h=w*target.height/target.width
        ctx.save();ctx.scale(target.width/w,target.width/w)
        modelFrame(ctx,w,h)
        ctx.restore()
      }
      if (!m.overlay || (time >= m.overlay.start && time < m.overlay.end)) {
        const scene = compose(g, p.format, p.locale),
          ctx = target.getContext('2d')!
        ctx.save()
        ctx.scale(target.width / scene.w, target.height / scene.h)
        if(m.roll)ctx.translate(0,scene.h*(1-2*time/g.duration))
        applyCamera(ctx,scene.items,scene.w,scene.h)
        const logo = g.brand?.logo ? await load(g.brand.logo) : await legacyMark(g)
        await drawScene(ctx, scene, g, logo, load, '', title)
        ctx.restore()
        overflow = scene.overflow
      }
    } else {
      // A scrub may supply a newer diagram than the last saved page.
      const scene = (m.wheel || g.timing?.wheel) && m !== g.timing ? {...g, timing:m} : g
      overflow = await paint(raw, scene, p.format, p.locale, factor, 0, '', false, title, undefined, undefined, m.roll ? 1-2*time/g.duration : 0, time, modelFrame)
    }
    if (direct) return overflow
    resetFrame(dst,raw.width,raw.height)
    const c = dst.getContext('2d')!,
      w = dst.width,
      h = dst.height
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
  let cached: { page: Page; format: string; locale: string; factor: number; stageScale: number; cpuPreview: boolean } | undefined
  async function draw(
    dst: HTMLCanvasElement,
    p: Project,
    g: Page,
    time: number,
    m: Motion,
    factor = 1,
    preview?: HTMLVideoElement,
    stageScale = factor,
    cpuPreview = false,
  ) {
    const fps = m.fps ?? 30
    const frame = Math.max(0, Math.min(frameCount(g.duration, fps) - 1, Math.floor(time * fps + 1e-8))) / fps
    const prev = m.dissolve && frame < m.dissolve ? p.pages[p.pages.findIndex(page=>page.id===g.id) - 1] : undefined
    if (prev && m.dissolve) {
      if (
        cached?.page !== prev ||
        cached.format !== p.format ||
        cached.locale !== p.locale ||
        cached.factor !== factor || cached.cpuPreview !== cpuPreview ||
        // A drop in playback detail does not invalidate a sharper frozen
        // frame. Upgrades (including pause) still refresh a coarse stage.
        cached.stageScale < stageScale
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
            undefined,
            stageScale, cpuPreview,
          )
        } catch (error) {
          if (error instanceof MissingClip)
            throw Error('Relink the preceding video to preview the dissolve.')
          throw error
        }
        cached = prev.layers?.some(l=>l.motion?.voiceoverAnchorId)?undefined:{ page: prev, format: p.format, locale: p.locale, factor, stageScale, cpuPreview }
      }
    }
    const overflow = await drawCut(dst, p, g, frame, m, factor, preview, stageScale, cpuPreview)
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
      active?.decoder?.close()
      active = undefined
      videos.forEach((v) => void v.then(releaseVideo, () => {}))
      models?.dispose()
      videos.clear()
      images.clear()
      cached = undefined
      raw.width = outgoing.width = 0
    },
  }
}
