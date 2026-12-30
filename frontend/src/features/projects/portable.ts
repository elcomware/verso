import { maxVideoScenes } from '../plans/plans.ts'
import { validFace } from '../typography/faces.ts'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { id, importProject, type Project } from './model'
import { localNamespace, saveBlob } from '../../adapters/platform'
import { clipKey, localVideo, retrieve, saveClip } from '../video/motion'
import { loadTrack, requireApproval, restoreTrack, storedSlots } from '../video/motionAudio'
import { maxAudioBytes, maxAudioSeconds, readMix, slots, type PrimarySlot, type Slot, type StoredMix } from '../video/audioMix'

// The existing .ewstudio native file association accepts a stored ZIP.
// Only known, relative file names are read. No path is extracted to disk.
const projectLimit = 16 << 20
const limit = 256 << 20
const invalid = () =>
  Error('Incomplete or damaged Verso backup. Open the original or choose another copy.')
type Entry = { path: string; size: number; sha256: string; type: string; name?: string }
type ExtraSlot = Exclude<Slot, PrimarySlot>
type Inventory = {
  version: 1
  fonts: string[]
  files: Entry[]
  mix?: StoredMix
  voice?: StoredMix
  tracks?: Partial<Record<ExtraSlot, StoredMix>>
}
type Bytes = Uint8Array<ArrayBuffer>
const encode = (v: unknown) => new Uint8Array(strToU8(JSON.stringify(v)))
const assetIDs = (p: Project) => [
  ...new Set(p.pages.flatMap((g) => (g.timing?.source ? [g.timing.source.asset] : []))),
]
const models = (p:Project) => new Set(p.pages.flatMap(g=>g.timing?.model?[g.timing.model.asset]:[]))
const modelPath=(id:string)=>'media/model-'+id
const clipPath = (id: string) => 'media/video-' + id
// Original paths and fields remain compatible with two-track archives.
const trackPath = (slot: Slot) => 'media/' + (slot === 'soundtrack' ? 'audio' : slot)
const trackPaths = new Set(slots.map(trackPath))
const maxEntries = 3 + 2 * maxVideoScenes + slots.length // manifest + checksum + project, scene clips, audio
function fontList(doc: Project) {
  const fonts = new Set<string>(['Inter'])
  for (const p of doc.pages) {
    if (p.brand) {
      fonts.add(p.brand.font)
      if (p.brand.heading) fonts.add(p.brand.heading)
    }
    for (const l of p.layers || []) {
      if (l.face) fonts.add(l.face)
      for (const runs of Object.values(l.runs ?? {})) {
        for (const span of runs) if (span.typeface) fonts.add(span.typeface)
      }
    }
  }
  const missing = [...fonts].filter((s) => !validFace(s))
  if (missing.length)
    throw Error(
      'Unbundled font. Replace it with a Verso font before transferring: ' +
        missing.join(', ').slice(0, 100),
    )
  return [...fonts].sort()
}
function studioOnly(doc: Project) {
  if (doc.pages.some((page) => page.edition === 'account-brand'))
    throw Error(
      'Keep private pack projects in the authorised workspace. Private resources cannot be transferred in a backup.',
    )
}
async function digest(bytes: Bytes) {
  if (!crypto.subtle) throw Error('Use a secure local workspace to check backup integrity.')
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
export async function makeBackup(p: Project) {
  const scope = localNamespace()
  const doc: Project = {
    ...p,
    pages: p.pages.map((g) => {
      const timing = retrieve(p.id, g)
      return timing ? { ...g, timing } : g
    }),
  }
  studioOnly(doc)
  const meta: Inventory = { version: 1, fonts: fontList(doc), files: [] }
  const files: Record<string, Bytes> = {}
  let total = 0
  async function add(path: string, file: Blob, name?: string) {
    total += file.size
    if (total > limit - 65536)
      throw Error('The complete backup exceeds 256 MiB. Keep the originals and save editable JSON.')
    const data = new Uint8Array(await file.arrayBuffer())
    files[path] = data
    meta.files.push({ path, type: file.type, size: data.byteLength, sha256: await digest(data), name })
  }
  const json = JSON.stringify(doc)
  if (new Blob([json]).size > projectLimit) throw Error('The editable project exceeds 16 MiB.')
  importProject(json)
  await add('project.json', new Blob([json], { type: 'application/json' }))
  for(const id of models(doc)){
    if(localNamespace()!==scope||assetIDs(doc).includes(id))throw invalid()
    const file=await saveClip(clipKey(doc.id,id))
    if(!file||await digest(new Uint8Array(await file.arrayBuffer()))!==id)throw Error('Missing or damaged glTF / glTF absent ou endommagé')
    await add(modelPath(id),file)
  }
  for (const id of assetIDs(doc)) {
    if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the design.')
    const file = await saveClip(clipKey(doc.id, id))
    if (!file) throw Error('A video original is missing. Restore it before making a portable backup.')
    await add(clipPath(id), file)
  }
  if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the design.')
  for (const slot of await storedSlots(doc.id)) {
    if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the design.')
    const track = await loadTrack(doc.id, slot)
    if (!track) continue
    // Backups include original files even when muted. Never attach a pending recording.
    requireApproval(track, slot, doc.locale === 'fr')
    const mix = readMix(track, track.buffer.duration)
    if (slot === 'soundtrack') meta.mix = mix
    else if (slot === 'voice') meta.voice = mix
    else (meta.tracks ??= {})[slot] = mix
    await add(trackPath(slot), track.file, track.file.name.slice(0, 255))
  }
  files['manifest.json'] = encode(meta)
  files['manifest.sha256'] = new Uint8Array(strToU8(await digest(files['manifest.json'])))
  if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the design.')
  return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' })
}
export async function downloadBackup(doc: Project) {
  const name =
    doc.name
      .trim()
      .replace(/[^a-z0-9-]+/gi, '-')
      .slice(0, 64) || 'verso'
  return saveBlob(await makeBackup(doc), name + '.ewstudio')
}
async function inventory(file: Blob) {
  if (!file.size || file.size > limit) throw invalid()
  const paths = new Set<string>()
  let bytes = 0
  const input = new Uint8Array(await file.arrayBuffer())
  const files = unzipSync(input, {
    filter: (entry) => {
      const path = entry.name
      bytes += entry.size
      if (
        entry.compression !== 0 ||
        entry.originalSize !== entry.size ||
        bytes > input.byteLength ||
        paths.size >= maxEntries ||
        (!trackPaths.has(path) && !/^(?:manifest\.sha256|manifest\.json|project\.json|media\/model-[a-f0-9]{64}|media\/video-[a-zA-Z0-9_-]{1,64})$/.test(path)) ||
        paths.has(path)
      )
        throw invalid()
      paths.add(path)
      return true
    },
  })
  const manifest = files['manifest.json']
  if (
    !manifest ||
    manifest.length > 32768 ||
    files['manifest.sha256']?.length !== 64 ||
    strFromU8(files['manifest.sha256']) !== (await digest(new Uint8Array(manifest)))
  )
    throw invalid()
  const info: Inventory = JSON.parse(strFromU8(manifest))
  if (info?.version !== 1 || !Array.isArray(info.files) || !Array.isArray(info.fonts)) throw invalid()
  if (info.tracks !== undefined && (
    !info.tracks || typeof info.tracks !== 'object' || Array.isArray(info.tracks) ||
    Object.keys(info.tracks).some(key => !slots.includes(key as Slot) || key === 'soundtrack' || key === 'voice')
  )) throw invalid()
  paths.delete('manifest.json')
  paths.delete('manifest.sha256')
  for (const row of info.files) {
    if (
      !paths.delete(row.path) ||
      typeof row.type !== 'string' ||
      row.type.length > 128 ||
      (row.name !== undefined && (typeof row.name !== 'string' || row.name.length > 255)) ||
      files[row.path].length !== row.size ||
      row.sha256 !== (await digest(new Uint8Array(files[row.path])))
    )
      throw invalid()
  }
  if (paths.size || !files['project.json'] || files['project.json'].length > projectLimit)
    throw invalid()
  return { info, files }
}

// Return a restore action so the normal image checks run before any writes.
// Every media key uses the newly allocated project ID, never the ID in the archive.
export async function openBackup(file: Blob) {
  const scope = localNamespace()
  const { info, files } = await inventory(file).catch(() => {
    throw invalid()
  })
  let project: Project
  try {
    const json = strFromU8(files['project.json'])
    const original = JSON.parse(json)
    if (!Array.isArray(original?.pages)) throw invalid()
    const fonts = fontList(original)
    if (JSON.stringify(fonts) !== JSON.stringify(info.fonts)) throw invalid()
    project = importProject(json)
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Unbundled font')) throw e
    throw invalid()
  }
  studioOnly(project)
  const clips = assetIDs(project)
  const audioCount = (info.mix ? 1 : 0) + (info.voice ? 1 : 0) + Object.keys(info.tracks ?? {}).length
  if (info.files.length !== clips.length + models(project).size + 1 + audioCount) throw invalid()
  const media = (path: string, kind: 'video' | 'audio') => {
    const row = info.files.find((r) => r.path === path)
    if (
      !row ||
      !row.type.startsWith(kind + '/') ||
      !row.size ||
      row.size > (kind === 'audio' ? maxAudioBytes : 200e6)
    )
      throw invalid()
    return new File([new Uint8Array(files[path])], kind === 'video' ? 'Verso clip' : row.name || 'Verso audio', {
      type: row.type,
    })
  }
  const sources = new Map<string, File>()
  for(const id of models(project)){
    const path=modelPath(id),row=info.files.find(r=>r.path===path)
    if(!row||row.sha256!==id||clips.includes(id))throw invalid()
    const data=new Uint8Array(files[path])
    const {loadModel}=await import('../video/models/render')
    const model=await loadModel(data.buffer)
    model.dispose()
    if(project.pages.some(g=>g.timing?.model?.asset===id&&g.timing.model.clip>=model.info.clips.length))throw invalid()
    sources.set(id,new File([data],model.info.binary?'model.glb':'model.gltf',{type:model.info.binary?'model/gltf-binary':'model/gltf+json'}))
  }
  for (const id of clips) {
    const source = media(clipPath(id), 'video')
    const v = await localVideo(source)
    try {
      if (
        project.pages.some(
          (g) => g.timing?.source?.asset === id && Math.abs(g.timing.source.seconds - v.duration) > 0.1,
        )
      )
        throw invalid()
    } finally {
      URL.revokeObjectURL(v.src)
      v.removeAttribute('src')
      v.load()
    }
    sources.set(id, source)
  }
  const tracks = slots.flatMap((slot) => {
    const mix = slot === 'voice' ? info.voice : slot === 'soundtrack' ? info.mix : info.tracks?.[slot]
    if (mix === undefined) return []
    try {
      return [{ slot, audio: media(trackPath(slot), 'audio'), controls: readMix(mix, maxAudioSeconds) }]
    } catch {
      throw invalid()
    }
  })
  const checkScope = () => {
    if (scope !== localNamespace()) throw Error('Workspace changed. Open the backup again.')
  }
  async function restore<T>(persist: () => Promise<T>) {
    const undo: Array<() => Promise<unknown>> = []
    try {
      for (const [id, clip] of sources) {
        checkScope()
        const key = clipKey(project.id, id)
        await saveClip(key, clip, true)
        undo.push(() => saveClip(key, null))
      }
      for (const { slot, audio, controls } of tracks) {
        checkScope()
        const remove = await restoreTrack(project.id, audio, controls, slot)
        undo.push(remove)
      }
      checkScope()
      return await persist()
    } catch (e) {
      await Promise.allSettled(undo.map((fn) => fn()))
      throw e
    }
  }
  return { project, restore }
}

// A local branch is not a transferable backup. Preserve pending recordings
// without granting redistribution or changing the audio permissions.
export async function withLocalMediaCopy<T>(p: Project, commit: (copyID: string) => Promise<T>) {
  const scope = localNamespace()
  const copyID = id()
  const undo: Array<() => Promise<unknown>> = []
  const check = () => {
    if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the project.')
  }
  try {
    for (const asset of [...assetIDs(p),...models(p)]) {
      check()
      const clip = await saveClip(clipKey(p.id, asset))
      if (!clip) throw Error('Restore or relink the missing original before keeping both drafts.')
      check()
      const key = clipKey(copyID, asset)
      await saveClip(key, clip, true)
      undo.push(() => saveClip(key, null))
    }
    check()
    for (const slot of await storedSlots(p.id)) {
      check()
      const audio = await loadTrack(p.id, slot)
      if (!audio) continue
      check()
      undo.push(await restoreTrack(copyID, audio.file, readMix(audio, audio.buffer.duration), slot))
    }
    check()
    return await commit(copyID)
  } catch (error) {
    await Promise.allSettled(undo.map(remove => remove()))
    throw error
  }
}
