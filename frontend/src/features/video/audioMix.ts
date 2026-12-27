// Shared timing and gain math for the preview graph and the MP4 encoder.
export const slots = ['soundtrack', 'voice'] as const
export type Slot = (typeof slots)[number]
export type Mix = {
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
    !Number.isFinite(gain) ||
    gain < 0 ||
    gain > 1 ||
    typeof muted !== 'boolean' ||
    typeof approved !== 'boolean' ||
    ![start, trimStart, trimEnd, fadeIn, fadeOut].every((n) => Number.isFinite(n) && n >= 0 && n <= 600) ||
    trimStart + trimEnd >= duration
  )
    throw Error('Invalid audio controls. Check the track length, fades and volume.')
  return { gain, muted, approved, start, trimStart, trimEnd, fadeIn, fadeOut }
}
export type Segment = {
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
