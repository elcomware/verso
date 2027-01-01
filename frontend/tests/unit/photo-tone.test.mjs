import test from 'node:test'
import assert from 'node:assert/strict'
import {validLayers} from '../../src/features/layers/layers.ts'
import {toneKeys,neutralTone,photoTonePresets,activePhotoTone,validPhotoTone} from '../../src/features/layers/photoTone.ts'
import {toneCurves,applyPhotoTone} from '../../src/features/rendering/photoTone.ts'

test('photo-only integer adjustment settings have a bounded domain',()=>{
  const image={id:'image',kind:'image',photo:'data:image/jpeg;base64,QQ=='}
  const valid=tone=>validLayers({layers:[{...image,tone}]})
  assert.ok(valid(undefined))
  for(const key of toneKeys){
    for(const n of [-100,0,100])assert.ok(valid({...neutralTone,[key]:n}))
    for(const n of [-101,.2,null,101,Infinity,NaN])assert.equal(valid({...neutralTone,[key]:n}),false)
  }
  assert.equal(valid({}),false)
  assert.equal(valid({...neutralTone,blur:0}),false)
  assert.equal(validLayers({layers:[{id:'box',kind:'box',tone:neutralTone}]}),false)
})
test('neutral tones leave every level unchanged, warmth shifts red and blue without affecting opacity',()=>{
  for(const values of Object.values(toneCurves(neutralTone)))values.forEach((value,i)=>assert.equal(value,i))
  const data=new Uint8ClampedArray([128,128,128,123,40,60,70,0])
  const context={canvas:{width:2,height:1},getImageData:()=>({data}),putImageData:()=>{}}
  applyPhotoTone(context,{...neutralTone,warmth:50})
  assert.ok(data[0]>128&&data[2]<128)
  assert.equal(data[1],128)
  assert.deepEqual([...data.slice(3)],[123,40,60,70,0])
  assert.ok(toneCurves({...neutralTone,highlights:-50}).red[230]<230)
  assert.ok(toneCurves({...neutralTone,shadows:45}).blue[17]>17)
})


test('photo presets are real non-destructive tone recipes, not separate filters',()=>{
  const selected=photoTonePresets.filter(p=>p.tone)
  assert.equal(activePhotoTone(undefined).key,'original')
  const curves=new Set()
  for(const preset of selected){
    assert.ok(validPhotoTone(preset.tone))
    assert.equal(activePhotoTone({...preset.tone}).key,preset.key)
    const data=toneCurves(preset.tone)
    const fingerprint=JSON.stringify([...data.red,...data.green,...data.blue])
    assert.notEqual(fingerprint,JSON.stringify(Object.values(toneCurves(neutralTone)).flatMap(curve=>[...curve])))
    curves.add(fingerprint)
  }
  assert.equal(curves.size,selected.length)
  assert.equal(activePhotoTone({...photoTonePresets[1].tone,exposure:7}),undefined)
})
