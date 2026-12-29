import { stack, type Layer } from '../layers/layers.ts'
import { mix } from '../brand/brand.ts'
import { formatInfo, id, type Format, type Page } from '../projects/model.ts'
import type { Motif } from '../packs/motifs/library.ts'

// An existing page remains editable even if packs are later removed from a build.
// Only leaves still in the original group are managed. Copies, ungrouped shapes
// and user additions retain their own IDs and survive a change of background.
const marker = /^vb-([a-z-]+)-[0-9a-f]{12}$/
function managed(layer: Layer) {
  const group = layer.folderId
  return group && marker.test(group) && layer.id.startsWith(group + '-') &&
    (layer.kind === 'box' || layer.kind === 'ellipse')
}

export function motifState(page: Page) {
  const grouped = page.layers?.filter(managed) ?? []
  return {
    current: marker.exec(grouped[0]?.folderId ?? '')?.[1],
    locked: grouped.some(layer => layer.locked),
    space: 64 - stack(page).length + grouped.length,
  }
}

export function withoutMotif(page: Page): Partial<Page> {
  if (!page.layers?.some(managed) || motifState(page).locked) return {}
  const layers = page.layers.filter(layer => !managed(layer))
  return { layers: layers.length ? layers : undefined }
}

export function motifName(motif: Motif) {
  return motif.name.toLowerCase().replaceAll(' ', '-')
}

// Fit the portrait artwork against the bottom edge on tall pages. On wider
// canvases reserve the left side for text and keep the shapes proportional.
export function shapesFor(motif: Motif, light: boolean, format: Format) {
  const [width, height] = formatInfo(format)
  const sy = Math.min(1.5, 1.25 * width / height)
  const sx = Math.min(1, sy * height / (1.25 * width))
  const fill = light ? motif.paper : motif.deep
  const highlight = light ? motif.accent : motif.gold
  const shapes = motif.shapes.map(([kind, x, y, w, h, angle, tone, opacity = 1]) => ({
    kind, angle, opacity,
    x: 1 - (1 - x) * sx, y: 1 - (1 - y) * sy,
    w: Math.max(0.01, w * sx), h: Math.max(0.001, h * sy),
    ink: mix(fill, highlight, tone * (light ? 0.48 : 0.42)),
  }))
  return { fill, shapes }
}

export function applyMotif(
  page: Page, motif: Motif, light: boolean, format: Format, fr: boolean,
): Partial<Page> | undefined {
  const state = motifState(page)
  if (state.locked || state.space < motif.shapes.length) return
  const { fill, shapes } = shapesFor(motif, light, format)
  const folderId = 'vb-' + motifName(motif) + '-' + id().slice(0, 12)
  const folderName = (fr ? 'Fond · ' : 'Background · ') + motif.labels[fr ? 1 : 0]
  const leaves = shapes.map((shape, index) => ({
    ...shape, folderId, folderName,libraryItem:'pattern.'+motif.name, id: folderId + '-' + index,
    name: (shape.kind === 'box' ? 'Rectangle ' : 'Ellipse ') + String(index + 1).padStart(2, '0'),
  }))
  const foreground = stack(page).filter(layer => !managed(layer))
  return {
    style: 12, light, fill, picture: '', background: undefined, shade: 0,
    layers: [...leaves, ...foreground],
  }
}

// Preserve the edited geometry and any colours set by hand when changing tone.
export function retintMotif(page: Page, motif: Motif, light: boolean): Partial<Page> | undefined {
  const state = motifState(page)
  if (state.current !== motifName(motif) || state.locked || light === page.light) return
  const before = shapesFor(motif, page.light, 'portrait').shapes
  const { fill, shapes } = shapesFor(motif, light, 'portrait')
  const layers = page.layers?.map(layer => {
    if (!managed(layer)) return layer
    const index = Number(layer.id.split('-').at(-1))
    if (!before[index] || layer.ink !== before[index].ink) return layer
    return { ...layer, ink: shapes[index].ink }
  })
  return { light, fill, layers }
}
