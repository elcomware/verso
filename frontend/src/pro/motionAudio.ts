import type { Muxer, ArrayBufferTarget } from 'mp4-muxer'

// One soundtrack per local document. The original file and playback controls
// are committed together. A failed import leaves the previous track intact.
type Controls = { gain: number; muted: boolean }
export type Soundtrack = Controls & { file: File; buffer: AudioBuffer }
const rate = 48000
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
export function importTrack(project: string, file: File) {
  return ordered(project, async () => {
    const buffer = await decodeTrack(file)
    const controls: Controls = { gain: 0.7, muted: false }
    await transaction<void>('readwrite', (store) => {
      store.put({ blob: new Blob([file], { type: file.type }), name: file.name }, 'file:' + project)
      store.put(controls, 'controls:' + project)
    })
    return { file, buffer, ...controls }
  })
}
export function loadTrack(project: string): Promise<Soundtrack | undefined> {
  return ordered(project, async () => {
    const entry = await transaction<{ file?: File; controls?: Controls }>('readonly', (store, out) => {
      const result: { file?: File; controls?: Controls } = {}
      const asset = store.get('file:' + project)
      asset.onsuccess = () => {
        if (asset.result)
          result.file = new File([asset.result.blob], asset.result.name, { type: asset.result.blob.type })
      }
      const prefs = store.get('controls:' + project)
      prefs.onsuccess = () => {
        result.controls = prefs.result
      }
      out(result)
    })
    if (!entry.file && !entry.controls) return
    const { file, controls } = entry
    if (
      !file ||
      !controls ||
      !Number.isFinite(controls.gain) ||
      controls.gain < 0 ||
      controls.gain > 1 ||
      typeof controls.muted !== 'boolean'
    )
      throw Error('Soundtrack is incomplete. Re-import or remove it before exporting.')
    return { file, ...controls, buffer: await decodeTrack(file) }
  })
}
export function saveMix(project: string, controls: Controls) {
  return ordered(project, () =>
    transaction<void>('readwrite', (store) => {
      const asset = store.getKey('file:' + project)
      asset.onsuccess = () => {
        if (!asset.result) {
          store.transaction.abort()
          return
        }
        store.put(controls, 'controls:' + project)
      }
    }),
  )
}
export function discardTrack(project: string) {
  return ordered(project, () =>
    transaction<void>('readwrite', (store) => {
      store.delete('file:' + project)
      store.delete('controls:' + project)
    }),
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
  return new File([bytes], 'Shoreline.wav', { type: 'audio/wav' })
}
export async function prepareTrack(project: string) {
  const track = await loadTrack(project)
  if (!track || track.muted || track.gain === 0) return
  const channels = track.buffer.numberOfChannels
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
        return { audio, config, track }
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
  const { config, track } = plan,
    total = Math.round(seconds * rate),
    channels = config.numberOfChannels
  const data = Array.from({ length: channels }, (_, channel) => track.buffer.getChannelData(channel))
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
      for (let c = 0; c < channels; c++)
        for (let j = 0; j < n && frame + j < data[c].length; j++)
          plane[c * n + j] = data[c][frame + j] * track.gain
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
