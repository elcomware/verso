import { inFolder, pathOf } from './folderTree.ts'
import { validContainers } from './containers.ts'
import { captureLayers, pasteLayers } from './layerFolders.ts'
import { stack, validLayers, type Layer } from './layers.ts'
import type { Page } from '../projects/model.ts'
import type { Item, Scene } from '../rendering/scene.ts'

export type UsedPart = {
  key: string
  name: string
  items: Item[]
  folder?: string
  locked: boolean
}

// Index only the page being inspected. Brand references belong to their
// document, and a partial group must never silently reveal hidden content.
export function usedParts(scene: Scene): UsedPart[] {
  const folders = new Map<string, string>()
  const singles: UsedPart[] = []
  const visible = ({ l }: Item) => !l.hidden && l.kind !== 'brand'
  const filled = (it: Item) => it.l.kind !== 'text' || !!it.raw.trim()
  for (const it of scene.items) {
    if (!visible(it)) continue
    for (const f of pathOf(it.l)) folders.set(f.id, f.name)
    if (!filled(it)) continue
    singles.push({
      key: 'layer-' + it.l.id, name: it.l.name || it.raw.trim().slice(0, 60),
      items: [it], locked: !!it.l.locked,
    })
  }
  const groups: UsedPart[] = []
  for (const [folder, name] of folders) {
    const items = scene.items.filter(it => inFolder(it.l, folder))
    if (items.length < 2 || !items.every(visible) || !items.some(filled)) continue
    groups.push({ key: 'group-' + folder, folder, name, items, locked: items.some(it => it.l.locked) })
  }
  return [...groups, ...singles]
}

// Produce independent copies. The caller chooses their destination.
export function reusePart(
  source: Page, scene: Scene, key: string, destination: Page,
  allow: (layers: readonly Layer[]) => boolean = layers => layers.every(l => !l.libraryPack),
) {
  const part = usedParts(scene).find(p => p.key === key)
  if (!part || part.locked || stack(destination).length + part.items.length > 64 ||
    !allow(part.items.map(it => it.l))) return
  const clip = captureLayers(source, scene, part.items[0].l, !part.folder, part.folder)
  if((clip.containers?.length??0)+(destination.containers?.length??0)>64)return
  // Keep both translations, style runs, image crops and timing independent.
  const pasted = pasteLayers(destination, structuredClone(clip))
  const candidate = { ...destination, ...pasted }
  if (!validLayers(candidate) || !validContainers(candidate)) return
  const first = pasted.layers.find(l => l.id === pasted.selection)!
  return { ...pasted, folder: pathOf(first)[0]?.id }
}
