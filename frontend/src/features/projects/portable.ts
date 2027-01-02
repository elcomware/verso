import {checkPendingTarget,recordPendingAllocation,type PendingTarget} from '../workspace/pendingRestore'
import {sourceChecksum} from '../animation/videoSource'
import {verifyClipIdentity} from '../video/clipIdentity'
import {undoStaged} from '../../ports/operation.ts'
import { stack } from '../layers/layers'
import { hash as digest, projectExtension, seal, type Budget } from '../../ports/nativeFiles.ts'
import { privateDesign, readProject, transferRights, type Intent } from './verso'
import { projectCategory } from './category'
import { validFace } from '../typography/faces.ts'
import { strToU8 } from 'fflate'
import { id, importProject, type Project } from './model'
import { localNamespace, saveBlob } from '../../adapters/platform'
import { clipKey, localVideo, retrieve, saveClip } from '../video/motion'
import { decodeTrack, loadTrack, requireApproval, restoreTrack, stageWorkspaceTrack, storedSlots } from '../video/motionAudio'
import {
  maxAudioBytes,
  maxAudioSeconds,
  readMix,
  slots,
  type PrimarySlot,
  type Slot,
  type StoredMix,
} from '../video/audioMix'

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
import {imageOriginal,stageProjectImage} from '../../adapters/creativeLibrary'
import {modelIDs as models,verifyModel,usedImages} from './dependencies'
const modelPath = (id: string) => 'media/model-' + id
const clipPath = (id: string) => 'media/video-' + id
// Original paths and fields remain compatible with two-track archives.
const trackPath = (slot: Slot) => 'media/' + (slot === 'soundtrack' ? 'audio' : slot)
function fontList(doc: Project) {
  const fonts = new Set<string>(['Inter'])
  for (const p of doc.pages) {
    if (p.brand) {
      fonts.add(p.brand.font)
      if (p.brand.heading) fonts.add(p.brand.heading)
      if (p.brand.labelStyle) fonts.add(p.brand.labelStyle.face)
    }
    for (const l of p.layers || []) {
      if (l.face) fonts.add(l.face)
      for (const runs of Object.values(l.runs ?? {})) {
        for (const span of runs ?? []) if (span.typeface) fonts.add(span.typeface)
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
  if (privateDesign(doc))
    throw Error(
      'Keep private pack projects in the authorised workspace. Private resources cannot be transferred in a backup.',
    )
}
export async function makeBackup(p: Project) {
  const scope = localNamespace()
  const doc: Project = {
    ...p,
    schema: 2,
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
      throw Error('The complete backup exceeds 256 MiB. Keep the originals and reduce media size.')
    const data = new Uint8Array(await file.arrayBuffer())
    files[path] = data
    meta.files.push({ path, type: file.type, size: data.byteLength, sha256: await digest(data), name })
  }
  if(doc.imageSources){
    doc.imageSources=await usedImages(doc)
    const seen=new Set<string>()
    for(const r of doc.imageSources){
      if(r.clearance!=='confirmed'||seen.has(r.digest))continue
      seen.add(r.digest)
      const blob=await imageOriginal(scope,r.digest)
      if(blob.size!==r.size||blob.type!==r.mime)throw invalid()
      await add('media/image-'+r.digest,blob)
    }
  }
  const { narrationScript, creativeMode, ...body } = doc
  if (narrationScript)
    await add(
      'attachments/voiceover-script.json',
      new Blob([encode(narrationScript)], { type: 'application/json' }),
    )
  const json = JSON.stringify(body)
  if (new Blob([json]).size > projectLimit) throw Error('The editable project exceeds 16 MiB.')
  importProject(JSON.stringify(doc))
  await add('project.json', new Blob([json], { type: 'application/json' }))
  for (const id of models(doc)) {
    if (localNamespace() !== scope || assetIDs(doc).includes(id)) throw invalid()
    const file = await saveClip(clipKey(doc.id, id))
    if (!file || (await digest(new Uint8Array(await file.arrayBuffer()))) !== id)
      throw Error('Missing or damaged glTF / glTF absent ou endommagé')
    await add(modelPath(id), file)
  }
  for (const id of assetIDs(doc)) {
    if (localNamespace() !== scope) throw Error('Workspace changed. Reopen the design.')
    const file = await saveClip(clipKey(doc.id, id))
    if (!file) throw Error('A video original is missing. Restore it before making a portable backup.')
    await add(clipPath(id), file)
    const expected=sourceChecksum(doc,id)
    if(expected&&meta.files.at(-1)?.sha256!==expected)throw invalid()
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
  if (localNamespace() !== scope) throw invalid()
  const projectType = projectCategory(doc)
  return seal(
    'project',
    {
      documentKind: 'visual',
      rights: transferRights('visual'),
      documentPath: 'project.json',
      projectType,
      projectId: doc.id,
      name: doc.name,
      locales: ['en', 'fr'],
      fonts: meta.fonts,
      creativeMode: projectType === 'video' ? (creativeMode ?? 'video') : undefined,
      attachments: narrationScript
        ? [{ path: 'attachments/voiceover-script.json', role: 'narration-script' }]
        : undefined,
      mix: meta.mix,
      voice: meta.voice,
      tracks: meta.tracks,
    },
    files,
    meta.files,
  )
}
export async function downloadBackup(doc: Project) {
  const name =
    doc.name
      .trim()
      .replace(/[^a-z0-9-]+/gi, '-')
      .slice(0, 64) || 'verso'
  return saveBlob(await makeBackup(doc), name + projectExtension)
}
export async function openBackup(file: Blob, intent: Intent = 'copy', budget?: Budget) {
  const result = await readProject(file, intent, budget).catch(() => {
    throw invalid()
  })
  if (result.kind !== 'visual') throw invalid()
  return prepareRestore(result)
}
export async function prepareRestore(
  result: Extract<Awaited<ReturnType<typeof readProject>>, { kind: 'visual' }>,
) {
  const scope = localNamespace()
  const { files, project, original } = result
  const info: Inventory = result.info
  const fonts = fontList(original)
  if (!fonts.every((f) => info.fonts.includes(f))) throw invalid()
  if (
    info.tracks !== undefined &&
    (!info.tracks ||
      typeof info.tracks !== 'object' ||
      Array.isArray(info.tracks) ||
      Object.keys(info.tracks).some(
        (key) => !slots.includes(key as Slot) || key === 'soundtrack' || key === 'voice',
      ))
  )
    throw invalid()
  if(project.ownerRestricted || project.pages.some(p=>p.edition==='account-brand'))studioOnly(project)
  const images=new Map<string,Blob>()
  const used=await usedImages(project)
  if(used.length!==(project.imageSources?.length??0))throw invalid()
  for(const source of used){
    if(source.clearance!=='confirmed')continue
    const path='media/image-'+source.digest
    const row=info.files.find(r=>r.path===path)
    if(!row||row.sha256!==source.digest||row.type!==source.mime||row.size!==source.size)throw invalid()
    const blob=new Blob([new Uint8Array(files[path])],{type:row.type})
    const bitmap=await createImageBitmap(blob)
    bitmap.close()
    images.set(source.digest,blob)
  }
  const clips = assetIDs(project)
  const audioCount = (info.mix ? 1 : 0) + (info.voice ? 1 : 0) + Object.keys(info.tracks ?? {}).length
  if (
    info.files.length !==
    images.size + clips.length + models(project).size + 1 + audioCount + (project.narrationScript ? 1 : 0)
  )
    throw invalid()
  const media = (path: string, kind: 'video' | 'audio') => {
    const row = info.files.find((r) => r.path === path)
    if (
      !row ||
      !row.type.startsWith(kind + '/') ||
      !row.size ||
      row.size > (kind === 'audio' ? maxAudioBytes : 200e6)
    )
      throw invalid()
    return new File(
      [new Uint8Array(files[path])],
      kind === 'video' ? 'Verso clip' : row.name || 'Verso audio',
      {
        type: row.type,
      },
    )
  }
  const sources = new Map<string, File>()
  for (const id of models(project)) {
    const path = modelPath(id),
      row = info.files.find((r) => r.path === path)
    if (!row || row.sha256 !== id || clips.includes(id)) throw invalid()
    const data = new Uint8Array(files[path])
    const name=await verifyModel(project,id,data.buffer,row.type)
    sources.set(id,new File([data],name,{type:row.type}))
  }
  for (const id of clips) {
    const expected=sourceChecksum(project,id)
    if(expected&&info.files.find(r=>r.path===clipPath(id))?.sha256!==expected)throw invalid()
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
  for (const track of tracks) {const buffer=await decodeTrack(track.audio);track.controls=readMix(track.controls,buffer.duration)}
  const checkScope = () => {
    if (scope !== localNamespace()) throw Error('Workspace changed. Open the backup again.')
  }
  async function restore<T>(persist: () => Promise<T>, guard:()=>void=()=>{}) {
    const undo: Array<() => Promise<unknown>> = []
    const journal=scope+'.restore.'+project.id
    const staging=!!(images.size||sources.size||tracks.length)
    guard();checkScope()
    if(staging){
      if(localStorage.getItem(journal))throw Error('Interrupted import: import a copy. / Import interrompu : importez une copie.')
      localStorage.setItem(journal,'pending')
    }
    try {
      for(const [digest,blob] of images){guard();checkScope();await imageOriginal(scope,digest,blob)}
      for (const [id, clip] of sources) {
        guard(); checkScope()
        const key = clipKey(project.id, id)
        await saveClip(key, clip, true)
        undo.push(() => saveClip(key, null))
      }
      for (const { slot, audio, controls } of tracks) {
        guard(); checkScope()
        const remove = await restoreTrack(project.id, audio, controls, slot)
        undo.push(remove)
      }
      guard(); checkScope()
      const saved=await persist()
      if(staging)try{localStorage.removeItem(journal)}catch{/* Never undo committed dependencies. */}
      return saved
    } catch (e) {
      return undoStaged(undo,e).catch(error=>{
        if(staging&&error===e)localStorage.removeItem(journal)
        throw error
      })
    }
  }
  async function stage(target:PendingTarget){
    const workspace=checkPendingTarget(target)
    if(!/^[a-f0-9]{32}$/.test(project.id))throw invalid()
    for(const [digest,blob] of images)await stageProjectImage(target,digest,blob)
    for(const [asset,file] of sources){
      checkPendingTarget(target)
      const key=workspace+':video:'+project.id+':'+asset
      await saveClip(key,file,true,()=>{checkPendingTarget(target)})
      recordPendingAllocation(target,()=>saveClip(key,null))
      const stored=await saveClip(key)
      if(!stored||stored.size!==file.size||stored.type!==file.type||
        await digest(new Uint8Array(await stored.arrayBuffer()))!==await digest(new Uint8Array(await file.arrayBuffer())))throw invalid()
      checkPendingTarget(target)
    }
    for(const {slot,audio,controls} of tracks)await stageWorkspaceTrack(target,project.id,audio,controls,slot)
    checkPendingTarget(target)
  }
  return { project, restore, stage }
}

// Check referenced clips and models before replacing an existing project.
// A branch can also stage these originals under its new project ID.
export async function checkLocalOriginals(
  p: Project,
  check: () => void,
  stage?: (asset: string, file: File) => Promise<void>,
) {
  for (const asset of [...assetIDs(p), ...models(p)]) {
    check()
    const clip = await saveClip(clipKey(p.id, asset))
    check()
    if (!clip) throw Error(p.locale === 'fr'
      ? 'Restaurez ou reliez le fichier original manquant avant de continuer.'
      : 'Restore or relink the missing original before continuing.')
    await verifyClipIdentity(clip,{sha256:sourceChecksum(p,asset)},p.locale)
    check()
    await stage?.(asset, clip)
  }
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
    await checkLocalOriginals(p, check, async (asset, clip) => {
      const key = clipKey(copyID, asset)
      await saveClip(key, clip, true)
      undo.push(() => saveClip(key, null))
    })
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
    return undoStaged(undo,error)
  }
}

export async function checkPictures(doc: Project) {
  // Decode each distinct embedded image before saving or leaving the current design.
  const sources = new Set(
    doc.pages.flatMap((page) => [
      page.picture,
      page.brand?.logo,
      page.background?.src,
      ...stack(page).map((layer) => layer.photo),
    ]),
  )
  for (const src of sources) {
    if (!src) continue
    if (typeof src !== 'string' || !/^data:image\/(?:png|jpeg|webp);base64,/.test(src))
      throw Error('This project contains unsupported media.')
    const image = new Image()
    image.src = src
    try {
      await image.decode()
    } catch {
      throw Error('The project contains a damaged image.')
    }
  }
}
