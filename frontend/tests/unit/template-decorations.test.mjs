import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decorations, validLayers } from '../../src/features/layers/layers.ts'
import { importProject, createProject } from '../../src/features/projects/model.ts'

const load = name => JSON.parse(readFileSync(new URL('../../src/features/creative/assets/' + name + '.json', import.meta.url), 'utf8'))

test('carousel decorations are native colour layers and the only remaining image slots are for photos', () => {
  const pages = [...load('violet'), ...load('coral'), ...load('indigo')]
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
  for (const invalid of [
    {decoration:'unknown'}, {decoration:[]}, {decoration:null}, {decoration:''}, {decoration:1},
    {kind:'ellipse'}, {kind:'text'}, {kind:'element',elementId:1,ink:'#ffffff'}, {elementId:2},
    {decoration:'footer',elementPaper:'#ffffff'}, {elementPaper:'red'}, {elementPaper:0},
    {photoShade:true}, {zoom:2}, {photo:'data:image/jpeg;base64,AA=='},
    {paths:[]}, {svg:'data'}, {gradient:{}}, {d:'M0 0'},
  ]) assert.equal(valid(invalid),false,JSON.stringify(invalid))
})
