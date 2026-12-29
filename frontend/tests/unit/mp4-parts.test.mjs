import assert from 'node:assert/strict'
import test from 'node:test'
import { Muxer, ArrayBufferTarget, StreamTarget } from 'mp4-muxer'
import { mp4Parts } from '../../src/features/video/mp4Parts.ts'

test('MP4 streaming supports out-of-order metadata writes, holes and overlaps', async () => {
  const file = mp4Parts()
  const write = (bytes, position) => file.output.onData(new Uint8Array(bytes), position)
  write([1, 2], 0)
  write([6, 7, 8, 9], 5)
  write([3, 4], 2)
  write([12, 13, 14], 7)
  assert.deepEqual([...new Uint8Array(await file.finish().arrayBuffer())], [1,2,3,4,0,6,7,12,13,14])
})

test('reserved fast-start header and all chunk boundaries match contiguous MP4 output', async t => {
  // Avoid different creation times when the two muxes straddle a second.
  t.mock.method(Date, 'now', () => 1_800_000_000_000)
  const file = mp4Parts()
  const memory = new ArrayBufferTarget()
  // Equivalent muxes on synthetic byte fixtures. No codecs or recordings are needed here.
  for (const target of [memory, new StreamTarget(file.output)]) {
    const mux = new Muxer({
      target,
      video:{codec:'avc',width:64,height:64,frameRate:25},
      audio:{codec:'opus',sampleRate:48000,numberOfChannels:2},
      fastStart: {expectedVideoChunks:100,expectedAudioChunks:432},
    })
    for (let i=0; i<200; i++) mux.addAudioChunkRaw(new Uint8Array(40).fill(i),'key',i*20000,20000)
    for (let i=0; i<100; i++) mux.addVideoChunkRaw(new Uint8Array(73001).fill(i),i%25?'delta':'key',i*40000,40000,{decoderConfig:{codec:'avc1.42E01E',description:new Uint8Array(8)}})
    mux.finalize()
  }
  const output = file.finish()
  assert.equal(output.type,'video/mp4')
  assert.equal(output.size,memory.buffer.byteLength)
  assert.ok(Buffer.from(await output.arrayBuffer()).equals(Buffer.from(memory.buffer)))
})
