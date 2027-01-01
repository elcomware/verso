import test from 'node:test'
import assert from 'node:assert/strict'
import { boardFit, boardInfo, backgroundInfo } from '../../src/features/canvas/boardView.ts'

test('Desktop fit reserves caption space without changing responsive/mobile fit',()=>{
  assert.equal(boardFit({width:930,height:740},.8,true),548.8000000000001)
  assert.equal(boardFit({width:930,height:740},.8,false),574.4)
  assert.equal(boardFit({width:390,height:700},.8,false),358)
  assert.equal(boardFit({width:480,height:800},.8,true),448)
  assert.equal(boardFit({width:760,height:560},.8,true,true),412.8)
  assert.equal(boardFit({width:390,height:700},.8,false,true),358)
})
test('Page label and size use the current authored identity, not a generic reference title',()=>{
  assert.deepEqual(boardInfo(0,'Coastal Forms',1080,1350),{name:'1 · Coastal Forms',size:'1080 × 1350 px'})
  assert.deepEqual(boardInfo(3,'  ',1920,1080),{name:'4 · Page',size:'1920 × 1080 px'})
})
test('Background captions report the actual configured source or solid fill',()=>{
  assert.deepEqual(backgroundInfo({style:12,light:true,picture:''}),{kind:'solid',colour:'#ffffff'})
  assert.deepEqual(backgroundInfo({style:12,light:false,picture:'',fill:'#CA0F42'}),{kind:'solid',colour:'#CA0F42'})
  assert.deepEqual(backgroundInfo({style:12,light:true,picture:'local/photo.png'}),{kind:'photo'})
  assert.deepEqual(backgroundInfo({style:0,light:true,picture:''}),{kind:'pattern'})
})
