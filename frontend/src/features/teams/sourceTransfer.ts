import { sourceChecksum } from '../animation/videoSource'
import { verifyClipIdentity } from '../video/clipIdentity'
import { downloadCache } from '../media/downloadCache'
import type { Project } from '../projects/model'
import { localNamespace, studioFetch } from '../../adapters/platform'
import { clipKey, saveClip, localVideo } from '../video/motion'
import { loadTrack, requireApproval, restoreTrack } from '../video/motionAudio'
import { maxAudioBytes, maxAudioSeconds, readMix, type Slot, type StoredMix } from '../video/audioMix'

export const chunk = 256 * 1024
export type Meta = { size: number; hash: string; mime: string; name?: string } & StoredMix
export type AudioKind = Slot
// Preserve the original two wire keys for older account clients.
export const sourceSlot = (kind: Slot) => kind.replace(/^soundtrack/, 'audio')
export const sourcePath = (project:string, slot:string) => '/api/project-sources/' + project + '/' + slot + '/'
export function sourceName(file:File) {
  const name = file.name.split(/[\\/]/).pop()?.replace(/[\x00-\x1f\x7f-\x9f]/g,'').trim()
  if(!name||name==='.'||name==='..')return 'Verso audio'
  return Array.from(name).slice(0,255).join('')
}

// Review a specific immutable File before a network request. Permission to
// use a recording in an export is distinct from consent to send its original.
export async function reviewRecording(p: Project, kind: AudioKind) {
  const scope = localNamespace()
  const slot = kind
  const track = await loadTrack(p.id, slot)
  const fr = p.locale === 'fr'
  if (!track)
    throw Error(
      fr ? 'Ajoutez cette piste dans Audio avant l’envoi.' : 'Add this track in Audio before uploading.',
    )
  requireApproval(track, slot, fr)
  return { scope, project: p.id, kind, file: track.file, mix: readMix(track, track.buffer.duration) }
}
export type AudioTransfer = Awaited<ReturnType<typeof reviewRecording>>
export function sameMetadata(a: Meta, b: Meta) {
  return (
    a.hash === b.hash &&
    a.size === b.size &&
    a.mime === b.mime &&
    a.name === b.name &&
    JSON.stringify(readMix(a, maxAudioSeconds)) === JSON.stringify(readMix(b, maxAudioSeconds))
  )
}
export type Piece = Meta & { next: number; data?: string }
export type Progress = (value: string) => void
export async function checksum(file: Blob) {
  const parts = []
  for (let pos = 0; pos < file.size; pos += chunk) {
    const data = await file.slice(pos, pos + chunk).arrayBuffer()
    parts.push(await crypto.subtle.digest('SHA-256', data))
  }
  const hash = await crypto.subtle.digest('SHA-256', await new Blob(parts).arrayBuffer())
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
}
export class SourceFailure extends Error {
  constructor(readonly status: number) {
    super(status === 413 ? 'Account storage is full.' : 'Sync access ended.')
  }
}
export async function transfer(
  path: string,
  index: number,
  body?: Meta & { data: string; shareAudio?: boolean; replacePending?:string },
): Promise<Piece | undefined> {
  const result = await studioFetch(
    path + index,
    body
      ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  if ([401, 403, 413].includes(result.status)) throw new SourceFailure(result.status)
  if (index === -1 && result.status === 404) return
  if (!result.ok)
    throw Error(
      result.status === 409
        ? 'Source or project differs. Sync the project and keep both originals.'
        : 'Transfer interrupted. Retry when connected.',
    )
  return result.json()
}
export async function send(path: string, file: File, mix: StoredMix, remote: Piece | undefined, progress: Progress,
  staged?:Meta, check=()=>{}) {
  const size = file.size
  if (!size || size > (file.type.startsWith('audio/') ? maxAudioBytes : 200000000)) throw Error('Check the size of the source file.')
  const meta = staged ?? {
    size, mime:file.type.split(';')[0].toLowerCase(), hash:await checksum(file), ...mix,
    ...(mix.approved && (!remote || remote.name) ? {name:sourceName(file)} : {}),
  }
  const replace = remote && !sameMetadata(remote,meta)
  if (replace && !staged) throw Error('The account has a different original or mix. Both copies were kept.')
  const count = Math.ceil(size / chunk)
  for (let i = replace ? 0 : remote?.next ?? 0; i < count; i++) {
    check()
    const data = new Uint8Array(await file.slice(i * chunk, (i + 1) * chunk).arrayBuffer())
    let text = ''
    for (let n = 0; n < data.length; n += 8192) text += String.fromCharCode(...data.subarray(n, n + 8192))
    check()
    const saved = await transfer(path, i, { ...meta, shareAudio: mix.approved, data: btoa(text),
      ...(i===0 && replace ? {replacePending:remote!.hash} : {}) })
    if (!saved || !sameMetadata(saved, meta) || saved.next <= i)
      throw Error('Upload interrupted. Retry to resume.')
    i = saved.next - 1
    progress(Math.round((saved.next / count) * 100) + '%')
  }
}
export async function receive(path: string, info: Piece | undefined, progress: Progress, check=()=>{}) {
  if (!info || info.next !== Math.ceil(info.size / chunk))
    throw Error('No complete original yet. Finish the upload on the source device.')
  const parts: Blob[] = []
  const cache =
    info.next > 1 ? await downloadCache(JSON.stringify([path, info.hash, info.size, info.mime])) : undefined
  try {
    for (let i = 0; i < info.next; i++) {
      check()
      const size = Math.min(chunk, info.size - i * chunk)
      let part = i + 1 < info.next ? await cache?.read(i) : undefined
      if (part?.size !== size) {
        check()
        const piece = await transfer(path, i)
        if (!piece?.data || !sameMetadata(piece, info)) throw Error('Source changed. Retry the download.')
        const bytes = Uint8Array.from(atob(piece.data), (v) => v.charCodeAt(0))
        if (bytes.length !== size) throw Error('Transfer interrupted. Retry when connected.')
        part = new Blob([bytes])
        // Always fetch the final piece with a fresh account and revision check.
        if (i + 1 < info.next) await cache?.write(i, part)
      }
      parts.push(part)
      progress(Math.round(((i + 1) / info.next) * 100) + '%')
    }
    const file = new File(parts, info.name || 'Verso.' + info.mime.split('/')[1], { type: info.mime })
    const valid = file.size === info.size && (await checksum(file)) === info.hash
    await cache?.clear()
    if (!valid) throw Error('Incomplete download. The local copy has not changed.')
    return file
  } finally {
    cache?.close()
  }
}
// Upload and restore are separate explicit actions. A missing local file
// must never mean permission to replace a remote one, or vice versa.
export async function transferSources(
  p: Project,
  kind: 'video' | AudioKind,
  upload: boolean,
  progress: Progress,
  confirmed?: AudioTransfer,
) {
  if (!crypto.subtle) throw Error('Secure local storage is required to verify source files.')
  const scope = localNamespace()
  const checkScope = () => {
    if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the design.')
  }
  if (
    kind !== 'video' &&
    upload &&
    (!confirmed ||
      confirmed.project !== p.id ||
      confirmed.scope !== scope ||
      confirmed.kind !== kind ||
      !confirmed.mix.approved)
  )
    throw Error(
      p.locale === 'fr' ? 'Confirmez l’envoi de cet enregistrement.' : 'Confirm upload of this recording.',
    )
  const assets =
    kind !== 'video'
      ? [kind]
      : [...new Set(p.pages.flatMap((g) => (g.timing?.source ? [g.timing.source.asset] : [])))]
  let changed = 0
  for (const [i, asset] of assets.entries()) {
    checkScope()
    const slot = kind === 'video' ? 'video-' + asset : sourceSlot(kind)
    const path = sourcePath(p.id, slot)
    const update = (amount: string) => progress(i + 1 + ' / ' + assets.length + ' · ' + amount)
    update('0%')
    const key = clipKey(p.id, asset)
    const file =
      kind === 'video'
        ? await saveClip(key)
        : upload
          ? confirmed!.file
          : (await loadTrack(p.id, kind))?.file
    if (file && !upload) continue
    if (upload && !file) throw Error('Original missing here. Restore or relink it first.')
    checkScope()
    const info = await transfer(path, -1)
    if(file&&kind==='video'){await verifyClipIdentity(file,{sha256:sourceChecksum(p,asset)},p.locale);checkScope()}
    if (file)
      await send(path, file, kind === 'video' ? { gain: 0, muted: false } : confirmed!.mix, info, update, undefined, checkScope)
    else {
      const received = await receive(path, info, update, checkScope)
      checkScope()
      if (kind !== 'video') await restoreTrack(p.id, received, readMix(info!, maxAudioSeconds), kind)
      else {
        await verifyClipIdentity(received,{sha256:sourceChecksum(p,asset)},p.locale)
        checkScope()
        const v = await localVideo(received)
        URL.revokeObjectURL(v.src)
        const expected = p.pages.find((g) => g.timing?.source?.asset === asset)?.timing?.source?.seconds
        if (!expected || Math.abs(expected - v.duration) > 0.05)
          throw Error('Video duration differs from the saved cuts.')
        checkScope()
        await saveClip(key, received, true)
      }
    }
    changed++
  }
  return changed
}
