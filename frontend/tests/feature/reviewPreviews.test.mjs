import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ReviewPreviews} from '../../src/features/review/reviewPreviews.ts'

const jpeg = 'data:image/jpeg;base64,AAAA'
const yes = async () => true
const fail = async () => {throw Error('unexpected download')}

test('review previews evict the oldest unused pages and cap encoded memory at 2 MiB',async()=>{
  const cache = new ReviewPreviews()
  for (const id of ['a','b','c','d']) await cache.read(id,yes,async()=>jpeg)
  await cache.read('a',yes,fail)
  await cache.read('e',yes,async()=>jpeg)
  assert.equal(cache.size,4)
  await cache.read('a',yes,fail)
  const large=jpeg+'A'.repeat(600000)
  assert.equal(await cache.read('b',yes,async()=>large),large)
  await cache.read('c2',yes,async()=>large)
  assert.equal(cache.size,1)
  assert.equal(cache.bytes,large.length*2)
  const oversized=large+large
  assert.equal(await cache.read('f',yes,async()=>oversized),oversized)
  assert.equal(cache.bytes,large.length*2)
})

test('denial, offline checks and a reset during a read discard client copies',async()=>{
  const cache = new ReviewPreviews()
  for(const check of [async()=>false,async()=>{throw Error('offline')}]) {
    await cache.read('a',yes,async()=>jpeg)
    await cache.read('b',yes,async()=>jpeg)
    await assert.rejects(cache.read('a',check,fail))
    assert.equal(cache.size,0)
  }
  const read=cache.read('c',yes,async()=>jpeg)
  cache.clear()
  await assert.rejects(read)
  assert.equal(cache.bytes,0)
})

test('late responses cannot overwrite a newer selection even when native requests finish', async () => {
  const { ReviewRequests } = await import('../../src/features/review/reviewPreviews.ts')
  const cache = new ReviewPreviews()
  const requests = new ReviewRequests()
  const list = requests.begin('list')
  const action = requests.begin('action')
  const first = requests.begin('preview')
  let resolve
  const pending = cache.read('old', yes, () => new Promise(done => { resolve = done }), first)
  const next = requests.begin('preview')
  assert.equal(first.aborted, true)
  assert.equal(list.aborted || action.aborted, false)
  await cache.read('current', yes, async () => jpeg, next)
  resolve(jpeg)
  await assert.rejects(pending)
  assert.equal(cache.size, 1)
  await cache.read('current', yes, fail, next)
  requests.clear()
  assert.equal(next.aborted && list.aborted && action.aborted, true)
})
