import type { Item } from '../rendering/scene'
import type { Layer, PhotoTrim, PhotoFeather } from '../layers/layers'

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
  // A horizontal text handle changes the box width and wraps at the same
  // type size. Corners/top/bottom (or Shift-drag on a side) scale type.
  const reflow = !shift && kind === 'text' && sy === 0
  const proportional = !reflow && (kind === 'text' || kind === 'brand' || it.l.lockRatio || shift)
  // Content reflow or a new aspect preset may already be outside a bound.
  // Do not snap the other axis when the next resize starts.
  const r=it.l.limits
  const minW = r?.minW ? Math.min(it.w,r.minW*w) : w*.01
  const minH = r?.minH ? Math.min(it.h,r.minH*h) : h*.001
  const maxW = r?.maxW ? Math.max(it.w,r.maxW*w) : w
  const maxH = r?.maxH ? Math.max(it.h,r.maxH*h) : h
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
      Math.min(fontMax, maxW / it.w, maxH / it.h),
    )
    dw = it.w * (factor - 1)
    dh = it.h * (factor - 1)
  } else {
    dw = clamp(it.w + dw, minW, maxW) - it.w
    dh = clamp(it.h + dh, minH, maxH) - it.h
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
  const { width, height } = photoFrame(it)
  const ratio = photoScale(it, image)
  const focus = (v: number | undefined, d: number, extra: number) =>
    clamp((v ?? 0.5) - (Math.abs(extra) > 0.001 ? d / extra : 0), 0, 1)
  return {
    cropX: focus(it.l.cropX, it.l.flipX ? -local.x : local.x, image.width * ratio - width),
    cropY: focus(it.l.cropY, it.l.flipY ? -local.y : local.y, image.height * ratio - height),
  }
}

export const cropSides = { left: grips[7], top: grips[1], right: grips[3], bottom: grips[5] }
const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' } as const
const clearTrim: PhotoTrim = { left: 0, right: 0, top: 0, bottom: 0 }

// The stored position and dimensions always describe the visible selection.
// Reconstruct the photo's original box in its own axes so trimming one side
// never changes the source scale, the other edges or an existing feather.
export function photoFrame(it: Item) {
  const trim = it.l.trim ?? clearTrim
  const width = it.w / (1 - trim.left - trim.right)
  const height = it.h / (1 - trim.top - trim.bottom)
  return { width, height, x: trim.left * width, y: trim.top * height }
}

export function trimSide(
  it: Item, side: keyof PhotoTrim, fraction: number, w: number, h: number,
): Partial<Layer> {
  const trim = it.l.trim ?? clearTrim
  const frame = photoFrame(it)
  const grip = cropSides[side]
  const horizontal = !!grip[1]
  const length = horizontal ? frame.width : frame.height
  const delta = (trim[side] - Math.max(0, fraction)) * length
  const change = Math.max(delta, length * 0.02 - (horizontal ? it.w : it.h))
  // Trim is an edge operation on the source, not a proportional resize.
  const cropItem=it.l.lockRatio?{...it,l:{...it.l,lockRatio:false}}:it
  const resized = sizeFromGrip(cropItem, grip, horizontal ? change : 0, horizontal ? 0 : change, w, h)
  const growth = horizontal ? resized.w! * w - it.w : resized.h! * h - it.h
  const limit = 0.98 - trim[opposite[side]]
  const edge = clamp(trim[side] - growth / length, 0, limit)
  const next = { ...trim, [side]: edge < 1e-10 ? 0 : edge }
  return { ...resized, trim: Object.values(next).some(Boolean) ? next : undefined }
}

export function dragTrim(it: Item, grip: Grip, dx: number, dy: number, w: number, h: number) {
  const local = rotate(dx, dy, -(it.l.angle ?? 0))
  const frame = photoFrame(it)
  const side = grip[3] as keyof PhotoTrim
  const growth = grip[1] ? grip[1] * local.x / frame.width : grip[2] * local.y / frame.height
  return trimSide(it, side, (it.l.trim?.[side] ?? 0) - growth, w, h)
}

export function resetCrop(it: Item, w: number, h: number): Partial<Layer> {
  const reset = { cropX: 0.5, cropY: 0.5, zoom: 1, trim: undefined }
  if (!it.l.trim) return reset
  const frame = photoFrame(it)
  const shift = rotate((frame.width - it.w) / 2 - frame.x, (frame.height - it.h) / 2 - frame.y, it.l.angle ?? 0)
  // The user may have moved or enlarged the cropped photo since trimming it.
  const width = Math.min(w, frame.width), height = Math.min(h, frame.height)
  return {
    ...reset,
    x: clamp((it.x + it.w / 2 + shift.x - width / 2) / w, 0, 1 - width / w),
    y: clamp((it.y + it.h / 2 + shift.y - height / 2) / h, 0, 1 - height / h),
    w: width / w, h: height / h,
  }
}

// Coordinates are relative to the centre of the rotated layer in page units.
export function photoPoint(it: Item, dx: number, dy: number) {
  const local = rotate(dx, dy, -(it.l.angle ?? 0))
  const frame = photoFrame(it)
  return {
    x: clamp((frame.x + clamp(local.x + it.w / 2, 0, it.w)) / frame.width, 0, 1),
    y: clamp((frame.y + clamp(local.y + it.h / 2, 0, it.h)) / frame.height, 0, 1),
  }
}

export function defaultFeather(it: Item): PhotoFeather {
  // Use local image axes, irrespective of the object's rotation.
  const t = it.l.trim ?? clearTrim
  const y = (1 + t.top - t.bottom) / 2
  return { x: t.left, y, toX: 1 - t.right, toY: y, strength: 1 }
}

export function nudgeFeather(it: Item, dx: number, dy: number) {
  const f = it.l.feather ?? defaultFeather(it)
  const t = it.l.trim ?? clearTrim
  const frame = photoFrame(it)
  const local = rotate(dx, dy, -(it.l.angle ?? 0))
  const toX = clamp(f.toX + local.x / frame.width, t.left, 1 - t.right)
  const toY = clamp(f.toY + local.y / frame.height, t.top, 1 - t.bottom)
  return f.x === toX && f.y === toY ? f : { ...f, toX, toY }
}


// The same scale drives preview, export, panning and effective-resolution checks.
// Fit can leave space inside the box. An overflow of either sign is pannable.
export function photoScale(it: Item, source: { width: number; height: number }) {
  const { width, height } = photoFrame(it)
  const choose = it.l.photoFit === 'fit' ? Math.min : Math.max
  return choose(width / source.width, height / source.height) * (it.l.zoom ?? 1)
}

// Unmirrored source window for the canonical image renderer. Trim describes
// the visible frame; the source placement remains fixed when its edge moves.
export function photoSourceWindow(it: Item, source: { width: number; height: number }, motion = 0) {
  const {l,w,h}=it, frame=photoFrame(it)
  const scale=photoScale(it,source)*(1+motion*0.035)
  const left=l.flipX?frame.width-w-frame.x:frame.x
  const top=l.flipY?frame.height-h-frame.y:frame.y
  const sx=(source.width-frame.width/scale)*(l.cropX??.5)+left/scale
  const sy=(source.height-frame.height/scale)*(l.cropY??.5)+top/scale
  return {frame,scale,sx,sy}
}

export function resetPhoto(it: Item, w: number, h: number): Partial<Layer> {
  return {
    ...resetCrop(it, w, h),
    photoFit: undefined, mask: undefined, flipX: undefined, flipY: undefined, feather: undefined,
  }
}
