import type { Page } from '../../model'
import { localNamespace } from '../../platform'
import { clipKey, saveClip } from './motion'
import type { Muxer, ArrayBufferTarget } from 'mp4-muxer'

import {
  level,
  readMix,
  slots,
  trackSegment,
  type Mix,
  type StoredMix,
  type Segment,
  type Slot,
} from './audioMix'

export type Soundtrack = Mix & { file: File; buffer: AudioBuffer }
const generated = new WeakSet<File>()
const rate = 48000

// Leave legacy guest IDs intact. An account may have the same project ID as
// another local profile, but must never inherit that profile's soundtrack.
function trackKey(id: string, slot: Slot) {
  const scope = localNamespace()
  const key = scope.startsWith('social-studio.account.') ? scope + ':' + id : id
  return slot === 'voice' ? 'voice:' + key : key
}
const limit = 50 * 1024 * 1024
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
    const req = indexedDB.open('social-studio-soundtracks', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('audio')
    req.onerror = () => reject(Error('Unable to open local audio storage.'))
    req.onblocked = () => reject(Error('Close other Studio windows and retry.'))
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
export async function decodeTrack(file: File) {
  if (!file.size || file.size > limit) throw Error('Use a non-empty audio file up to 50 MB.')
  const context = new OfflineAudioContext(2, 1, rate)
  const buffer = await context.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error('This audio could not be decoded. Try a WAV or MP3 file.')
  })
  if (!buffer.length || buffer.duration > 600 || buffer.numberOfChannels > 2)
    throw Error('Choose a mono or stereo track up to ten minutes long.')
  return buffer
}
// The original and controls are committed atomically. Capture the workspace
// before any decode or queue wait, including the rollback for portable imports.
function writeTrack(project: string, file: File, slot: Slot, restore?: StoredMix) {
  const key = trackKey(project, slot)
  return ordered(key, async () => {
    const buffer = await decodeTrack(file)
    const controls = readMix(
      restore ?? { gain: 0.7, muted: false, approved: generated.has(file) },
      buffer.duration,
    )
    await transaction<void>('readwrite', (store) => {
      const write = restore ? 'add' : 'put'
      store[write]({ blob: new Blob([file], { type: file.type }), name: file.name }, 'file:' + key)
      store[write](controls, 'controls:' + key)
    })
    return { sound: { file, buffer, ...controls }, undo: () => removeTrack(key) }
  })
}
export async function importTrack(project: string, file: File, slot: Slot = 'soundtrack') {
  return (await writeTrack(project, file, slot)).sound
}
export async function restoreTrack(
  project: string,
  file: File,
  controls: StoredMix,
  slot: Slot = 'soundtrack',
) {
  return (await writeTrack(project, file, slot, controls)).undo
}
export function loadTrack(project: string, slot: Slot = 'soundtrack'): Promise<Soundtrack | undefined> {
  const key = trackKey(project, slot)
  return ordered(key, async () => {
    type Entry = { file?: File; controls?: StoredMix }
    const entry = await transaction<Entry>('readonly', (store, out) => {
      const result: Entry = {}
      const asset = store.get('file:' + key)
      asset.onsuccess = () => {
        if (asset.result)
          result.file = new File([asset.result.blob], asset.result.name, {
            type: asset.result.blob.type,
          })
      }
      const prefs = store.get('controls:' + key)
      prefs.onsuccess = () => {
        result.controls = prefs.result
      }
      out(result)
    })
    if (!entry.file && !entry.controls) return
    const { file, controls } = entry
    if (!file || !controls) throw Error('Soundtrack is incomplete. Re-import or remove it before exporting.')
    const buffer = await decodeTrack(file)
    return { file, buffer, ...readMix(controls, buffer.duration) }
  })
}
export function saveMix(project: string, controls: StoredMix, slot: Slot = 'soundtrack') {
  const key = trackKey(project, slot)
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
      }
    }),
  )
}
export function discardTrack(project: string, slot: Slot = 'soundtrack') {
  return removeTrack(trackKey(project, slot))
}
function removeTrack(key: string) {
  return ordered(key, () =>
    transaction<void>('readwrite', (store) => {
      store.delete('file:' + key)
      store.delete('controls:' + key)
    }),
  )
}
export function requireApproval(track: Soundtrack, slot: Slot, fr = false) {
  if (track.approved) return
  throw Error(
    fr
      ? 'Confirmez vos droits dans Audio → ' + (slot === 'voice' ? 'Voix' : 'Bande-son') + ' avant l’export.'
      : 'Confirm permission in Audio → ' + (slot === 'voice' ? 'Voice' : 'Soundtrack') + ' before exporting.',
  )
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
  if ([...assets.values()].reduce((a, b) => a + b, 0) > 120)
    throw Error(
      'Clip audio supports up to two minutes of original files. Mute a clip or import a soundtrack.',
    )
  for (const [asset, seconds] of assets) {
    const file = await saveClip(clipKey(project, asset))
    if (!file) throw Error('Relink the original video or mute its clip sound.')
    if (file.size > limit) throw Error('Clip sound needs a source under 50 MB. Mute it or add a soundtrack.')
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

export async function prepareTrack(project: string, pages: Page[] = [], fr = false) {
  const duration = pages.length ? pages.reduce((sum, p) => sum + p.duration, 0) : 600
  const scope = localNamespace()
  const segments = clipSegments(pages, await decodeClips(project, clipSources(pages)))
  for (const slot of slots) {
    if (scope !== localNamespace()) throw Error('Workspace changed. Reopen your project.')
    const sound = await loadTrack(project, slot)
    if (!sound || sound.muted || !sound.gain) continue
    const segment = trackSegment(sound, duration)
    if (!segment) continue
    requireApproval(sound, slot, fr)
    segments.push(segment)
  }
  if (!segments.length) return
  const channels = Math.max(...segments.map((s) => s.buffer.numberOfChannels))
  if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    for (const codec of ['mp4a.40.2', 'opus'] as const) {
      const config = { codec, sampleRate: rate, numberOfChannels: channels, bitrate: 128000 }
      if (
        await AudioEncoder.isConfigSupported(config)
          .then((v) => v.supported)
          .catch(() => false)
      ) {
        const audio = {
          codec: codec === 'opus' ? ('opus' as const) : ('aac' as const),
          numberOfChannels: channels,
          sampleRate: rate,
        }
        return { audio, config, segments }
      }
    }
  }
  throw Error(
    'This device cannot encode audio in MP4. Open the project on a browser with AAC or Opus encoding, or explicitly mute the track to export without audio.',
  )
}

export async function encodeTrack(
  plan: NonNullable<Awaited<ReturnType<typeof prepareTrack>>>,
  seconds: number,
  mux: Muxer<ArrayBufferTarget>,
) {
  const { config, segments } = plan,
    total = Math.round(seconds * rate),
    channels = config.numberOfChannels
  const planes = (buffer: AudioBuffer) =>
    Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch % buffer.numberOfChannels))
  const audios = segments.map((s) => ({
    ...s,
    samples: planes(s.buffer),
    from: Math.round(s.at * rate),
    until: Math.round(s.end * rate),
  }))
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
    for (let frame = 0; frame < total; frame += block) {
      if (lastError) throw lastError
      const n = Math.min(block, total - frame)
      // Truncate at the end of the timeline and pad shorter tracks with silence.
      const plane = new Float32Array(channels * n)
      // Mix only the source samples inside this encoder block. The preview
      // uses the same cut boundaries, source offset and playback speed.
      for (const segment of audios) {
        const begin = Math.max(0, segment.from - frame)
        const stop = Math.min(n, segment.until - frame)
        for (let j = begin; j < stop; j++) {
          const gain = segment.gain * level(segment, (frame + j) / rate)
          const position = segment.source * rate + (frame + j - segment.from) * segment.speed
          const left = Math.floor(position)
          const fraction = position - left
          for (let c = 0; c < channels; c++) {
            const source = segment.samples[c]
            const sample = (source[left] ?? 0) * (1 - fraction) + (source[left + 1] ?? 0) * fraction
            const index = c * n + j
            plane[index] += gain * sample
          }
        }
      }
      // Clamp once after summation, matching the preview destination.
      for (let k = 0; k < plane.length; k++) plane[k] = Math.min(1, Math.max(-1, plane[k]))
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
      if (encoder.encodeQueueSize > 48)
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 80)
          encoder.addEventListener(
            'dequeue',
            () => {
              clearTimeout(timer)
              resolve()
            },
            { once: true },
          )
        })
    }
    await encoder.flush()
    if (lastError) throw lastError
    if (first === undefined || end < seconds * 1e6 - 50000)
      throw Error('Audio encoding was incomplete. The file was not saved.')
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}
