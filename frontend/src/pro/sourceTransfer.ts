import { downloadCache } from './downloadCache'
import type { Project } from '../model'
import { studioFetch } from '../platform'
import { clipKey, saveClip, localVideo } from './motion'
import { loadTrack, restoreTrack } from './motionAudio'

const chunk = 256 * 1024
type Meta = { size: number; hash: string; mime: string; gain: number; muted: boolean }
type Piece = Meta & { next: number; data?: string }
type Progress = (value: string) => void
async function checksum(file: Blob) {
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
async function transfer(
  path: string,
  index: number,
  body?: Meta & { data: string },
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
async function send(
  path: string,
  file: File,
  gain: number,
  muted: boolean,
  remote: Piece | undefined,
  progress: Progress,
) {
  const size = file.size
  if (!size || size > 200000000) throw Error('Check the size of the source file.')
  const hash = await checksum(file)
  const mime = file.type.split(';')[0].toLowerCase()
  const meta = { size, mime, hash, gain, muted }
  if (
    remote &&
    (remote.hash !== hash ||
      remote.size !== size ||
      remote.mime !== mime ||
      remote.gain !== gain ||
      remote.muted !== muted)
  )
    throw Error('The account has a different original or mix. Both copies were kept.')
  const count = Math.ceil(size / chunk)
  for (let i = remote?.next ?? 0; i < count; i++) {
    const data = new Uint8Array(await file.slice(i * chunk, (i + 1) * chunk).arrayBuffer())
    let text = ''
    for (let n = 0; n < data.length; n += 8192)
      text += String.fromCharCode(...data.subarray(n, n + 8192))
    const saved = await transfer(path, i, { ...meta, data: btoa(text) })
    if (!saved || saved.hash !== hash || saved.next <= i)
      throw Error('Upload interrupted. Retry to resume.')
    i = saved.next - 1
    progress(Math.round((saved.next / count) * 100) + '%')
  }
}
async function receive(path: string, info: Piece | undefined, progress: Progress) {
  if (!info || info.next !== Math.ceil(info.size / chunk))
    throw Error('No complete original yet. Finish the upload on the source device.')
  const parts: Blob[] = []
  const cache =
    info.next > 1
      ? await downloadCache(JSON.stringify([path, info.hash, info.size, info.mime]))
      : undefined
  try {
    for (let i = 0; i < info.next; i++) {
      const size = Math.min(chunk, info.size - i * chunk)
      let part = i + 1 < info.next ? await cache?.read(i) : undefined
      if (part?.size !== size) {
        const piece = await transfer(path, i)
        if (!piece?.data || piece.hash !== info.hash || piece.size !== info.size)
          throw Error('Source changed. Retry the download.')
        const bytes = Uint8Array.from(atob(piece.data), (v) => v.charCodeAt(0))
        if (bytes.length !== size) throw Error('Transfer interrupted. Retry when connected.')
        part = new Blob([bytes])
        // Always fetch the final piece with a fresh account and revision check.
        if (i + 1 < info.next) await cache?.write(i, part)
      }
      parts.push(part)
      progress(Math.round(((i + 1) / info.next) * 100) + '%')
    }
    const file = new File(parts, 'Studio.' + info.mime.split('/')[1], { type: info.mime })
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
  kind: 'video' | 'audio',
  upload: boolean,
  progress: Progress,
) {
  if (!crypto.subtle) throw Error('Secure local storage is required to verify source files.')
  const assets =
    kind === 'audio'
      ? ['audio']
      : [...new Set(p.pages.flatMap((g) => (g.timing?.source ? [g.timing.source.asset] : [])))]
  let changed = 0
  for (const [i, asset] of assets.entries()) {
    const audio = kind === 'audio'
    const slot = audio ? 'audio' : 'video-' + asset
    const path = '/api/project-sources/' + p.id + '/' + slot + '/'
    const update = (amount: string) => progress(i + 1 + ' / ' + assets.length + ' · ' + amount)
    update('0%')
    const track = audio ? await loadTrack(p.id) : undefined
    const key = clipKey(p.id, asset)
    const file = audio ? track?.file : await saveClip(key)
    if (file && !upload) continue
    if (upload && !file) throw Error('Original missing here. Restore or relink it first.')
    const info = await transfer(path, -1)
    if (file) await send(path, file, track?.gain ?? 0, track?.muted ?? false, info, update)
    else {
      const received = await receive(path, info, update)
      if (audio) await restoreTrack(p.id, received, { gain: info!.gain, muted: info!.muted })
      else {
        const v = await localVideo(received)
        URL.revokeObjectURL(v.src)
        const expected = p.pages.find((g) => g.timing?.source?.asset === asset)?.timing?.source?.seconds
        if (!expected || Math.abs(expected - v.duration) > 0.05)
          throw Error('Video duration differs from the saved cuts.')
        await saveClip(key, received, true)
      }
    }
    changed++
  }
  return changed
}
