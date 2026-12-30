import type { Project } from '../projects/model'
import {
  driveDigest, driveDraftCopy, driveProjectBlob, packageLimit, packageMime, projectLimit, projectMime,
} from './driveDraft'
import { captureMedia, hasMedia, mediaInventory, type DriveMedia } from './driveMedia'
import { IncompleteMedia, splitFiles, validateParts, type Parts } from './driveParts'

type Envelope = { project: Project; media: DriveMedia; parts: Parts; previous?: string }
export class SourceMediaError extends Error {}
export function mediaProblem(error: unknown, fr: boolean) {
  if (error instanceof SourceMediaError) {
    if (/^Use \.verso/.test(error.message))return error.message
    if (/^(Confirm permission in Audio|Confirmez vos droits dans Audio)/.test(error.message)) return error.message
    return fr
      ? 'Vérifiez les vidéos et les pistes audio sur l’appareil d’origine, puis réessayez.'
      : 'Check the original clips and audio tracks on the source device, then try again.'
  }
  if (error instanceof IncompleteMedia) return fr
    ? 'Médias incomplets ou endommagés. Renvoyez le projet depuis l’appareil d’origine.'
    : 'Media is missing or damaged. Send the project again from the original device.'
  return ''
}
function bundle(data: Envelope) {
  const blob = new Blob([JSON.stringify(data)], { type: packageMime })
  if (blob.size > packageLimit) throw Error('The Drive project is too large.')
  return blob
}
export async function snapshot(saved: Project) {
  const { project, manifest: media, files } = await captureMedia(saved).catch((e) => {
    throw new SourceMediaError(e instanceof Error ? e.message : '')
  })
  const document = driveProjectBlob(project)
  const { parts, frames } = await splitFiles(files)
  const blob = hasMedia(media) ? bundle({ project, media, parts }) : document
  return { project, media, parts, frames, blob, digest: await driveDigest(blob) }
}
export type Snapshot = Awaited<ReturnType<typeof snapshot>>

// Reverting a mix can restore an earlier document byte for byte. Bind each
// successor to its parent while keeping the local comparison content-only.
export async function successor(local: Snapshot, previous?: string, hadMedia?: boolean) {
  if (!previous || (!hadMedia && !hasMedia(local.media))) return local
  const { project, media, parts } = local
  const blob = bundle({ project, media, parts, previous })
  return { blob, digest: await driveDigest(blob) }
}

export async function openSnapshot(blob: Blob) {
  const mime = blob.type.split(';')[0]
  if (!projectMime(mime) || !blob.size || blob.size > projectLimit(mime)) throw Error()
  const json = JSON.parse(await blob.text())
  const packed = mime === packageMime
  const { project, media, parts, previous }: Envelope = packed ? json : {
    project: json, media: { version: 1, clips: [], tracks: [] }, parts: {},
  }
  if (packed && (Object.keys(json).some(k => !['project', 'media', 'parts', 'previous'].includes(k)) ||
    (previous !== undefined && (typeof previous !== 'string' || !/^[a-f0-9]{64}$/.test(previous))))) throw Error()
  const copy = await driveDraftCopy(packed ? driveProjectBlob(project) : blob)
  try {
    // A legacy draft can carry a clip reference without its original.
    const inventory = mediaInventory(copy, media)
    validateParts(parts, inventory)
    return { project, copy, media, parts, inventory, previous, packed }
  } catch {
    throw new IncompleteMedia()
  }
}
export type Incoming = Awaited<ReturnType<typeof openSnapshot>>
