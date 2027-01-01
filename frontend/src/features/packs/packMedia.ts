import { blankPage, createProject, id } from '../projects/model'
import { studioFetch } from '../../adapters/platform'

type Discovery = {
  category?: string
  categoryFr?: string
  tags?: string[]
}
export type Original = Discovery & {
  id: string
  name: string
  french: string
  mime: 'image/jpeg' | 'audio/wav' | 'video/mp4'
  bytes: number
  received: number
  digest: string
  installed: boolean
  pending?: boolean
  requires?: string[]
  pinned?: string
}
export type Release = Discovery & {
  id: string
  revision: string
  version: number
  name: string
  french: string
  rule: string
  rights: string
  rightsFr: string
  items: Original[]
  canUse: boolean
  archived: boolean
  purchaseOnly?: boolean
}
export type Inventory = { packs: Release[]; available: number; invalid: boolean }
export const localPaper = 'studio-paper'

type Operation = { revision: string; items: string[]; offset?: number; project?: string }
const messages: Record<string, string[]> = {
  missing: ['Preview unavailable.', 'Aperçu indisponible.'],
  changed: ['The release changed. Reload the catalogue.', 'La version a changé. Rechargez le catalogue.'],
  space: ['Free some space or select fewer items.', 'Libérez de l’espace ou sélectionnez moins de fichiers.'],
  pinned: ['A project or another item needs this file.', 'Un projet ou un autre fichier utilise cet élément.'],
  licence: ['Reconnect and verify this licence.', 'Reconnectez-vous pour vérifier cette licence.'],
  incomplete: ['Transfer interrupted. Resume to finish.', 'Transfert interrompu. Reprenez pour terminer.'],
  damaged: ['The file failed verification. Restore the original and retry.', 'Fichier non valide. Restaurez l’original puis réessayez.'],
  storage: ['Check storage and access, then try again.', 'Vérifiez le stockage et vos droits puis réessayez.'],
}
export async function packRequest<T>(fr: boolean, path = '', request?: Operation): Promise<T> {
  let response: Response
  try {
    response = await studioFetch('/api/pack-media' + path, {
      cache: 'no-store',
      ...(request ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request) } : {}),
    })
  } catch {
    throw Error(messages.incomplete[+fr])
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw Error((messages[data?.error] || messages.storage)[+fr])
  return data
}
export function bytes(n: number, fr: boolean) {
  const unit = n >= 1048576 ? 2 : n >= 1024 ? 1 : 0
  const amount = (n / Math.pow(1024, unit)).toLocaleString(fr ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2 })
  return amount + ' ' + (fr ? ['o', 'Kio', 'Mio'] : ['B', 'KiB', 'MiB'])[unit]
}
export function expanded(pack: Release, ids: string[]) {
  const picks = new Set(ids)
  for (let i = pack.items.length - 1; i >= 0; i--) {
    const a = pack.items[i]
    if (picks.has(a.id)) a.requires?.forEach((id) => picks.add(id))
  }
  return pack.items.filter((a) => picks.has(a.id))
}
function binary(encoded: string) {
  return Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
}

// Copy only catalogue items whose licences explicitly permit embedding.
// The host has already checked the complete release and its dependencies.
export async function openOriginal(fr: boolean, pack: Release, a: Original, cancelled: () => boolean) {
  const doc = createProject()
  doc.locale = fr ? 'fr' : 'en'
  const g = blankPage()
  doc.pages = [g]
  doc.name = (fr ? pack.french : pack.name) + ' · ' + (fr ? a.french : a.name)
  const parts: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  while (offset < a.bytes) {
    const result = await packRequest<{ bytes: string }>(fr, '/use', {
      revision: pack.revision, items: [a.id], project: doc.id, offset,
    })
    if (cancelled()) return
    const chunk = binary(result.bytes)
    if (!chunk.length || offset + chunk.length > a.bytes) throw Error(messages.incomplete[+fr])
    parts.push(chunk)
    offset += chunk.length
  }
  const ext = { 'image/jpeg': '.jpg', 'video/mp4': '.mp4', 'audio/wav': '.wav' }[a.mime]
  const file = new File(parts, a.id + ext, { type: a.mime })
  g.shade = 0
  if (a.mime === 'image/jpeg') {
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(Error(messages.damaged[+fr]))
      reader.readAsDataURL(file)
    })
    const img = new Image()
    img.src = src
    await img.decode()
    doc.format = img.width > img.height ? 'landscape' : img.width === img.height ? 'square' : 'portrait'
    g.layers = [{ id: 'pack-image', kind: 'image', x: 0, y: 0, w: 1, h: 1, photo: src, name: (fr ? a.french : a.name).slice(0, 56) }]
  } else if (a.mime === 'audio/wav') {
    const { importTrack } = await import('../video/motionAudio')
    if (cancelled()) return
    const track = await importTrack(doc.id, file)
    g.duration = Math.min(15, Math.max(1, Math.round(track.buffer.duration * 10) / 10))
    doc.videoProject = true
  } else {
    const { localVideo, releaseVideo } = await import('../video/clipPreview')
    const { saveClip, clipKey, defaults } = await import('../video/motion')
    const video = await localVideo(file, doc.locale)
    try {
      if (!Number.isFinite(video.duration) || video.duration < 1 || video.duration > 86400)
        throw Error(messages.damaged[+fr])
      doc.format = video.videoWidth > video.videoHeight ? 'landscape' : video.videoWidth === video.videoHeight ? 'square' : 'story'
      const cv = document.createElement('canvas')
      const ratio = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight))
      cv.width = Math.max(1, Math.round(video.videoWidth * ratio))
      cv.height = Math.max(1, Math.round(video.videoHeight * ratio))
      cv.getContext('2d')!.drawImage(video, 0, 0, cv.width, cv.height)
      g.picture = cv.toDataURL('image/jpeg', 0.85)
      g.duration = Math.min(15, Math.max(1, Math.floor(video.duration * 10) / 10))
      const asset = id()
      const {describeClip}=await import('../video/clipIdentity')
      g.timing = { ...defaults, effect: 'None', source: await describeClip(file,asset,video.duration) }
      if (cancelled()) return
      await saveClip(clipKey(doc.id, asset), file, true)
      doc.videoProject = true
    } finally {
      releaseVideo(video)
    }
  }
  return cancelled() ? undefined : doc
}
