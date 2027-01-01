import test from 'node:test'
import assert from 'node:assert/strict'
import { peakEnvelope, envelopePath, sourceOverhang } from '../../src/features/video/timelineWave.ts'

test('Waveform preserves silence, transient energy and a real fade instead of inventing resting bars', () => {
  const channel = new Float32Array([0,0,0,.8,0,0,0,0,-.4,0,0,0])
  const values = peakEnvelope([channel], 0, channel.length, 4, t => t < .5 ? 1 : .5)
  assert.deepEqual(values.map(v=>+v.toFixed(2)), [0,.8,.2,0])
  assert.equal(envelopePath([0,0]), 'M0 18L2 18L2 18L0 18Z')
  assert.match(envelopePath(values), /^M0 18L0\.5 18L1\.5 1L2\.5 13\.75L3\.5 18L4 18L4 18L3\.5 18L2\.5 22\.25L1\.5 35L0\.5 18L0 18Z$/)
})

test('The source continuation accounts for both trims and placement outside the film', () => {
  assert.equal(sourceOverhang(2,10,1,2,8),1)
  assert.equal(sourceOverhang(0,6,1,2,8),0)
})
