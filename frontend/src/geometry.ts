import type { Item } from './scene'
import type { Layer } from './layers'

export const grips = [
  ['nw', -1, -1, 'top left'],
  ['n', 0, -1, 'top'],
  ['ne', 1, -1, 'top right'],
  ['e', 1, 0, 'right'],
  ['se', 1, 1, 'bottom right'],
  ['s', 0, 1, 'bottom'],
  ['sw', -1, 1, 'bottom left'],
  ['w', -1, 0, 'left'],
] as const
export type Grip = (typeof grips)[number]
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

function rotate(x: number, y: number, degrees: number) {
  const a = (degrees * Math.PI) / 180
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }
}

export function cursorFor(grip: Grip, angle: number) {
  const degrees = angle + (Math.atan2(grip[2], grip[1]) * 180) / Math.PI
  return ['ew', 'nwse', 'ns', 'nesw'][(Math.round(degrees / 45) + 8) % 4] + '-resize'
}

// Pointer input is in artboard coordinates. Do all resizing in the object's
// local axes, then transform the centre shift back around the opposite grip.
export function dragSize(
  it: Item,
  grip: Grip,
  dx: number,
  dy: number,
  w: number,
  h: number,
  shift = false,
) {
  const local = rotate(dx, dy, -(it.l.angle ?? 0))
  return sizeFromGrip(it, grip, local.x * grip[1], local.y * grip[2], w, h, shift)
}

export function sizeFromGrip(
  it: Item,
  grip: Grip,
  dw: number,
  dh: number,
  w: number,
  h: number,
  shift = false,
): Partial<Layer> {
  const [, sx, sy] = grip
  const kind = it.l.kind
  const angle = it.l.angle ?? 0
  const reflow = shift && kind === 'text' && sy === 0
  const proportional = !reflow && (kind === 'text' || kind === 'brand' || shift)
  const minW = w * 0.01,
    minH = h * 0.001
  if (proportional) {
    // Project diagonal motion onto the original aspect vector. On an edge,
    // only the perpendicular component controls the size.
    const a = sx ? it.w : 0,
      b = sy ? it.h : 0
    const growth = (a * dw + b * dh) / (a * a + b * b)
    const fontMin = kind === 'text' ? 8 / it.nominal : 0
    const fontMax = kind === 'text' ? 400 / it.nominal : Infinity
    const factor = clamp(
      1 + growth,
      Math.max(fontMin, minW / it.w, minH / it.h),
      Math.min(fontMax, w / it.w, h / it.h),
    )
    dw = it.w * (factor - 1)
    dh = it.h * (factor - 1)
  } else {
    dw = clamp(it.w + dw, minW, w) - it.w
    dh = clamp(it.h + dh, minH, h) - it.h
    if (angle === 0) {
      dw = Math.min(dw, sx < 0 ? it.x : Math.max(0, w - it.x - it.w))
      dh = Math.min(dh, sy < 0 ? it.y : Math.max(0, h - it.y - it.h))
    }
  }
  const centre = rotate((sx * dw) / 2, (sy * dh) / 2, angle)
  const left = centre.x - dw / 2,
    top = centre.y - dh / 2
  // Follow the pointer up to the first boundary. Clamping x/y after the
  // resize alone would cause the fixed edge to slide along the page.
  let t = 1
  function constrain(room: number, delta: number) {
    if (delta > 1e-8) t = Math.min(t, Math.max(0, room) / delta)
  }
  constrain(it.x, -left)
  constrain(it.y, -top)
  constrain(w - it.x - it.w, left + dw)
  constrain(h - it.y - it.h, top + dh)
  const value: Partial<Layer> = {
    x: clamp((it.x + left * t) / w, 0, 1),
    y: clamp((it.y + top * t) / h, 0, 1),
    w: clamp((it.w + dw * t) / w, 0.01, 1),
  }
  if (kind === 'text') {
    if (!reflow) {
      const factor = 1 + (dw * t) / it.w
      value.size = clamp(it.nominal * factor, 8, 400)
      value.tracking = clamp(it.tracking * factor, -24, 24)
    }
  } else if (kind !== 'brand') value.h = clamp((it.h + dh * t) / h, 0.001, 1)
  return value
}

export function panCrop(it: Item, image: { width: number; height: number }, dx: number, dy: number) {
  const local = rotate(dx, dy, -(it.l.angle ?? 0))
  const ratio = Math.max(it.w / image.width, it.h / image.height) * (it.l.zoom ?? 1)
  const focus = (v: number | undefined, d: number, extra: number) =>
    clamp((v ?? 0.5) - (extra > 0.001 ? d / extra : 0), 0, 1)
  return {
    cropX: focus(it.l.cropX, local.x, image.width * ratio - it.w),
    cropY: focus(it.l.cropY, local.y, image.height * ratio - it.h),
  }
}
