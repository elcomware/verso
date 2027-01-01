import { validFormat, formatInfo, type Format } from '../projects/formats.ts'
import { blankPage, type Page } from '../projects/model.ts'
import type { Scene } from '../rendering/scene.ts'
import { pathOf } from './folderTree.ts'
import { containerPaths, validContainers } from './containers.ts'
import { captureLayers, pasteLayers } from './layerFolders.ts'
import { layerBounds } from './layerGroupGeometry.ts'
import { stack, validLayers, type Layer } from './layers.ts'
import { usedParts } from './partIndex.ts'

export type PersonalPart = { format: Format; layers: Layer[]; containers?: Page['containers'] }
type Allow = (layers: readonly Layer[]) => boolean

// Persist a detached selection only. The original page, private brand, alternate
// sizes, review comments, project IDs and access decisions stay out of the library.
export function capturePart(page: Page, scene: Scene, key: string, format: Format, allow: Allow) {
  if (page.edition === 'account-brand') return
  const part = usedParts(scene).find(p => p.key === key)
  if (!part || part.locked || !allow(part.items.map(it => it.l))) return
  const { layers, containers } = captureLayers(page, scene, part.items[0].l, !part.folder, part.folder)
  const result = structuredClone({ format, layers, ...(containers?.length ? { containers } : {}) })
  if (validPart(result)) return result
}

// Treat local storage just like an imported project. An old or damaged record
// can still be deleted without interpreting its contents.
export function validPart(part: PersonalPart) {
  try {
    if (!part || !validFormat(part.format) || !Array.isArray(part.layers) ||
      !part.layers.length) return false
    const source = { ...blankPage(), layers: part.layers, containers: part.containers }
    if (!validLayers(source) || !validContainers(source)) return false
    const root = pathOf(part.layers[0])[0]?.id
    // Every registered node (including empty groups) must belong to this
    // detached selection, not another project branch.
    const paths = containerPaths(source)
    if (part.containers?.some(c => !root || paths.get(c.id)?.[0]?.id !== root)) return false
    return (part.layers.length === 1 || !!root) && part.layers.every(l =>
      !l.field && !l.hidden && !l.locked && l.kind !== 'brand' && pathOf(l)[0]?.id === root)
  } catch { return false }
}

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))

// The scene is measured on the original format's 1080-unit reference canvas.
// Centre the whole selection as a unit. Stretching normalized x and y separately
// would deform badges, image crops and the gaps between items on a new format.
export function placePart(scene: Scene, destination: Page, format: Format, allow: Allow, containers?: Page['containers']) {
  const { items } = scene
  if (!items.length || stack(destination).length + items.length > 64 ||
    (containers?.length ?? 0) + (destination.containers?.length ?? 0) > 64 ||
    (containers !== undefined && !validPart({format,layers:items.map(it=>it.l),containers})) ||
    items.some(({l}) => l.field || l.locked || l.hidden || l.kind === 'brand') ||
    !allow(items.map(it => it.l))) return
  const [width, height] = formatInfo(format)
  const w = 1080, h = w * height / width
  const bounds = layerBounds(items)
  const scale = Math.min(1, w / bounds.w, h / bounds.h)
  const x = (w - scale * bounds.w) / 2 - scale * bounds.x
  const y = (h - scale * bounds.h) / 2 - scale * bounds.y
  const layers = items.map(it => {
    const { l } = it
    const auto = l.kind === 'text' && l.w === undefined && l.x !== undefined
    const left = auto ? l.x! * scene.w : it.x
    const next: Layer = {
      ...l, x: clamp((x + scale * left) / w), y: clamp((y + scale * it.y) / h),
      w: auto ? undefined : clamp(scale * it.w / w, .01),
    }
    if (l.kind === 'text') {
      next.size = clamp(scale * it.size / Math.min(1, h / 1000), 8, 400)
      next.tracking = clamp(scale * it.tracking, -24, 24)
    } else next.h = clamp(scale * it.h / h, .001)
    return next
  })
  const result = pasteLayers(destination, {
    page: '', focus: 0, layers: structuredClone(layers),
    ...(containers?.length ? { containers: structuredClone(containers) } : {}),
    limits: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
  })
  const candidate = { ...destination, ...result }
  if (!validLayers(candidate) || !validContainers(candidate)) return
  const first = result.layers.find(l => l.id === result.selection)!
  return { ...result, folder: pathOf(first)[0]?.id }
}
