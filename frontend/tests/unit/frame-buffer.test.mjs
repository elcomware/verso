import assert from 'node:assert/strict'
import test from 'node:test'
import { copyPixels, frameBuffer, interactionScale } from '../../src/features/canvas/frameBuffer.ts'

function canvas() {
  const calls = []
  const ctx = {
    globalCompositeOperation: 'source-over',
    drawImage: (...args) => calls.push(['copy', ctx.globalCompositeOperation, ...args]),
    clearRect: (...args) => calls.push(['clear', ...args]),
  }
  return { calls, width: 800, height: 1000, getContext: () => ctx }
}

test('partial restore never erases neighbouring art or copies pixels from the wrong size', () => {
  const board = canvas(), source = canvas()
  const area = { x: 15, y: 20, w: 66, h: 45 }
  copyPixels(board, source, area)
  assert.deepEqual(board.calls, [
    ['clear',15,20,66,45],
    ['copy','source-over',source,15,20,66,45,15,20,66,45],
  ])
  board.width = 1080
  copyPixels(board, source, area)
  assert.deepEqual(board.calls.at(-1), ['copy','copy',source,0,0])
  assert.equal(board.getContext().globalCompositeOperation, 'source-over')
  assert.equal(board.width, source.width)
})

test('rapid edits reuse one scratch canvas and skip queued stale revisions', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const board = canvas(), created = []
  globalThis.document = { createElement() {
    const c = canvas()
    created.push(c)
    return c
  } }
  t.after(() => { delete globalThis.document })
  const frames = frameBuffer()
  let finish
  const renders = []
  const tick = () => new Promise(resolve => setImmediate(resolve))
  frames.submit(c => new Promise(done => { finish = done }), () => board, assert.fail)
  const submit = i => frames.submit(async c => { renders.push(i) }, () => board, assert.fail)
  submit(2)
  submit(3)
  assert.equal(created.length, 1)
  finish()
  await tick()
  assert.deepEqual(renders, [3])
  assert.equal(board.calls.length, 1)
  submit(4)
  await tick()
  assert.equal(created.length, 1)
  assert.equal(board.calls.length, 2)
  t.mock.timers.tick(1200)
  assert.equal(created[0].width, 0)
  const cancel = submit(5)
  cancel()
  await tick()
  assert.equal(created.length, 2)
  assert.equal(created[1].width, 0)
  assert.equal(board.calls.length, 2)
  submit(6)
  await tick()
  frames.clear()
  assert.equal(created[2].width, 0)
  assert.equal(board.calls.length, 3)
})

test('starting a preview drops queued renders and retires an in-flight editor buffer after decode', async t => {
  const board = canvas(), scratch = canvas(), frames = frameBuffer()
  globalThis.document = { createElement: () => scratch }
  t.after(() => { delete globalThis.document })
  let finish, queued = false
  frames.submit(() => new Promise(resolve => { finish = resolve }), () => board, assert.fail)
  frames.submit(async () => { queued = true }, () => board, assert.fail)
  frames.clear()
  // An active painter still owns these pixels until the pending decode returns.
  assert.equal(scratch.width, 800)
  finish()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(scratch.width, 0)
  assert.equal(queued, false)
  assert.deepEqual(board.calls, [], 'A stale editor render replaced a live preview')
})

test('interactive backing stores respect zoom, density and the pixel ceiling', () => {
  assert.equal(interactionScale(1080, 1350, 270, 2), 0.5)
  assert.equal(interactionScale(512, 512, 640, 3), 1)
  assert.equal(interactionScale(4096, 64, 0, 1), 1 / 64)
  const scale = interactionScale(4096, 4096, 1400, 2)
  assert.ok(Math.abs((scale * 4096) ** 2 - 1600000) < 1)
})
