import test from 'node:test'
import assert from 'node:assert/strict'
import {stepValue} from '../../src/ui/stepValue.ts'

test('numeric repeat ticks clamp, preserve decimal steps, and stop at bounds',()=>{
 assert.equal(stepValue(52,1,1,8,400),53)
 assert.equal(stepValue(400,1,1,8,400),400)
 assert.equal(stepValue(8,-1,1,8,400),8)
 assert.equal(stepValue(23.9,1,.1,-24,24),24)
 assert.equal(stepValue(23.95,1,.1,-24,24),24)
 assert.equal(stepValue(-23.9,-1,.1,-24,24),-24)
 assert.equal(stepValue(96,1,1,0,100,true),100)
 assert.equal(stepValue(0,-1,1,0,100,true),0)
 assert.equal(stepValue(1.2,-1,.05,0,5),1.15)
})
