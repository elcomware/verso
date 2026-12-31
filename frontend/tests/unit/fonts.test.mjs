import { test } from 'node:test'
import assert from 'node:assert/strict'
import { builtInFaces, validFace } from '../../src/features/typography/faces.ts'
import { missingFaces, replaceInCopy } from "../../src/features/typography/missingFaces.ts"
import { richCSS } from '../../src/features/typography/richStyle.ts'
import { fontData, renderFace } from '../../src/features/typography/localFonts.ts'
import { glyphWarning } from '../../src/features/typography/glyphs.ts'
import { validBrand, neutral } from '../../src/features/brand/brand.ts'
import { importProject, createProject } from '../../src/features/projects/model.ts'
import { mark, stack, update } from '../../src/features/layers/layers.ts'

test('brand, layer and selected letters persist safe IDs and reject CSS fragments', () => {
  const id = 'StudioFont_' + 'b'.repeat(32)
  for (const face of [...builtInFaces, id]) {
    assert.ok(validFace(face))
    assert.ok(validBrand({...neutral, font: face, heading: face}))
  }
  for (const invalid of ['Unknown', 'constructor', '__proto__', 'url(font)', id + '0', id + '\n', null]) {
    assert.equal(validFace(invalid), false)
    assert.equal(validBrand({...neutral, heading: invalid}), false)
  }
  const project = createProject()
  const p = project.pages[0]
  const title = stack(p).find(l => l.field === 'title')
  const run = mark(title, 'en', p.en.title.length, 0, 1, { typeface: id })
  Object.assign(p, update(p, title, { ...run, face: 'Fraunces' }))
  const stored = importProject(JSON.stringify(project)).pages[0]
  const layer = stack(stored).find(l => l.field === 'title')
  assert.equal(layer.face, 'Fraunces')
  assert.equal(layer.runs.en[0].typeface, id)
  const item = { l: title, face: layer.face, rows: [{ parts: [{ typeface: id, value: 'B' }] }] }
  assert.match(glyphWarning(item).message, /Import the original font/)
  assert.equal(glyphWarning(item).alternative, undefined)
  assert.equal(glyphWarning(item).missingFace, id)
  assert.match(glyphWarning(item, true).message, /Inter est utilisé/)
  assert.equal(renderFace(id), 'Inter')
  assert.equal(richCSS(run.runs.en[0]).fontFamily, 'Inter')
  assert.equal(richCSS({typeface:'Fraunces'}).fontFamily, 'Fraunces')
  assert.equal(run.runs.en[0].typeface, id, 'the missing ID must remain available for reattachment')
  item.rows[0].parts = [{ typeface: 'Inter', value: 'Ɛ' }]
  assert.equal(glyphWarning(item), undefined)
})

test('reject unsupported and oversized files before invoking the font decoder', () => {
  assert.equal(fontData(new ArrayBuffer(3)), false)
  assert.equal(fontData(new ArrayBuffer(50)), false)
  assert.equal(fontData(new ArrayBuffer(4194305)), false)
  const bytes = new DataView(new ArrayBuffer(48))
  bytes.setUint32(0, 0x774f4632)
  bytes.setUint32(8, 48)
  bytes.setUint32(16, 100000000)
  assert.equal(fontData(bytes.buffer), false)
})

test('replace a missing brand or styled font in a new project without changing other references', () => {
  const absent = 'StudioFont_' + 'a'.repeat(32)
  const other = 'StudioFont_' + 'b'.repeat(32)
  const project = createProject()
  const first = project.pages[0]
  first.brand = {...neutral, font: absent, heading: other}
  first.layers = [
    {id:'headline', kind:'text', field:'title'},
    {id:'body', kind:'text', field:'body', runs:{fr:[{from:0,to:1,typeface:absent}]}},
  ]
  project.pages.push({
    ...first, id:'page2', brand:{...neutral,heading:absent},
    layers:[{id:'note', kind:'text', field:'title', locked:true, face:absent}],
  })
  project.reviewComments=[{projectId:project.id,pageId:first.id}]
  const original=structuredClone(project)
  const usage=missingFaces(project)
  assert.deepEqual(usage.get(absent).map(u=>u.page),[1,2])
  assert.deepEqual(usage.get(other).map(u=>u.page),[1])
  const copy=structuredClone(project)
  replaceInCopy(copy, 'new-project', absent, 'Manrope')
  assert.deepEqual(project,original)
  assert.equal(copy.reviewComments[0].projectId,copy.id)
  assert.equal(copy.pages[0].brand.heading,other)
  assert.equal(copy.pages[0].brand.font,'Manrope')
  assert.equal(copy.pages[0].layers[1].runs.fr[0].typeface,'Manrope')
  assert.equal(copy.pages[1].brand.heading,'Manrope')
  assert.equal(copy.pages[1].layers[0].face,'Manrope')
  assert.equal(copy.pages[1].layers[0].locked,true)
  assert.deepEqual([...missingFaces(copy).keys()],[other])
})

test('whole-layer formatting keeps the other language and leaves no undefined run lists', () => {
  const project = createProject()
  const absent = 'StudioFont_' + 'a'.repeat(32)
  const fr = [{ from: 0, to: 1, typeface: absent, italic: true }]
  const title = { id: 'title', field: 'title', kind: 'text', runs: { fr } }
  const change = mark(title, 'en', 4, 0, 0, { italic: false })
  assert.deepEqual(change.runs, { fr: [{ from: 0, to: 1, typeface: absent }] })
  // Existing live drafts may still contain the pre-fix partial map.
  const legacy = { ...title, runs: { ...change.runs, en: undefined } }
  project.pages[0].layers = [legacy]
  assert.ok(missingFaces(project).has(absent))
  replaceInCopy(project, 'independent', absent, 'Manrope')
  assert.equal(legacy.runs.fr[0].typeface, 'Manrope')
  assert.equal(fr[0].italic, true)
})
