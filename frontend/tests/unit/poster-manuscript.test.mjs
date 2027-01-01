import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {posterVisualLayers} from '../../src/features/editor/posterManuscript.ts'
const divider=['Divider','Séparateur']
test('actual Coastal Forms has three design backdrops but six real writing layers',()=>{
  const project=JSON.parse(readFileSync(new URL('../../../assets/builtin/starters/posters/showcase-coastal-forms/project.json',import.meta.url),'utf8'))
  const page=project.pages[0],original=structuredClone(page)
  assert.deepEqual(posterVisualLayers(page,divider).map(l=>l.name),['Coastal portrait','Lower gradient','Title shading'])
  assert.equal(page.layers.filter(l=>l.kind==='text').length,6)
  assert.deepEqual(page,original)
})
test('inline photos, text, writing dividers and hidden objects stay distinct',()=>{
  const page={logo:'none',layers:[
    {id:'picture',kind:'image',x:.09,y:.2,w:.82,h:.24},
    {id:'backdrop',kind:'image',x:0,y:0,w:1,h:1},
    {id:'heading',kind:'text'},
    {id:'brand',kind:'brand'},
    {id:'divider-a',kind:'line'},
    {id:'divider-b',kind:'line',name:'Séparateur'},
    {id:'hidden',kind:'box',hidden:true},
    {id:'decoration',kind:'box'},
    {id:'visual-line',kind:'line'},
  ]}
  assert.deepEqual(posterVisualLayers(page,divider).map(l=>l.id),['backdrop','decoration','visual-line'])
})
