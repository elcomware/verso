import test from 'node:test'
import assert from 'node:assert/strict'
import { smoothStroke, pressureWidth } from '../../src/features/canvas/brush.ts'

test('smoothing reduces jitter, preserves endpoints and keeps the sample budget', () => {
  const path = [
    { x: 0, y: 2 },
    { x: 1, y: 12 },
    { x: 2, y: 2 },
  ]
  assert.deepEqual(smoothStroke(path, 0), path)
  assert.deepEqual(smoothStroke(path, 100), [path[0], { x: 1, y: 7 }, path[2]])
  assert.equal(path[1].y, 12)
  assert.deepEqual(smoothStroke(path.slice(1), 75), path.slice(1))
})
test('pen pressure scales stroke width only when a stylus reports pressure', () => {
  assert.equal(pressureWidth(12, 0), 12)
  assert.equal(pressureWidth(12, 1), 12)
  assert.equal(pressureWidth(12, 0.5), 7.5)
})
