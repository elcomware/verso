import test from 'node:test'
import assert from 'node:assert/strict'
import { Muxer, ArrayBufferTarget } from 'mp4-muxer'
import { avcTable, loadAvcTable } from '../../src/features/video/decoderMp4.ts'

const display = { videoWidth: 128, videoHeight: 64, duration: 1 }
function fixture() {
  const target = new ArrayBufferTarget()
  const mux = new Muxer({ target, video: { codec: 'avc', width: 128, height: 64, frameRate: 25 },
    audio: { codec: 'opus', sampleRate: 48000, numberOfChannels: 1 }, fastStart: 'in-memory' })
  const decoderConfig = { codec: 'avc1.640028', description: new Uint8Array([1,100,0,40,255,225,0,1,103]) }
  for (let i = 0; i < 25; i++) {
    mux.addVideoChunkRaw(new Uint8Array([0, 0, 0, 1, i]), i % 10 ? 'delta' : 'key', i * 40000, 40000, { decoderConfig })
    for (let j = 0; j < 2; j++) mux.addAudioChunkRaw(new Uint8Array([62, 61]), 'key', i * 40000 + j * 20000, 20000)
  }
  mux.finalize()
  return target.buffer
}

test('AVC index excludes audio and recovers every packet and sync point', () => {
  const track = avcTable(fixture(), display)
  assert.equal(track.config.codec, 'avc1.640028')
  assert.equal(track.count, 25)
  for (let i = 0; i < track.count; i++) {
    assert.equal(track.order[i], i)
    assert.equal(track.at(i / 25), i)
    assert.equal(track.timestamp(i), i * 40000)
    assert.equal(track.keys[i], i % 10 ? 0 : 1)
    assert.deepEqual([...track.data(i)], [0, 0, 0, 1, i])
  }
  assert.equal(track.at(0.039), 0)
  assert.equal(track.at(0.0399), 1)
  assert.equal(track.at(1), 24)
})

test('unsupported media never forces a full-file read or a partial frame index', async () => {
  const bytes = fixture()
  assert.throws(() => avcTable(bytes, { ...display, videoWidth: 64, videoHeight: 128 }))
  assert.throws(() => avcTable(bytes, { ...display, duration: 1.5 }))
  const stub = { type: 'video/mp4', size: 40 * 1024 * 1024, arrayBuffer() { assert.fail('Unbounded read') } }
  assert.equal(await loadAvcTable(stub, display), undefined)
  assert.equal(await loadAvcTable({ ...stub, size: 40, type: 'video/webm' }, display), undefined)
  assert.throws(() => avcTable(bytes.slice(0, -5), display))
  for (const [name, offset, value] of [['moov', -4, 0], ['tkhd', 44, 0], ['stco', 12, 0], ['stts', 12, 0xffffffff], ['stsc', 16, 0xffffffff]]) {
    const changed = bytes.slice(0)
    const data = Buffer.from(changed)
    data.writeUInt32BE(value, data.indexOf(name) + offset)
    assert.throws(() => avcTable(changed, display), name)
  }
})
