import type { Layer } from './layers.ts'

// A complete path on a leaf keeps the drawing order independent of the outline.
// The innermost ID stays in folderId for existing project and portable files.
export type Folder = { id: string; name: string }
export const maxDepth = 8

export function pathOf(l: Layer): Folder[] {
  return l.folderId ? [...(l.ancestors ?? []), { id: l.folderId, name: l.folderName! }] : []
}

export function inFolder(l: Layer, key: string) {
  return !!key && (l.folderId === key || !!l.ancestors?.some(f => f.id === key))
}

export function withPath(l: Layer, path: Folder[]): Layer {
  const { folderId, folderName, ancestors, ...plain } = l
  const last = path.at(-1)
  if (!last) return plain
  return { ...plain, folderId: last.id, folderName: last.name,
    ...(path.length > 1 ? { ancestors: path.slice(0, -1) } : {}) }
}

// Project a leaf onto a chosen enclosing folder for the inspector and outline.
export function folderAt(l: Layer, key?: string) {
  const path = pathOf(l)
  const depth = path.findIndex(f => f.id === key)
  return withPath(l, path.slice(0, Math.max(0, depth) + 1))
}

export type FolderIndex = Map<string, { name: string; parent: string }>
export function validPath(l: Layer, index: FolderIndex) {
  if (l.ancestors !== undefined && (!Array.isArray(l.ancestors) || !l.ancestors.length || l.ancestors.length >= maxDepth))
    return false
  if (l.folderId === undefined && l.folderName === undefined && l.ancestors === undefined) return true
  if (!l.folderId || typeof l.folderId !== 'string') return false
  let parent = ''
  for (const folder of pathOf(l)) {
    if (!folder || typeof folder.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(folder.id) ||
      typeof folder.name !== 'string' || !folder.name.trim() || folder.name.length > 60) return false
    const prior = index.get(folder.id)
    if (prior && (prior.name !== folder.name || prior.parent !== parent)) return false
    index.set(folder.id, { name: folder.name, parent })
    parent = folder.id
  }
  return true
}
