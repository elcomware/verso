import { test } from 'node:test'
import assert from 'node:assert/strict'
import { elements } from '../../src/features/layers/elements/catalog.ts'
import { categories, elementTone, elementColors, elementFrame, filterElements, previewPaper } from '../../src/features/layers/elements/elements.ts'
import { formats, formatInfo } from '../../src/features/projects/formats.ts'
import { contrast } from '../../src/features/brand/brand.ts'
import { pasteLayers } from '../../src/features/layers/layerFolders.ts'
import { validLayers } from '../../src/features/layers/layers.ts'

test('Preview paper keeps contrasting colours and protects both dark and light strokes', () => {
  assert.equal(previewPaper('#142F3A', '#FFF1B1'), '#FFF1B1')
  assert.equal(previewPaper('#FFFFFF', '#203B45'), '#203B45')
  for (const ink of ['#142F3A', '#FFFFFF', '#000000', '#777777', '#757575', '#E40067', '#FFBE49']) {
    for (const paper of [ink, undefined, 'transparent', '#203B45', '#F2F6F5']) {
      assert.ok(contrast(ink, previewPaper(ink, paper)) >= 4.5, ink + ' on ' + paper)
    }
  }
})

test('Toolkit has 204 named, drawing-only elements with bilingual filters', () => {
  const ids = [...Array.from({length:150}, (_,i) => i+1), ...Array.from({length:54}, (_,i) => i+191)]
  assert.deepEqual(elements.map(item => item.id).sort((a,b) => a-b), ids)
  assert.equal(filterElements(elements,'Illustrations','').length,54)
  assert.equal(filterElements(elements,'Illustrations','feuille gravee')[0].id,191)
  assert.equal(new Set(elements.map(item => item.en)).size, elements.length)
  for (const item of elements) {
    assert.ok(item.en.length && item.fr.length && item.paths.length)
    assert.ok(item.category in categories)
    for (const path of item.paths) {
      assert.match(path.d, /^[MmHhVvLlSsCcTtAaQqZz0-9., \-]+$/)
      if (path.stroke !== undefined) assert.ok(path.stroke > 0, item.en)
      if (path.opacity !== undefined) assert.ok(path.opacity > 0 && path.opacity <= 1, item.en)
      if (path.tone !== undefined) assert.ok(Math.abs(path.tone) <= 1, item.en)
      if (path.gradient) {
        assert.equal(path.gradient.length, 6)
        assert.ok(path.gradient.every(Number.isFinite), item.en)
        assert.ok(path.gradient.slice(-2).every(v => Math.abs(v) <= 1), item.en)
      }
      if (path.dash) assert.ok(path.dash.every(n => n >= 0))
    }
  }
  assert.equal(filterElements(elements, 'Icons', '').length, 60)
  assert.deepEqual(filterElements(elements, '', ' SEPARATEURS '), filterElements(elements, 'Rules', ''))
  assert.equal(filterElements(elements, 'Connectors', 'Coude')[0].en, 'Elbow')
  assert.equal(filterElements(elements, 'Icons', 'Coude').length, 0)
  assert.deepEqual(filterElements(elements, '', ''), elements)
})

test('elements preserve aspect ratio within page and image layer limits on every preset', () => {
  for (const format of [...Object.keys(formats), 'custom-128x512', 'custom-4096x1024']) {
    const [width, height] = formatInfo(format)
    for (const item of elements) {
      const frame = elementFrame(item, format)
      const { x, y, w, h } = frame
      assert.ok(x >= 0 && x + w <= 1 && y >= 0 && y + h <= 1)
      assert.ok(Math.abs(width * w / (height * h) - item.width / item.height) < 1e-7)
      assert.ok(validLayers({ layers: [{ id: 'test', kind: 'element', elementId: item.id, name: item.fr,
        ink: '#224466', ...frame }] }))
    }
  }
})

test('initial colours follow page or brand and keep solid elements readable', () => {
  for (const page of [{ light: true }, { light: false }, { fill: '#727272' }, { fill: '#777777' },
    { light: true, brand: { paper: '#fafafa', ink: '#eeeeee' } }]) {
    const { paper, ink } = elementColors(page)
    if (page.fill) assert.equal(paper, page.fill)
    assert.ok(contrast(paper, ink) >= 4.5)
  }
})

test('the element contract preserves immutable references on paste and excludes foreign IDs and invalid paints', () => {
  const original = { id: 'symbol', kind: 'element', elementId: 1, ink: '#204440', elementPaper: '#F4F2EE' }
  const page = { id:'slide', layers:[original] }
  const copy = pasteLayers(page, {page:page.id, layers:[original], focus:0,
    limits:{ minX:-1, minY:-1, maxX:1, maxY:1 }})
  assert.ok(validLayers(copy))
  assert.notEqual(copy.layers[1].id, original.id)
  for (const key of ['ink', 'elementPaper', 'elementId']) assert.equal(copy.layers[1][key], original[key])
  for (const patch of [{elementId:0}, {elementId:-1}, {elementId:1.4}, {elementId:'<svg/>'}, {elementId:245},
    {paths:[{d:'M0 0L10 10'}]}, {svg:'<svg/>'}, {gradient:[]},
    {kind:'box'}, {ink:undefined}, {ink:'red'}, {elementPaper:'<svg/>'}, {photo:'data:image/jpeg;base64,/9j/'}]) {
    assert.equal(validLayers({layers:[{...original,...patch}]}),false)
  }
  assert.ok(validLayers({layers:[{id:'old', kind:'image', photo:'data:image/jpeg;base64,/9j/'}]}))
})

test('portrait parts extend the permanent vector catalogue in ten independent families', async () => {
  const { peoplePaths } = await import('../../src/features/layers/elements/people.ts')
  assert.deepEqual(peoplePaths.map(asset=>asset.id),Array.from({length:40},(_,i)=>i+151))
  for(const asset of peoplePaths){
    assert.equal(asset.height,asset.width)
    assert.ok(asset.paths.length)
    for(const path of asset.paths)assert.match(path.d,/^[MmHhVvLlSsCcTtAaQqZz0-9., \-]+$/)
  }
})

test('gradient tones follow the editable ink', () => {
  assert.equal(elementTone('#587488'), '#587488')
  assert.equal(elementTone('#587488',1),'#ffffff')
  assert.equal(elementTone('#587488',-1),'#000000')
  assert.equal(elementTone('#587488',-.5),'#2c3a44')
})
