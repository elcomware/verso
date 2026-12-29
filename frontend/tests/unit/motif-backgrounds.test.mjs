import test from 'node:test'
import assert from 'node:assert/strict'
import { packNames } from '../../src/features/plans/buildAccess.ts'
import { motifs } from '../../src/features/packs/motifs/library.ts'
import { applyMotif, motifName, motifState, retintMotif, withoutMotif } from '../../src/features/backgrounds/motifLayers.ts'
import { blankPage, createProject, formats, importProject } from '../../src/features/projects/model.ts'
import { stack, validLayers } from '../../src/features/layers/layers.ts'
import { withPath } from '../../src/features/layers/folderTree.ts'

test('Every sector motif is an editable, bilingual group in both colourways at every preset', () => {
  assert.deepEqual(motifs.map(m => m.name), packNames)
  assert.equal(new Set(motifs.map(motifName)).size, 15)
  assert.equal(motifs.reduce((sum, m) => sum + m.shapes.length, 0), 226)
  const project = createProject()
  const original = project.pages[0]
  for (const motif of motifs) {
    for (const format of [...Object.keys(formats), 'custom-128x512', 'custom-512x128']) {
      for (const light of [true, false]) {
        const page = { ...original, ...applyMotif(original, motif, light, format, !light) }
        assert.equal(motifState(page).current, motifName(motif))
        assert.equal(page.fill, light ? motif.paper : motif.deep)
        assert.equal(page.layers[0].folderName, (light ? 'Background · ' : 'Fond · ') + motif.labels[light ? 0 : 1])
        assert.equal(page.layers.length, motif.shapes.length + stack(original).length)
        assert.deepEqual(page.layers.slice(motif.shapes.length), stack(original))
        assert.ok(validLayers(page), motif.name + ' ' + format)
        const saved = importProject(JSON.stringify({ ...project, format, pages: [page] }))
        assert.deepEqual(saved.pages[0].layers, page.layers)
        assert.deepEqual(saved.pages[0].en, original.en)
        assert.deepEqual(saved.pages[0].fr, original.fr)
      }
    }
  }
})

test('Switching backgrounds preserves detached shapes, copies and foreground, without accumulating old motifs', () => {
  const page = blankPage()
  Object.assign(page, applyMotif(page, motifs[0], true, 'portrait', false))
  const detached = withPath(page.layers[0], [])
  const duplicate = { ...page.layers[1], id: 'user-copy' }
  page.layers[0] = detached
  page.layers.push(duplicate)
  const keep = [detached, ...stack(blankPage()), duplicate]
  for (const motif of motifs) {
    Object.assign(page, applyMotif(page, motif, false, 'portrait', false))
    assert.deepEqual(page.layers.slice(motif.shapes.length), keep)
    assert.deepEqual(withoutMotif(page).layers, keep)
  }
})

test('Locked backgrounds and pages without enough room cannot lose any layer', () => {
  const page = blankPage()
  Object.assign(page, applyMotif(page, motifs[1], true, 'portrait', true))
  page.layers[1].locked = true
  assert.equal(motifState(page).locked, true)
  assert.deepEqual(withoutMotif(page), {})
  assert.equal(applyMotif(page, motifs[0], false, 'portrait', false), undefined)
  page.layers = Array.from({ length: 64 }, (_, i) => ({ id: 'layer-' + i, kind: 'box' }))
  assert.equal(motifState(page).space, 0)
  assert.equal(applyMotif(page, motifs[1], false, 'portrait', false), undefined)
  page.layers.splice(64 - motifs[1].shapes.length)
  assert.equal(applyMotif(page, motifs[1], false, 'portrait', false).layers.length, 64)
})

test('Changing colourways retains adjusted geometry and hand-picked colours', () => {
  const page = blankPage()
  const motif = motifs[1]
  Object.assign(page, applyMotif(page, motif, true, 'portrait', false))
  const original = page.layers[1].ink
  page.layers[0].ink = '#113355'
  page.layers[1].y = 0.37
  page.layers[1].angle = -15
  const edited = structuredClone(page.layers)
  Object.assign(page, retintMotif(page, motif, false))
  assert.equal(page.fill, motif.deep)
  assert.equal(page.layers[0].ink, '#113355')
  assert.notEqual(page.layers[1].ink, original)
  assert.equal(page.layers[1].y, 0.37)
  assert.equal(page.layers[1].angle, -15)
  Object.assign(page, retintMotif(page, motif, true))
  assert.deepEqual(page.layers, edited)
  page.layers[0].locked = true
  assert.equal(retintMotif(page, motif, false), undefined)
})
