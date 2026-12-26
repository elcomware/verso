import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../src/model.ts'
import { defaults, available, splitTiming, trim, validTiming } from '../src/timing.ts'

const original = {
  ...defaults,
  source: { asset: 'clip1', seconds: 6 },
  keys: [
    { time: 1, scale: 105 },
    { time: 3, scale: 125 },
  ],
}

test('portable trim metadata follows the source and never accepts device references', () => {
  const doc = createProject()
  const page = doc.pages[0]
  const read = () => importProject(JSON.stringify(doc))
  page.timing = original
  assert.deepEqual(read().pages[0].timing, original)
  for (const timing of [
    { ...original, video: 'device-only' },
    { ...original, source: { ...original.source, handle: 'file://disk' } },
    { ...original, start: 2 },
    { ...original, speed: 0 },
    { ...original, keys: [...original.keys].reverse() },
    { ...original, source: { asset: '', seconds: 6 } },
    { ...original, effect: 'undefined' },
  ]) {
    page.timing = timing
    assert.throws(read)
  }
})

test('source bounds, speed changes, fractional split and keyframe rebasing', () => {
  const m = { ...original, start: 1 }
  assert.equal(available(m), 5)
  assert.equal(trim(m, 5, { start: 4.62 }).duration, 1.3)
  assert.throws(() => trim(m, 5, { start: 5.8 }))
  const fast = trim(m, 5, { speed: 1.5 })
  assert.equal(fast.duration, 3.3)
  const [l, r] = splitTiming(fast.timing, 1.5, fast.duration)
  assert.equal(l.duration, 1.5)
  assert.equal(r.duration, 1.8)
  assert.equal(r.timing.start, 3.25)
  assert.equal(l.timing.keys.at(-1).scale, r.timing.keys[0].scale)
  assert.equal(r.timing.keys[1].time, 1.5)
  for (const clip of [l, r]) assert.ok(validTiming(clip.timing, clip.duration))
})
