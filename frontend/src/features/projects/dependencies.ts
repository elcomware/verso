import type { Project } from './model'
// Cuts and duplicate scenes share a single immutable original. Transform,
// lighting and selected animation belong to the scene, never to the asset.
export function modelIDs(doc: Project) {
  return new Set(doc.pages.flatMap((p) => (p.timing?.model ? [p.timing.model.asset] : [])))
}
export async function verifyModel(project: Project, id: string, data: ArrayBuffer, type: string) {
  const { loadModel } = await import('../video/models/render')
  const loaded = await loadModel(data)
  const { binary, clips } = loaded.info
  loaded.dispose()
  if (
    type !== (binary ? 'model/gltf-binary' : 'model/gltf+json') ||
    project.pages.some((p) => p.timing?.model?.asset === id && p.timing.model.clip >= clips.length)
  )
    throw Error('Invalid model or clip / Modèle ou clip invalide')
  return binary ? 'model.glb' : 'model.gltf'
}

import { hash } from '../../ports/nativeFiles.ts'
export const workingHash = (url: string) => hash(new TextEncoder().encode(url))
export async function usedImages(doc: Project) {
  if (!doc.imageSources?.length) return []
  const urls = new Set(
    doc.pages.flatMap((p) => [p.picture, p.background?.src, ...(p.layers ?? []).map((l) => l.photo)]),
  )
  const hashes = new Set<string>()
  for (const url of urls) if (url) hashes.add(await workingHash(url))
  return doc.imageSources.filter((s) => hashes.has(s.working))
}
