import test from 'node:test'
import assert from 'node:assert/strict'
import { blankPage, createProject, importProject } from '../../src/features/projects/model.ts'
import { blockLayers } from '../../src/features/editor/insertLayouts.ts'
import { changeLayout, layoutSettings } from '../../src/features/layers/gridSettings.ts'
import { editMembers, withBackPanel, backPanel } from '../../src/features/layers/groupEdits.ts'
import { groupInsert } from '../../src/features/layers/layerFolders.ts'
import { layerGroup } from '../../src/features/layers/layerGroupGeometry.ts'

test('grid track actions preserve edited cells and each nested identity at the right location',()=>{
  for(const insert of ['column-before','column-after','row-above','row-below']){
    const page=blankPage()
    page.layers=groupInsert(blockLayers('columns',page,'square',undefined,{rows:2}),'Campaign')
    const key=page.layers[0].folderId
    const original=page.layers.slice(1)
    original[1].fr='Un aperçu'
    original[1].en='Overview'
    original[1].runs={en:[{from:0,to:2,bold:true}]}
    const before=structuredClone(page)
    const result=changeLayout(page,key,'square',{insert})
    assert.deepEqual(page,before)
    assert.ok(result.layers)
    const state=layoutSettings({...page,layers:result.layers},key)
    assert.equal(state.columns,insert.startsWith('column')?3:2)
    assert.equal(state.rows,insert.startsWith('row')?3:2)
    for(let i=0;i<4;i++){
      const row=Math.floor(i/2)+Number(insert==='row-above')
      const col=i%2+Number(insert==='column-before')
      const newCell=state.members[2+2*(row*state.columns+col)]
      const oldCell=original[1+2*i]
      for(const field of ['id','folderId','runs','fr','en'])assert.deepEqual(newCell[field],oldCell[field])
    }
    assert.deepEqual(changeLayout({...page,layers:result.layers},key,'square',{insert}),{error:'capacity'})
  }
})

test('an editable backdrop preserves paint order and identity, bulk edits respect subgroups and locks',()=>{
  const page=blankPage()
  const outside={kind:'line',id:'outside',x:.1,y:.2,w:.5,h:.01}
  const inner={kind:'text',id:'title',x:.3,y:.1,w:.4,h:.2,folderId:'child',folderName:'Headline',
    ancestors:[{id:'outer',name:'Container'}],en:'Message',fr:'Message',runs:{en:[{from:0,to:2,italic:true}]}}
  page.layers=[outside,inner]
  const scene=()=>({w:1000,h:1000,items:page.layers.map(l=>({l,x:l.x*1000,y:l.y*1000,w:l.w*1000,h:l.h*1000}))})
  const group=()=>layerGroup(scene(),inner,'outer')
  assert.equal(backPanel(group()),undefined)
  page.layers=withBackPanel(page,scene(),group(),'#112233')
  assert.equal(page.layers.length,3)
  assert.equal(page.layers[0],outside)
  assert.equal(backPanel(group()).l,page.layers[1])
  assert.equal(page.layers[2],inner)
  assert.equal(withBackPanel(page,scene(),group(),'#112233'),undefined)
  const layers=editMembers(page,'outer',{bold:true},'text')
  assert.equal(layers[0],outside)
  assert.equal(layers[1],page.layers[1])
  assert.deepEqual(layers[2],{...inner,bold:true})
  page.layers=editMembers(page,'outer',{entrance:'rise',entranceDelay:120,opacity:.75})
  assert.equal(page.layers[0],outside)
  assert.ok(page.layers.slice(1).every(l=>l.entrance==='rise'&&l.entranceDelay===120&&l.opacity===.75))
  const restored=importProject(JSON.stringify({...createProject(),pages:[page]}))
  assert.deepEqual(restored.pages[0].layers,page.layers)
  page.layers[2].locked=true
  assert.equal(editMembers(page,'outer',{opacity:.5}),undefined)
})
