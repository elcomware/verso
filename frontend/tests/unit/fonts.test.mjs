import { test } from 'node:test'
import assert from 'node:assert/strict'
import { builtInFaces, validFace } from '../../src/features/typography/faces.ts'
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
