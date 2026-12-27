import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../src/model.ts'
import { validLayers } from '../src/layers.ts'
import { grips } from '../src/geometry.ts'
import {
  captureLayers, groupInsert, lockGroup, moveFolder, removeGroup, removeLayer,
} from '../src/layerFolders.ts'
import { arrangeGroup, groupContents, layerGroup, scaleGroup } from '../src/layerGroupGeometry.ts'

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
