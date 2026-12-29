// Both the bounded frame and the assembled original have independent checksums.
import { maxAudioBytes } from '../video/audioMix.ts'
import { driveDigest, validEntry, type DriveEntry, type Listing } from './driveDraft.ts'

export const partMime = 'application/vnd.verso.media'
export const mediaFolder = 'Verso project media · v1'
export const partSize = 16 << 20
const prefix = 'VERSO-MEDIA-1\n'
export type Parts = Record<string, string[]>
type Inventory = Map<string, { size: number; type: string }>
export type Progress = (completed: number, total: number) => void
type Request = (path: string, init?: RequestInit) => Promise<Response>
export class IncompleteMedia extends Error {}
const invalid = () => new IncompleteMedia('Missing or damaged Drive media.')
const hash = (s: unknown) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)

export async function splitFiles(files: Map<string, Blob>) {
  const parts: Parts = {}
  const frames = new Map<string, Blob>()
  for (const [digest, data] of files) {
    if (!hash(digest) || !data.size || data.size > (data.type.startsWith('audio/') ? maxAudioBytes : 200e6)) throw invalid()
    const keys: string[] = []
    for (let offset = 0; offset < data.size; offset += partSize) {
      const frame = new Blob([prefix, data.slice(offset, offset + partSize)], { type: partMime })
      const key = await driveDigest(frame)
      keys.push(key)
      frames.set(key, frame)
    }
    parts[digest] = keys
  }
  return { parts, frames }
}

export function validateParts(parts: Parts, inventory: Inventory) {
  if (!parts || typeof parts !== 'object' || Array.isArray(parts) ||
    Object.keys(parts).length !== inventory.size) throw invalid()
  for (const [digest, { size }] of inventory) {
    const keys = parts[digest]
    if (!hash(digest) || !Array.isArray(keys) || keys.length !== Math.ceil(size / partSize) ||
      !keys.every(hash)) throw invalid()
  }
}

// Resolve only app-managed children of this workspace by digest. A document
// cannot specify arbitrary URLs or Drive IDs. Shard by first hex digit to
// keep folder listings small across generations.
function access(request: Request, create: boolean) {
  const listings = new Map<string, Listing>()
  async function read(parent?: DriveEntry): Promise<Listing> {
    const id = parent?.id ?? ''
    const existing = listings.get(id)
    if (existing) return existing
    const listing: Listing = await (await request('/api/drive' + (id ? '?parent=' + id : ''))).json()
    const { folder, entries } = listing
    if (!validEntry(folder) || !folder.folder ||
      (parent && (folder.id !== id || folder.name !== parent.name || folder.parentId !== parent.parentId)) ||
      !Array.isArray(entries) || entries.some(e => !validEntry(e) || e.parentId !== folder.id) ||
      new Set(entries.map(e => e.id)).size !== entries.length) throw invalid()
    listings.set(id, listing)
    return listing
  }
  async function child(parent: Listing, name: string) {
    const matches = parent.entries.filter(e => e.name === name)
    if (matches.length > 1) throw invalid()
    let folder = matches[0]
    if (!folder && create) {
      folder = await (await request('/api/drive/folder', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parent: parent.folder.id, name }),
      })).json()
      parent.entries.push(folder)
    }
    if (!validEntry(folder) || !folder.folder || folder.parentId !== parent.folder.id ||
      folder.name !== name) throw invalid()
    return read(folder)
  }
  return async (key: string, size: number, data?: Blob) => {
    const group = await child(await child(await read(), mediaFolder), key[0])
    const name = key + '.vpart'
    const matches = group.entries.filter(e => e.name === name)
    if (matches.length > 1) throw invalid()
    let file = matches[0]
    if (!file && data && create) {
      file = await (await request('/api/drive/upload?' + new URLSearchParams({ parent: group.folder.id, name }), {
        method: 'POST', headers: { 'Content-Type': partMime }, body: data,
      })).json()
      group.entries.push(file)
    }
    if (!validEntry(file) || file.folder || file.parentId !== group.folder.id || file.name !== name ||
      file.mime !== partMime || file.size !== size || file.digest !== key) throw invalid()
    return file
  }
}

export async function publishParts(request: Request, frames: Map<string, Blob>, progress?: Progress) {
  const locate = access(request, true)
  let completed = 0
  for (const [key, frame] of frames) {
    await locate(key, frame.size, frame)
    progress?.(++completed, frames.size)
  }
}

export async function collectParts(request: Request, parts: Parts, inventory: Inventory, progress?: Progress) {
  validateParts(parts, inventory)
  const locate = access(request, false)
  const files = new Map<string, Blob>()
  const cache = new Map<string, Blob>()
  const total = new Set(Object.values(parts).flat()).size
  for (const [digest, { size, type }] of inventory) {
    const chunks: Blob[] = []
    for (const key of parts[digest]) {
      const length = Math.min(partSize, size - chunks.length * partSize)
      let bytes = cache.get(key)
      if (!bytes) {
        const file = await locate(key, prefix.length + length)
        const frame = await (await request('/api/drive/download?id=' + file.id)).blob()
        if (frame.size !== file.size || await driveDigest(frame) !== key ||
          await frame.slice(0, prefix.length).text() !== prefix) throw invalid()
        bytes = frame.slice(prefix.length)
        cache.set(key, bytes)
        progress?.(cache.size, total)
      }
      if (bytes.size !== length) throw invalid()
      chunks.push(bytes)
    }
    const file = new Blob(chunks, { type })
    if (file.size !== size || await driveDigest(file) !== digest) throw invalid()
    files.set(digest, file)
  }
  return files
}
