import test from 'node:test'
import assert from 'node:assert/strict'
import { modules, release } from '../src/features/release.ts'

test('the normal release leaves all modules available for entitlement checks', () => {
  assert.deepEqual(release().disabled, [])
  assert.ok(Object.values(release().features).every(Boolean))
  assert.ok(Object.isFrozen(release().features))
})

test('disabling one module preserves all unrelated capabilities', () => {
  for (const key of modules) {
    const { features } = release(key)
    for (const other of modules) {
      assert.equal(features[other], key !== other && !(key === 'google' && other === 'drive'))
    }
  }
  assert.deepEqual(release(' teams, google, plans ').disabled, ['drive', 'google', 'plans', 'teams'])
  assert.deepEqual(release('google,drive').disabled, ['drive','google'])
})

test('build mistakes stop packaging instead of enabling an unintended module', () => {
  for (const value of ['google, google', 'ai,', 'no-video', 'ALL', 'AI', 'video,,plans', '__proto__'])
    assert.throws(() => release(value), /Invalid or repeated/)
})
