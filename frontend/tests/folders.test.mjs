import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../src/model.ts'
import { stack, validLayers } from '../src/layers.ts'
import {
  captureLayers,
  moveFolder,
  pasteLayers,
  removeLayer,
  setFolder,
  ungroup,
} from '../src/layerFolders.ts'

function fixture() {
  const doc = createProject()
  const page = doc.pages[0]
  const box = { id: 'box', kind: 'box', x: 0, y: 0.1, w: 0.3, h: 0.2 }
  const middle = { id: 'circle', kind: 'ellipse', x: 0.15, y: 0.4, w: 0.2, h: 0.2 }
  const title = {
    id: 'title',
    field: 'title',
    kind: 'text',
    textBackground: '#102854',
    angle: -3,
    runs: { en: [{ from: 0, to: 3, bold: true }], fr: [{ from: 1, to: 4, italic: true }] },
  }
  page.layers = [box, middle, title]
  const scene = () => ({
    w: 1000,
    h: 1000,
    items: stack(page).map((l) => ({
      l,
      x: (l.x ?? 0.6) * 1000,
      y: (l.y ?? 0.65) * 1000,
      w: (l.w ?? 0.3) * 1000,
      h: (l.h ?? 0.2) * 1000,
      size: 52,
      nominal: 52,
      bold: true,
      ink: '#fffefe',
      face: 'Inter',
      leading: 1.15,
      tracking: 0,
      align: 'left',
    })),
  })
  return { doc, page, scene }
}

test('grouping keeps paint order and survives save, rename, detachment and ungroup', () => {
  const { doc, page } = fixture()
  const before = page.layers
  page.layers = setFolder(page, ['title', 'box'], 'Le groupe', 'a')
  assert.deepEqual(
    page.layers.map((l) => l.id),
    ['box', 'circle', 'title'],
  )
  assert.ok(validLayers(page))
  assert.deepEqual(importProject(JSON.stringify(doc)).pages[0].layers, page.layers)
  page.layers = setFolder(page, ['box', 'circle'], 'Changed', 'a')
  assert.equal(page.layers[0].folderName, 'Changed')
  assert.equal(page.layers[2].folderId, undefined)
  assert.deepEqual(ungroup(page, 'a'), before)
  assert.throws(() => setFolder(page, ['title', 'box'], 'Nested', 'b'))
  assert.throws(() => setFolder(page, ['box'], 'Alone', 'a'))
  assert.throws(() => setFolder(page, ['box', 'missing'], 'Missing', 'a'))
  assert.throws(() => setFolder(page, ['circle', 'box'], '   ', 'a'))
})

test('drags move all group members by one constrained delta and respect locks', () => {
  const { page, scene } = fixture()
  page.layers = setFolder(page, ['title', 'box'], 'Title', 'a')
  const active = scene().items[2]
  const moved = moveFolder(page, scene(), active, { x: 0.85, y: 0.95 })
  assert.ok(Math.abs(moved.layers[0].x - 0.1) < 1e-10)
  assert.ok(Math.abs(moved.layers[0].y - 0.25) < 1e-10)
  assert.deepEqual(moved.layers[1], page.layers[1])
  assert.ok(Math.abs(moved.layers[2].x - 0.7) < 1e-10)
  assert.ok(Math.abs(moved.layers[2].y - 0.8) < 1e-10)
  page.layers = moved.layers
  const back = moveFolder(page, scene(), active, { x: 0.6, y: 0.65 })
  assert.ok(back.layers[0].x < 1e-10)
  assert.ok(Math.abs(back.layers[0].y - 0.1) < 1e-10)
  page.layers[0].locked = true
  assert.equal(moveFolder(page, scene(), active, { x: 0.2, y: 0.2 }).layers, page.layers)
})

test('copying a folder detaches text fields, retains rich text, and creates independent folder and layer ids', () => {
  const { page, scene } = fixture()
  page.layers = setFolder(page, ['title', 'box'], 'Intro', 'heading')
  const clip = captureLayers(page, scene(), page.layers[2])
  const first = pasteLayers(page, clip)
  const second = pasteLayers({ ...page, id: 'other' }, clip)
  assert.equal(first.layers.length, 5)
  assert.equal(first.selection, first.layers[4].id)
  assert.equal(first.layers[3].folderId, first.layers[4].folderId)
  assert.notEqual(first.layers[4].folderId, second.layers[4].folderId)
  assert.notEqual(first.layers[4].folderId, 'heading')
  assert.equal(first.layers[4].field, undefined)
  assert.equal(first.layers[4].en, page.en.title)
  assert.equal(first.layers[4].fr, page.fr.title)
  assert.equal(first.layers[4].textBackground, '#102854')
  assert.deepEqual(first.layers[4].runs, page.layers[2].runs)
  assert.equal(second.layers[4].x, 0.6)
  assert.ok(first.layers[4].x > 0.6)
  assert.ok(validLayers({ ...page, layers: first.layers }))
  assert.throws(() => pasteLayers({ ...page, layers: Array(63).fill(page.layers[0]) }, clip))
  assert.equal(removeLayer(page, page.layers[0])[1].folderId, undefined)
  assert.equal(removeLayer(page, page.layers[2])[2].hidden, true)
})

test('portable validation rejects stray names, inconsistent folder labels and invalid text colours', () => {
  const { page } = fixture()
  page.layers = setFolder(page, ['title', 'box'], 'Heading', 'heading')
  for (const patch of [
    { folderId: 'bad id' },
    { folderId: undefined },
    { folderName: undefined },
    { folderName: 'Other' },
    { folderName: '😀'.repeat(31) },
    { textBackground: 'purple' },
    { textBackground: 15 },
  ]) {
    assert.equal(
      validLayers({ ...page, layers: [page.layers[0], { ...page.layers[2], ...patch }] }),
      false,
    )
  }
  assert.equal(
    validLayers({ ...page, layers: [{ ...page.layers[0], textBackground: '#010A8B' }] }),
    false,
  )
})
