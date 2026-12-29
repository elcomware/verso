import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, blankPage } from '../../src/features/projects/model.ts'
import { stack } from '../../src/features/layers/layers.ts'
import { copyForSize } from '../../src/features/projects/copyVariants.ts'
import {
  copyDoc,
  customSizes,
  lockedCount,
  photoLocked,
  withStockPhoto,
} from '../../src/features/catalog/personalTemplate.ts'

test('personal templates keep layers locked until an independent unlocked copy is requested', () => {
  const doc = createProject()
  doc.revision = 18
  const page = doc.pages[0]
  page.layers = [
    ...stack(page),
    { id: 'picture', kind: 'image', locked: true, photo: 'data:image/jpeg;base64,AA==' },
  ]
  page.copyOverrides = { story: { fr: { caption: { value: 'Local' } } } }
  const second = blankPage()
  second.layers = stack(second).map((l) => (l.field === 'title' ? { ...l, locked: true } : l))
  doc.pages.push(second)
  const before = structuredClone(doc)
  const locked = copyDoc(doc)
  assert.equal(lockedCount(locked), 2)
  assert.equal(photoLocked(locked.pages[0]), true)
  assert.deepEqual(withStockPhoto(locked.pages[0], 'data:image/jpeg;base64,AQ==', 'Credit'), page)
  const copy = copyDoc(doc, true)
  assert.notEqual(copy.id, doc.id)
  assert.notEqual(copy.id, locked.id)
  assert.equal(copy.revision, 0)
  assert.equal(lockedCount(copy), 0)
  assert.equal(photoLocked(copy.pages[0]), false)
  copy.pages[0] = withStockPhoto(copy.pages[0], 'data:image/jpeg;base64,AQ==', 'Credit')
  assert.equal(copy.pages[0].layers.at(-1).photo, 'data:image/jpeg;base64,AQ==')
  assert.equal(copyForSize(copy.pages[0], 'story', 'fr').caption, 'Local\n\nCredit')
  assert.ok(copy.pages[0].en.caption.endsWith('Credit'))
  copy.pages[1].layers[1].x = 0.7
  copy.pages[0].copyOverrides.story.fr.caption.value = 'Updated'
  assert.deepEqual(doc, before)
  assert.deepEqual(locked.pages, before.pages)
})

test('custom sizes from the current layout, local text and artwork stay available once each', () => {
  const doc = createProject()
  doc.format = 'custom-800x600'
  const page = doc.pages[0]
  page.copyOverrides = {
    'custom-700x500': { en: { body: { value: 'Bring water' } } },
    square: { fr: { label: { value: 'Atelier' } } },
  }
  page.artwork = { sizes: { 'custom-700x500': {}, 'custom-500x900': {} } }
  assert.deepEqual(customSizes(doc), ['custom-800x600', 'custom-700x500', 'custom-500x900'])
})
