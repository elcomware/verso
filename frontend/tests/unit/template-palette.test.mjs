import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pageColours, templateColours } from '../../src/features/brand/templatePalette.ts'
import { neutral, contrast, mix } from '../../src/features/brand/brand.ts'
import { flow } from '../../src/features/creative/flow.ts'
import { parts, buildPart } from '../../src/features/creative/parts.ts'
import { importProject, createProject } from '../../src/features/projects/model.ts'

const garden={...neutral,name:'Garden',ink:'#103e31',paper:'#fffaf1',accent:'#a22b3d'}
const studio={...neutral,name:'Studio',ink:'#15141b',paper:'#f8f7fa',accent:'#f9d743'}
const violet=()=> {
  const pages=JSON.parse(readFileSync(new URL('../../src/features/creative/assets/violet.json',import.meta.url),'utf8'))
  for (const p of pages) for(const layer of p.layers){
    layer.libraryPack='Violet Grid'
    if(layer.photo)layer.photo='data:image/jpeg;base64,AA=='
  }
  return {...createProject(),format:'square',pages}
}
const item=(p,id)=>p.layers.find(l=>l.id===id)
test('branded copies survive reopening, recolour again and leave original and custom values intact',()=>{
  const doc=violet(),snapshot=structuredClone(doc)
  assert.equal(templateColours(doc,null),doc)
  const copy=importProject(JSON.stringify(templateColours(doc,garden)))
  assert.deepEqual(doc,snapshot)
  const pg=copy.pages[0]
  assert.equal(item(pg,'button').ink,garden.accent)
  assert.equal(item(pg,'header').elementPaper,mix(garden.ink,garden.accent,.33))
  item(pg,'title').ink='#dd4808'
  item(pg,'button').locked=true
  const revised=pageColours(pg,studio)
  assert.equal(item(revised,'header').elementPaper,mix(studio.ink,studio.accent,.33))
  assert.equal(item(revised,'button').ink,garden.accent)
  assert.equal(item(revised,'title').ink,'#dd4808')
  item(pg,'title').locked=true
  assert.equal(pageColours(pg,studio),pg)
})
test('reusable components can take brand colours or a single custom fill',()=>{
  const part=parts.find(p=>p.key==='number')
  for(const [b,override] of [[garden],[studio],[studio,'#3f2183']]){
    const [badge,text]=buildPart(part,'square',false,42,override,false,b)
    assert.equal(badge.ink,override??b.accent)
    assert.ok(contrast(badge.ink,text.ink)>=4.5)
    assert.equal(text.en,'42')
  }
})
test('process templates keep timeline and copy when switching between dark and bright accents',()=>{
  for(const type of ['video','diagram','infographic']){
    const source=flow(type,'fr')
    const dark=templateColours(source,garden)
    const light=templateColours(dark,studio)
    for (const [doc,b] of [[dark,garden],[light,studio]]){
      const pg=doc.pages[0], original=source.pages[0]
      assert.equal(pg.fill,b.paper)
      assert.deepEqual(pg.timing,original.timing)
      assert.deepEqual(pg.fr,original.fr)
      assert.deepEqual(pg.layers.map(l=>l.window),original.layers.map(l=>l.window))
      const numbers=pg.layers.filter(l=>l.kind==='text'&&/^0[123]$/.test(l.en))
      assert.equal(numbers.length,3)
      for (const number of numbers) {
        const bg=pg.layers[pg.layers.indexOf(number)-1]
        assert.ok(contrast(number.ink,bg.ink)>=4.5)
      }
    }
  }
})
