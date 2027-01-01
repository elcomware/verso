import type { ClipFraming } from '../video/footageTransform.ts'
import {validModel,type Model3D} from '../video/models/model.ts'
import {posed} from './poses.ts'
import { validWheel, wheelSegment, type Wheel } from '../video/wheel/model.ts'
import { validLesson, type Lesson } from '../video/guide/lesson.ts'
import { validStage, type Stage } from '../video/stage3d/validateStage.ts'
import {entering} from './entrance.ts'
import { isPreset, type Preset } from './brandMotion.ts'
import type { Layer } from '../layers/layers.ts'
import {objectFrame, sample, timeline} from './engine.ts'
import type { Page, Project } from '../projects/model.ts'

export const frameRates = [24, 25, 30, 50, 60] as const
export interface Timing {
  model?: Model3D
  stage?: Stage
  lesson?: Lesson
  wheel?: Wheel
  roll?: boolean
  fps?: (typeof frameRates)[number]
  effect: Preset | 'None' | 'Fade' | 'Rise' | 'Zoom'
  phase: 'In' | 'Out' | 'Loop'
  seconds: number
  scale: number
  ease: 'Linear' | 'Ease in' | 'Ease out' | 'Ease in-out'
  contrast: number
  brightness: number
  saturation: number
  speed: number
  source?: { asset: string; seconds: number }
  start: number
  // Optional fields keep pre-audio edits silent and centred.
  clipGain?: number
  crop?: ClipFraming
  overlay?: { start: number; end: number }
  dissolve?: number
  keys: { time: number; scale: number }[]
}
export const defaults: Timing = {
  fps: 30,
  effect: 'Still',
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
const between = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
export function validTiming(t: Timing, duration: number) {
  if (
    !t ||
    typeof t !== 'object' ||
    Object.keys(t).some(
      (k) =>
        !['model', 'roll', 'stage', 'lesson', 'wheel', 'source', 'clipGain', 'crop', 'overlay', 'dissolve'].includes(k) &&
        !Object.hasOwn(defaults, k),
    )
  )
    return false
  if (
    (t.fps !== undefined && !frameRates.includes(t.fps)) ||
    (!isPreset(t.effect) && !['None', 'Fade', 'Rise', 'Zoom'].includes(t.effect)) ||
    !['In', 'Out', 'Loop'].includes(t.phase) ||
    !['Linear', 'Ease in', 'Ease out', 'Ease in-out'].includes(t.ease) ||
    !between(t.seconds, 0.1, 3) ||
    !between(t.scale, 100, 130) ||
    ![t.brightness, t.contrast, t.saturation].every((n) => between(n, 0, 200)) ||
    !between(t.speed, 0.25, 3) ||
    !between(t.start, 0, 86400) ||
    !Array.isArray(t.keys) ||
    t.keys.length > 128 ||
    !t.keys.every(
      (k, i, a) =>
        k &&
        Object.keys(k).length === 2 &&
        between(k.time, 0, 15) &&
        between(k.scale, 100, 130) &&
        (!i || a[i - 1].time < k.time),
    )
  )
    return false
  if(t.model!==undefined&&(!validModel(t.model)||t.model.asset===t.source?.asset))return false
  if(t.roll!==undefined&&typeof t.roll!=='boolean')return false
  if (t.wheel !== undefined && (!validWheel(t.wheel) || t.stage !== undefined || t.lesson !== undefined || t.source !== undefined)) return false
  if (t.lesson !== undefined && (!validLesson(t.lesson) || t.stage !== undefined || t.source !== undefined)) return false
  if(t.stage!==undefined&&(!validStage(t.stage)||t.source!==undefined))return false
  if (t.dissolve !== undefined && !between(t.dissolve, 0, 1)) return false
  if (t.source === undefined)
    return (
      t.start === 0 &&
      t.speed === 1 &&
      t.clipGain === undefined &&
      t.crop === undefined &&
      t.overlay === undefined
    )
  if (t.clipGain !== undefined && !between(t.clipGain, 0, 1)) return false
  if (
    t.crop !== undefined &&
    (!t.crop ||
      Object.keys(t.crop).some(k=>!['x','y','zoom','rotation','fit'].includes(k)) ||
      !between(t.crop.x, 0, 1) ||
      !between(t.crop.y, 0, 1) ||
      !between(t.crop.zoom, 1, 3) ||
      (t.crop.rotation!==undefined&&!between(t.crop.rotation,-180,180)) ||
      (t.crop.fit!==undefined&&!["fill","contain"].includes(t.crop.fit)))
  )
    return false
  if (
    t.overlay !== undefined &&
    (!t.overlay ||
      Object.keys(t.overlay).length !== 2 ||
      !between(t.overlay.start, 0, duration) ||
      !between(t.overlay.end, t.overlay.start, duration))
  )
    return false
  return (
    !!t.source &&
    Object.keys(t.source).length === 2 &&
    typeof t.source.asset === 'string' &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(t.source.asset) &&
    between(t.source.seconds, 1, 86400) &&
    t.start + duration * t.speed <= t.source.seconds + 1e-6
  )
}
export const tenths = (n: number) => Math.floor(n * 10 + 1e-6) / 10
export function available(t: Timing) {
  return t.source ? Math.min(15, tenths((t.source.seconds - t.start) / t.speed)) : 15
}
export function trim(
  t: Timing,
  duration: number,
  change: Partial<Pick<Timing, 'speed' | 'start'>> & { duration?: number },
) {
  const speed = change.speed ?? t.speed
  const start = change.start ?? t.start
  const next = { ...t, speed, start }
  // Hold the same source interval when possible, with tenth-second cuts.
  const wanted = change.duration ?? tenths((duration * t.speed) / speed)
  const length = Math.min(available(next), Math.max(1, wanted))
  if (t.overlay)
    next.overlay = {
      start: Math.min(t.overlay.start, length),
      end: t.overlay.end === duration ? length : Math.min(t.overlay.end, length),
    }
  if (length < 1 || !validTiming(next, length)) throw Error('Keep at least one second of video.')
  return {
    duration: length,
    timing: {
      ...next,
      seconds: Math.min(t.seconds, length),
      keys: t.keys.filter((k) => k.time <= length),
    },
  }
}
// Sample the original performance on both sides of a cut. Rounding and
// slicing its curves would also lose the lead-in to the next mouth shape.
function takeSegment(stage:Stage,offset:number,total:number):Stage{
  const takeDuration=stage.takeDuration??total
  // A cut inside a held final pose starts past the end of the take. Keep that
  // offset: body and voice share it, and clamping one would move the arms.
  const takeStart=Math.min(86400,(stage.takeStart??0)+offset)
  const voiceStart=Math.min(86400,(stage.voiceStart??0)+offset)
  const talkUntil=stage.talkUntil??Math.max(total,stage.talkFrom??0)
  return {...stage,takeStart,takeDuration,voiceStart,talkUntil}
}
export function splitTiming(t: Timing, span: number, total: number) {
  const rightLength = Math.round((total - span) * 10) / 10
  const prev = t.keys.filter((k) => k.time <= span).at(-1) || { time: 0, scale: 100 }
  const after = t.keys.find((k) => k.time > span)
  const scale = after
    ? prev.scale + ((after.scale - prev.scale) * (span - prev.time)) / (after.time - prev.time)
    : prev.scale
  const left = t.keys.filter((k) => k.time < span)
  const right = t.keys.filter((k) => k.time > span).map((k) => ({ ...k, time: k.time - span }))
  if (t.keys.length) {
    if (after) left.push({ time: span, scale })
    if (t.keys.some((k) => k.time <= span)) right.unshift({ time: 0, scale })
  }
  const stage=t.stage
  const speechIndex=stage?.speechCurve?Math.round((stage.speechCurve.length-1)*
    (span-(stage.talkFrom??0))/Math.max(.001,(stage.talkUntil??total)-(stage.talkFrom??0))):0
  return [
    {
      duration: span,
      timing: {
        ...t,
        ...(t.wheel ? {wheel:wheelSegment(t.wheel,0,total)} : {}),
        ...(stage?.castStyle==='body'?{stage:takeSegment(stage,0,total)}:
          stage?.speechCurve && stage.talkUntil===undefined && span>(stage.talkFrom??0) ? {
          stage:{...stage,speechCurve:stage.speechCurve.slice(0,speechIndex+1),
            ...(stage.speechShape?{speechShape:stage.speechShape.slice(0,speechIndex+1)}:{}),
            ...(stage.speechArticulation?{speechArticulation:stage.speechArticulation.slice(0,speechIndex+1)}:{})},
        }:{}),
        ...(t.overlay
          ? { overlay: { start: Math.min(t.overlay.start, span), end: Math.min(t.overlay.end, span) } }
          : {}),
        keys: left,
        seconds: Math.min(span, t.seconds),
      },
    },
    {
      duration: rightLength,
      timing: {
        ...t,
        keys: right,
        ...(t.model?{model:{...t.model,offset:t.model.offset+span}}:{}),
        // The second half continues the cut instead of starting another transition.
        dissolve: undefined,
        ...(t.wheel ? {wheel:wheelSegment(t.wheel,span,total)} : {}),
        ...(stage?.castStyle==='body'?{stage:takeSegment(stage,span,total)}:t.stage ? {stage:{...t.stage,
          ...(t.stage.speechCurve && span>(t.stage.talkFrom??0) ? {
            speechCurve:t.stage.speechCurve.slice(speechIndex)||'0',
            ...(t.stage.speechArticulation?{speechArticulation:t.stage.speechArticulation.slice(speechIndex)||'0'}:{}),
            ...(t.stage.speechShape?{speechShape:t.stage.speechShape.slice(speechIndex)||'0'}:{}),
          }:{}),
          ...(t.stage.talkFrom===undefined?{}:{talkFrom:Math.max(0,t.stage.talkFrom-span)}),
          ...(t.stage.talkUntil===undefined?{}:{talkUntil:Math.max(0,t.stage.talkUntil-span)}),
        }}:{}),
        ...(t.overlay
          ? {
              overlay: {
                start: Math.max(0, Math.min(rightLength, t.overlay.start - span)),
                end: Math.max(0, Math.min(rightLength, t.overlay.end - span)),
              },
            }
          : {}),
        start: t.source ? t.start + span * t.speed : 0,
        seconds: Math.min(rightLength, t.seconds),
      },
    },
  ]
}

// Scene boundaries are exact tenth seconds. The final frame may be shorter
// than the rest, so changing rates never moves the next cut or its audio.
export function frameCount(duration: number, fps: number) {
  return Math.ceil(duration * fps - 1e-8)
}

// Window ends are exclusive. A drawing that finishes exactly at 1 s in a
// one-second scene will never be seen complete, even at 60 fps.
export function motionWindow(page: Page, layer: Layer) {
  const span = page.duration * 1000
  const overlay = page.timing?.overlay
  const from = Math.max((layer.window?.start ?? 0) * span, (overlay?.start ?? 0) * 1000)
  const until = Math.min((layer.window?.end ?? 1) * span, (overlay?.end ?? page.duration) * 1000)
  const fps = page.timing?.fps ?? 30
  return {
    from: Math.ceil(from - 1e-7),
    last: Math.floor((frameCount(until / 1000, fps) - 1) * 1000 / fps + 1e-7),
  }
}

export function frameClock(pages: Pick<Page, 'timing' | 'duration'>[]) {
  let duration = 0,
    frames = 0
  const cuts = pages.map((page) => {
    const fps = page.timing?.fps ?? 30
    const count = frameCount(page.duration, fps)
    const cut = { start: duration, first: frames, fps, count }
    duration = Math.round((duration + page.duration) * 10) / 10
    frames += count
    return cut
  })
  const reverse = [...cuts].reverse()
  function timeAt(index: number) {
    if (index <= 0) return 0
    if (index >= frames) return duration
    const cut = reverse.find((c) => c.first <= index)!
    return cut.start + (index - cut.first) / cut.fps
  }
  function indexAt(seconds: number) {
    if (seconds <= 0) return 0
    if (seconds >= duration) return frames
    const cut = reverse.find((c) => c.start <= seconds)!
    const local = Math.floor((seconds - cut.start) * cut.fps + 1e-8)
    return cut.first + Math.min(cut.count - 1, local)
  }
  function nearest(seconds: number) {
    const index = indexAt(seconds)
    const left = timeAt(index),
      right = timeAt(index + 1)
    return seconds - left < right - seconds ? left : right
  }
  return { duration, frames, cuts, indexAt, timeAt, nearest }
}

// Keep hidden objects in the layout so the bounding boxes of other layers
// stay fixed. This is a frame-local view, never an edit to the source page.
export function layersAt(page: Page, time: number, project?: Project): Page {
  if (!page.layers?.some((l) => l.window || l.entrance || l.motion)) return page
  const part = time / page.duration
  const clips = timeline(page,project)
  return {
    ...page,
    layers: page.layers.map((l) => {
      const hidden = l.window && (part + 1e-9 < l.window.start || part + 1e-9 >= l.window.end)
      const clip=clips.get(l.id)
      if (clip&&l.motion) {
        const phase=sample(clip,l.motion,time*1000)
        return {...posed(l,time*1000),hidden:!!hidden||!phase.visible,[objectFrame]:phase}
      }
      return hidden ? { ...l, hidden: true } : entering(l,time,page.duration)
    }),
  }
}

export function cutLayers(layers: Layer[] | undefined, start: number, end: number, offsetMs=0): Layer[] | undefined {
  const rebase = (n: number) => Math.min(1, Math.max(0, (n - start) / (end - start)))
  return layers?.map((l) => {
    const cut = l.window ? { ...l, window: { start: rebase(l.window.start), end: rebase(l.window.end) } } : l
    return l.motion && offsetMs ? {...cut,motion:{...l.motion,clipOffset:(l.motion.clipOffset??0)+offsetMs}} : cut
  })
}
