import { balance, maxAudioBytes as limit, maxAudioSeconds, level, mixRate, readMix, trackSegment, type Mix } from './audioMix.ts'
import type { Soundtrack } from './motionAudio'

export const spanOf = (s: Soundtrack) => s.buffer.duration - s.trimStart - s.trimEnd
const frames = (seconds: number) => Math.round(seconds * mixRate)
const seconds = (frames: number) => frames / mixRate
const short = (fr: boolean) => Error(fr ? 'Choisissez une plage dans la piste.' : 'Choose a range inside the track.')

function position(track: Soundtrack, time: number, fr: boolean) {
  if (!Number.isFinite(time) || track.buffer.sampleRate !== mixRate) throw short(fr)
  const offset = frames(time - track.start)
  if (offset < 0 || offset > frames(spanOf(track))) throw short(fr)
  return offset
}

type Piece = { track: Soundtrack; from: number; until: number }
const whole = (track: Soundtrack) => ({ track, from: 0, until: frames(spanOf(track)) })

function header(samples: number, channels: number) {
  const v = new DataView(new ArrayBuffer(44))
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) v.setUint8(offset + i, value.charCodeAt(i))
  }
  text(0, 'RIFF')
  v.setUint32(4, 36 + samples * channels * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, mixRate, true)
  v.setUint32(28, mixRate * channels * 2, true)
  v.setUint16(32, channels * 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, samples * channels * 2, true)
  return v.buffer
}

export type AudioSource = { file: File; mix: Mix; buffer?: AudioBuffer }

// A lane stores a single source and a pair of trims. Keep its original bytes
// whenever possible. Only a discontinuous edit or a cut through a fade needs
// a new source. Render at the same 48 kHz clock as preview and export.
function render(pieces: Piece[], name: string, start: number, fr: boolean): AudioSource {
  const pan=pieces[0].track.pan
  const different=pieces.some(p=>(p.track.pan??0)!==(pan??0))
  const channels = different ? 2 : Math.max(...pieces.map(p => p.track.buffer.numberOfChannels))
  const count = pieces.reduce((n, p) => n + p.until - p.from, 0)
  if (!count || count < 0) throw short(fr)
  if (count > mixRate * maxAudioSeconds || count * channels * 2 + 44 > limit)
    throw Error(fr ? 'Réduisez la durée à 20 minutes maximum.'
      : 'Trim these tracks first. The joined audio must be 20 minutes or shorter.')
  const output: BlobPart[] = [header(count, channels)]
  const gain = Math.max(...pieces.map(p => p.track.gain))
  for (const { track, from, until } of pieces) {
    const { buffer } = track
    if (buffer.sampleRate !== mixRate || from < 0 || until > frames(spanOf(track)) || from >= until)
      throw short(fr)
    const cut = trackSegment({ ...track, start: 0, muted: false }, buffer.duration)!
    const data = Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch % buffer.numberOfChannels))
    const scale = gain ? track.gain / gain : 1
    const first = frames(track.trimStart)
    for (let block = from; block < until; block += mixRate) {
      const stop = Math.min(until, block + mixRate)
      const chunk = new DataView(new ArrayBuffer((stop - block) * channels * 2))
      for (let n = block; n < stop; n++) {
        const amplitude = scale * level(cut, seconds(n))
        for (let ch = 0; ch < channels; ch++) {
          const value = (data[ch][first + n] ?? 0) * amplitude * (different ? balance(track.pan,ch) : 1)
          chunk.setInt16(((n - block) * channels + ch) * 2, Math.max(-32768, Math.min(32767, Math.round(value * 32768))), true)
        }
      }
      output.push(chunk.buffer)
    }
  }
  const label = pieces[0].track.file.name.replace(/\.[a-z0-9]{1,8}$/i, '').slice(0, 160)
  return {
    file: new File(output, label + ' · ' + name + '.wav', { type: 'audio/wav' }),
    mix: readMix({
      start, gain, pan:different?0:pan, muted: pieces[0].track.muted,
      approved: pieces.every(p => p.track.approved),
    }, seconds(count)),
  }
}

function trimmed(track: Soundtrack, mix: Partial<Mix>): AudioSource {
  return { file: track.file, buffer: track.buffer, mix: readMix({ ...track, ...mix }, track.buffer.duration) }
}

// The left edge is anchored to source time. Pulling it back reveals the
// previous audio instead of stretching it or shifting the other endpoint.
export function trimAudio(track: Soundtrack, from: number, to: number, fr = false): AudioSource {
  const origin = track.start - track.trimStart
  const first = frames(from - origin), last = frames(to - origin)
  if (!Number.isFinite(first) || !Number.isFinite(last) || first < 0 ||
      last > track.buffer.length || last <= first || from < 0 || from > maxAudioSeconds) throw short(fr)
  return trimmed(track, {
    start: from,
    trimStart: first === frames(track.trimStart) ? track.trimStart : seconds(first),
    trimEnd: track.buffer.length - last === frames(track.trimEnd) ? track.trimEnd : seconds(track.buffer.length - last),
  })
}

export function moveAudio(track: Soundtrack, start: number, fr = false): AudioSource {
  if (!Number.isFinite(start) || start < 0 || start > maxAudioSeconds) throw short(fr)
  return trimmed(track, { start })
}

export function splitAudio(track: Soundtrack, at: number, fr = false): [AudioSource, AudioSource] {
  const point = position(track, at, fr)
  const total = frames(spanOf(track))
  if (!point || point >= total || at > maxAudioSeconds)
    throw Error(fr ? 'Placez le curseur à l’intérieur de la piste.' : 'Place the playhead inside the audio track.')
  const left = seconds(point)
  const right = seconds(total - point)
  const end = track.start + left
  const cut = trackSegment({ ...track, start: 0 }, track.buffer.duration)!
  return [
    left < cut.fadeIn || right < cut.fadeOut
      ? render([{ track, from: 0, until: point }], fr ? 'Début' : 'First', track.start, fr)
      : trimmed(track, { trimEnd: track.buffer.duration - track.trimStart - left, fadeOut: 0 }),
    left < cut.fadeIn || right < cut.fadeOut
      ? render([{ track, from: point, until: total }], fr ? 'Fin' : 'Second', end, fr)
      : trimmed(track, { start: end, trimStart: track.trimStart + left, fadeIn: 0 }),
  ]
}

// Closing the gap keeps the track start fixed. Times are project coordinates,
// so a cut in a delayed, already-trimmed recording lands at the visible point.
export function cutAudio(track: Soundtrack, start: number, end: number, fr = false) {
  const from = position(track, start, fr)
  const until = position(track, end, fr)
  const total = frames(spanOf(track))
  if (until <= from || (!from && until === total)) throw short(fr)
  if (!from) return trimmed(track, { trimStart: track.trimStart + seconds(until) })
  if (until === total) return trimmed(track, { trimEnd: track.buffer.duration - track.trimStart - seconds(from) })
  // Apply the existing outer fades to the shorter result. They remain editable.
  const source = { ...track, fadeIn: 0, fadeOut: 0 }
  const joined = render([{ track: source, from: 0, until: from }, { track: source, from: until, until: total }],
    fr ? 'Coupe' : 'Cut', track.start, fr)
  return { ...joined, mix: { ...joined.mix, fadeIn: track.fadeIn, fadeOut: track.fadeOut } }
}

export function joinAudio(a: Soundtrack, b: Soundtrack, fr = false): AudioSource {
  if (!a.gain !== !b.gain)
    throw Error(fr ? 'Réglez les deux volumes au-dessus de zéro.' : 'Raise both volumes above zero before joining.')
  if (a.muted !== b.muted)
    throw Error(fr ? 'Activez les deux pistes ou rendez-les toutes deux muettes.'
      : 'Use two audible tracks or mute both before joining.')
  if (a.file === b.file && (a.pan??0)===(b.pan??0) && a.gain === b.gain && !a.fadeOut && !b.fadeIn &&
    frames(a.buffer.duration - a.trimEnd) === frames(b.trimStart)) {
    return trimmed(a, { trimEnd: b.trimEnd, fadeOut: b.fadeOut, approved: a.approved && b.approved })
  }
  // Retain the outer fades as controls when they fit. Render internal fades
  // and relative levels into the joined WAV rather than applying them twice.
  const first = trackSegment({ ...a, start: 0 }, a.buffer.duration)!
  const second = trackSegment({ ...b, start: 0 }, b.buffer.duration)!
  const joined = render([
    whole({ ...a, fadeIn: 0, fadeOut: first.fadeOut }),
    whole({ ...b, fadeIn: second.fadeIn, fadeOut: 0 }),
  ], fr ? 'Assemblage' : 'Joined', a.start, fr)
  return { ...joined, mix: { ...joined.mix, fadeIn: first.fadeIn, fadeOut: second.fadeOut } }
}

// Unlike the timeline, an article stores a standalone playable clip, not trim metadata.
export function excerptAudio(track: Soundtrack, from: number, to: number, fr = false): File {
  const first = position(track, from, fr)
  const until = position(track, to, fr)
  if (first >= until) throw short(fr)
  return render([{ track, from: first, until }], fr ? 'Extrait' : 'Excerpt', 0, fr).file
}
