import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fitEditableCopy} from '../../src/features/projects/fitEditableCopy.ts'
import {validLayers} from '../../src/features/layers/layers.ts'
import {formatInfo} from '../../src/features/projects/formats.ts'

const photo= 'data:image/jpeg;base64,'+readFileSync(new URL('../../../assets/builtin/images/studio/arch.jpg',import.meta.url)).toString('base64')
const art={style:12,picture:'',logo:'none',fill:'#F5F1E4',layers:[
  {kind:'image',id:'photo',photo,x:0,y:0,w:1,h:1,photoFit:'fill',locked:true},
  {kind:'text',id:'heading',en:'Coastal',fr:'Formes',x:.12,y:.4,w:.7,size:100,tracking:-8,align:'left'}
]}
const source={format:'portrait',contentType:'poster',pages:[art]}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)

test('uniform editable fit maps the whole page without mutating its source',()=>{
  const original=structuredClone(source)
  for(const format of ['square','landscape','story','custom-1280x800']){
    const result=fitEditableCopy(source,{...source,format})
    assert.ok(result,format)
    const [sw,sh]=formatInfo(source.format),[dw,dh]=formatInfo(format)
    const factor=Math.min(dw/sw,dh/sh)
    const [photo,text]=result.pages[0].layers
    near(photo.x*dw,(dw-sw*factor)/2);near(photo.y*dh,(dh-sh*factor)/2)
    near(photo.w*dw,sw*factor);near(photo.h*dh,sh*factor)
    near(text.x*dw,(dw-sw*factor)/2+.12*sw*factor)
    near(text.w*dw,.7*sw*factor)
    const physicalFont=(l,w,h)=>l.size*Math.min(1,1.08*h/w)*w/1080
    near(physicalFont(text,dw,dh),physicalFont(art.layers[1],sw,sh)*factor)
    near(text.tracking*dw/1080,-8*sw*factor/1080)
    assert.equal(text.en,'Coastal');assert.equal(text.fr,'Formes');assert.ok(photo.locked)
    assert.deepEqual(photo.photo,art.layers[0].photo)
    assert.ok(validLayers(result.pages[0]))
  }
  assert.deepEqual(source,original)
})

test('fit refuses legacy, auto-width, complex effects and unrepresentable small layers',()=>{
  for(const change of [
    {style:5},{background:{kind:'solid'}},{edition:'indigo-wave'},{containers:[{}]},{copyOverrides:{}},{layers:undefined},
    {layers:[{...art.layers[1],w:undefined}]},{layers:[{...art.layers[1],shadow:'small'}]},
    {layers:[{...art.layers[1],w:.01}]},{layers:[{...art.layers[0],x:.1}]},{layers:[{...art.layers[1],angle:45}]},
  ]){
    const p={...source,pages:[{...art,...change}]}
    assert.equal(fitEditableCopy(p,{...p,format:'square'}),undefined)
  }
  assert.equal(fitEditableCopy({...source,videoProject:true},{...source,format:'square'}),undefined)
  assert.equal(fitEditableCopy(source,source),undefined)
})

test('actual bilingual Coastal Forms starter supports uniform square and landscape copies',()=>{
  const project=JSON.parse(readFileSync(new URL('../../../assets/builtin/starters/posters/showcase-coastal-forms/project.json',import.meta.url),'utf8'))
  for(const format of ['square','landscape']){
    const result=fitEditableCopy(project,{...project,format})
    assert.ok(result)
    assert.ok(result.pages.every(validLayers))
    assert.equal(result.pages[0].layers.length,project.pages[0].layers.length)
    const copy=result.pages[0].layers.find(l=>l.en==='Coastal')
    assert.equal(copy.fr,'Formes')
  }
})
