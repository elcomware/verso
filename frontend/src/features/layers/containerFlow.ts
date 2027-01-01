import {pruneLinks} from '../datagraphics/model.ts'
import type { Format, Locale, Page } from '../projects/model.ts'
import { compose } from '../rendering/scene.ts'
import { pathOf } from './folderTree.ts'
import { flowGroup, layerGroup } from './layerGroupGeometry.ts'
import { stack, validLayers } from './layers.ts'
import { validContainers } from './containers.ts'

// Compare only membership, order and nested layout modes/preferences. A change in
// colouring, copy, visibility, size or manual positioning must never reflow.
function membership(page: Page, id: string) {
  const layouts = new Map(page.containers?.map(c => [c.id, c.layout?JSON.stringify([c.layout,c.gap??16,c.align??'center']):'']))
  return stack(page).flatMap(l => {
    const path = pathOf(l)
    const i = path.findIndex(f => f.id === id)
    if (i < 0) return []
    return [path.slice(i).map(f => f.id + ':' + (layouts.get(f.id) ?? '')).join('/') + '/' + l.id]
  }).join('|')
}

// Apply the structural edit and all its reflows in a single undoable patch.
export function flowPatch(page: Page, patch: Partial<Page>, format: Format, lang: Locale): Partial<Page> {
  if (!('layers' in patch || 'containers' in patch)) return patch
  if (patch.layers) {
    const layers=pruneLinks(patch.layers)
    if(layers.length!==patch.layers.length)patch={...patch,layers}
  }
  const next = { ...page, ...patch }
  if (!next.containers?.some(c => c.layout)) return patch
  const paths = stack(next).map(pathOf)
  const jobs = next.containers.flatMap(({ id, layout,gap,align }) => {
    if (!layout) return []
    const index = paths.findIndex(path => path.some(f => f.id === id))
    if (index < 0 || membership(page, id) === membership(next, id)) return []
    return [{ id, layout,gap,align, index, depth: paths[index].findIndex(f => f.id === id) }]
  })
  if (!jobs.length || !validContainers(next)) return patch
  // Recompose children before measuring their containing row or column.
  const before = compose(page, format, lang)
  let changed = false
  for (const { id, layout,gap,align, index } of jobs.sort((a, b) => b.depth - a.depth)) {
    const layers = stack(next)
    const scene = compose(next, format, lang)
    // Metrics use the selected language and size. Store only geometry on the
    // incoming layers, never copy the renderer’s temporary local text runs.
    scene.items.forEach((it, i) => { it.l = layers[i] })
    const group = layerGroup(scene, layers[index], id)
    if (!group || group.locked) continue
    const prior = before.items.find(it => pathOf(it.l).some(f => f.id === id))
    const previous = prior && layerGroup(before, prior.l, id)
    const placed = flowGroup(scene, group, layout, previous,{gap,align})
    if (placed) {
      next.layers = placed
      changed = true
    }
  }
  return changed && validLayers(next) ? { ...patch, layers: next.layers } : patch
}
