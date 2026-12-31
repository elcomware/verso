import {containerPaths, moveContainer} from './containers.ts'
import { inFolder, maxDepth, pathOf, withPath } from './folderTree.ts'
import { content, stack, type Layer } from './layers.ts'
import { id, type Page } from '../projects/model.ts'
import type { Item, Scene } from '../rendering/scene.ts'
import type { LayerGroup } from './layerGroupGeometry.ts'

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const detach = (l: Layer) => withPath(l, [])

// Keep compatibility with saved folderId/folderName project data.
export function groupInsert(added: Layer[], name: string, destination?: Layer) {
  if (!added.length) return added
  const title = (name.trim() || 'Group').slice(0, 60).replace(/[\uD800-\uDBFF]$/, '')
  const root = destination?.folderId ? pathOf(destination) : [{ id: id(), name: title }]
  // Existing graphics have a single wrapper. Replace that wrapper, but keep
  // distinct children in structured layouts, with their original paint order.
  const shared = pathOf(added[0])[0]
  const skip = Number(!!shared && added.every(l => pathOf(l)[0]?.id === shared.id))
  return added.map(l => {
    const path = [...root, ...pathOf(l).slice(skip)]
    if (path.length > maxDepth) throw Error('You can nest groups up to eight levels deep.')
    return withPath(l, path)
  })
}

export function removeGroup(page: Page, key: string): Layer[] {
  const layers = stack(page)
  if (!key || layers.some(l => inFolder(l, key) && l.locked)) return layers
  const rest = layers.filter(l => !inFolder(l, key))
  // stack() interprets an empty array as a request for the default template.
  return rest.length ? rest : [{ id: 'brand', kind: 'brand', hidden: true, name: 'Logo' }]
}

export function lockGroup(page: Page, key: string, locked: boolean) {
  return stack(page).map(l => inFolder(l, key) ? { ...l, locked } : l)
}

// Hide only visible members. Showing the parent restores precisely those
// members, even after saving, while a hidden child retains its own setting.
export function toggleGroupVisibility(page: Page, key: string) {
  const layers = stack(page)
  const group = layers.filter(l => inFolder(l, key))
  if (!group.length || group.some(l => l.locked)) return layers
  const showing = group.some(l => l.hiddenBy === key)
  const allHidden = group.every(l => l.hidden)
  return layers.map(l => {
    if (!inFolder(l, key)) return l
    if (showing ? l.hiddenBy === key : allHidden && !l.hiddenBy) {
      const {hiddenBy, ...rest} = l
      return {...rest, hidden:false}
    }
    if (!showing && !l.hidden) return {...l, hidden:true, hiddenBy:key}
    return l
  })
}

// Group complete siblings without changing the paint order. Removing a child
// from a group promotes the whole child branch, including any grandchildren.
export function setFolder(page: Page, members: string[], name: string, folder = id()): Layer[] {
  const selected = new Set(members)
  const layers = stack(page)
  const title = name.trim()
  if (!title || title.length > 60) throw Error('Enter a group name of up to 60 characters.')
  const current = layers.filter(l => inFolder(l, folder))
  if (layers.some(l => l.locked && (selected.has(l.id) || inFolder(l, folder))))
    throw Error('Unlock the selected layers first.')
  const minimum = current.length === 1 ? 1 : 2
  if (selected.size < minimum || layers.filter(l => selected.has(l.id)).length !== selected.size)
    throw Error('Select at least two layers.')
  const depth = current.length ? pathOf(current[0]).findIndex(f => f.id === folder) : 0
  const parent = depth ? pathOf(current[0])[depth - 1].id : ''
  const children = new Map<string, boolean>()
  return layers.map(l => {
    const path = pathOf(l)
    const was = path[depth]?.id === folder
    const include = selected.has(l.id)
    if (parent && path[depth - 1]?.id !== parent) {
      if (include) throw Error('Choose layers from this parent group.')
      return l
    }
    const child = path[depth + Number(was)]
    if (child) {
      if (children.has(child.id) && children.get(child.id) !== include)
        throw Error('Select an entire group or ungroup it first.')
      children.set(child.id, include)
    }
    if (!include && !was) return l
    path.splice(depth, Number(was), ...(include ? [{ id: folder, name: title }] : []))
    if (path.length > maxDepth) throw Error('You can nest groups up to eight levels deep.')
    return withPath(l, path)
  })
}

export function ungroup(page: Page, folder: string) {
  if (stack(page).some(l => l.locked && inFolder(l, folder))) return stack(page)
  return stack(page).map(l => inFolder(l, folder)
    ? withPath(l, pathOf(l).filter(f => f.id !== folder)) : l)
}

export function removeLayer(page: Page, target: Layer): Layer[] {
  if (target.locked) return stack(page)
  const layers = stack(page).flatMap((l) => {
    if (l.id !== target.id) return [l]
    // Source fields still belong to the page. Keep them recoverable in the outline.
    return l.field || l.id === 'brand' ? [{ ...detach(l), hidden: true }] : []
  })
  if (!layers.length) return [{ id: 'brand', kind: 'brand', hidden: true, name: 'Logo' }]
  if (!target.folderId || page.containers?.some(c => c.id === target.folderId) || layers.filter(l => inFolder(l, target.folderId!)).length > 1) return layers
  return ungroup({ ...page, layers }, target.folderId)
}

function members(scene: Scene, layer: Layer, key = pathOf(layer)[0]?.id) {
  return scene.items.filter(({ l }) => key ? inFolder(l, key) : l.id === layer.id)
}

export function limits(items: Item[], scene: Scene) {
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
export function translate(it: Item, scene: Scene, dx: number, dy: number): Layer {
  const { l, x, y, w } = it
  if (Math.abs(dx) < 1e-10 && Math.abs(dy) < 1e-10) return l
  const next = { ...l }
  if (Math.abs(dx) >= 1e-10) {
    const auto = l.kind === 'text' && l.x !== undefined && l.w === undefined
    const fraction = !auto || it.align === 'left' ? 0 : it.align === 'right' ? 1 : 0.5
    const value = (x + fraction * w) / scene.w + dx
    next.x = value < 1e-10 ? 0 : clamp(value)
    // An implicit template width depends on x. Preserve the old frame on moving.
    if (!auto && l.w === undefined) next.w = clamp(w / scene.w, 0.01)
  }
  if (Math.abs(dy) >= 1e-10) {
    const value = y / scene.h + dy
    next.y = value < 1e-10 ? 0 : clamp(value)
  }
  return next
}

export function moveFolder(page: Page, scene: Scene, origin: Item, patch: Pick<Layer, 'x' | 'y'>, onlyMember = false, frame?: LayerGroup) {
  const items = members(scene, origin.l, onlyMember ? '' : frame?.layer.folderId)
  const anchor = items.find((it) => it.l.id === origin.l.id)
  if (!anchor || items.some((it) => it.l.locked)) return { layers: stack(page) }
  const bounds = limits(items, scene)
  if (frame) {
    bounds.minX = Math.max(bounds.minX, Math.min(0, -frame.x / scene.w))
    bounds.minY = Math.max(bounds.minY, Math.min(0, -frame.y / scene.h))
    bounds.maxX = Math.min(bounds.maxX, Math.max(0, 1 - (frame.x + frame.w) / scene.w))
    bounds.maxY = Math.min(bounds.maxY, Math.max(0, 1 - (frame.y + frame.h) / scene.h))
  }
  const { minX, minY, maxX, maxY } = bounds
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
  containers?:Page['containers']
  page: string
  layers: Layer[]
  focus: number
  limits: ReturnType<typeof limits>
}

export function captureLayers(page: Page, scene: Scene, target: Layer, onlyMember = false, key = pathOf(target)[0]?.id, selection?:Set<string>): LayerClip {
  const items = selection?.size?scene.items.filter(it=>selection.has(it.l.id)):members(scene, target, onlyMember ? '' : key)
  const start = Math.max(0, pathOf(target).findIndex(f => f.id === key))
  const layers = items.map((it) => {
    const { l } = it
    const copy: Layer = {
      ...(onlyMember ? detach(l) : withPath(l, pathOf(l).slice(start))),
      field: undefined,
      locked: l.locked,
      x: clamp(it.x / scene.w),
      y: clamp(it.y / scene.h),
      w: clamp(it.w / scene.w, 0.01),
      ink: it.ink,
    }
    // Preserve auto-width alignment. The stored x is the alignment anchor.
    if (l.kind === 'text' && l.x !== undefined && l.w === undefined) {
      copy.x = l.x
      copy.w = undefined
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
    if (!key || onlyMember) copy.hidden = false
    return copy
  })
  const paths = key&&!onlyMember&&page.containers?.length ? containerPaths(page) : undefined
  const containers = paths && page.containers!.filter(c=>paths.get(c.id)?.some(f=>f.id===key))
    .map(c=>c.id===key?{...c,parent:undefined}:c)
  return {
    ...(containers?.length?{containers}:{}),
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
  const folders = new Map<string, string>()
  const names = new Set(stack(page).map(l => l.name))
  const root = pathOf(clip.layers[0])[0]
  const folderName = root && nextName(root.name, new Set(stack(page).flatMap(l => pathOf(l).map(f => f.name))))
  const copies = clip.layers.map(l => {
    const path = pathOf(l).map((f, i) => {
      if (!folders.has(f.id)) folders.set(f.id, id())
      return { id: folders.get(f.id)!, name: i === 0 ? folderName! : f.name }
    })
    return withPath({
      ...l,
      id: id(),
      name: nextName(l.name || l.kind, names),
      ...(l.hiddenBy ? { hiddenBy: folders.get(l.hiddenBy) } : {}),
      x: clamp((l.x ?? 0) + dx),
      y: clamp((l.y ?? 0) + dy),
    }, path)
  })
  const result={layers:[...stack(page),...copies],selection:copies[clip.focus].id}
  if(!clip.containers?.length)return result
  // Empty children have no layer to carry their ID. Allocate those before
  // reconnecting the copied branch, even for child-first registration order.
  for(const c of clip.containers)if(!folders.has(c.id))folders.set(c.id,id())
  const containers=[...(page.containers??[]),...clip.containers.map(c=>({
    ...c,id:folders.get(c.id)!,parent:c.parent?folders.get(c.parent):undefined,
    name:c.id===root?.id?folderName!:c.name,
  }))]
  if(containers.length>64)throw Error('A page can contain up to 64 containers.')
  return {...result,containers}
}

// Duplicate is local to the selection. Clipboard and library copies still
// detach from the original parent so they work on another page.
export function duplicateLayers(page: Page, scene: Scene, target: Layer, onlyMember: boolean, key = pathOf(target)[0]?.id) {
  const clip = captureLayers(page, scene, target, onlyMember, key)
  const pasted = pasteLayers(page, clip)
  const copy = pasted.layers.find(l => l.id === pasted.selection)!
  const folder = pathOf(copy)[0]?.id
  const path = pathOf(target)
  const depth = onlyMember ? path.length : path.findIndex(f => f.id === key)
  const parent = path[depth - 1]?.id
  if (!parent) return { ...pasted, folder }
  const patch = moveContainer({ ...page, ...pasted }, { layer: copy.id, folder }, parent)
  if (!patch) return
  return { ...pasted, layers: patch.layers!, containers: patch.containers, folder }
}
