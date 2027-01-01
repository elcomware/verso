import test from 'node:test'
import assert from 'node:assert/strict'
import { settingResults } from '../../src/features/editor/settingIndex.ts'

const sections = (kind, query, properties = {}, video = true) =>
  settingResults({kind, id:'selected', ...properties}, video, false, query).map(r=>r.section)

test('Command search offers only controls available on the selected object', () => {
  assert.deepEqual(sections('box','corner radius'),['Shape'])
  assert.deepEqual(sections('line','corner radius'),[])
  assert.deepEqual(sections('line','arrow'),['Shape'])
  assert.deepEqual(sections('text','font size'),['Typography'])
  assert.deepEqual(sections('element','font size'),[])
  assert.deepEqual(sections('image','mask'),['Crop'])
  assert.deepEqual(sections('box','gradient'),['Finish'])
  assert.deepEqual(sections('box','gradient',{outlineOnly:true}),[])
  assert.deepEqual(sections('element','send to back'),['Stack order'])
  assert.deepEqual(sections('text','   '),[])
})

test('Both spellings, translated names, accents and motion permissions work in search', () => {
  assert.deepEqual(sections('box','layer color'),sections('box','layer colour'))
  assert.deepEqual(sections('box','layer color'),['Fill'])
  assert.deepEqual(settingResults({id:'box',kind:'box'},true,true,'degrade'),[
    {name:'Dégradé et motif',section:'Finish',tab:'Appearance'},
  ])
  assert.deepEqual(sections('text','camera'),['Animation'])
  assert.deepEqual(sections('text','camera',{},false),[])
})

test('Inspector commands land on the type or photo tab for the selected layer', () => {
  const photo={id:'picture',kind:'image'}
  assert.deepEqual(settingResults(photo,true,false,'focal point'),[
    {name:'Focal point',section:'Focus',tab:'Photo'},
  ])
  assert.deepEqual(settingResults(photo,true,true,'recadrer par bord'),[
    {name:'Recadrer par bord',section:'Edges',tab:'Photo'},
  ])
  assert.deepEqual(sections('text','focal point'),[])
  assert.deepEqual(settingResults({id:'heading',kind:'text'},true,false,'font size'),[
    {name:'Typography',section:'Typography',tab:'Type'},
  ])
})

test('Text box width mode is discoverable in both languages, only for text layers', () => {
  assert.deepEqual(settingResults({kind:'text',id:'title'},false,false,'auto width'),[
    {name:'Text box',section:'Text box',tab:'Type'},
  ])
  assert.deepEqual(settingResults({kind:'text',id:'title'},true,true,'largeur fixe'),[
    {name:'Zone de texte',section:'Text box',tab:'Type'},
  ])
  assert.deepEqual(sections('image','auto width'),[])
})

test('Glyph outline search is distinct from frame border',()=>{
  assert.deepEqual(settingResults({kind:'text',id:'title'},false,false,'glyph outline width'),[
    {name:'Outline',section:'Text outline',tab:'Appearance'},
  ])
  assert.deepEqual(settingResults({kind:'text',id:'title'},false,true,'contour des lettres'),[
    {name:'Contour du texte',section:'Text outline',tab:'Appearance'},
  ])
  assert.deepEqual(sections('box','glyph outline'),[])
})


test('colour filter and glow commands land on real applicable controls',()=>{
  assert.deepEqual(sections('image','photo filter'),['Colour filters'])
  assert.deepEqual(sections('text','photo filter'),[])
  assert.deepEqual(sections('text','glow'),['Shadow'])
  assert.deepEqual(settingResults({id:'photo',kind:'image'},true,true,'filtre couleur'),
    [{name:'Filtres de couleur',section:'Colour filters',tab:'Photo'}])
})
