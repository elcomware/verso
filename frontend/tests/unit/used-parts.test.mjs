import test from 'node:test'
import assert from 'node:assert/strict'
import { blankPage } from '../../src/features/projects/model.ts'
import { pageForSize } from '../../src/features/projects/copyVariants.ts'
import { withPath, pathOf } from '../../src/features/layers/folderTree.ts'
import { validLayers } from '../../src/features/layers/layers.ts'
import { usedParts, reusePart } from '../../src/features/layers/partIndex.ts'

function fixture() {
  const source = blankPage()
  source.en.title = 'Read'
  source.fr.title = 'Lire'
  source.copyOverrides = { square: { fr: { title: { value: 'Lisez', runs: [{ from: 1, to: 3, italic: true }] } } } }
  const header = { id: 'group', name: 'Card' }
  const child = { id: 'child', name: 'Story' }
  source.layers = [
    withPath({ id:'a', kind:'element', elementId:195, ink:'#445566', elementPaper:'#ABCDEF' }, [header]),
    withPath({ id:'b', kind:'text', name:'Title', field:'title', align:'center',
      runs:{ en:[{ from:0, to:4, bold:true }] } }, [header, child]),
    withPath({ id:'c', kind:'image', name:'Picture', trim:{left:0, right:.1, top:.01, bottom:.2},
      photo:'data:image/jpeg;base64,AA==', photoFit:'fill', window:{start:.25,end:.8} }, [header, child]),
  ]
  const current = pageForSize(source, 'square')
  const scene = { w:1000, h:1000, items:current.layers.map((l,i) => ({
    l, raw:l.field ? current.fr[l.field] : '', x:30, y:100*i, w:350, h:90,
    ink:l.ink || '#111111', align:'center', face:'Inter', bold:true, size:48, leading:1.1, tracking:1,
  })) }
  const dest = blankPage()
  dest.layers = [{ id:'existing',kind:'ellipse',locked:true }]
  return { current, scene, dest }
}

test('whole group reuse detaches translated fields, preserves nested identities and keeps source and destination independent', () => {
  const { current, scene, dest } = fixture()
  const snapshot = structuredClone([current, dest])
  const result = reusePart(current, scene, 'group-group', dest)
  assert.deepEqual(usedParts(scene).map(p => p.key), ['group-group','group-child','layer-a','layer-b','layer-c'])
  assert.ok(validLayers({ ...dest, layers:result.layers }))
  const [existing, vector, text, photo] = result.layers
  assert.equal(existing.locked, true)
  assert.equal(vector.elementId, 195)
  assert.equal(vector.elementPaper, '#ABCDEF')
  assert.equal(vector.folderId, result.folder)
  assert.equal(vector.id, result.selection)
  assert.notEqual(result.folder, 'group')
  assert.notEqual(text.folderId, 'child')
  assert.equal(text.folderId, photo.folderId)
  assert.equal(pathOf(text)[0].id, result.folder)
  assert.equal(text.field, undefined)
  assert.equal(text.en, 'Read')
  assert.equal(text.fr, 'Lisez')
  assert.equal(text.runs.fr[0].italic, true)
  assert.equal(text.runs.en[0].bold, true)
  assert.deepEqual(photo.window, current.layers[2].window)
  assert.deepEqual(photo.trim, current.layers[2].trim)
  assert.equal(photo.photo, current.layers[2].photo)
  assert.equal(photo.photoFit, 'fill')
  text.runs.en[0].bold = false
  photo.trim.left = .4
  assert.deepEqual([current, dest], snapshot)
})

test('extract an independent child group or an individual image, with new identities on repeat', () => {
  const { current, scene, dest } = fixture()
  const first = reusePart(current, scene, 'group-child', dest)
  assert.equal(first.layers.length, 3)
  assert.equal(pathOf(first.layers[1]).length, 1)
  assert.equal(first.layers[2].folderId, first.folder)
  const second = reusePart(current, scene, 'group-child', { ...dest, layers:first.layers })
  assert.equal(new Set(second.layers.map(l => l.id)).size, 5)
  assert.notEqual(first.folder, second.folder)
  const photo = reusePart(current, scene, 'layer-c', dest)
  assert.equal(photo.folder, undefined)
  assert.equal(photo.layers.at(-1).folderId, undefined)
  assert.equal(photo.layers.at(-1).photo, current.layers[2].photo)
})

test('no silent truncation, locked extraction, private logo reference or hidden children', () => {
  const { current, scene, dest } = fixture()
  dest.layers = Array.from({length:63}, (_,i) => ({id:'d'+i, kind:'box'}))
  assert.equal(reusePart(current, scene, 'group-child', dest), undefined)
  assert.equal(reusePart(current, scene, 'layer-a', dest).layers.length, 64)
  current.layers[1].locked = true
  assert.equal(reusePart(current, scene, 'layer-b', dest), undefined)
  dest.layers.pop()
  assert.equal(reusePart(current, scene, 'group-child', dest), undefined)
  current.layers[1].hidden = true
  assert.deepEqual(usedParts(scene).map(p=>p.key), ['layer-a','layer-c'])
  current.layers[0].kind = 'brand'
  current.layers[2].hidden = true
  assert.deepEqual(usedParts(scene), [])
  assert.equal(reusePart(current, scene, 'layer-c', dest), undefined)
  assert.deepEqual(usedParts({items:[]}), [])
})
