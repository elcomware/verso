import assert from 'node:assert/strict'
import test from 'node:test'
import {gainReadout,panReadout} from '../../src/features/video/mixerReadout.ts'
test('Gain is an actual relative multiplier with no invented positive dB boost',()=>{
  assert.equal(gainReadout(0,false),'0% (−∞ dB)')
  assert.equal(gainReadout(1,false),'100% (0 dB)')
  assert.equal(gainReadout(.5,false),'50% (−6 dB)')
  assert.equal(gainReadout(.65,false),'65% (−3.7 dB)')
  assert.equal(gainReadout(.65,true),'65% (−3,7 dB)')
})
test('Real balance direction and numeric value have localized readable descriptions',()=>{
  assert.deepEqual(panReadout(-.5,false),{short:'L 50',spoken:'Left 50%'})
  assert.deepEqual(panReadout(.75,true),{short:'D 75',spoken:'Droite 75%'})
  assert.deepEqual(panReadout(0,false),{short:'C',spoken:'Center'})
})
