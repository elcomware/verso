import type {EqBand} from './parametricEq'
import { builtinId, builtinIDs, fileRef, linkFile, prefix, studioFile, type TrackFile, type PrivateAudio } from './soundLibrary'
import {checkPendingTarget,recordPendingAllocation,type PendingTarget} from '../workspace/pendingRestore'
import { profileKeys } from '../../adapters/profileKeys.ts'
import type { Page } from '../projects/model'
import { desktopVideoAvailable, localNamespace } from '../../adapters/platform'
import { clipKey, saveClip } from './motion'
import type { Muxer, StreamTarget } from 'mp4-muxer'

import {
  audioKind,
  type AudioKind,
  mixBlocks,
  mixRate as rate,
  maxAudioSeconds,
  maxAudioBytes as limit,
  pcmBlocks,
  primarySlots,
  readMix,
  slotLabel,
  slots,
  trackSegment,
  type Mix,
  type StoredMix,
  type Segment,
  type Slot,
} from './audioMix'

export type Soundtrack = Mix & { file: File; buffer: AudioBuffer }
const generated = new WeakSet<File>()

// Leave legacy guest IDs intact. An account may have the same project ID as
// another local profile, but must never inherit that profile's soundtrack.
function trackKey(id: string, slot: Slot, scope = localNamespace()) {
  const key = scope === profileKeys.device ? id : scope + ':' + id
  return slot === 'soundtrack' ? key : slot + ':' + key
}
const pending = new Map<string, Promise<unknown>>()
function ordered<T>(id: string, run: () => Promise<T>): Promise<T> {
  const prior = pending.get(id) ?? Promise.resolve()
  const task = prior.catch(() => {}).then(run)
  pending.set(id, task)
  const done = () => {
    if (pending.get(id) === task) pending.delete(id)
  }
  task.then(done, done)
  return task
}
function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, output: (data: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(profileKeys.soundtracks, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('audio')
    req.onerror = () => reject(Error('Unable to open local audio storage.'))
    req.onblocked = () => reject(Error('Close other Verso windows and retry.'))
    req.onsuccess = () => {
      const db = req.result
      let result: T
      try {
        const tx = db.transaction('audio', mode)
        tx.oncomplete = () => {
          db.close()
          resolve(result)
        }
        tx.onabort = () => {
          db.close()
          reject(Error('Audio storage failed. Check available disk space.'))
        }
        action(tx.objectStore('audio'), (value) => {
          result = value
        })
      } catch (e) {
        db.close()
        reject(e)
      }
    }
  })
}
// Scan keys once. Empty lanes need neither a separate database connection
// nor a decoded buffer. Return partial records too, so loadTrack can flag
// missing media instead of silently exporting a different mix.
export async function storedSlots(project: string) {
  const scope = localNamespace()
  const keys = slots.map(slot => trackKey(project, slot, scope))
  await Promise.allSettled(keys.map(key => pending.get(key)))
  const found = new Set<Slot>()
  await transaction<void>('readonly', store => {
    keys.forEach((key, i) => {
      for (const prefix of ['file:', 'controls:']) {
        const req = store.getKey(prefix + key)
        req.onsuccess = () => { if (req.result !== undefined) found.add(slots[i]) }
      }
    })
  })
  if (scope !== localNamespace()) throw Error('Workspace changed. Reopen your project.')
  return slots.filter(slot => found.has(slot))
}

// Preview, preflight and the final encoder often read the same original.
// Share immutable decoded samples, including split lanes, without retaining
// unreferenced recordings or sharing a device workspace with another one.
const decoded = new Map<string, WeakRef<AudioBuffer>>()
const decoding = new Map<string, Promise<AudioBuffer>>()
const identity = (ref: TrackFile, scope: string) =>
  ref.builtin ? scope + '/' + ref.builtin : ref.asset?.startsWith(prefix(scope)) ? ref.asset : undefined
function rememberBuffer(ref: TrackFile, scope: string, buffer: AudioBuffer) {
  const id = identity(ref, scope)
  if (!id || typeof WeakRef === 'undefined') return
  if (decoded.size >= 64) decoded.delete(decoded.keys().next().value!)
  decoded.set(id, new WeakRef(buffer))
}
async function projectBuffer(ref: TrackFile, scope: string, file: File) {
  const id = identity(ref, scope)
  if (!id) return decodeTrack(file)
  const cached = decoded.get(id)?.deref() ?? decoding.get(id)
  if (cached) return cached
  const work = decodeTrack(file)
  decoding.set(id, work)
  try {
    const buffer = await work
    rememberBuffer(ref, scope, buffer)
    return buffer
  } finally {
    decoding.delete(id)
  }
}

export async function decodeTrack(file: File) {
  if (!file.size || file.size > limit) throw Error('Use a non-empty audio file up to 220 MiB.')
  const context = new OfflineAudioContext(2, 1, rate)
  const buffer = await context.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error('This audio could not be decoded. Try a WAV or MP3 file.')
  })
  if (!buffer.length || buffer.duration > maxAudioSeconds || buffer.numberOfChannels > 2)
    throw Error('Choose a mono or stereo track up to 20 minutes long.')
  return buffer
}
// The original and controls are committed atomically. Capture the workspace
// before any decode or queue wait, including the rollback for portable imports.
function writeTrack(project: string, file: File, slot: Slot, restore?: StoredMix, start = 0) {
  const key = trackKey(project, slot), scope = localNamespace()
  return ordered(key, async () => {
    const buffer = await decodeTrack(file)
    const ref = await fileRef(file,scope)
    const controls = readMix(
      restore ?? { gain: ref.builtin ? 1 : 0.7, muted: false, approved: !!builtinId(file) || generated.has(file), start },
      buffer.duration,
    )
    await transaction<void>('readwrite', (store) => {
      const write = restore ? 'add' : 'put'
      linkFile(store,'file:'+key,scope,ref,file,buffer.duration,!!restore)
      store[write](controls, 'controls:' + key)
      markEdited(store, project, scope)
    })
    rememberBuffer(ref, scope, buffer)
    return { sound: { file, buffer, ...controls }, undo: () => removeTrack(project,slot,scope) }
  })
}
export async function importTrack(project: string, file: File, slot: Slot = 'soundtrack', start = 0) {
  return (await writeTrack(project, file, slot, undefined, start)).sound
}
export async function restoreTrack(
  project: string,
  file: File,
  controls: StoredMix,
  slot: Slot = 'soundtrack',
) {
  return (await writeTrack(project, file, slot, controls)).undo
}
// Only the server-reserved unpublished workspace may receive portable audio
// without selecting it. Original bytes and mix controls share a transaction.
export async function stageWorkspaceTrack(target:PendingTarget,project:string,file:File,stored:StoredMix,slot:Slot){
  const scope=checkPendingTarget(target)
  if(!/^[a-f0-9]{32}$/.test(project)||!slots.includes(slot))throw Error('Invalid restore track.')
  const key=trackKey(project,slot,scope)
  await ordered(key,async()=>{
    const buffer=await decodeTrack(file)
    const ref=await fileRef(file,scope),controls=readMix(stored,buffer.duration)
    checkPendingTarget(target)
    await transaction<void>('readwrite',store=>{
      checkPendingTarget(target)
      linkFile(store,'file:'+key,scope,ref,file,buffer.duration,true)
      store.add(controls,'controls:'+key)
      // A new local workspace has no account revision to dirty.
    })
    recordPendingAllocation(target,()=>ordered(key,()=>transaction<void>('readwrite',store=>{
      linkFile(store,'file:'+key,scope)
      store.delete('controls:'+key)
    })))
    checkPendingTarget(target)
    const saved=await transaction<Entry>('readonly',(store,out)=>out(trackEntry(store,key,scope)))
    const read=await trackFile(saved)
    const actual=await fileRef(read.file,scope)
    if(actual.asset!==ref.asset||actual.builtin!==ref.builtin||JSON.stringify(read.controls)!==JSON.stringify(controls))
      throw Error('Restored audio did not match its original.')
    checkPendingTarget(target)
  })
}
type Entry = { ref?: TrackFile; controls?: StoredMix; duration?: number }
function trackEntry(store:IDBObjectStore, key:string, scope:string) {
  const result: Entry = {}
  const asset = store.get('file:' + key)
  asset.onsuccess = () => {
    const ref = asset.result as TrackFile | undefined
    result.ref = ref
    if (ref?.asset && ref.asset.startsWith(prefix(scope))) {
      const source = store.get(ref.asset)
      source.onsuccess = () => {
        ref.blob = source.result?.blob
        result.duration = source.result?.duration
      }
    }
  }
  const prefs = store.get('controls:' + key)
  prefs.onsuccess = () => { result.controls = prefs.result }
  return result
}
async function trackFile({ref,controls}:Entry) {
  const file = ref?.builtin ? await studioFile(ref.builtin) :
    ref?.blob ? new File([ref.blob],ref.name,{type:ref.blob.type}) : undefined
  if (!file || !controls) throw Error('Soundtrack is incomplete. Re-import or remove it before exporting.')
  return {file, controls}
}
export function loadTrack(project: string, slot: Slot = 'soundtrack'): Promise<Soundtrack | undefined> {
  const key = trackKey(project, slot), scope = localNamespace()
  return ordered(key, async () => {
    const entry = await transaction<Entry>('readonly', (store, out) => out(trackEntry(store,key,scope)))
    if (!entry.ref && !entry.controls) return
    const {file,controls} = await trackFile(entry)
    const buffer = await projectBuffer(entry.ref!, scope, file)
    return { file, buffer, ...readMix(controls, buffer.duration) }
  })
}
export function saveMix(project: string, controls: StoredMix, slot: Slot = 'soundtrack') {
  const scope = localNamespace(), key = trackKey(project, slot, scope)
  return ordered(key, () =>
    transaction<void>('readwrite', (store) => {
      const asset = store.getKey('file:' + key)
      const previous = store.get('controls:' + key)
      previous.onsuccess = () => {
        if (!asset.result || !previous.result) {
          store.transaction.abort()
          return
        }
        // Preserve authorisation and timing on legacy gain-only updates.
        store.put({ ...previous.result, ...controls }, 'controls:' + key)
        markEdited(store, project, scope, false)
      }
    }),
  )
}
export function discardTrack(project: string, slot: Slot = 'soundtrack') {
  return removeTrack(project, slot)
}
function removeTrack(project:string, slot:Slot, scope=localNamespace()) {
  const key = trackKey(project,slot,scope)
  return ordered(key, () =>
    transaction<void>('readwrite', (store) => {
      linkFile(store,'file:'+key,scope)
      store.delete('controls:' + key)
      markEdited(store, project, scope)
    }),
  )
}
export function requireApproval(track: Pick<Mix, 'approved'>, slot: Slot, fr = false) {
  if (track.approved) return
  throw Error(
    fr
      ? 'Confirmez vos droits dans Audio → ' + slotLabel(slot, true) + ' avant l’export.'
      : 'Confirm permission in Audio → ' + slotLabel(slot, false) + ' before exporting.',
  )
}

// The editor and the account can change the audio independently of the
// document revision. Keep the last confirmed version and a local generation
// beside the recordings, including when the user removes the last track.
type MixState = { version:string; generation:number; dirty:boolean; filesChanged:boolean }
export type AccountTrack = { slot:Slot; file:File; mix:Mix }
const mixKey = (project:string,scope:string) => 'account-mix:' + trackKey(project,'soundtrack',scope)
function markEdited(store:IDBObjectStore, project:string, scope:string, filesChanged=true) {
  const key = mixKey(project,scope), current = store.get(key)
  current.onsuccess = () => {
    const state = current.result as MixState | undefined
    store.put({
      version:state?.version ?? '', generation:(state?.generation ?? 0)+1, dirty:true,
      filesChanged:filesChanged || !state || state.filesChanged,
    }, key)
  }
}
function checkWorkspace(scope:string) {
  if (scope !== localNamespace()) throw Error('Workspace changed. Reopen your project.')
}
async function waitForEdits(project:string,scope:string) {
  await Promise.allSettled(slots.map(slot=>pending.get(trackKey(project,slot,scope))))
  checkWorkspace(scope)
}

// Read every lane and the revision in a single transaction. No media blobs
// are read when checking whether an automatic restore is safe on open.
async function accountSnapshot(project:string, scope:string, mode:'state'|'files'|'controls') {
  await waitForEdits(project,scope)
  let state: MixState | undefined
  const entries = new Map<Slot,Entry>()
  let present = false, incomplete = false
  await transaction<void>('readonly',store=>{
    const current = store.get(mixKey(project,scope))
    current.onsuccess = () => {
      state = current.result
      if (mode==='state' && state) return
      for (const slot of slots) {
        const key = trackKey(project,slot,scope)
        if (mode==='files') entries.set(slot,trackEntry(store,key,scope))
        else if (mode==='controls') {
          const file = store.getKey('file:'+key)
          const controls = store.get('controls:'+key)
          controls.onsuccess = () => {
            if ((file.result !== undefined) !== (controls.result !== undefined)) incomplete = true
            if (controls.result) entries.set(slot,{controls:controls.result})
          }
        } else for (const field of ['file:', 'controls:']) {
          const record = store.getKey(field+key)
          record.onsuccess = () => { if (record.result !== undefined) present = true }
        }
      }
    }
  })
  checkWorkspace(scope)
  if (incomplete) throw Error('Audio is incomplete. Re-import or remove the missing recording.')
  for (const [slot,entry] of entries) {
    if (!entry.ref && !entry.controls) entries.delete(slot)
  }
  // A project created before mix sync may already contain private recordings.
  const dirty = present || entries.size>0
  return {entries,state:state ?? {version:'',generation:0,dirty,filesChanged:dirty}}
}
export async function accountMixState(project:string):Promise<MixState> {
  return (await accountSnapshot(project,localNamespace(),'state')).state
}
export async function readAccountControls(project:string) {
  const {entries,state} = await accountSnapshot(project,localNamespace(),'controls')
  const tracks = Array.from(entries,([slot,entry])=>({slot,mix:readMix(entry.controls!,maxAudioSeconds)}))
  return {...state,tracks}
}
export async function readAccountMix(project:string) {
  const scope = localNamespace()
  const {entries,state} = await accountSnapshot(project,scope,'files')
  const tracks: AccountTrack[] = []
  for (const [slot,entry] of entries) {
    const {file,controls} = await trackFile(entry)
    const duration = entry.duration ?? (await decodeTrack(file)).duration
    tracks.push({slot,file,mix:readMix(controls,duration)})
  }
  checkWorkspace(scope)
  return {...state,tracks}
}

// Finish in one compare-and-swap transaction. A concurrent edit, including
// in another window, prevents the downloaded mix from replacing this copy.
async function commitAccountMix(project:string, version:string, expectedGeneration:number, scope:string,
  install?:(store:IDBObjectStore)=>void, expectedVersion?:string) {
  await waitForEdits(project,scope)
  const saved = await transaction<boolean>('readwrite',(store,out)=>{
    const key = mixKey(project,scope), current = store.get(key)
    current.onsuccess = () => {
      const state = current.result as MixState | undefined
      if (scope !== localNamespace() || (expectedVersion !== undefined && (state?.version ?? '') !== expectedVersion)) {
        out(false)
        return
      }
      if ((state?.generation ?? 0) !== expectedGeneration) {
        // A slider may have moved again while its previous value was in
        // flight. Keep the pending edit and advance only its remote baseline.
        if (!install && expectedVersion !== undefined && state?.dirty) {
          store.put({...state,version},key)
          out(true)
        } else out(false)
        return
      }
      install?.(store)
      store.put({version, generation:expectedGeneration+1, dirty:false, filesChanged:false},key)
      out(true)
    }
  })
  checkWorkspace(scope)
  if (!saved) throw Error('Audio changed on this device during transfer. Review your tracks and retry.')
}
export function acknowledgeAccountMix(project:string, version:string, expectedGeneration:number, scope:string,
  expectedVersion?:string) {
  return commitAccountMix(project,version,expectedGeneration,scope,undefined,expectedVersion)
}
type PreparedTrack = { file?: File; ref: TrackFile; duration?: number; mix: StoredMix }

// Decode one original at a time before opening a write transaction. Both
// account and Drive restores replace the complete set of tracks atomically.
async function prepareTracks(tracks: AccountTrack[], scope: string) {
  const prepared = new Map<Slot, PreparedTrack>()
  for (const {slot,file,mix} of tracks) {
    if (!slots.includes(slot) || prepared.has(slot)) throw Error('Invalid audio track list.')
    const duration = (await decodeTrack(file)).duration
    prepared.set(slot,{file,ref:await fileRef(file,scope),duration,mix:readMix(mix,duration)})
    checkWorkspace(scope)
  }
  return prepared
}

function installTracks(store: IDBObjectStore, project: string, scope: string, tracks: Map<Slot, PreparedTrack>, targets: readonly Slot[] = slots) {
  let index = 0
  function next() {
    if (index >= targets.length) return
    const slot = targets[index++], key = trackKey(project,slot,scope), entry = tracks.get(slot)
    if (entry) store.put(entry.mix,'controls:'+key)
    else store.delete('controls:'+key)
    linkFile(store,'file:'+key,scope,entry?.ref,entry?.file,entry?.duration,false,next)
  }
  next()
}

// Audio edits affect at most two lanes. A split must never overwrite a new
// recording in a supposedly empty lane, even if another window imported it.
type EditedLanes = Partial<Record<Slot, Soundtrack | undefined>>
export type AudioEdit = Map<Slot, import('./audioCuts').AudioSource | undefined>

export async function writeAudioEdit(project: string, expected: EditedLanes, changes: AudioEdit,
  retain: { slot: Slot; sound: Soundtrack }[], alive: () => boolean) {
  const scope = localNamespace()
  const stale = () => Error('Audio changed on this device. Reopen your project and try again.')
  const { entries, state } = await accountSnapshot(project, scope, 'files')
  const prepared = new Map<Slot, PreparedTrack>()
  const output: EditedLanes = {}
  const refs = new Map<File, TrackFile>()
  let filesChanged = false
  async function reference(file: File) {
    if (!refs.has(file)) refs.set(file, await fileRef(file, scope))
    return refs.get(file)!
  }
  for (const [slot, source] of changes) {
    if (!slots.includes(slot)) throw stale()
    const current = expected[slot], entry = entries.get(slot)
    if (current?.file !== source?.file) filesChanged = true
    if (!!current !== !!entry) throw stale()
    if (current && entry) {
      const { ref, controls } = entry
      if (!ref || !controls || ref.name !== current.file.name || ref.builtin !== builtinId(current.file) ||
        JSON.stringify(readMix(controls, current.buffer.duration)) !== JSON.stringify(readMix(current, current.buffer.duration))) throw stale()
      if (!ref.builtin) {
        if (!ref.blob || ref.blob.size !== current.file.size) throw stale()
        const local = await reference(current.file)
        if (!ref.asset || ref.asset !== local.asset) {
          // Older workspaces can contain inline blobs or random asset IDs.
          const bytes = new Uint8Array(await ref.blob.arrayBuffer())
          const selected = new Uint8Array(await current.file.arrayBuffer())
          if (!bytes.every((v, i) => v === selected[i])) throw stale()
        }
        if (ref.asset) refs.set(current.file, { asset: ref.asset, name: ref.name })
      }
    }
    if (!source) {
      output[slot] = undefined
      continue
    }
    const { file } = source
    const ref = await reference(file)
    const buffer = source.buffer ?? (current?.file === file ? current.buffer : await projectBuffer(ref, scope, file))
    const mix = readMix(source.mix, buffer.duration)
    prepared.set(slot, { file, duration: buffer.duration, mix, ref })
    output[slot] = { file, buffer, ...mix }
  }
  const originals: [string, PrivateAudio][] = []
  for (const { slot, sound } of retain) {
    const { asset } = await reference(sound.file)
    if (!asset || originals.some(([id]) => id === asset)) continue
    originals.push([asset, {
      blob: sound.file, name: sound.file.name, duration: sound.buffer.duration, refs: 0, saved: audioKind(slot),
    }])
  }
  await waitForEdits(project, scope)
  const committed = await transaction<boolean>('readwrite', (store, result) => {
    const key = mixKey(project, scope)
    const latest = store.get(key)
    latest.onsuccess = () => {
      if (!alive() || scope !== localNamespace() || (latest.result?.generation ?? 0) !== state.generation)
        return result(false)
      // Retain replaced originals in My audio in this same transaction. The
      // old last reference cannot disappear before the saved flag is set.
      let index = 0
      function keep() {
        if (index < originals.length) {
          const [id, original] = originals[index++]
          const request = store.get(id)
          request.onsuccess = () => {
            const prior = request.result as PrivateAudio | undefined
            if (prior?.saved) return keep()
            store.put(prior ? { ...prior, saved: original.saved } : original, id).onsuccess = keep
          }
          return
        }
        // Simple drags are settings-only edits. Keep them eligible for the
        // existing automatic account settings sync, without a new upload.
        if (filesChanged) installTracks(store, project, scope, prepared, [...changes.keys()])
        else for (const [slot, {mix}] of prepared) store.put(mix, 'controls:' + trackKey(project, slot, scope))
        markEdited(store, project, scope, filesChanged)
        result(true)
      }
      keep()
    }
  })
  if (!committed) throw stale()
  for (const [key, track] of prepared) rememberBuffer(track.ref, scope, output[key]!.buffer)
  return output
}

export async function installAccountMix(project:string, tracks:AccountTrack[], version:string,
  expectedGeneration:number, scope:string) {
  checkWorkspace(scope)
  const prepared = await prepareTracks(tracks,scope)
  return commitAccountMix(project,version,expectedGeneration,scope,store=>{
    installTracks(store, project, scope, prepared)
  })
}

// A Drive restore is a local edit, never an acknowledgement of an account
// upload. Pin the workspace and keep the previous references until the
// project itself is saved. A later edit must win over either write.
export async function prepareDriveMix(project: string, tracks: AccountTrack[], scope: string, generation: number) {
  const { entries, state } = await accountSnapshot(project, scope, 'files')
  if (state.generation !== generation) throw Error('Audio changed during transfer. Review your tracks and retry.')
  const previous = new Map<Slot, PreparedTrack>()
  for (const [slot, { ref, controls, duration }] of entries) {
    if (!ref || !controls || (ref.asset && !ref.blob))
      throw Error('Local audio is incomplete. Restore as a new project instead.')
    const { blob, ...pointer } = ref
    previous.set(slot, {
      ref: ref.asset ? pointer : ref,
      file: ref.asset && blob ? new File([blob], ref.name, { type: blob.type }) : undefined,
      duration,
      mix: controls,
    })
  }
  const incoming = await prepareTracks(tracks, scope)
  async function replace(undo: boolean) {
    if (!undo) await waitForEdits(project, scope)
    const generation = state.generation + (undo ? 1 : 0)
    const saved = await transaction<boolean>('readwrite', (store, out) => {
      const key = mixKey(project, scope), current = store.get(key)
      current.onsuccess = () => {
        if ((!undo && scope !== localNamespace()) || (current.result?.generation ?? 0) !== generation)
          return out(false)
        installTracks(store, project, scope, undo ? previous : incoming)
        store.put({
          ...state,
          generation: generation + 1,
          dirty: undo ? state.dirty : true,
          filesChanged: undo ? state.filesChanged : true,
        }, key)
        out(true)
      }
    })
    if (!saved) throw Error('Audio changed during transfer. Review your tracks and retry.')
  }
  return async () => {
    await replace(false)
    return () => replace(true)
  }
}

// Fixed seeded, non-musical sea noise. Both preview and output decode the
// same WAV, so adding this offline sample requires no external audio service.
export function shoreline() {
  const length = rate * 32,
    bytes = new ArrayBuffer(44 + length * 2),
    v = new DataView(bytes)
  const tag = (offset: number, name: string) => {
    for (let n = 0; n < name.length; n++) v.setUint8(offset + n, name.charCodeAt(n))
  }
  tag(0, 'RIFF')
  v.setUint32(4, bytes.byteLength - 8, true)
  tag(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  tag(36, 'data')
  v.setUint32(40, 2 * length, true)
  let seed = 3611,
    bass = 0,
    spray = 0,
    drift = 0
  for (let n = 0; n < length; n++) {
    seed = (1664525 * seed + 1013904223) >>> 0
    const t = n / rate,
      r = seed / 2147483648 - 1
    const tide = 0.5 + 0.5 * Math.sin(t * 1.12 + 0.75 * Math.sin(0.42 * t))
    bass += 0.016 * (r - bass)
    drift += 0.002 * (bass - drift)
    spray += 0.26 * (r - spray)
    const gain = Math.min(1, t * 3, (32 - t) * 2) * (0.48 + 0.32 * tide + 0.13 * Math.sin(0.8 * t))
    const sample = (bass - drift + 0.24 * tide * tide * (spray - bass)) * gain
    v.setInt16(44 + n * 2, Math.max(-32767, Math.min(32767, sample * 32767)), true)
  }
  const file = new File([bytes], 'Shoreline.wav', { type: 'audio/wav' })
  generated.add(file)
  return file
}
// A cut opts into the original recording independently of the project-wide
// soundtrack. Split scenes reference one decoded source. Bound memory before
// loading a video file into Web Audio, especially on mobile devices.
export function clipSources(pages: Page[]) {
  const assets = new Map<string, number>()
  for (const { timing } of pages) {
    if (timing?.source && timing.clipGain) assets.set(timing.source.asset, timing.source.seconds)
  }
  return assets
}

export async function decodeClips(project: string, assets: Map<string, number>) {
  const buffers = new Map<string, AudioBuffer>()
  if ([...assets.values()].reduce((a, b) => a + b, 0) > maxAudioSeconds)
    throw Error(
      'Clip audio supports up to 20 minutes of original files. Mute a clip or import a soundtrack.',
    )
  for (const [asset, seconds] of assets) {
    const file = await saveClip(clipKey(project, asset))
    if (!file) throw Error('Relink the original video or mute its clip sound.')
    if (file.size > limit) throw Error('Clip sound needs a source under 220 MiB. Mute it or add a soundtrack.')
    const buffer = await decodeTrack(file).catch(() => {
      throw Error('No readable sound in this video. Mute its clip sound or add a separate track.')
    })
    if (buffer.duration > seconds + 0.5)
      throw Error('The recording is longer than its video. Mute it or add a separate track.')
    buffers.set(asset, buffer)
  }
  return buffers
}

export function clipSegments(pages: Page[], buffers: Map<string, AudioBuffer>) {
  let at = 0
  const segments: Segment[] = []
  for (const { timing, duration } of pages) {
    if (timing?.source && timing.clipGain) {
      const buffer = buffers.get(timing.source.asset)
      if (!buffer) throw Error('Please wait for the original recording to load.')
      segments.push({
        at,
        end: at + duration,
        source: timing.start,
        speed: timing.speed,
        gain: timing.clipGain,
        fadeIn: 0,
        fadeOut: 0,
        buffer,
      })
    }
    at += duration
  }
  return segments
}

export async function prepareTrack(
  project: string, pages: Page[] = [], fr = false,
  output = { web: true, desktop: false },
  inspect?: (slot: Slot, track: Soundtrack) => void,
  masterGain = 1,
  musicDuckDb=0,
  masterLimiter=false,
  masterEq?:readonly EqBand[],
  masterLimiterMode?:'true-peak',
) {
  const duration = pages.length ? pages.reduce((sum, p) => sum + p.duration, 0) : maxAudioSeconds
  const scope = localNamespace()
  const verifyScope = () => {
    if (scope !== localNamespace())
      throw Error(fr ? 'L’espace a changé. Rouvrez le projet.' : 'Workspace changed. Reopen your project.')
  }
  const segments = clipSegments(pages, await decodeClips(project, clipSources(pages)))
  verifyScope()
  for (const slot of await storedSlots(project)) {
    verifyScope()
    const sound = await loadTrack(project, slot)
    verifyScope()
    if (sound) inspect?.(slot, sound)
    if (!sound || sound.muted || !sound.gain) continue
    const segment = trackSegment(sound, duration)
    if (!segment) continue
    requireApproval(sound, slot, fr)
    segments.push({...segment,role:audioKind(slot)})
  }
  if (!segments.length) return
  const channels = Math.max(...segments.map((s) => (s.pan||s.panCurve) ? 2 : s.buffer.numberOfChannels))
  const nativeMix = () => ({ kind: 'desktop' as const, channels, blocks: pcmBlocks(segments, channels, duration, masterGain,musicDuckDb,masterLimiter,masterEq,masterLimiterMode) })
  if (output.web && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    for (const codec of ['mp4a.40.2', 'opus'] as const) {
      const config = { codec, sampleRate: rate, numberOfChannels: channels, bitrate: 128000 }
      if (
        await AudioEncoder.isConfigSupported(config)
          .then((v) => v.supported)
          .catch(() => false)
      ) {
        // Prefer WebCodecs AAC, then installed desktop AAC. Web-only
        // devices without AAC retain the existing explicit Opus fallback.
        if (codec === 'opus' && output.desktop && await desktopVideoAvailable()) return nativeMix()
        const audio = {
          codec: codec === 'opus' ? ('opus' as const) : ('aac' as const),
          numberOfChannels: channels,
          sampleRate: rate,
        }
        return { kind: 'web' as const, audio, config, segments, fr, masterGain,musicDuckDb,masterLimiter,masterEq,masterLimiterMode }
      }
    }
  }
  if (output.desktop) return nativeMix()
  throw Error(
    fr ? 'Cet appareil ne peut pas encoder le son en MP4. Utilisez un navigateur compatible AAC ou Opus, ou coupez le son de la piste pour exporter sans audio.'
       : 'This device cannot encode audio in MP4. Open the project on a browser with AAC or Opus encoding, or explicitly mute the track to export without audio.',
  )
}

export async function encodeTrack(
  plan: Extract<Awaited<ReturnType<typeof prepareTrack>>, { kind: 'web' }>,
  seconds: number,
  mux: Muxer<StreamTarget>,
  signal?: AbortSignal,
) {
  const { config, segments } = plan,
    total = Math.round(seconds * rate),
    channels = config.numberOfChannels
  let lastError: Error | undefined,
    first: number | undefined,
    end = 0
  const encoder = new AudioEncoder({
    output(chunk, meta) {
      try {
        // AAC and Opus encoders may report negative priming timestamps.
        first ??= chunk.timestamp
        const ts = chunk.timestamp - first
        if (ts >= seconds * 1e6) return
        mux.addAudioChunk(chunk, meta, ts)
        end = Math.max(end, ts + (chunk.duration || 0))
      } catch (e) {
        lastError = e as Error
      }
    },
    error(e) {
      lastError = e
    },
  })
  try {
    encoder.configure(config)
    const block = config.codec === 'opus' ? 960 : 1024
    for (const { frame, n, plane } of mixBlocks(segments, channels, total, block, plan.masterGain,true,plan.musicDuckDb,plan.masterLimiter,plan.masterEq,plan.masterLimiterMode)) {
      signal?.throwIfAborted()
      if (lastError) throw lastError
      const chunk = new AudioData({
        format: 'f32-planar',
        sampleRate: rate,
        numberOfChannels: channels,
        numberOfFrames: n,
        timestamp: Math.round((frame * 1e6) / rate),
        data: plane,
      })
      try {
        encoder.encode(chunk)
      } finally {
        chunk.close()
      }
      while (encoder.encodeQueueSize > 48 && !lastError && !signal?.aborted)
        await new Promise<void>((resolve) => {
          const resume = () => {
            clearTimeout(timer)
            encoder.removeEventListener('dequeue', resume)
            resolve()
          }
          const timer = setTimeout(resume, 80)
          encoder.addEventListener('dequeue', resume, { once: true })
        })
    }
    await encoder.flush()
    if (lastError) throw lastError
    if (first === undefined || end < seconds * 1e6 - 50000)
      throw Error(plan.fr ? 'Encodage audio incomplet. Le fichier n’a pas été enregistré.' : 'Audio encoding was incomplete. The file was not saved.')
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

export type SavedAudio=PrivateAudio & {id:string}
function audioLibraryGuard(scope:string,guard:()=>void) {
  guard()
  if(!scope||scope.includes('.pending.')||scope!==localNamespace())
    throw Error('Workspace changed. Reopen your media library.')
}
export async function savedAudio(guard:()=>void=()=>{}){
  const scope=localNamespace(), key=prefix(scope)
  audioLibraryGuard(scope,guard)
  const rows=await transaction<SavedAudio[]>('readonly',(store,out)=>{
    const result:SavedAudio[]=[]
    const req=store.openCursor(IDBKeyRange.bound(key,key+'\uffff'))
    req.onsuccess=()=>{
      try{audioLibraryGuard(scope,guard)}catch{store.transaction.abort();return}
      const cursor=req.result
      if(!cursor)return
      if(cursor.value.saved)result.push({...cursor.value,id:String(cursor.key)})
      cursor.continue()
    }
    out(result)
  })
  audioLibraryGuard(scope,guard)
  return rows
}
export async function rememberAudio(sound:Soundtrack,slot:Slot,guard:()=>void=()=>{}) {
  const scope=localNamespace(), {file,buffer}=sound
  audioLibraryGuard(scope,guard)
  const id=(await fileRef(file,scope)).asset
  audioLibraryGuard(scope,guard)
  if(!id)throw Error('Select a local recording.')
  return transaction<void>('readwrite',store=>{
    const get=store.get(id)
    get.onsuccess=()=>{
      try{audioLibraryGuard(scope,guard)}catch{store.transaction.abort();return}
      store.put({...get.result??{blob:file,duration:buffer.duration,refs:0},name:file.name,saved:audioKind(slot)},id)
    }
  })
}

// Explicit import to the existing project audio vault, not generation history.
// Identical bytes use the same digest and existing project reference count.
const localAudioTypes=new Set(['audio/wav','audio/x-wav','audio/mpeg','audio/mp4','audio/aac','audio/webm','audio/ogg','audio/flac'])
export async function importSavedAudio(file:File,kind:AudioKind,guard:()=>void) {
  const scope=localNamespace()
  audioLibraryGuard(scope,guard)
  if(!crypto.subtle||!localAudioTypes.has(file.type)||!file.size||file.size>64*1024*1024||
    !['voice','soundtrack','effects'].includes(kind)||!file.name.trim()||file.name.length>200||
    /[\x00-\x1f\x7f]/.test(file.name))
    throw Error('Choose a supported audio file up to 64 MiB.')
  const buffer=await decodeTrack(file)
  audioLibraryGuard(scope,guard)
  const id=(await fileRef(file,scope)).asset
  audioLibraryGuard(scope,guard)
  if(!id)throw Error('Select a local recording.')
  const result=await transaction<{id:string;duplicate:boolean}>('readwrite',(store,out)=>{
    const key=prefix(scope)
    const req=store.openCursor(IDBKeyRange.bound(key,key+'\uffff'))
    let size=0,count=0,existing:PrivateAudio|undefined
    req.onsuccess=()=>{
      try{audioLibraryGuard(scope,guard)}catch{store.transaction.abort();return}
      const cursor=req.result
      if(cursor){
        const value=cursor.value as PrivateAudio
        if(cursor.key===id)existing=value
        if(value.saved){count++;size+=value.blob.size}
        cursor.continue()
        return
      }
      if(existing?.saved){out({id,duplicate:true});return}
      // Do not discard old records to make room. Existing project audio
      // may exceed the new direct-import budget; preserve it unchanged.
      if(count>=64||size+file.size>256*1024*1024){store.transaction.abort();return}
      const record:PrivateAudio=existing?{...existing,saved:kind}:
        {blob:file,name:file.name,duration:buffer.duration,refs:0,saved:kind}
      const put=store.put(record,id)
      put.onsuccess=()=>{try{audioLibraryGuard(scope,guard)}catch{store.transaction.abort()}}
      out({id,duplicate:false})
    }
  })
  audioLibraryGuard(scope,guard)
  return result
}
export async function openSavedAudio(id:string,guard:()=>void) {
  const scope=localNamespace()
  audioLibraryGuard(scope,guard)
  if(!id.startsWith(prefix(scope)))throw Error('Select a local recording.')
  const item=(await savedAudio(guard)).find(a=>a.id===id)
  if(!item||!item.saved||!['voice','soundtrack','effects'].includes(item.saved)||
    !(item.blob instanceof Blob)||!item.blob.size||!Number.isFinite(item.duration)||item.duration<=0)
    throw Error('The original recording is unavailable.')
  const file=new File([item.blob],item.name,{type:item.blob.type})
  if(!crypto.subtle||(await fileRef(file,scope)).asset!==id)throw Error('The recording could not be verified.')
  audioLibraryGuard(scope,guard)
  return {file,kind:item.saved,duration:item.duration}
}
export function forgetAudio(id:string,guard:()=>void=()=>{}){
  const scope=localNamespace()
  audioLibraryGuard(scope,guard)
  if(!id.startsWith(prefix(scope)))throw Error('Select a local recording.')
  return transaction<void>('readwrite',store=>{
    const get=store.get(id)
    get.onsuccess=()=>{
      try{audioLibraryGuard(scope,guard)}catch{store.transaction.abort();return}
      if(!get.result?.refs)store.delete(id)
      else store.put({...get.result,saved:undefined},id)
    }
  })
}

// Only called for a fresh project. No gallery preview writes to the audio store.
export async function attachMoonAudio(project:string) {
  const scope=localNamespace()
  const tracks=await Promise.all(primarySlots.map(async slot=>{
    const file=await studioFile(builtinIDs[slot])
    const buffer=await decodeTrack(file)
    const mix=readMix({gain:1,muted:false,approved:true},buffer.duration)
    return {slot,ref:await fileRef(file,scope),mix}
  }))
  if(scope!==localNamespace())throw Error('Workspace changed.')
  await transaction<void>('readwrite',store=>{
    markEdited(store, project, scope)
    for (const {slot,ref,mix} of tracks) {
      const key=trackKey(project,slot,scope)
      store.add(ref,'file:'+key)
      store.add(mix,'controls:'+key)
    }
  })
  return ()=>Promise.all(primarySlots.map(slot=>removeTrack(project,slot,scope)))
}
