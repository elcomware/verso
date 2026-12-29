import assert from 'node:assert/strict'
import test from 'node:test'
import { beginPreview, scheduleAutosave } from '../../src/features/canvas/gestureSave.ts'

test('pending typing survives overlapping previews and saves once after cancellation', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  let writes=0
  const cancel=scheduleAutosave(async()=>{writes++})
  t.after(cancel)
  t.mock.timers.tick(649)
  const first=beginPreview()
  const second=beginPreview()
  t.after(first)
  t.after(second)
  t.mock.timers.tick(1)
  first()
  first()
  for(let i=0;i<12;i++) t.mock.timers.tick(125)
  assert.equal(writes,0)
  second()
  t.mock.timers.tick(125)
  t.mock.timers.tick(1000)
  assert.equal(writes,1)
})

test('committed drop replaces the pending save with its new coordinates', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const saved=[]
  const cancel=scheduleAutosave(async()=>{saved.push('old')})
  const done=beginPreview()
  t.after(done)
  t.mock.timers.tick(650)
  done()
  cancel()
  scheduleAutosave(async()=>{saved.push('new')})
  t.mock.timers.tick(1000)
  assert.deepEqual(saved,['new'])
})
