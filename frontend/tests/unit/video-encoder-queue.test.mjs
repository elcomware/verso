import test from 'node:test'
import assert from 'node:assert/strict'
import {getEventListeners} from 'node:events'
import {encoderQueue} from '../../src/features/video/encoderQueue.ts'

class Codec extends EventTarget {
  ondequeue = null
  encodeQueueSize = 3
  flushes = 0
  async flush() { this.flushes++; this.encodeQueueSize = 0 }
  dequeue(size) { this.encodeQueueSize = size; this.dispatchEvent(new Event('dequeue')) }
}
const create = signal => encoderQueue(1920, 1080, 'incomplete', signal)

test('one free input slot resumes encoding without a flush or lingering handlers', async () => {
  const codec = new Codec(), control = new AbortController(), queue = create(control.signal)
  const wait = queue.wait(codec,3,()=>0)
  codec.dequeue(3)
  assert.equal(getEventListeners(codec,'dequeue').length,1)
  codec.dequeue(2)
  await wait
  assert.equal(codec.flushes,0)
  assert.equal(getEventListeners(codec,'dequeue').length,0)
  assert.equal(getEventListeners(control.signal,'abort').length,0)
})

test('delayed output cannot grow without bound, even with an empty input queue', async () => {
  for (const [w,h,limit] of [[1920,1080,6],[3840,2160,3]]) {
    const codec = new Codec(), queue = encoderQueue(w,h,'incomplete')
    codec.encodeQueueSize = 0
    let sent = 0, received = 0, peak = 0
    codec.flush = async () => { codec.flushes++; received = sent }
    for (let i=0;i<23;i++) {
      sent++
      peak = Math.max(peak,sent-received)
      await queue.wait(codec,sent,()=>received)
    }
    assert.equal(peak,limit)
    await queue.wait(codec,sent,()=>received,true)
    assert.equal(codec.flushes,Math.ceil(23/limit))
    assert.equal(received,23)
  }
})

test('WebViews with missing or silent dequeue events still finish', async () => {
  for (const supported of [false,true]) {
    const codec = new Codec()
    if (!supported) delete codec.ondequeue
    await create().wait(codec,3,()=>codec.flushes ? 3 : 0)
    assert.equal(codec.flushes,1)
    assert.equal(getEventListeners(codec,'dequeue').length,0)
  }
})

test('abort and codec failure wake both queue waits and pending final flushes', async () => {
  for (const final of [false,true]) for (const cancel of [false,true]) {
    const codec = new Codec(), control = new AbortController(), queue = create(control.signal)
    codec.flush = () => new Promise(()=>{})
    const wait = queue.wait(codec,3,()=>0,final)
    if (cancel) control.abort(new Error('cancelled'))
    else queue.fail()
    await assert.rejects(wait,cancel ? /cancelled/ : /incomplete/)
    assert.equal(getEventListeners(codec,'dequeue').length,0)
    assert.equal(getEventListeners(control.signal,'abort').length,0)
  }
})

test('missing output and failed flushes prevent a successful save', async () => {
  for (const flush of [async()=>{},async()=>{throw Error('codec error')},()=>{throw Error('closed')}]) {
    const codec = new Codec(), queue = create()
    codec.flush = flush
    await assert.rejects(queue.wait(codec,2,()=>1,true),/incomplete/)
    assert.equal(queue.failed,true)
  }
})
