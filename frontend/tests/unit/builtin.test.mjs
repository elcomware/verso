import test from 'node:test'
import assert from 'node:assert/strict'
import { bundled } from '../../tooling/builtin.mjs'
test('only mapped static assets ship at legacy URLs', () => {
  const files = bundled()
  assert.equal(files.size,31)
  assert.ok(files.has('studio/hero.jpg'))
  assert.ok(files.has('fonts/Inter_400Regular.ttf'))
  assert.ok(![...files.keys()].some(k=>/mp3|glb|local/.test(k)))
})
