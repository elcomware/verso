import { planned, selection, tagsForBuild } from '../../../packaging/build/release.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { modules, release } from '../../src/app/release.ts'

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

test('versioned choices are explicit and local trials only remove features', () => {
  const tracked = planned()
  assert.equal(Object.keys(tracked.features).length, modules.length)
  const all = Object.fromEntries(modules.map(k => [k,true]))
  const result = selection({...all, google:false}, 'packs')
  assert.deepEqual(result.disabled, ['drive','google','packs'])
  for (const profile of [{}, null, {...all, typo:true}, {...all, ai:'false'}])
    assert.throws(() => selection(profile))
})

test('packaging rejects a stale editor after features are restored or removed', () => {
  const all = { disabled: [] }
  const reduced = { disabled: ['drive', 'google'] }
  assert.deepEqual(tagsForBuild([], all), [])
  assert.deepEqual(tagsForBuild(reduced.disabled, reduced), ['studio_no_drive', 'studio_no_google'])
  for (const stale of [null, {}, { disabled: 'video' }, reduced, { disabled: ['oops'] }])
    assert.throws(() => tagsForBuild([], stale), /Rebuild/)
  assert.throws(() => tagsForBuild(reduced.disabled, all), /Rebuild/)
  assert.throws(() => tagsForBuild(reduced.disabled, { disabled: ['drive', 'drive'] }), /Rebuild/)
})
