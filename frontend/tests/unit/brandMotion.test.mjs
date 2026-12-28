import assert from 'node:assert/strict'
import test from 'node:test'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { defaults, validTiming } from '../../src/features/animation/timing.ts'
import { presets, titleProgress } from '../../src/features/animation/brandMotion.ts'

test('five brand presets coexist with saved whole-frame effects, including paused scale keys', () => {
  assert.equal(new Set(presets).size, 5)
  assert.equal(defaults.effect, 'Still')
  const doc = createProject()
  for (const effect of [...presets, 'None', 'Rise', 'Zoom', 'Fade']) {
    const timing = { ...defaults, effect, keys: [{ time: 0.25, scale: 125 }] }
    assert.equal(validTiming(timing, 5), true)
    doc.pages[0].timing = timing
    assert.deepEqual(importProject(JSON.stringify(doc)).pages[0].timing, timing)
  }
  for (const effect of ['unknown', 'zoom', null, {}, ['Still']])
    assert.equal(validTiming({ ...defaults, effect }, 5), false)
})

test('headline timing uses only the intersection of the layer window and clip overlay', () => {
  const timing = {
    ...defaults,
    effect: 'Slide',
    ease: 'Linear',
    seconds: 1,
    overlay: { start: 1, end: 3 },
  }
  const phase = (time, change = {}) =>
    titleProgress({ timing: { ...timing, ...change }, time, duration: 4 }, { start: 0.5, end: 1 })
  assert.equal(phase(2), 0)
  assert.ok(Math.abs(phase(2.4) - 0.5) < 1e-6)
  assert.equal(phase(2.9), 1)
  assert.equal(phase(2.1, { phase: 'Out' }), 1)
  assert.ok(Math.abs(phase(2.6, { phase: 'Out' }) - 0.5) < 1e-6)
  assert.equal(phase(2.5, { phase: 'Loop' }), 1)
  assert.equal(phase(2, { effect: 'Still' }), 1)
})
