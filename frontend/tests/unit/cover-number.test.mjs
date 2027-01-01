import test from 'node:test'
import assert from 'node:assert/strict'
import {coverNumberDraft,coverNumericCheckpoint} from '../../src/features/articles/coverNumber.ts'

test('Cover numeric drafts preserve previous value on empty/invalid input and exact bounded integer format',()=>{
  assert.equal(coverNumberDraft(undefined,25,0,70),25)
  assert.equal(coverNumberDraft('',25,0,70),25)
  assert.equal(coverNumberDraft('NaN',25,0,70),25)
  assert.equal(coverNumberDraft('8.6',25,0,70),9)
  assert.equal(coverNumberDraft('90',25,0,70),70)
  assert.equal(coverNumberDraft('-9',25,0,70),0)
})
test('Each held numeric control is one cover history entry, separate edits are distinct',()=>{
  const first=Symbol(),next=Symbol()
  assert.deepEqual(coverNumericCheckpoint(undefined,first),{save:true,group:first})
  assert.deepEqual(coverNumericCheckpoint(first,first),{save:false,group:first})
  assert.deepEqual(coverNumericCheckpoint(first,next),{save:true,group:next})
  assert.deepEqual(coverNumericCheckpoint(next,undefined),{save:true,group:undefined})
  assert.deepEqual(coverNumericCheckpoint(undefined,undefined),{save:true,group:undefined})
})
