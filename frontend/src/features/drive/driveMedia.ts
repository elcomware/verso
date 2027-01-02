import {sourceChecksum} from '../animation/videoSource'
import {modelIDs,verifyModel} from '../projects/dependencies'
import { maxVideoScenes } from '../plans/plans.ts'
import { localNamespace } from '../../adapters/platform'
import { privateDesign, type Project } from '../projects/model'
import { maxAudioBytes, maxAudioSeconds, readMix, slots, type Mix, type Slot } from '../video/audioMix'
import { localVideo, releaseVideo } from '../video/clipPreview'
import { clipKey, retrieve, saveClip } from '../video/motion'
import {
  accountMixState, prepareDriveMix, readAccountMix, requireApproval,
} from '../video/motionAudio'
import { driveDigest, originalTypes } from './driveDraft'

type Original = { digest: string; type: string; size: number; name: string }
export type DriveMedia = {
  version: 1|2
  models?: (Original & {asset:string})[]
  clips: (Original & { asset: string })[]
  tracks: (Original & { slot: Slot; mix: Mix })[]
}
export function hasMedia(manifest: DriveMedia) {
  return !!(manifest.models?.length || manifest.clips.length || manifest.tracks.length)
}

const assets = (p: Project) => new Set(p.pages.flatMap(page =>
  page.timing?.source ? [page.timing.source.asset] : []))
const damaged = () => Error('This Drive copy has missing or damaged media. Choose another version.')
const exact = (value: unknown, keys: string[]) =>
  !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
const originalKeys = ['digest', 'type', 'size', 'name']
const mixKeys = ['gain', 'muted', 'approved', 'start', 'trimStart', 'trimEnd', 'fadeIn', 'fadeOut']
const validMixKeys=(value:unknown)=>!!value&&typeof value==='object'&&
  exact(value,[...mixKeys,...['pan','polarityInverted','eq','gainCurve','panCurve'].filter(key=>Object.hasOwn(value,key))])
function checkWorkspace(scope: string) {
  if (localNamespace() !== scope) throw Error('Workspace changed. Reopen this project.')
}

// Validate the complete list before requesting any bytes. A clip cut into
// several scenes or an original in multiple lanes needs just one download.
export function mediaInventory(project: Project, manifest: unknown) {
  const media = manifest as DriveMedia
  if (privateDesign(project) || project.imageSources?.some(r=>r.clearance==='confirmed') ||
    !(media?.version===2?exact(media,['version','clips','tracks','models'])&&Array.isArray(media.models)&&media.models.length<=maxVideoScenes:
      media?.version===1&&exact(media,['version','clips','tracks'])) ||
    !Array.isArray(media.clips) || media.clips.length > maxVideoScenes ||
    !Array.isArray(media.tracks) || media.tracks.length > slots.length) throw damaged()
  const inventory = new Map<string, { size: number; type: string }>()
  function register({ digest, type, size, name }: Original, kind: 'audio' | 'video' | 'model') {
    const previous = inventory.get(digest)
    if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest) ||
      typeof type !== 'string' || !type.startsWith(kind + '/') || (kind==='model' ? !['model/gltf-binary','model/gltf+json'].includes(type) || size>32<<20 : !Object.hasOwn(originalTypes, type)) ||
      !Number.isSafeInteger(size) || size <= 0 || size > (kind === 'audio' ? maxAudioBytes : 200e6) ||
      typeof name !== 'string' || !name || name.trim() !== name || name === '.' || name === '..' ||
      /[\/\\\p{Cc}]/u.test(name) || Array.from(name).length > 255 ||
      (previous && (previous.type !== type || previous.size !== size))) throw damaged()
    inventory.set(digest, { size, type })
  }
  const needed = assets(project)
  for (const clip of media.clips) {
    if (!exact(clip, [...originalKeys, 'asset']) || !needed.delete(clip.asset)) throw damaged()
    const expected=sourceChecksum(project,clip.asset)
    if(expected&&clip.digest!==expected)throw damaged()
    register(clip, 'video')
  }
  if (needed.size) throw damaged()
  const models=modelIDs(project)
  for(const row of media.models??[]){
    if(!exact(row,[...originalKeys,'asset'])||!models.delete(row.asset)||row.digest!==row.asset||assets(project).has(row.asset))throw damaged()
    register(row,'model')
  }
  if(models.size)throw damaged()
  const free = new Set(slots)
  for (const track of media.tracks) {
    if (!exact(track, [...originalKeys, 'slot', 'mix']) || !free.delete(track.slot) ||
      !validMixKeys(track.mix) || !readMix(track.mix, maxAudioSeconds).approved) throw damaged()
    register(track, 'audio')
  }
  return inventory
}

// The same container is reported under different browser MIME names.
const aliases = new Map([
  ['audio/x-m4a', 'audio/mp4'], ['audio/m4a', 'audio/mp4'], ['audio/wave', 'audio/wav'],
  ['audio/x-flac', 'audio/flac'], ['audio/x-mp3', 'audio/mpeg'], ['video/x-m4v', 'video/mp4'],
])

function mediaName(name: string) {
  const base = name?.split(/[\\/]/).pop()?.replace(/\p{Cc}/gu, '').trim() || ''
  const clean = Array.from(base).slice(0, 255).join('').trim()
  return clean && clean !== '.' && clean !== '..' ? clean : 'Verso'
}

export async function captureMedia(saved: Project) {
  if(privateDesign(saved)) throw Error('Private project / Projet privé')

  if(saved.imageSources?.some(r=>r.clearance==='confirmed'))throw Error('Use .verso to carry original photos / Utilisez .verso pour conserver les photos originales')
  const scope = localNamespace()
  // Older device drafts kept scene settings separately. Freeze those settings
  // into the outgoing document too, without changing the local saved project.
  const project = { ...saved, pages: saved.pages.map(page => {
    const timing = retrieve(saved.id, page)
    return timing && !page.timing ? { ...page, timing } : page
  }) }
  const manifest: DriveMedia = { version: 1, clips: [], tracks: [] }
  const files = new Map<string, Blob>()
  const audio = await readAccountMix(saved.id)
  for (const { mix, slot } of audio.tracks) requireApproval(mix, slot, saved.locale === 'fr')
  async function original(file: File) {
    const mime = file.type.split(';')[0].trim()
    const type = aliases.get(mime) ?? mime
    if (!Object.hasOwn(originalTypes,type)) throw Error('Unsupported Drive original. Check ' + mediaName(file.name))
    const digest = await driveDigest(file)
    checkWorkspace(scope)
    files.set(digest, type === file.type ? file : file.slice(0, file.size, type))
    return { digest, type, size: file.size, name: mediaName(file.name) }
  }
  for (const asset of assets(project)) {
    checkWorkspace(scope)
    const file = await saveClip(clipKey(project.id, asset))
    if (!file) throw Error(saved.locale === 'fr'
      ? 'Une vidéo manque sur cet appareil. Restaurez-la avant l’envoi.'
      : 'A video is missing on this device. Restore the original before sending.')
    manifest.clips.push({ asset, ...await original(file) })
  }
  const models=modelIDs(project)
  if(models.size){
    manifest.version=2
    manifest.models=[]
    for(const asset of models){
      checkWorkspace(scope)
      const file=await saveClip(clipKey(project.id,asset))
      if(!file || file.size>32<<20 || await driveDigest(file)!==asset)throw damaged()
      const name=await verifyModel(project,asset,await file.arrayBuffer(),file.type)
      manifest.models.push({asset,digest:asset,type:file.type,size:file.size,name})
      files.set(asset,file)
    }
  }
  for (const { slot, file, mix } of audio.tracks) {
    manifest.tracks.push({ slot, ...await original(file), mix })
  }
  checkWorkspace(scope)
  if ((await accountMixState(saved.id)).generation !== audio.generation)
    throw Error('Audio changed during transfer. Review your tracks and retry.')
  mediaInventory(project, manifest)
  return { project, manifest, files }
}

export async function restoreMedia<T>(project: Project, manifest: unknown, files: Map<string, Blob>,
  persist: () => Promise<T>): Promise<T> {
  const scope = localNamespace()
  const inventory = mediaInventory(project, manifest)
  const media = manifest as DriveMedia
  if (files.size !== inventory.size) throw damaged()
  const { generation } = await accountMixState(project.id)
  for (const [digest, { size, type }] of inventory) {
    const file = files.get(digest)
    if (!file || file.size !== size || file.type !== type || await driveDigest(file) !== digest)
      throw damaged()
    checkWorkspace(scope)
  }
  const original = ({ digest, name, type }: Original) => new File([files.get(digest)!], name, { type })
  const clips = new Map<string, File>()
  for (const clip of media.clips) {
    const file = original(clip)
    const video = await localVideo(file, project.locale)
    try {
      for (const page of project.pages) {
        const source = page.timing?.source
        if (source?.asset === clip.asset && Math.abs(source.seconds - video.duration) > 0.1)
          throw damaged()
      }
    } finally {
      releaseVideo(video)
    }
    checkWorkspace(scope)
    clips.set(clipKey(project.id, clip.asset), file)
  }
  for(const row of media.models??[]){
    const file=original(row)
    await verifyModel(project,row.asset,await file.arrayBuffer(),row.type)
    checkWorkspace(scope)
    clips.set(clipKey(project.id,row.asset),file)
  }
  const tracks = media.tracks.map(track => ({ slot: track.slot, file: original(track), mix: track.mix }))
  const installMix = await prepareDriveMix(project.id, tracks, scope, generation)
  // Nothing is written until every original has decoded. Keep inverse writes
  // scoped to the recipient, including when the user changes workspace.
  const undo: Array<() => Promise<unknown>> = []
  try {
    for (const [key, file] of clips) {
      const previous = await saveClip(key)
      checkWorkspace(scope)
      await saveClip(key, file, !previous)
      undo.push(() => saveClip(key, previous ?? null))
    }
    checkWorkspace(scope)
    undo.push(await installMix())
    checkWorkspace(scope)
    return await persist()
  } catch (error) {
    const results = await Promise.allSettled(undo.map(revert => revert()))
    if (results.some(row => row.status === 'rejected'))
      throw Error('Restoration was interrupted. Check local storage and reopen the project.')
    throw error
  }
}
