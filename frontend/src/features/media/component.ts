import type { Component, Primitive } from '../../ports/creative'
import { validObjectMotion } from '../animation/objectMotion.ts'
import { validMotionPath } from '../animation/motionPath.ts'
import { validStage } from '../video/stage3d/validateStage.ts'

const color = (v: string) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v)
const id = (v: string) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v)
const time = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 1200000
export function validComponent(c: Component, dependencies: string[]) {
  const ref = (v: string) => dependencies.includes(v)
  function part(p: Primitive) {
    if (!p) return false
    const only = (keys: string) => Object.keys(p).every((k) => k === 'kind' || keys.split(' ').includes(k))
    switch (p.kind) {
      case 'stage':
        return only('stage') && validStage(p.stage)
      case 'action':
        return only('motion') && validObjectMotion(p.motion, 'box')
      case 'transition':
        return only('dissolve') && Number.isFinite(p.dissolve) && p.dissolve >= 0 && p.dissolve <= 1
      case 'stroke':
        return (
          only('path order width color') &&
          validMotionPath(p.path) &&
          Number.isInteger(p.order) &&
          p.order >= 0 &&
          p.order < 256 &&
          Number.isFinite(p.width) &&
          p.width > 0 &&
          p.width <= 100 &&
          color(p.color)
        )
      case 'vector':
      case 'bitmap':
        return (
          only('asset opacity') &&
          ref(p.asset) &&
          Number.isFinite(p.opacity) &&
          p.opacity >= 0 &&
          p.opacity <= 1
        )
      case 'sprite':
        return (
          only('frames fps') &&
          Array.isArray(p.frames) &&
          p.frames.length > 0 &&
          p.frames.length <= 256 &&
          p.frames.every(ref) &&
          Number.isFinite(p.fps) &&
          p.fps > 0 &&
          p.fps <= 60
        )
      case 'rig': {
        const seen = new Set<string>()
        return (
          only('joints') &&
          Array.isArray(p.joints) &&
          p.joints.length > 0 &&
          p.joints.length <= 256 &&
          p.joints.every((j) => {
            if (
              !j ||
              !id(j.id) ||
              seen.has(j.id) ||
              Object.keys(j).some((k) => !['id', 'parent'].includes(k)) ||
              (j.parent !== undefined && !seen.has(j.parent))
            )
              return false
            seen.add(j.id)
            return true
          })
        )
      }
      case 'pose':
        return (
          only('rig rotations') &&
          ref(p.rig) &&
          !!p.rotations &&
          Object.keys(p.rotations).length > 0 &&
          Object.entries(p.rotations).every(
            ([k, v]) =>
              id(k) &&
              Array.isArray(v) &&
              v.length === 3 &&
              v.every((n) => Number.isFinite(n) && Math.abs(n) <= 720),
          )
        )
      case 'clip':
        return (
          only('rig durationMs tracks') &&
          (!p.rig || ref(p.rig)) &&
          time(p.durationMs) &&
          p.durationMs > 0 &&
          Array.isArray(p.tracks) &&
          p.tracks.every(ref)
        )
      case 'material':
        return only('color texture') && color(p.color) && (p.texture === undefined || ref(p.texture))
      case 'scene':
        return only('nodes') && Array.isArray(p.nodes) && p.nodes.every(ref)
      case 'audio':
      case 'video':
        return (
          only('asset startMs durationMs') &&
          ref(p.asset) &&
          time(p.startMs) &&
          time(p.durationMs) &&
          p.durationMs > 0
        )
      default:
        return false
    }
  }
  return (
    c?.schema === 1 &&
    Object.keys(c).length === 2 &&
    Array.isArray(c.parts) &&
    c.parts.length > 0 &&
    c.parts.length <= 256 &&
    c.parts.every(part)
  )
}
