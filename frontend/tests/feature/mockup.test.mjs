import test from 'node:test'
import assert from 'node:assert/strict'
import { blankContent } from '../../src/features/creation/blankContent.ts'
import { newMockup } from '../../src/features/mockup/model.ts'
import { clonePage, importProject } from '../../src/features/projects/model.ts'
import { projectCategory } from '../../src/features/projects/category.ts'
import { readProject } from '../../src/features/projects/verso.ts'
import { projectInput } from '../helpers/native.mjs'

function sample(preset='website'){
  const doc=newMockup(blankContent('posters','fr',3),preset)
  const [first]=doc.pages
  const middle=clonePage(first), last=clonePage(first)
  doc.pages.push(middle,last)
  doc.mockup.start=middle.id
  for(const [n,page] of doc.pages.entries()){
    page.frame={name:'Écran '+(n+1),layout:'stack',gap:n*8}
    page.layers=[{id:'link-'+n,kind:'text',fr:'Lire',en:'Read',interaction:{
      target:doc.pages[(n+1)%3].id,role:'heading',pin:'left',hover:'dim',alt:'Chapitre '+(n+1)}}]
  }
  return doc
}

test('all mockup presets round trip and rekey a circular three-frame prototype',async()=>{
  for(const kind of ['website','mobile','desktop','free']){
    const source=sample(kind)
    const file=new File([projectInput(source).buffer],'atelier.verso')
    const {project}=await readProject(file,'open')
    assert.deepEqual(project.pages,source.pages)
    assert.equal(projectCategory(project),'mockup')
    assert.equal(project.mockup.preset,kind)
    assert.equal(project.format,source.format)
    for(const intent of ['copy','starter']){
      const {project:copy}=await readProject(file,intent)
      assert.equal(copy.mockup.start,copy.pages[1].id)
      copy.pages.forEach((p,n)=>{
        assert.notEqual(p.id,source.pages[n].id)
        assert.notEqual(p.layers[0].id,source.pages[n].layers[0].id)
        assert.equal(p.layers[0].interaction.target,copy.pages[(n+1)%3].id)
      })
    }
  }
})

test('page copies remap self links without changing source or shared destinations',()=>{
  const doc=sample()
  const page=doc.pages[1]
  page.layers.push({id:'self',kind:'box',interaction:{target:page.id}})
  const copy=clonePage(page)
  assert.equal(copy.layers[1].interaction.target,copy.id)
  assert.equal(page.layers[1].interaction.target,page.id)
  assert.equal(copy.layers[0].interaction.target,doc.pages[2].id)
})

test('invalid prototype fields are rejected, missing links stay repairable',()=>{
  for(const patch of [
    p=>p.mockup.start='/etc',
    p=>p.mockup.preset='custom',
    p=>p.contentType='poster',
    p=>p.videoProject=true,
    p=>p.pages[0].frame.gap=241,
    p=>p.pages[0].layers[0].interaction.target='https://example.org',
    p=>p.pages[0].layers[0].interaction.role='script',
  ]){
    const doc=sample()
    patch(doc)
    assert.throws(()=>importProject(JSON.stringify(doc)))
  }
  const doc=sample()
  doc.pages.splice(1,1)
  assert.equal(importProject(JSON.stringify(doc)).mockup.start,doc.mockup.start)
})
