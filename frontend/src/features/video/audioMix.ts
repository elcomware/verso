import { maxVideoSeconds } from '../plans/plans.ts'
// Shared timing and gain math for the preview graph and the MP4 encoder.
// Keep the original two keys stable for old projects and the Moon starter.
// Keep account validation in internal/ports/projectsync/sources.go aligned.
// A 20-minute stereo WAV at 48 kHz and 16 bits needs 230,400,044 bytes.
export const maxAudioSeconds = maxVideoSeconds
export const maxAudioBytes = 220 << 20
export const primarySlots = ['soundtrack', 'voice'] as const
export type PrimarySlot = (typeof primarySlots)[number]
export type AudioKind = PrimarySlot | 'effects'
export type Slot = AudioKind | `${AudioKind}-${2 | 3 | 4}`
export const slots: readonly Slot[] = [
  ...primarySlots, 'effects',
  'soundtrack-2', 'voice-2', 'effects-2',
  'soundtrack-3', 'voice-3', 'effects-3',
  'soundtrack-4', 'voice-4', 'effects-4',
]
export const audioKind = (slot: Slot) => slot.split('-')[0] as AudioKind
const labels = {
  soundtrack: ['Music', 'Musique'],
  voice: ['Voiceover', 'Voix off'],
  effects: ['Sound effects', 'Effets sonores'],
}
export function slotLabel(slot: Slot, fr: boolean) {
  const number = slot.split('-')[1]
  return labels[audioKind(slot)][fr ? 1 : 0] + (number ? ' ' + number : '')
}
export type Mix = {
  pan?: number
  polarityInverted?:boolean
  gain: number
  muted: boolean
  approved: boolean
  start: number
  trimStart: number
  trimEnd: number
  fadeIn: number
  fadeOut: number
}
// The first two fields are all that older local projects and archives contain.
export type StoredMix = Pick<Mix, 'gain' | 'muted'> & Partial<Mix>
export function readMix(mix: StoredMix, duration: number): Mix {
  const {
    gain,
    muted,
    approved = false,
    start = 0,
    trimStart = 0,
    trimEnd = 0,
    fadeIn = 0,
    fadeOut = 0,
  } = mix
  if (
    (mix.pan !== undefined && (!Number.isFinite(mix.pan) || Math.abs(mix.pan)>1)) ||
    (mix.polarityInverted!==undefined&&typeof mix.polarityInverted!=='boolean') ||
    !Number.isFinite(gain) ||
    gain < 0 ||
    gain > 1 ||
    typeof muted !== 'boolean' ||
    typeof approved !== 'boolean' ||
    ![start, trimStart, trimEnd, fadeIn, fadeOut].every((n) => Number.isFinite(n) && n >= 0 && n <= maxAudioSeconds) ||
    trimStart + trimEnd >= duration
  )
    throw Error('Invalid audio controls. Check the track length, fades and volume.')
  return { gain, muted, approved, start, trimStart, trimEnd, fadeIn, fadeOut, ...(mix.pan === undefined ? {} : {pan:mix.pan}), ...(mix.polarityInverted?{polarityInverted:true}:{}) }
}
export type Segment = {
  pan?: number
  polarityInverted?:boolean
  at: number
  end: number
  source: number
  speed: number
  gain: number
  fadeIn: number
  fadeOut: number
  buffer: AudioBuffer
}

export function trackSegment(track: Mix & { buffer: AudioBuffer }, duration: number): Segment | undefined {
  const { start, trimStart, trimEnd, buffer, fadeIn, fadeOut, gain } = track
  const span = Math.min(duration - start, buffer.duration - trimStart - trimEnd)
  if (span <= 0) return
  // Shortening the project must never leave overlapping ramps.
  const scale = fadeIn + fadeOut > span ? span / (fadeIn + fadeOut) : 1
  return {
    ...(track.pan ? {pan:track.pan} : {}),
    ...(track.polarityInverted?{polarityInverted:true}:{}),
    at: start,
    end: start + span,
    source: trimStart,
    speed: 1,
    gain,
    fadeIn: fadeIn * scale,
    fadeOut: fadeOut * scale,
    buffer,
  }
}
export function level(segment: Segment, time: number) {
  const { at, end, fadeIn, fadeOut } = segment
  if (time < at || time >= end) return 0
  if (fadeIn && time < at + fadeIn) return (time - at) / fadeIn
  if (fadeOut && time > end - fadeOut) return (end - time) / fadeOut
  return 1
}

// Both export paths use the same sample clock, fades and clipping policy.
export const mixRate = 48000

// Linear stereo balance keeps the original centre level, including mono
// sources duplicated to both output channels. Preview and exports share it.
export function balance(pan=0, channel:number) {
  return 1 - Math.max(0,channel===0 ? pan : -pan)
}

// Stateless polarity reversal is a real signed channel coefficient. A
// common formula is used by WebAudio scheduling and PCM export; magnitude
// controls and envelope/lip-sync measurements remain positive.
export function channelGain(gain:number,pan:number|undefined,channel:number,inverted=false) {
  return (inverted?-gain:gain)*balance(pan,channel)
}

export function* mixBlocks(segments: Segment[], channels: number, total: number, block: number, masterGain = 1, clampOutput = true) {
  const rate = mixRate
  const planes = (buffer: AudioBuffer) =>
    Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch % buffer.numberOfChannels))
  const audios = segments.map((s) => ({
    ...s,
    samples: planes(s.buffer),
    levels: Array.from({length:channels},(_,ch)=>channelGain(1,s.pan,ch,s.polarityInverted)),
    from: Math.round(s.at * rate),
    until: Math.round(s.end * rate),
  }))
  for (let frame = 0; frame < total; frame += block) {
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
          plane[index] += gain * sample * segment.levels[c]
        }
      }
    }
    // Attenuate the complete sum before clipping; never change source gain.
    // Analysis can read the same real sum before the output clamp. All
    // ordinary encoder calls retain the original clipping behavior.
    for (let k = 0; k < plane.length; k++) {
      const value=plane[k]*masterGain
      plane[k] = clampOutput?Math.min(1, Math.max(-1, value)):value
    }
    yield { frame, n, plane }
  }
}

// Bounded, interleaved signed PCM for the native encoder. Keep one half
// second in flight and never send source filenames or original recordings.
export function* pcmBlocks(segments: Segment[], channels: number, seconds: number, masterGain = 1) {
  const total = Math.round(seconds * mixRate)
  for (const { plane, n } of mixBlocks(segments, channels, total, mixRate / 2, masterGain)) {
    const bytes = new ArrayBuffer(2 * channels * n)
    const view = new DataView(bytes)
    for (let i = 0; i < n; i++) {
      for (let ch = 0; ch < channels; ch++) {
        view.setInt16(2 * (i * channels + ch), Math.round(32767 * plane[ch * n + i]), true)
      }
    }
    yield new Blob([bytes])
  }
}
