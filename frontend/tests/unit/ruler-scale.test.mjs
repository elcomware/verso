import test from 'node:test'
import assert from 'node:assert/strict'
import {rulerScale,rulerPixelsPerUnit,validRulerPpi} from '../../src/features/editor/rulerScale.ts'

test('ruler intervals measure authored dimensions independently of screen and zoom',()=>{
  for(const [total,screen] of [[1080,432],[1350,540],[1920,997.5],[900,1001],[1600,347.125],[4096,16384]]){
    for(const [unit,major,ppi] of [['px',200,96],['percent',10,96],['cm',1,100],['in',.5,300],['mm',5,144]]){
      const unitPx=rulerPixelsPerUnit(unit,total,ppi)
      const s=rulerScale(total,screen,unit,major,ppi)
      assert.equal(s.major,major)
      assert.ok(Math.abs(s.majorPixels-major*unitPx*screen/total)<1e-8)
      assert.ok(Math.abs(s.minorPixels*5-s.majorPixels)<1e-9)
      for(const l of s.labels){
        assert.ok(Math.abs(l.offset-l.value*unitPx*screen/total)<1e-7)
        assert.ok(l.offset<screen+1e-8)
      }
    }
  }
  assert.equal(validRulerPpi(0),false)
  assert.equal(validRulerPpi(1201),false)
  assert.equal(validRulerPpi(300),true)
})
test('fine intervals retain real exact divisions while labels skip overlap',()=>{
  const s=rulerScale(4096,128,'px',1,96)
  assert.equal(s.major,1)
  assert.equal(s.majorPixels,128/4096)
  assert.ok(s.labels.length<=3)
  assert.ok(s.labels.every(l=>Number.isInteger(l.value)))
})
