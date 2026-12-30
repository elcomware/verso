import type { Layer } from '../layers/layers.ts'
import { smooth } from './engine.ts'

export const poseDelta = Symbol('Verso pose translation')
export type TranslatedLayer = Layer & { [poseDelta]?: { x: number; y: number } }
export type Pose = { ms: number; x: number; y: number; scale: number; angle: number; opacity: number }
export const rest: Pose = { ms: 0, x: 0, y: 0, scale: 1, angle: 0, opacity: 1 }
export function validPoses(keys: Pose[]) {
  return (
    Array.isArray(keys) &&
    keys.length > 0 &&
    keys.length <= 128 &&
    keys.every(
      (p, i) =>
        p &&
        Object.keys(p).length === 6 &&
        Object.values(p).every(Number.isFinite) &&
        p.ms >= 0 &&
        p.ms <= 300000 &&
        (!i || keys[i - 1].ms < p.ms) &&
        Math.abs(p.x) <= 200 &&
        Math.abs(p.y) <= 200 &&
        Math.abs(p.angle) <= 720 &&
        p.scale >= 0.05 &&
        p.scale <= 8 &&
        p.opacity >= 0 &&
        p.opacity <= 1,
    )
  )
}
export function poseAt(keys: Pose[], ms: number, eased: boolean): Pose {
  const a = keys.filter((p) => p.ms <= ms).at(-1) ?? keys[0],
    b = keys.find((p) => p.ms > ms) ?? a
  const t = a === b ? 0 : (ms - a.ms) / (b.ms - a.ms)
  const mix = (x: number, y: number) => x + (y - x) * (eased ? smooth(t) : t)
  return {
    ms,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    angle: mix(a.angle, b.angle),
    scale: mix(a.scale, b.scale),
    opacity: mix(a.opacity, b.opacity),
  }
}
export function posed(l: Layer, ms: number) {
  const m = l.motion
  if (!m?.poses) return l
  const p = poseAt(m.poses, ms + (m.clipOffset ?? 0), m.easingCurve === 'easeInOutQuad')
  return {
    ...l,
    [poseDelta]: { x: p.x / 100, y: p.y / 100 },
    angle: (l.angle ?? 0) + p.angle,
    opacity: (l.opacity ?? 1) * p.opacity,
    motion: { ...m, scaleX: (m.scaleX ?? 1) * p.scale, scaleY: (m.scaleY ?? 1) * p.scale },
  }
}
