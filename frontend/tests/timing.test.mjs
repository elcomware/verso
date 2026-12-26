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

test('video settings survive split and trim, respecting cut boundaries', () => {
  const timing = {
    ...original,
    overlay: { start: 1, end: 4 },
    crop: { x: 0.3, y: 0.2, zoom: 2 },
    clipGain: 0.8,
    dissolve: 0.4,
  }
  assert.ok(validTiming(timing, 5))
  for (const patch of [
    { clipGain: -0.01 },
    { clipGain: 5 },
    { crop: null },
    { dissolve: 2 },
    { crop: { x: 0, y: 0, zoom: 0 } },
    { crop: { ...timing.crop, x: 1.1 } },
    { overlay: { start: 2, end: 6 } },
    { overlay: { start: 3, end: 1 } },
    { source: undefined },
  ])
    assert.equal(validTiming({ ...timing, ...patch }, 5), false)
  const [l, r] = splitTiming(timing, 2.5, 5)
  assert.deepEqual(l.timing.overlay, { start: 1, end: 2.5 })
  assert.deepEqual(r.timing.overlay, { start: 0, end: 1.5 })
  assert.equal(l.timing.dissolve, 0.4)
  assert.equal(r.timing.dissolve, undefined)
  for (const v of [l, r]) {
    assert.ok(validTiming(v.timing, v.duration))
    assert.equal(v.timing.clipGain, 0.8)
    assert.deepEqual(v.timing.crop, timing.crop)
  }
  assert.equal(trim(timing, 5, { duration: 1.6 }).timing.overlay.end, 1.6)
})
