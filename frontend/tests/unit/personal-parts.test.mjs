import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankPage } from '../../src/features/projects/model.ts'
import { reusePart } from '../../src/features/layers/partIndex.ts'
import { capturePart, placePart, validPart } from '../../src/features/layers/personalParts.ts'

function example() {
  const page = blankPage()
  const folder = { folderId: 'sale', folderName: 'Offer' }
  page.layers = [
    { id: 'shape', kind: 'box', ...folder, cornerRadius: 50, strokeWidth: 3, libraryPack: 'Coral Noir' },
    { id: 'label', kind: 'text', ...folder, field: 'title', runs: {en:[{from:0, to:2, bold:true}]} },
  ]
  page.en.title = '15%'
  page.fr.title = '15 %'
  page.fr.body = 'Other project text'
  const scene = {w:1080, h:1080, items: page.layers.map((l, i) => ({
    l, x: 12, y: i ? 189 : 120, w:200, h:i ? 62 : 200, ink:'#ff3151', align:'center',
    face:'Inter', bold:false, raw:i ? page.en.title : '', leading:1.2, tracking:0, size:46,
  }))}
  return { page, scene }
}

const yes = () => true
const free = layers => layers.every(l => !l.libraryPack)

test('saves just the detached selection and rejects private, hidden, locked or unavailable groups', () => {
  const {page, scene} = example()
  const capture = () => capturePart(page, scene, 'group-sale', 'square', yes)
  assert.equal(capturePart(page, scene, 'group-sale', 'square', free), undefined)
  assert.equal(reusePart(page, scene, 'group-sale', blankPage()), undefined)
  assert.equal(reusePart(page, scene, 'group-sale', blankPage(), free), undefined)
  assert.ok(reusePart(page, scene, 'group-sale', blankPage(), yes))
  const part = capture()
  assert.ok(validPart(part))
  assert.deepEqual(Object.keys(part).sort(), ['format','layers'])
  assert.doesNotMatch(JSON.stringify(part), /Other project text/)
  assert.equal(part.layers[1].field, undefined)
  assert.equal(part.layers[1].fr, '15 %')
  page.layers[1].runs.en[0].bold = false
  assert.equal(part.layers[1].runs.en[0].bold, true)
  assert.equal(part.layers[0].libraryPack, 'Coral Noir')
  page.layers[0].locked = true
  assert.equal(capture(), undefined)
  page.layers[0].locked = false
  page.layers[0].hidden = true
  assert.equal(capture(), undefined)
  page.layers[0].hidden = false
  page.edition = 'account-brand'
  assert.equal(capture(), undefined)
})

test('rejects damaged, restricted and unsupported stored records before preview', () => {
  const {page, scene} = example()
  const original = capturePart(page, scene, 'group-sale', 'square', yes)
  for (const patch of [{kind:'brand'}, {hidden:true}, {locked:true}, {field:'body'}, {libraryPack:'unknown'}, {id:''}]) {
    const data = structuredClone(original)
    Object.assign(data.layers[0], patch)
    assert.equal(validPart(data), false)
  }
  assert.equal(validPart({...original, format:'invalid'}), false)
  assert.equal(validPart(undefined), false)
})

test('inserts independent copies with circular geometry across page formats, rechecking access and space', () => {
  const {page, scene} = example()
  const saved = capturePart(page, scene, 'group-sale', 'square', yes)
  scene.items.forEach((it, i) => {it.l = saved.layers[i]})
  const dest = blankPage()
  dest.layers = [{kind:'box', id:'dest'}]
  const insert = () => placePart(scene, dest, 'portrait', yes)
  assert.equal(placePart(scene, dest, 'portrait', free), undefined)
  const first = insert()
  const [existing, shape, text] = first.layers
  assert.equal(existing.id, 'dest')
  assert.equal(shape.w * 1080, shape.h * 1350)
  assert.equal(shape.cornerRadius, 50)
  assert.equal(shape.strokeWidth, 3)
  assert.equal(shape.libraryPack, 'Coral Noir')
  assert.notEqual(shape.id, saved.layers[0].id)
  assert.notEqual(text.folderId, 'sale')
  assert.equal(text.folderId, shape.folderId)
  assert.equal(shape.folderId, first.folder)
  assert.notEqual(insert().folder, first.folder)
  text.runs.en[0].bold = false
  assert.equal(saved.layers[1].runs.en[0].bold, true)
  dest.layers = Array.from({length:63}, (_, i) => ({id:'x'+i,kind:'box'}))
  assert.equal(insert(), undefined)
})
