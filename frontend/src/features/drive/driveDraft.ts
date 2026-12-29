import { importProject, type Project } from '../projects/model.ts'
import { stack } from '../layers/layers.ts'
import { browserDraftAllowed } from '../../adapters/offline/storage.ts'

export const draftMime = 'application/json'
export const draftLimit = 16 << 20
export const packageMime = 'application/vnd.verso.project+json'
export const packageLimit = 17 << 20
export const projectMime = (type: string) => type === draftMime || type === packageMime
export const projectLimit = (type: string) => type === packageMime ? packageLimit : draftLimit
export const originalLimit = 48 << 20
export const originalTypes: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
}

export type DriveEntry = {
  id: string
  name: string
  parentId: string
  folder: boolean
  mime: string
  digest: string
  size: number
}
export type Listing = { folder: DriveEntry; entries: DriveEntry[] }

export function validDriveName(s: string) {
  return (
    typeof s === 'string' &&
    s.trim() === s &&
    !!s &&
    s !== '.' &&
    s !== '..' &&
    !/[\/\\\p{Cc}]/u.test(s) &&
    new Blob([s]).size <= 400
  )
}
export function validEntry(item: DriveEntry) {
  return (
    !!item &&
    typeof item.id === 'string' &&
    /^[A-Za-z0-9_-]{1,256}$/.test(item.id) &&
    validDriveName(item.name) &&
    typeof item.parentId === 'string' &&
    typeof item.folder === 'boolean' &&
    (item.folder ||
      (typeof item.mime === 'string' &&
        Number.isSafeInteger(item.size) &&
        item.size > 0 &&
        /^[a-f0-9]{64}$/.test(item.digest)))
  )
}

export function localOriginalName(name: string, mime: string) {
  if (!Object.hasOwn(originalTypes, mime)) throw Error('Unsupported original.')
  const extension = originalTypes[mime]
  // Drive names can change. Choose the export extension from the verified MIME type.
  const stem = name
    .replace(/\.[^./\\]{1,10}$/, '')
    .replace(/[.\/:*?"<>|\\\p{Cc}\p{Cf}]/gu, ' ')
    .trim()
  return (Array.from(stem).slice(0, 56).join('') || 'Verso') + '.' + extension
}

export async function driveDigest(blob: Blob) {
  const sum = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(sum), (v) => v.toString(16).padStart(2, '0')).join('')
}

// Validate the exact editable document independently of the Drive media envelope.
// Legacy drafts and projects without separate originals still use this format.
export function driveProjectBlob(project: Project): Blob {
  if (
    !project ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(project.id) ||
    !Number.isSafeInteger(project.revision) ||
    project.revision < 0 ||
    !project.name?.trim()
  )
    throw Error('Invalid project.')
  const text = JSON.stringify(project)
  const data = new Blob([text], { type: draftMime })
  if (data.size > draftLimit) throw Error('Project exceeds 16 MiB.')
  const validated = importProject(text)
  if (!browserDraftAllowed(validated)) throw Error('Private pack projects must stay in this workspace.')
  return data
}

export async function driveDraftCopy(blob: Blob): Promise<Project> {
  if (blob.type.split(';')[0] !== draftMime || blob.size > draftLimit || !blob.size)
    throw Error('Invalid draft file.')
  // importProject validates the document and generates a fresh ID and revision 0.
  const copy = importProject(await blob.text())
  if (!browserDraftAllowed(copy)) throw Error('Private pack projects cannot be restored from Drive.')
  const sources = new Set(
    copy.pages.flatMap((page) => [
      page.picture,
      page.brand?.logo,
      page.background?.src,
      ...stack(page).map((l) => l.photo),
    ]),
  )
  for (const src of sources) {
    if (!src) continue
    if (typeof src !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/.test(src))
      throw Error('Unsupported project picture.')
    const img = new Image()
    img.src = src
    await img.decode()
  }
  return copy
}
