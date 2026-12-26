import { content, stack, type Layer } from './layers.ts'
import { id, type Page } from './model.ts'
import type { Item, Scene } from './scene.ts'

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const detach = ({ folderId, folderName, ...layer }: Layer): Layer => layer

// Grouping is metadata. Preserve the exact paint order, even for non-adjacent layers.
export function setFolder(page: Page, members: string[], name: string, folder = id()): Layer[] {
  const selected = new Set(members)
  const layers = stack(page)
  const title = name.trim()
  if (!title || title.length > 60) throw Error('Enter a folder name of up to 60 characters.')
  if (selected.size < 2 || layers.filter((l) => selected.has(l.id)).length !== selected.size)
    throw Error('Select at least two layers.')
  return layers.map((l) => {
    if (selected.has(l.id)) {
      if (l.folderId && l.folderId !== folder) throw Error('Ungroup the other folder first.')
      return { ...l, folderId: folder, folderName: title }
    }
    return l.folderId === folder ? detach(l) : l
  })
}

export function ungroup(page: Page, folder: string) {
  return stack(page).map((l) => (l.folderId === folder ? detach(l) : l))
}

export function removeLayer(page: Page, target: Layer): Layer[] {
  if (target.locked) return stack(page)
  const layers = stack(page).flatMap((l) => {
    if (l.id !== target.id) return [l]
    // Source fields still belong to the page. Keep them recoverable in the outline.
    return l.field || l.id === 'brand' ? [{ ...detach(l), hidden: true }] : []
  })
  if (!layers.length) return [{ id: 'brand', kind: 'brand', hidden: true, name: 'Logo' }]
  if (!target.folderId || layers.filter((l) => l.folderId === target.folderId).length > 1) return layers
  return layers.map((l) => (l.folderId === target.folderId ? detach(l) : l))
}

function members(scene: Scene, layer: Layer) {
  return scene.items.filter(({ l }) =>
    layer.folderId ? l.folderId === layer.folderId : l.id === layer.id,
  )
}

function limits(items: Item[], scene: Scene) {
  const xs = items.map((it) => it.x / scene.w),
    ys = items.map((it) => it.y / scene.h)
  return {
    minX: Math.min(0, -Math.min(...xs)),
    minY: Math.min(0, -Math.min(...ys)),
    maxX: Math.max(0, 1 - Math.max(...items.map((it) => (it.x + it.w) / scene.w))),
    maxY: Math.max(0, 1 - Math.max(...items.map((it) => (it.y + it.h) / scene.h))),
  }
}

// Every positional control describes the top-left of the rendered frame. Auto-width
// text stores its alignment anchor instead, including when it belongs to a folder.
function translate(it: Item, scene: Scene, dx: number, dy: number): Layer {
  const { l, x, y, w } = it
  if (Math.abs(dx) < 1e-10 && Math.abs(dy) < 1e-10) return l
  const next = { ...l }
  if (Math.abs(dx) >= 1e-10) {
    const auto = l.kind === 'text' && l.x !== undefined && l.w === undefined
    const fraction = !auto || it.align === 'left' ? 0 : it.align === 'right' ? 1 : 0.5
    next.x = clamp((x + fraction * w) / scene.w + dx)
    // An implicit template width depends on x. Preserve the old frame on moving.
    if (!auto && l.w === undefined) next.w = clamp(w / scene.w, 0.01)
  }
  if (Math.abs(dy) >= 1e-10) next.y = clamp(y / scene.h + dy)
  return next
}

export function moveFolder(page: Page, scene: Scene, origin: Item, patch: Pick<Layer, 'x' | 'y'>) {
  const items = members(scene, origin.l)
  const anchor = items.find((it) => it.l.id === origin.l.id)
  if (!anchor || items.some((it) => it.l.locked)) return { layers: stack(page) }
  const { minX, minY, maxX, maxY } = limits(items, scene)
  const dx = clamp((patch.x ?? anchor.x / scene.w) - anchor.x / scene.w, minX, maxX)
  const dy = clamp((patch.y ?? anchor.y / scene.h) - anchor.y / scene.h, minY, maxY)
  if (Math.abs(dx) < 1e-10 && Math.abs(dy) < 1e-10) return { layers: stack(page) }
  return { layers: scene.items.map((it) => items.includes(it) ? translate(it, scene, dx, dy) : it.l) }
}

export type Distribution = 'x' | 'y'

// Equal gaps between rotated frame edges. Sorting is geometric only: preserve
// the original paint order and membership, including when centres coincide.
export function distributeLayers(page: Page, scene: Scene, ids: Set<string>, axis: Distribution): Layer[] {
  const horizontal = axis === 'x'
  const length = horizontal ? scene.w : scene.h
  const chosen = scene.items.filter(({ l }) => ids.has(l.id))
  if (chosen.length < 3 || chosen.length !== ids.size)
    throw Error('Select at least three layers to distribute them.')
  if (chosen.some(({ l }) => l.locked)) throw Error('Unlock the selected layers before distributing them.')
  if (chosen.some(({ l }) => l.hidden || (l.kind === 'brand' && page.logo === 'none')))
    throw Error('Show all selected layers before distributing them.')
  const frames = chosen.map((it) => {
    const size = horizontal ? it.w : it.h
    const cross = horizontal ? it.h : it.w
    const angle = ((it.l.angle ?? 0) * Math.PI) / 180
    const span = Math.abs(Math.cos(angle)) * size + Math.abs(Math.sin(angle)) * cross
    const middle = it[axis] + size / 2
    return { it, size, span, middle }
  }).sort((a, b) => a.middle - b.middle)
  const start = Math.min(...frames.map(({ middle, span }) => middle - span / 2))
  const end = Math.max(...frames.map(({ middle, span }) => middle + span / 2))
  const total = frames.reduce((sum, { span }) => sum + span, 0)

  // The ith rotated edge lies at origin + widths before it + i * gap.
  // Both the visible edges and the stored unrotated frame must fit the page.
  let offset = 0
  const bounds = frames.map(({ size, span }) => {
    const extra = Math.max(0, (size - span) / 2)
    const lo = extra - offset
    offset += span
    return { lo, hi: length - offset - extra }
  })
  let maxGap = length
  for (let i = 0; i < bounds.length; i++)
    for (let j = i + 1; j < bounds.length; j++)
      maxGap = Math.min(maxGap, (bounds[j].hi - bounds[i].lo) / (j - i))
  const gap = clamp((end - start - total) / (frames.length - 1), 0, maxGap)
  const minimum = Math.max(...bounds.map(({ lo }, i) => lo - i * gap))
  const maximum = Math.min(...bounds.map(({ hi }, i) => hi - i * gap))
  if (minimum > maximum + 1e-7)
    throw Error('These layers do not fit. Reduce their size or choose the other direction.')
  let edge = clamp((start + end - total - gap * (frames.length - 1)) / 2, minimum, maximum)
  const moved = new Map<string, Layer>()
  for (const { it, span, middle } of frames) {
    const delta = (edge + span / 2 - middle) / length
    moved.set(it.l.id, translate(it, scene, horizontal ? delta : 0, horizontal ? 0 : delta))
    edge += span + gap
  }
  return stack(page).map((layer) => moved.get(layer.id) ?? layer)
}

export type LayerClip = {
  page: string
  layers: Layer[]
  focus: number
  limits: ReturnType<typeof limits>
}

export function captureLayers(page: Page, scene: Scene, target: Layer): LayerClip {
  const items = members(scene, target)
  const layers = items.map((it) => {
    const { l } = it
    const copy: Layer = {
      ...l,
      field: undefined,
      locked: false,
      x: clamp(it.x / scene.w),
      y: clamp(it.y / scene.h),
      w: clamp(it.w / scene.w, 0.01),
      ink: it.ink,
    }
    // Detach from template fields and retain BOTH translations and their rich text.
    if (l.kind === 'text') {
      copy.en = content(page, l, 'en')
      copy.fr = content(page, l, 'fr')
      copy.align = it.align
      // A free text layer uses the general page scale, even when its source
      // was a template field scaled to a portrait reference or banner.
      copy.size = clamp(it.size / Math.min(1, scene.h / 1000), 8, 400)
      copy.bold = it.bold
      copy.face = it.face as Layer['face']
      copy.leading = it.leading
      copy.tracking = it.tracking
    }
    if (items.length === 1) copy.hidden = false
    return copy
  })
  return {
    page: page.id,
    layers,
    focus: items.findIndex((it) => it.l.id === target.id),
    limits: limits(items, scene),
  }
}

function nextName(source: string, names: Set<string | undefined>) {
  const base = source
    .replace(/ copy(?: [0-9]+)?$/, '')
    .slice(0, 52)
    .replace(/[\uD800-\uDBFF]$/, '')
  let candidate = base + ' copy'
  for (let n = 2; names.has(candidate); n++) candidate = base + ' copy ' + n
  names.add(candidate)
  return candidate
}

// Keep the current translation visible in the outline, even after pasting and editing.
export function layerTitle(layer: Layer, text: string) {
  if (layer.id === 'wordmark' || layer.id === 'arrow') return layer.name || text
  const suffix = layer.name?.match(/ copy(?: [0-9]+)?$/)?.[0]
  return text.trim() ? text.trim().replace(/\s+/g, ' ') + (suffix ?? '') : layer.name
}

// Repeated paste creates independent identities and one consistent offset for the group.
export function pasteLayers(page: Page, clip: LayerClip, repeat = 0) {
  if (stack(page).length + clip.layers.length > 64) throw Error('A page can contain up to 64 layers.')
  if (page.logo === 'none' && clip.layers.some((l) => l.kind === 'brand'))
    throw Error('Choose a logo for this page before pasting a logo layer.')
  const offset = (clip.page === page.id ? repeat + 1 : repeat) * 0.025
  const { minX, maxX, minY, maxY } = clip.limits
  const dx = clamp(offset <= maxX || maxX >= -minX ? offset : -offset, minX, maxX)
  const dy = clamp(offset <= maxY || maxY >= -minY ? offset : -offset, minY, maxY)
  const folder = id()
  const names = new Set(stack(page).map((l) => l.name))
  const folderName = nextName(
    clip.layers[0].folderName || 'Folder',
    new Set(stack(page).map((l) => l.folderName)),
  )
  const copies = clip.layers.map((l) => ({
    ...l,
    id: id(),
    name: nextName(l.name || l.kind, names),
    x: clamp((l.x ?? 0) + dx),
    y: clamp((l.y ?? 0) + dy),
    ...(l.folderId ? { folderId: folder, folderName } : {}),
  }))
  return { layers: [...stack(page), ...copies], selection: copies[clip.focus].id }
}
