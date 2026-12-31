import { creativeLibrary } from '../../adapters/creativeLibrary'
import { diskUsage } from '../../adapters/libraryFolder'
import { localNamespace } from '../../adapters/platform'
import { storage } from '../media/mediaStore'
import { library } from '../media/recordingLibrary'
import type { Project, Summary } from '../projects/model'
import { request } from '../projects/project'
import { usedImages } from '../projects/dependencies'

export function formatSize(n: number, fr: boolean) {
  const units = fr ? ['o','Kio','Mio','Gio','Tio'] : ['B','KiB','MiB','GiB','TiB']
  let i = 0
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
  return n.toLocaleString(fr?'fr':'en', { maximumFractionDigits: 1 }) + ' ' + units[i]
}
// Measure library files directly. The browser estimate also includes site code.
export async function deviceUsage(workspace: string, assets: boolean, packs: boolean) {
  const store = creativeLibrary(workspace)
  const [images, recordings, installed, bytes, folder, disk, estimate] = await Promise.all([
    assets ? storage(workspace,undefined,undefined,true) : [],
    assets && localNamespace() === workspace ? library() : [],
    packs ? store.list() : [],
    packs ? store.usage() : { bytes: 0, retained: 0 },
    packs ? store.folder() : undefined,
    assets ? diskUsage().catch(()=>undefined) : undefined,
    navigator.storage?.estimate?.().catch(() => undefined),
  ])
  const photos = images.reduce((size, asset) => size + (asset.original?.size ?? new Blob([asset.src]).size)
    + (asset.vectorSource?.size ?? 0), 0)
  const recordingsSize = recordings.reduce((n, r) => n + r.file.size, 0)
  return {
    photos, recordings: recordingsSize, media: photos + recordingsSize,
    mediaCount: images.length + recordings.length,
    packCount: installed.length, packs: bytes.bytes, retained: bytes.retained, external:!!folder,folder,disk,
    selectable:images.filter(image=>image.source==='My uploads').reduce((n,image)=>
      n+(image.original?.size??0)+(image.vectorSource?.size??0),0),
    free: estimate?.usage !== undefined && estimate?.quota !== undefined
      ? Math.max(0, estimate.quota - estimate.usage) : undefined,
  }
}

// Missing links never imply that a file is safe to delete.
export async function unlinkedImages(workspace: string, signal: AbortSignal) {
  const originals = (await storage(workspace)).filter(file => file.digest)
    .map(file => ({ id: file.id, name: file.name, digest: file.digest! }))
  const used = new Set<string>()
  if (originals.length) {
    const rows = await request<Summary[]>('', { signal })
    for (const row of rows) {
      signal.throwIfAborted()
      const doc = await request<Project>('/' + encodeURIComponent(row.id), { signal })
      for (const image of await usedImages(doc)) used.add(image.digest)
    }
  }
  return originals.filter(item => !used.has(item.digest))
}
