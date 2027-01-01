import test from 'node:test'
import assert from 'node:assert/strict'
import {nextFlatTab} from '../../src/ui/flatTabKeys.ts'

test('Arrow keys wrap from actual focus and handle an unselected inspector',()=>{
  assert.equal(nextFlatTab(4,0,'ArrowLeft'),3)
  assert.equal(nextFlatTab(4,3,'ArrowRight'),0)
  assert.equal(nextFlatTab(4,-1,'ArrowLeft'),3)
  assert.equal(nextFlatTab(4,-1,'ArrowRight'),0)
  assert.equal(nextFlatTab(4,2,'Home'),0)
  assert.equal(nextFlatTab(4,1,'End'),3)
  assert.equal(nextFlatTab(0,-1,'Home'),-1)
  assert.equal(nextFlatTab(4,2,'Tab'),-1)
})
