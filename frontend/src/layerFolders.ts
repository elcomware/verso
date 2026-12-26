import { content, stack, update, type Layer } from './layers.ts'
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

export function moveFolder(page: Page, scene: Scene, origin: Item, patch: Partial<Layer>) {
  const folder = origin.l.folderId
  if (!folder) return update(page, origin.l, patch)
  const items = members(scene, origin.l)
  const anchor = items.find((it) => it.l.id === origin.l.id)
  if (!anchor || items.some((it) => it.l.locked)) return { layers: stack(page) }
  const { minX, minY, maxX, maxY } = limits(items, scene)
  const dx = clamp((patch.x ?? anchor.x / scene.w) - anchor.x / scene.w, minX, maxX)
  const dy = clamp((patch.y ?? anchor.y / scene.h) - anchor.y / scene.h, minY, maxY)
  return {
    layers: scene.items.map(({ l, x, y, w }) =>
      l.folderId === folder
        ? {
            ...l,
            x: clamp(x / scene.w + dx),
            y: clamp(y / scene.h + dy),
            w: clamp(w / scene.w, 0.01),
          }
        : l,
    ),
  }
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
