import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { validLayers } from '../../src/features/layers/layers.ts'
import { grips } from '../../src/features/canvas/geometry.ts'
import {
  captureLayers, groupInsert, lockGroup, moveFolder, removeGroup, removeLayer,
} from '../../src/features/layers/layerFolders.ts'
import { arrangeGroup, groupContents, layerGroup, scaleGroup } from '../../src/features/layers/layerGroupGeometry.ts'

function fixture() {
  const doc = createProject(), p = doc.pages[0]
  const pieces = [
    { id:'bg', kind:'box', x:0.1, y:0.1, w:0.8, h:0.6 },
    { id:'tag', kind:'ellipse', x:0.25, y:0.25, w:0.1, h:0.1 },
    { id:'text', kind:'text', x:0.4, y:0.3, w:0.3, en:'Open', fr:'Ouvert', size:40, tracking:2,
      runs:{ en:[{from:0,to:1,bold:true,ink:'#648912'}] } },
  ]
  const outside = {id:'other',kind:'line',x:0.1,y:0.9,w:0.25,h:0.01}
  p.layers = [...groupInsert(pieces, 'Content'),outside]
  const key = p.layers[0].folderId
  const scene = () => ({
    w:1000,h:1200,
    items:p.layers.map(l => ({
      l, x:l.x*1000, y:l.y*1200, w:l.w*1000, h:l.h ? l.h*1200 : 50,
      nominal:l.size ?? 24, tracking:l.tracking ?? 0, align:'left', size:l.size ?? 24,
    })),
  })
  const group = () => layerGroup(scene(), p.layers[0])
  return {doc, p, pieces, outside, key, scene, group}
}

test('compound insertion, member insertion, whole lock and removal survive a portable round trip', () => {
  const {doc,p,key,outside,pieces,group} = fixture()
  assert.equal(group().items.length,3)
  assert.deepEqual(p.layers.slice(0,3).map(l => l.folderName), ['Content','Content','Content'])
  assert.notEqual(groupInsert(pieces,'Content')[0].folderId,key)
  const added = groupInsert([{ ...pieces[1], id:'extra' }], 'New name', group().layer)
  assert.equal(added[0].folderId,key)
  assert.equal(added[0].folderName,'Content')
  p.layers.push(...added)
  p.layers = lockGroup(p,key,true)
  assert.equal(group().locked,true)
  assert.ok(p.layers.filter(l => l.folderId === key).every(l => l.locked))
  assert.equal(removeGroup(p,key),p.layers)
  assert.equal(p.layers[3],outside)
  const restored = importProject(JSON.stringify(doc))
  assert.deepEqual(restored.pages[0].layers,p.layers)
  p.layers = lockGroup(p,key,false)
  assert.deepEqual(removeGroup(p,key),[outside])
  p.layers = p.layers.filter(l => l !== outside)
  p.layers = removeGroup(p,key)
  assert.ok(p.layers.length > 0 && p.layers.every(l => l.hidden && !l.folderId))
  assert.ok(validLayers(p))
})

test('opposite grip remains anchored as text, spacing, shapes and distances scale together', () => {
  const {p,group,scene,outside} = fixture()
  const start = scene(), g = group()
  assert.deepEqual([g.x,g.y,g.w,g.h],[100,120,800,720])
  const nw = scaleGroup(start,g,grips[0],400,360)
  assert.deepEqual([nw[0].x,nw[0].y,nw[0].w,nw[0].h],[0.5,0.4,0.4,0.3])
  p.layers = scaleGroup(start,g,grips[4],-400,-360)
  assert.deepEqual([p.layers[0].x,p.layers[0].y,p.layers[0].w,p.layers[0].h],[0.1,0.1,0.4,0.3])
  assert.deepEqual([p.layers[2].x,p.layers[2].y,p.layers[2].size,p.layers[2].tracking],[0.25,0.2,20,1])
  assert.equal(p.layers[2].runs,start.items[2].l.runs)
  assert.equal(p.layers[3],outside)
  assert.ok(validLayers(p))
  const tiny = scaleGroup(start,g,grips[3],-5000,0)
  assert.equal(tiny[2].size,8)
  assert.ok(Math.abs(tiny[0].w - 0.16) < 1e-9)
  const max = scaleGroup(start,g,grips[4],10000,10000)
  assert.equal(max[0].x + max[0].w,1)
  assert.equal(max[2].size,45)
})

test('thin rules keep a valid thickness without preventing a container from shrinking', () => {
  const {p,group,scene} = fixture()
  const rules = [
    { id:'left', kind:'box', x:0.1, y:0.1, w:0.01, h:0.6 },
    { id:'bottom', kind:'box', x:0.1, y:0.699, w:0.8, h:0.001 },
  ]
  p.layers.push(...groupInsert(rules,'',group().layer))
  p.layers = scaleGroup(scene(),group(),grips[4],-400,-360)
  assert.deepEqual([p.layers[0].w,p.layers[0].h],[0.4,0.3])
  assert.deepEqual([p.layers[4].w,p.layers[4].x,p.layers[4].h],[0.01,0.1,0.3])
  assert.equal(p.layers[5].h,0.001)
  assert.ok(Math.abs(p.layers[5].y + p.layers[5].h - 0.4) < 1e-9)
  assert.ok(validLayers(p))
})

test('member editing leaves peers alone, preserves group identity and detaches lone copies', () => {
  const {p,group,scene,key} = fixture()
  const initial = p.layers
  p.layers = moveFolder(p,scene(),scene().items[1],{x:0.35,y:0.3},true).layers
  assert.equal(p.layers[0],initial[0])
  assert.equal(p.layers[2],initial[2])
  assert.equal(p.layers[1].folderId,key)
  assert.equal(p.layers[1].x,0.35)
  const clip = captureLayers(p,scene(),p.layers[1],true)
  assert.equal(clip.layers.length,1)
  assert.equal(clip.layers[0].folderId,undefined)
  p.layers = removeLayer(p,p.layers[1])
  assert.equal(group().items.length,2)
})

test('arrangement keeps the enclosing background, handles rotation, margins, locks and impossible layouts', () => {
  const {p,group,scene,key,outside} = fixture()
  p.layers[1].angle = 45
  assert.equal(groupContents(group()).length,2)
  const vertical = arrangeGroup(scene(),group(),'column',20,10)
  assert.equal(vertical[0],p.layers[0])
  assert.equal(vertical[3],outside)
  assert.deepEqual(vertical.map(l => l.id),p.layers.map(l => l.id))
  assert.ok(vertical[1].y < vertical[2].y)
  const grid = arrangeGroup(scene(),group(),'grid',20,10)
  assert.ok(grid[1].x < grid[2].x)
  assert.ok(validLayers({...p, layers:grid}))
  assert.equal(arrangeGroup(scene(),group(),'row',1000,1000),undefined)
  p.layers=lockGroup(p,key,true)
  assert.equal(scaleGroup(scene(),group(),grips[0],200,200),undefined)
  assert.equal(arrangeGroup(scene(),group(),'column',0,0),undefined)
})

import { inFolder, moveBranch, pathOf, withPath } from '../../src/features/layers/folderTree.ts'
import { pasteLayers, setFolder, ungroup } from '../../src/features/layers/layerFolders.ts'
import { blockLayers } from '../../src/features/editor/insertLayouts.ts'
import { formats } from '../../src/features/projects/model.ts'

test('eight levels survive portable files and invalid moves are atomic', () => {
  const { doc, p, pieces, outside } = fixture()
  const chain = Array.from({length:8}, (_, i) => ({id: 'group-' + i, name:'Étage ' + i}))
  p.layers = [withPath(pieces[0], chain), outside, withPath(pieces[2], chain)]
  assert.deepEqual(importProject(JSON.stringify(doc)).pages[0].layers, p.layers)
  const root = {layer:'bg',folder:'group-0'}
  assert.equal(moveBranch(p.layers, root, 'group-7'),undefined)
  assert.equal(moveBranch(p.layers, root, 'missing'),undefined)
  const wrapped = withPath(outside, [{id:'outside',name:'Too deep'}])
  assert.equal(moveBranch([p.layers[0],wrapped],root,wrapped.folderId),undefined)
  assert.throws(() => setFolder(p,p.layers.map(l=>l.id),'Too deep'), /eight/)
  const more = withPath(outside,[...chain,{id:'extra',name:'Nine'}])
  assert.ok(!validLayers({...p,layers:[more]}))
  const cyclic = withPath(outside,[chain[0],chain[1],chain[0]])
  assert.ok(!validLayers({...p,layers:[cyclic]}))
  const conflict = withPath(outside,chain.slice(1))
  assert.ok(!validLayers({...p,layers:[...p.layers.filter(l=>l!==outside),conflict]}))
  const inside = moveBranch(p.layers,{layer:outside.id},'group-4')
  assert.deepEqual(pathOf(inside[1]),chain.slice(0,5))
  const moved = moveBranch(inside,{layer:'bg',folder:'group-5'},'')
  assert.deepEqual(moved.map(l=>l.id),p.layers.map(l=>l.id))
  assert.deepEqual(pathOf(moved[0]),chain.slice(5))
  assert.deepEqual(pathOf(moved[2]),chain.slice(5))
  assert.equal(moved[1],inside[1])
  assert.ok(validLayers({...p,layers:moved}))
})

test('two child branches move, scale, copy and lock independently without losing either language', () => {
  const {p,scene,pieces,outside} = fixture()
  const left = {id:'left',name:'Picture and words'}, right = {id:'right',name:'Other'}
  const timing = {start:0.2,end:0.9}
  const image = {...pieces[1],kind:'image',photo:'data:image/jpeg;base64,QQ==',angle:19,
    trim:{left:.1,top:.2,right:.1,bottom:0},window:timing}
  p.layers = groupInsert([pieces[0],withPath(image,[left]),withPath(outside,[right]),withPath(pieces[2],[left])],'Parent')
  const root = p.layers[0].folderId
  const child = () => layerGroup(scene(),p.layers[1],left.id)
  assert.equal(child().items.length,2)
  assert.equal(layerGroup(scene(),p.layers[1],root).items.length,4)
  const moved = moveFolder(p,scene(),scene().items[1],{x:.35},false,child()).layers
  assert.equal(moved[0],p.layers[0])
  assert.equal(moved[2],p.layers[2])
  assert.equal(moved[1].x,.35)
  assert.equal(moved[3].x,.5)
  const scaled = scaleGroup(scene(),child(),grips[4],-30,-30)
  assert.equal(scaled[0],p.layers[0])
  assert.equal(scaled[2],p.layers[2])
  assert.ok(scaled[3].size<40)
  assert.deepEqual(scaled[1].trim,image.trim)
  assert.deepEqual(scaled[1].window,timing)
  const clip = captureLayers(p,scene(),p.layers[1],false,root)
  const copy = pasteLayers({...p,id:'another-page'},clip).layers.slice(4)
  assert.equal(pathOf(copy[1])[0].id,copy[0].folderId)
  assert.notEqual(copy[0].folderId,root)
  assert.equal(copy[1].folderId,copy[3].folderId)
  assert.notEqual(copy[1].folderId,left.id)
  assert.deepEqual(copy[3].runs,pieces[2].runs)
  assert.equal(copy[3].fr,'Ouvert')
  assert.equal(copy[3].en,'Open')
  assert.deepEqual(copy[1].trim,image.trim)
  assert.deepEqual(copy[1].window,timing)
  assert.ok(validLayers({...p,layers:copy}))
  const only = captureLayers(p,scene(),p.layers[1],false,left.id)
  assert.equal(only.layers.length,2)
  assert.equal(only.layers[0].ancestors,undefined)
  assert.ok(only.layers.every(l=>inFolder(l,left.id)))
  const renamed = setFolder(p,p.layers.map(l=>l.id),'Ensemble',root)
  assert.equal(pathOf(renamed[3])[0].name,'Ensemble')
  assert.equal(renamed[3].folderId,left.id)
  p.layers[1].locked = true
  assert.equal(moveBranch(p.layers,{layer:'tag',folder:left.id},right.id),undefined)
  assert.throws(()=>setFolder(p,p.layers.map(l=>l.id),'Blocked',root),/Unlock/)
  assert.equal(removeGroup(p,root),p.layers)
  assert.equal(ungroup(p,root),p.layers)
  assert.equal(scaleGroup(scene(),child(),grips[4],20,20),undefined)
  assert.equal(moveFolder(p,scene(),scene().items[3],{x:.5},false,child()).layers,p.layers)
})

test('bilingual photo and list, column grids and standalone blocks validate across all formats', () => {
  const {p} = fixture()
  for (const format of Object.keys(formats)) {
    for (const kind of ['briefing','aside','columns','three','article','reading','list','feature','headline']) {
      for (const rows of [1,2,3]) {
        const content = blockLayers(kind,p,format,'data:image/jpeg;base64,QQ==',
          {rows,firstWidth:40,gap:48,padding:52,marker:'bullet',align:'right'})
        const layers = groupInsert(content,'Page')
        assert.ok(validLayers({...p,layers}),kind+' / '+format)
        assert.ok(layers.every(l => l.x + l.w < 1.0001 && l.y + (l.h ?? 0) < 1.0001))
        assert.ok(layers.filter(l=>l.kind==='text').every(l=>l.fr && l.en))
        if (kind === 'briefing') {
          assert.equal(layers.length,14)
          assert.equal(new Set(layers.slice(1).map(l => l.folderId)).size,2)
          assert.ok(layers.slice(1).every(l=>l.ancestors[0].id===layers[0].folderId))
          assert.equal(layers.find(l=>l.name==='Index').fr,'•')
        }
        if (kind==='columns'||kind==='three')
          assert.equal(layers.length,1+rows*(kind==='three'?6:4))
      }
    }
  }
})

import { toggleGroupVisibility } from '../../src/features/layers/layerFolders.ts'

test('restoring a parent never reveals hidden siblings or nested groups, even on a pasted copy', () => {
  const {doc,p,pieces,scene} = fixture()
  const nested=withPath(pieces[1],[{id:'photo',name:'Image'}])
  p.layers=groupInsert([pieces[0],nested,{...pieces[2],hidden:true}],'Main')
  const key=p.layers[0].folderId
  p.layers=toggleGroupVisibility(p,'photo')
  p.layers=toggleGroupVisibility(p,key)
  assert.deepEqual(p.layers.map(l=>l.hiddenBy),[key,'photo',undefined])
  p.layers=importProject(JSON.stringify(doc)).pages[0].layers
  const clip=captureLayers(p,scene(),p.layers[1],false,key)
  const pasted=pasteLayers(p,clip).layers.slice(3)
  assert.equal(pasted[0].hiddenBy,pasted[0].folderId)
  assert.equal(pasted[1].hiddenBy,pasted[1].folderId)
  assert.ok(validLayers({...p,layers:pasted}))
  assert.ok(!validLayers({...p,layers:[{...p.layers[1],hiddenBy:'missing'}]}))
  assert.ok(!validLayers({...p,layers:[{...p.layers[1],hidden:false}]}))
  const unwrapped=ungroup(p,key)
  assert.ok(unwrapped[0].hidden && !unwrapped[0].hiddenBy)
  p.layers=toggleGroupVisibility(p,key)
  assert.deepEqual(p.layers.map(l=>l.hidden),[false,true,true])
  p.layers=toggleGroupVisibility(p,'photo')
  assert.deepEqual(p.layers.map(l=>l.hidden),[false,false,true])
  p.layers[1].locked=true
  assert.equal(toggleGroupVisibility(p,key),p.layers)
})
