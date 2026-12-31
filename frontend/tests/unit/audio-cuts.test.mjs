import assert from 'node:assert/strict'
import test from 'node:test'
import { excerptAudio, cutAudio, joinAudio, moveAudio, spanOf, splitAudio, trimAudio } from '../../src/features/video/audioCuts.ts'
import { mixRate, readMix } from '../../src/features/video/audioMix.ts'

function source(controls = {}, channels = [new Float32Array(mixRate)]) {
  const length = channels[0].length
  const duration = length / mixRate
  return {
    file: new File(['original'], 'take.wav', { type: 'audio/wav' }),
    buffer: {
      length, duration, sampleRate: mixRate, numberOfChannels: channels.length,
      getChannelData: (ch) => channels[ch],
    },
    ...readMix({ gain: 1, muted: false, approved: true, ...controls }, duration),
  }
}
const unpack = ({file, buffer, mix}) => ({file, buffer, ...mix})
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' ≠ ' + b)
const read = async file => new DataView(await file.arrayBuffer())
const pcm = (view, n) => view.getInt16(44 + 2 * n, true)
const raw = (...values) => Float32Array.from(values, v => v / 32768)

test('splitting and rejoining a delayed, trimmed track keeps the original source and its settings', () => {
  const a = source({start: 1, trimStart: .1, trimEnd: .2, fadeIn: .05, fadeOut: .04, gain: .7, muted: true, approved: false})
  const [left, right] = splitAudio(a, 1.3).map(unpack)
  assert.equal(left.file, a.file)
  assert.equal(right.file, a.file)
  assert.equal(right.buffer, a.buffer)
  close(spanOf(left), .3)
  close(spanOf(right), .4)
  close(left.trimEnd, .6)
  close(right.trimStart, .4)
  close(right.start, 1.3)
  assert.equal(left.fadeOut, 0)
  assert.equal(right.fadeIn, 0)
  assert.deepEqual(unpack(joinAudio(left, right)), a)
})

test('trim edges can reveal earlier cuts, while moving the track preserves both trims', () => {
  const a = source({start: 2, gain: .5, muted: true, approved: false})
  const b = unpack(trimAudio(a, 2.1, 2.8))
  close(b.trimStart, .1)
  close(b.trimEnd, .2)
  close(b.start, 2.1)
  assert.deepEqual(unpack(trimAudio(b, 2, 3)), a)
  assert.deepEqual(unpack(moveAudio(b, 5)), {...b, start: 5})
  assert.throws(() => trimAudio(b, 1.9, 3))
  assert.throws(() => trimAudio(b, 2, 3.1))
  assert.throws(() => moveAudio(b, -1))
})

test('removing the middle closes the gap exactly once, including an existing start and trims', async () => {
  const a = source({start: .625, trimStart: 1/mixRate, trimEnd: 1/mixRate,
    gain: .7, approved: false, muted: true, fadeIn: 1/mixRate},
    [raw(99, 10, 20, 30, 40, 50, 60, 99)])
  const edit = cutAudio(a, a.start + 2/mixRate, a.start + 4/mixRate)
  assert.deepEqual(edit.mix, {...readMix(a, a.buffer.duration), trimStart: 0, trimEnd: 0})
  const data = await read(edit.file)
  assert.equal(data.getUint32(24, true), mixRate)
  assert.equal(data.getUint32(40, true), 8)
  assert.deepEqual([0, 1, 2, 3].map(n => pcm(data, n)), [10, 20, 50, 60])
})

test('joining stereo and mono keeps order, relative levels, inner fades and intersected approvals', async () => {
  const a = source({start: 2, trimStart: 1/mixRate, fadeOut: 2/mixRate, fadeIn: 1/mixRate, gain: .5},
    [raw(4, 8, 12, 16)])
  const b = source({start: 1, fadeIn: 1/mixRate, fadeOut: 1/mixRate, approved: false},
    [raw(20, 24, 28), raw(32, 36, 40)])
  const { file, mix } = joinAudio(a, b)
  assert.equal(mix.start, 2)
  assert.equal(mix.gain, 1)
  assert.equal(mix.approved, false)
  close(mix.fadeIn, a.fadeIn)
  close(mix.fadeOut, b.fadeOut)
  const data = await read(file)
  assert.equal(data.getUint16(22, true), 2)
  assert.deepEqual(Array.from({length: 12}, (_, i) => pcm(data, i)), [4,4, 6,6, 4,4, 0,0, 24,36, 28,40])
})

test('a split during a fade renders both halves at their original envelope levels', async () => {
  const a = source({fadeIn: 4/mixRate}, [raw(20, 20, 20, 20, 20)])
  const [left, right] = splitAudio(a, 2/mixRate)
  assert.equal(left.mix.fadeIn, 0)
  assert.equal(right.mix.fadeIn, 0)
  const first = await read(left.file), second = await read(right.file)
  assert.deepEqual([pcm(first, 0), pcm(first, 1), pcm(second, 0), pcm(second, 1), pcm(second, 2)], [0,5,10,15,20])
})

test('edge cuts keep original bytes and reject invalid, empty or oversized edits', () => {
  const a = source({start: 3})
  assert.equal(cutAudio(a, 3, 3.3).file, a.file)
  assert.equal(cutAudio(a, 3.1, 4).file, a.file)
  for (const point of [NaN, 2, 3, 4, 5]) assert.throws(() => splitAudio(a, point))
  for (const [left, right] of [[3,4], [3,3], [2,3.4], [3.6,3.2], [3.2,5]]) assert.throws(() => cutAudio(a, left, right))
  assert.throws(() => joinAudio(a, source({muted:true})))
  const large = source()
  large.buffer.duration = 1200
  large.buffer.numberOfChannels = 2
  assert.throws(() => joinAudio(a, large), /20 minutes/)
})

test('the twentieth minute remains editable, and the 20-minute stereo PCM size fits', async () => {
  const { maxAudioBytes, maxAudioSeconds } = await import('../../src/features/video/audioMix.ts')
  assert.equal(maxAudioSeconds, 1200)
  assert.ok(maxAudioBytes >= 44 + 1200 * mixRate * 4)
  const a = source({start: 1199})
  const [first, second] = splitAudio(a, 1199.25)
  close(second.mix.start, 1199.25)
  assert.equal(moveAudio(unpack(first), 901).mix.start, 901)
  assert.throws(() => moveAudio(a, 1201))
  const controls = readMix({gain: .7, muted: false, trimStart: 899, trimEnd: 300, start: 903}, 1200)
  assert.equal(controls.trimStart, 899)
  assert.throws(() => readMix({...controls, trimStart: 900}, 1200))
})

test('Writing voice excerpt renders just the selected interval without changing its source', async () => {
  const samples=new Float32Array(mixRate)
  samples.fill(.5,mixRate/4,mixRate/2)
  const track=source({},[samples])
  const audio=excerptAudio(track,.25,.5)
  const bytes=await read(audio)
  assert.equal(bytes.byteLength,44+mixRate/4*2)
  assert.equal(bytes.getUint32(24,true),mixRate)
  assert.ok(bytes.getInt16(44,true)>16000)
  assert.ok(bytes.getInt16(bytes.byteLength-2,true)>16000)
  assert.equal(await track.file.text(),'original')
  for(const [a,b] of [[0,0],[.5,.1],[-1,.5],[0,2],[0,NaN]])assert.throws(()=>excerptAudio(track,a,b))
})
