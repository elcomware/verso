import test from 'node:test'
import assert from 'node:assert/strict'
import { alternatives, avcMetadata, h264Configs, probeH264 } from '../../src/features/video/h264.ts'

test('H.264 levels cover both macroblocks per picture and macroblocks per second', () => {
  for (const [w, h, fps, level] of [
    [1280, 720, 30, '1f'],
    [1280, 720, 60, '20'],
    [1920, 1080, 30, '28'],
    [1920, 1080, 60, '2a'],
    [2560, 1440, 60, '33'],
    [3840, 2160, 30, '33'],
    [3840, 2160, 60, '34'],
    [4096, 2160, 60, '34'],
    [4096, 2304, 60, '3c'],
  ]) {
    for (const [width, height] of [[w, h], [h, w]]) {
      const configs = h264Configs(width, height, fps)
      assert.deepEqual(configs.map(c => c.codec), ['avc1.6400' + level, 'avc1.4200' + level])
      for (const c of configs) {
        assert.deepEqual([c.width, c.height, c.framerate], [width, height, fps])
        assert.equal(c.avc.format, 'avc')
      }
    }
  }
  assert.equal(h264Configs(1921, 1080, 60).length, 0)
  assert.equal(h264Configs(1920, 1081, 60).length, 0)
})

test('Higher frame rates and resolutions receive larger bitrate budgets', () => {
  const targets = [[1280, 720, 30], [1920, 1080, 30], [1920, 1080, 60], [3840, 2160, 30], [3840, 2160, 60]]
  const budgets = targets.map(t => h264Configs(...t)[0].bitrate)
  assert.ok(budgets.every((b, i) => i === 0 || b > budgets[i-1]))
  assert.ok(budgets[4] >= 25_000_000)
})

test('Suggested alternatives preserve orientation and never silently upscale or duplicate a size', () => {
  assert.deepEqual(alternatives(3840, 2160, 60), [
    [3840, 2160, 30], [1920, 1080, 60], [1920, 1080, 30], [1280, 720, 60], [1280, 720, 30],
  ])
  assert.deepEqual(alternatives(1080, 1920, 30), [[720, 1280, 30]])
  assert.deepEqual(alternatives(1025, 729, 24), [[1024, 728, 24]])
  assert.deepEqual(alternatives(640, 480, 24), [])
})

test('Cancelling before a probe is distinct from an unsupported browser', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(probeH264(3840, 2160, 60, controller.signal), { name: 'AbortError' })
})

test('Level 6 output raises an underreported AVC decoder level in both records and keeps WebCodecs buffers intact', () => {
  // Two short sequence records and a picture parameter record. The payloads
  // are opaque fixtures for checking record boundaries.
  const record = new Uint8Array([1, 100, 12, 51, 255, 226,
    0, 5, 103, 100, 12, 51, 5, 0, 6, 103, 100, 12, 51, 5, 12, 1, 0, 2, 104, 17])
  const input = { decoderConfig: { codec: 'avc1.640034', description: record } }
  const high = h264Configs(4096, 2304, 60)[0]
  const meta = avcMetadata(input, high)
  assert.equal(meta.decoderConfig.codec, 'avc1.64003c')
  const expected = record.slice()
  for (const offset of [3, 11, 18]) {
    assert.equal(record[offset], 51)
    expected[offset] = 60
  }
  assert.deepEqual(new Uint8Array(meta.decoderConfig.description), expected)
  assert.equal(avcMetadata(meta, high), meta)
  assert.equal(avcMetadata(input, h264Configs(1920, 1080, 60)[0]), input)
  assert.equal(avcMetadata(undefined, high), undefined)
  assert.throws(() => avcMetadata({ decoderConfig: { description: record.slice(0, 10) } }, high))
})
