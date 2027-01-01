import { folderAt, inFolder, pathOf } from './folderTree.ts'
import type { Grip } from '../canvas/geometry.ts'
import type { Layer } from './layers.ts'
import type { Item, Scene } from '../rendering/scene.ts'
import type {FlowOptions} from './containers.ts'

type Frame = { x: number; y: number; w: number; h: number }
export type LayerGroup = Frame & { layer: Layer; items: Item[]; locked: boolean }
export type GroupLayout = 'column' | 'row' | 'grid'

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))

// Selection handles surround the rotated artwork, not the unrotated storage frames.
function bounds(it: Item): Frame {
  const angle = (it.l.angle ?? 0) * Math.PI / 180
  const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle))
  const w = it.w * cos + it.h * sin, h = it.h * cos + it.w * sin
  return { x: it.x + (it.w - w) / 2, y: it.y + (it.h - h) / 2, w, h }
}

export function layerBounds(items: Item[]) {
  const frames = items.map(bounds)
  const x = Math.min(...frames.map(f => f.x)), y = Math.min(...frames.map(f => f.y))
  const w = Math.max(...frames.map(f => f.x + f.w)) - x
  const h = Math.max(...frames.map(f => f.y + f.h)) - y
  return { x, y, w, h }
}

export function layerGroup(scene: Scene, layer?: Layer, key?: string): LayerGroup | undefined {
  if (!layer?.folderId) return
  const selected = folderAt(layer, key)
  const items = scene.items.filter(i => inFolder(i.l, selected.folderId!))
  if (!items.length) return
  return { ...layerBounds(items), items, layer: selected, locked: items.some(i => i.l.locked) }
}

function minimum(it: Item, scene: Scene) {
  const height = it.l.kind === 'text' ? 8 / it.nominal : scene.h * 0.001 / it.h
  const width = scene.w * 0.01 / it.w
  // A divider may start at the document's minimum stroke thickness.
  // Stop shrinking its thickness, but let its length follow the artwork.
  if (it.l.kind === 'box' || it.l.kind === 'line') return Math.min(width, height)
  return Math.max(height, width)
}

// Explicit sizes stay on the original template fields, so bilingual edits, animations,
// rich text, masks and image crop parameters survive a container transformation.
function transform(it: Item, scene: Scene, x: number, y: number, factor: number, frame: Frame): Layer {
  const excessX = scene.w * 0.01 - it.w * factor
  const excessY = scene.h * 0.001 - it.h * factor
  if (excessX > 0) x = clamp(x - excessX / 2, frame.x, frame.x + frame.w - scene.w * 0.01)
  if (excessY > 0 && it.l.kind !== 'text') y = clamp(y - excessY / 2, frame.y, frame.y + frame.h - scene.h * 0.001)
  const layer: Layer = {
    ...it.l,
    x: clamp(x / scene.w),
    y: clamp(y / scene.h),
    w: clamp(it.w * factor / scene.w, 0.01),
  }
  if (it.l.kind === 'text') {
    layer.size = clamp(it.nominal * factor, 8, 400)
    layer.tracking = clamp(it.tracking * factor, -24, 24)
  } else if (it.l.kind !== 'brand') layer.h = clamp(it.h * factor / scene.h, 0.001)
  return layer
}

// All edges scale proportionally. Clamp the *shared* factor against every
// member first, otherwise one small child can drift when it hits its limit.
export function scaleGroup(scene: Scene, group: LayerGroup, grip: Grip, dx: number, dy: number): Layer[] | undefined {
  if (group.locked) return
  const [, sx, sy] = grip
  const vx = group.w * sx, vy = group.h * sy
  const factor = 1 + (vx * dx + vy * dy) / (vx * vx + vy * vy)
  if (!Number.isFinite(factor)) return
  const ax = group.x + (1 - sx) * group.w / 2, ay = group.y + (1 - sy) * group.h / 2
  let lo = Math.max(scene.w * 0.01 / group.w, scene.h * 0.001 / group.h), hi = Infinity
  function constrain(frame: Frame) {
    if (ax > frame.x) hi = Math.min(hi, ax / (ax - frame.x))
    if (ay > frame.y) hi = Math.min(hi, ay / (ay - frame.y))
    if (ax < frame.x + frame.w) hi = Math.min(hi, (scene.w - ax) / (frame.x + frame.w - ax))
    if (ay < frame.y + frame.h) hi = Math.min(hi, (scene.h - ay) / (frame.y + frame.h - ay))
  }
  constrain(group)
  for (const it of group.items) {
    constrain(it)
    lo = Math.max(lo, minimum(it, scene))
    const r=it.l.limits
    if(r?.minW)lo=Math.max(lo,r.minW*scene.w/it.w)
    if(r?.minH)lo=Math.max(lo,r.minH*scene.h/it.h)
    if(r?.maxW)hi=Math.min(hi,r.maxW*scene.w/it.w)
    if(r?.maxH)hi=Math.min(hi,r.maxH*scene.h/it.h)
    if (it.l.kind === 'text') hi = Math.min(hi, 400 / it.nominal)
  }
  const k = clamp(factor, Math.min(1, lo), Math.max(1, hi))
  if (Math.abs(k - 1) < 1e-9) return scene.items.map(it => it.l)
  const frame = { x: ax + (group.x - ax) * k, y: ay + (group.y - ay) * k, w: group.w * k, h: group.h * k }
  return scene.items.map(it => group.items.some(member => member.l.id === it.l.id)
    ? transform(it, scene, ax + (it.x - ax) * k, ay + (it.y - ay) * k, k, frame)
    : it.l)
}

// An enclosing first layer is the background. Keep it in place and lay out
// the remaining objects in paint order. Nothing is rasterised or reordered.
export function groupContents(group: LayerGroup) {
  const first = group.items[0]
  const backdrop = first.l.folderId === group.layer.folderId && ['box', 'image'].includes(first.l.kind) && !first.l.angle &&
    first.x <= group.x + 0.1 && first.y <= group.y + 0.1 &&
    first.w >= group.w - 0.1 && first.h >= group.h - 0.1
  return backdrop ? group.items.slice(1) : group.items
}

function groupBlocks(group: LayerGroup, contents: Item[]) {
  // A nested group occupies a single cell. Lay out its contents in the same
  // relative positions, without breaking up an illustration or column.
  const blocks = new Map<string, Item[]>()
  const depth = pathOf(group.layer).length
  for (const it of contents) {
    const child = pathOf(it.l)[depth]
    const key = child ? 'group:' + child.id : 'layer:' + it.l.id
    if (!blocks.has(key)) blocks.set(key, [])
    blocks.get(key)!.push(it)
  }
  return [...blocks.values()]
}

export function arrangeGroup(scene: Scene, group: LayerGroup, mode: GroupLayout, gap: number, padding: number, columns = 2, align = 0.5) {
  if (!Number.isInteger(columns) || columns < 2 || columns > 6 || ![0,0.5,1].includes(align)) return
  if (group.locked || ![gap, padding].every(v => Number.isFinite(v) && v >= 0)) return
  const items = groupBlocks(group, groupContents(group))
  if (!items.length) return
  const cols = mode === 'row' ? items.length : mode === 'grid' ? Math.min(items.length, columns) : 1
  const rows = Math.ceil(items.length / cols)
  const cw = (group.w - 2 * padding - (cols - 1) * gap) / cols
  const ch = (group.h - 2 * padding - (rows - 1) * gap) / rows
  if (cw < scene.w * 0.01 || ch < scene.h * 0.001) return
  const changes = new Map<string, Layer>()
  for (const [i, block] of items.entries()) {
    const frame = layerBounds(block)
    const k = Math.min(1, cw / frame.w, ch / frame.h)
    const left = group.x + padding + i % cols * (cw + gap) + (cw - frame.w * k) * align
    const top = group.y + padding + Math.floor(i / cols) * (ch + gap) + (ch - frame.h * k) * align
    for (const it of block) {
      if (k < minimum(it, scene) - 1e-9) return
      const x = left + (it.x - frame.x) * k
      const y = top + (it.y - frame.y) * k
      if (x < -0.01 || y < -0.01 || x + it.w * k > scene.w + 0.01 || y + it.h * k > scene.h + 0.01) return
      changes.set(it.l.id, transform(it, scene, x, y, k, group))
    }
  }
  return scene.items.map(it => changes.get(it.l.id) ?? it.l)
}

// Centre one new block in its selected parent without changing existing siblings.
export function fitIntoGroup(scene: Scene, parent: LayerGroup): Layer[] | undefined {
  if (parent.locked || !scene.items.length) return
  const frame = layerBounds(scene.items)
  const factor = Math.min(1, parent.w / frame.w, parent.h / frame.h)
  if (!Number.isFinite(factor) || scene.items.some(i => factor < minimum(i, scene) - 1e-9)) return
  const x = parent.x + (parent.w - frame.w * factor) / 2
  const y = parent.y + (parent.h - frame.h * factor) / 2
  return scene.items.map(it => transform(it, scene,
    x + (it.x - frame.x) * factor, y + (it.y - frame.y) * factor, factor, parent))
}

// Automatic rows and columns have no fixed background or frame. Start at
// natural size and use the page as the limit, never the previous group size.
export function flowGroup(scene: Scene, group: LayerGroup, mode: 'row' | 'column', previous?: Frame,options:FlowOptions={}) {
  if (group.locked||options.gap!=null&&(!Number.isInteger(options.gap)||options.gap<0||options.gap>240)||
    options.align!=null&&!['start','center','end'].includes(options.align)) return
  const preferredGap=options.gap??16
  const alignment=options.align==='start'?0:options.align==='end'?1:.5
  const row = mode === 'row'
  const along = row ? scene.w : scene.h, across = row ? scene.h : scene.w
  const blocks = groupBlocks(group, group.items).map(items => {
    // Keep both the stored frames and visibly rotated artwork on the page.
    const rotated = layerBounds(items)
    const x = Math.min(rotated.x, ...items.map(i => i.x))
    const y = Math.min(rotated.y, ...items.map(i => i.y))
    const w = Math.max(rotated.x + rotated.w, ...items.map(i => i.x + i.w)) - x
    const h = Math.max(rotated.y + rotated.h, ...items.map(i => i.y + i.h)) - y
    const length = row ? w : h, cross = row ? h : w
    const min = Math.max(...items.map(it => minimum(it, scene)))
    const max = Math.min(1, across / cross)
    return { items, x, y, length, cross, min, max }
  })
  if (blocks.some(b => b.min > b.max + 1e-9)) return
  // Limit the largest blocks first. Appending equal items then produces
  // equal widths, rather than shrinking the oldest item on every addition.
  const occupied = (cap: number) => blocks.reduce((n, b) =>
    n + clamp(cap, b.length * b.min, b.length * b.max), 0)
  const minimumLength = occupied(0)
  if (minimumLength > along + 1e-8) return
  const spaces = blocks.length - 1
  const gap = spaces ? Math.max(0, Math.min(preferredGap, along / (3 * spaces), (along - minimumLength) / spaces)) : 0
  const available = along - gap * spaces
  let cap = along
  if (occupied(cap) > available + 1e-8) {
    let lo = 0, hi = available
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2
      if (occupied(mid) > available) hi = mid
      else lo = mid
    }
    cap = lo
  }
  const anchor = previous ?? group
  const centerX = anchor.x + anchor.w / 2, centerY = anchor.y + anchor.h / 2
  const factor = (b: typeof blocks[number]) => clamp(cap / b.length, b.min, b.max)
  const length = occupied(cap) + gap * spaces
  const breadth = Math.max(...blocks.map(b => b.cross * factor(b)))
  let cursor = clamp((row ? centerX : centerY) - length / 2, 0, along - length)
  const center = clamp(row ? centerY : centerX, breadth / 2, across - breadth / 2)
  const changes = new Map<string, Layer>()
  for (const b of blocks) {
    const k = factor(b)
    const side = alignment===.5 ? center-b.cross*k/2 : center-breadth/2+(breadth-b.cross*k)*alignment
    for (const it of b.items) {
      const x = (row ? cursor : side) + (it.x - b.x) * k
      const y = (row ? side : cursor) + (it.y - b.y) * k
      if (Math.abs(k - 1) < 1e-9) {
        if (Math.abs(x - it.x) < 1e-8 && Math.abs(y - it.y) < 1e-8) continue
        // Unconstrained text stores an alignment anchor rather than its left edge.
        const hug = it.l.kind === 'text' && it.l.x !== undefined && it.l.w === undefined
        const offset = hug ? it.w * (it.align === 'center' ? .5 : it.align === 'right' ? 1 : 0) : 0
        changes.set(it.l.id, { ...it.l, x: clamp((x + offset) / scene.w), y: clamp(y / scene.h),
          ...(it.l.w === undefined && !hug ? { w: clamp(it.w / scene.w, .01) } : {}) })
      } else {
        changes.set(it.l.id, transform(it, scene, x, y, k, { x: 0, y: 0, w: scene.w, h: scene.h }))
      }
    }
    cursor += b.length * k + gap
  }
  if (changes.size) return scene.items.map(it => changes.get(it.l.id) ?? it.l)
}
