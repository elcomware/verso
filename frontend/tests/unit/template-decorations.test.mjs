import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decorations, validLayers } from '../../src/features/layers/layers.ts'
import { importProject, createProject, blankPage } from '../../src/features/projects/model.ts'
import { parts, buildPart } from '../../src/features/creative/parts.ts'
import { neutral, contrast } from '../../src/features/brand/brand.ts'
import { selectionPaints, replaceGroupPaint } from '../../src/features/layers/selectionPaint.ts'

const load = name => JSON.parse(readFileSync(new URL('../../src/features/creative/assets/' + name + '.json', import.meta.url), 'utf8'))
const newParts = ['pinstripe','pennant','arc','spark','ticket','rosette','rail','port','current','echo']
const make = (key, n, brand) => buildPart(parts.find(p => p.key===key), 'square', false, n, undefined, false, brand)

test('carousel decorations are native colour layers and the only remaining image slots are for photos', () => {
  const pages = [...load('violet'), ...load('coral'), ...load('indigo'),
    {...blankPage(), layers:newParts.flatMap(key=>make(key))}]
  const seen = new Set()
  const refs = []
  for (const page of pages) {
    for (const l of page.layers) {
      if (l.kind === 'image') {
        refs.push(l.photo)
        l.photo = 'data:image/jpeg;base64,AA=='
      }
      if (l.decoration) {
        seen.add(l.decoration)
        assert.equal(l.kind, 'box')
        assert.match(l.ink, /^#[0-9a-f]{6}$/i)
        assert.equal(l.photo, undefined)
        l.ink = '#194ceb'
        if (l.elementPaper) l.elementPaper = '#a20396'
      }
    }
    assert.equal(validLayers(page), true)
  }
  assert.deepEqual(refs, ['violet-6','beauty-1','beauty-2','beauty-3',
    'english-listening','english-goals','english-conversation','english-conversation','english-progress'])
  assert.deepEqual(seen, new Set(decorations))
  const reopened = importProject(JSON.stringify({...createProject(), format:'square', pages}))
  assert.deepEqual(reopened.pages.map(p=>p.layers),pages.map(p=>p.layers))
})

test('allow only known shape recipes and centre tints on their intended layers', () => {
  const valid = props => validLayers({layers:[{id:'layer',kind:'box',decoration:'panel',...props}]})
  for (const decoration of decorations) assert.ok(valid({decoration}))
  assert.ok(valid({elementPaper:'#067acc'}))
  assert.ok(valid({decoration:'capsule',elementPaper:'#890370'}))
  assert.ok(valid({decoration:'current',elementPaper:'#890370'}))
  for (const invalid of [
    {decoration:'unknown'}, {decoration:[]}, {decoration:null}, {decoration:''}, {decoration:1},
    {kind:'ellipse'}, {kind:'text'}, {kind:'element',elementId:1,ink:'#ffffff'}, {elementId:2},
    {decoration:'footer',elementPaper:'#ffffff'}, {elementPaper:'red'}, {elementPaper:0},
    {photoShade:true}, {zoom:2}, {photo:'data:image/jpeg;base64,AA=='},
    {paths:[]}, {svg:'data'}, {gradient:{}}, {d:'M0 0'},
  ]) assert.equal(valid(invalid),false,JSON.stringify(invalid))
})

test('all reusable carousel parts retain editable children on save, with fresh IDs and legible labels',()=>{
  for(const key of newParts){
    const a=make(key,3),b=make(key,125)
    assert.ok(a.some(l=>l.decoration===key),key)
    assert.ok(validLayers({layers:[...a,...b]}),key)
    assert.ok(a.every(l=>!l.photo&&!l.libraryPack),key)
    if(key==='pennant'||key==='rail'){
      assert.equal(a.at(-1).en,'03')
      assert.equal(b.at(-1).fr,'125')
      for(const accent of ['#ffffff','#000000','#6a7891','#3583db']){
        const layers=make(key,12,{...neutral,accent})
        assert.ok(contrast(layers.at(-2).ink,layers.at(-1).ink)>=4.5)
      }
    }
  }
})

test('the current has two independent editable gradient stops, including when reflected',()=>{
  const layers=make('current')
  Object.assign(layers[0],{mirrorX:true,mirrorY:true})
  const samples=layers.map(l=>({l,ink:l.ink}))
  const colours=selectionPaints(samples,true)
  assert.equal(colours.length,2)
  const changed=replaceGroupPaint(layers,samples,colours.find(c=>c.targets[0].field==='elementPaper'),'#12d6c3')
  assert.ok(validLayers({layers:changed}))
  assert.equal(changed[0].ink,layers[0].ink)
  assert.equal(changed[0].elementPaper,'#12d6c3')
  assert.notEqual(layers[0].elementPaper,'#12d6c3')
})
