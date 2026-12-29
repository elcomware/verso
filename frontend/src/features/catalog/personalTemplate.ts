import { validFormat } from '../projects/formats.ts'
import { addCredit } from '../projects/copyVariants.ts'
import { importProject, type Page, type Project } from '../projects/model.ts'

// Presets are always available. A saved custom layout must also be selectable
// when the project was last opened at another size.
export function customSizes(doc: Project) {
  const sizes = new Set([
    doc.format,
    ...doc.pages.flatMap((page) => [
      ...Object.keys(page.copyOverrides ?? {}),
      ...Object.keys(page.artwork?.sizes ?? {}),
    ]),
  ])
  return [...sizes].filter(validFormat).filter((size) => size.startsWith('custom-'))
}

export function lockedCount(doc: Project) {
  return doc.pages.reduce((count, page) => count + (page.layers?.filter((l) => l.locked).length ?? 0), 0)
}

// The portable import path validates a deep copy and assigns a new project ID
// and revision. Preserve layer IDs, folders, timing and the per-size text map.
export function copyDoc(doc: Project, unlock = false) {
  const copy = importProject(JSON.stringify(doc))
  if (unlock) {
    for (const page of copy.pages)
      for (const layer of page.layers ?? []) if (layer.locked) delete layer.locked
  }
  return copy
}

export function photoLocked(page: Page) {
  return !!page.layers?.find((l) => l.kind === 'image')?.locked
}

// This runs on the independent copy only, after applying its lock choice.
export function withStockPhoto(page: Page, url: string, credit: string): Page {
  const photo = page.layers?.find((l) => l.kind === 'image')
  if (photo?.locked) return page
  const changed = photo
    ? { ...page, layers: page.layers?.map((l) => (l.id === photo.id ? { ...l, photo: url } : l)) }
    : { ...page, background: { name: 'Stock image', src: url }, shade: 0 }
  return addCredit(changed, (v) =>
    credit && !v.includes(credit) ? [v, credit].filter(Boolean).join('\n\n') : v,
  )
}
