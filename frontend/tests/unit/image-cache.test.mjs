import assert from 'node:assert/strict'
import test from 'node:test'
import { imageCache } from '../../src/features/rendering/imageCache.ts'

const image = () => ({ naturalWidth: 5, naturalHeight: 5 })

test('coalesces pending decodes and evicts least-recently-used images by pixel and source cost', async () => {
  // Each image costs 100 estimated RGBA bytes plus two for the source.
  const { load } = imageCache(async () => image(), 204)
  const a = load('a')
  assert.equal(load('a'), a)
  const b = load('b')
  await Promise.all([a, b])
  assert.equal(load('a'), a)
  await load('c')
  assert.equal(load('a'), a)
  assert.notEqual(load('b'), b)
  const oversized = 'x'.repeat(53)
  assert.notEqual(await load(oversized), await load(oversized))
})

test('caps entries even when images are tiny and does not cache decode failures', async () => {
  let failing = true
  const { load } = imageCache(async () => {
    if (failing) throw Error('Missing')
    return image()
  }, 10000, 2)
  await assert.rejects(load('a'), /Missing/)
  failing = false
  const a = await load('a')
  await load('b')
  await load('c')
  assert.notEqual(await load('a'), a)
})

test('disposal prevents late decodes from repopulating a renderer cache', async () => {
  const { load, clear } = imageCache(async () => image())
  const a = load('a')
  clear()
  const retry = load('a')
  assert.notEqual(await a, await retry)
  assert.equal(load('a'), retry)
  clear()
  assert.notEqual(load('a'), retry)
})

test('idle editor drops decodes, fresh hits extend retention, and explicit disposal wins', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { load, clear } = imageCache(async () => image(), 10000, 16, 15000)
  const first = await load('photo')
  t.mock.timers.tick(14000)
  assert.equal(await load('photo'),first)
  t.mock.timers.tick(14000)
  assert.equal(await load('photo'),first)
  t.mock.timers.tick(15000)
  const second = await load('photo')
  assert.notEqual(second,first)
  clear()
  assert.notEqual(await load('photo'),second)
})
