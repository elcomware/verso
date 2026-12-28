import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject, clonePage } from '../../src/features/projects/model.ts'
import { revise, stack, update } from '../../src/features/layers/layers.ts'
import { copyForSize, toggleCopy, pageForSize, sharedPatch, addCredit } from '../../src/features/projects/copyVariants.ts'

function original() {
  const page = createProject().pages[0]
  page.en.title = 'Open house'
  page.fr.title = 'Portes ouvertes'
  page.layers = stack(page).map((l) =>
    l.field === 'title' ? { ...l, runs: { fr: [{ from: 0, to: 6, italic: true }] } } : l,
  )
  return page
}
const detach = (page, format, lang = 'fr', field = 'title') => ({
  ...page,
  ...toggleCopy(page, format, lang, field),
})
function type(page, format, lang, value) {
  const view = pageForSize(page, format)
  const layer = stack(view).find((l) => l.field === 'title')
  return { ...page, ...sharedPatch(page, format, revise(view, layer, lang, value)) }
}

test('independent French headline survives master edits, geometry changes, clone and portable round trip', () => {
  const master = original()
  const titles = (page) => page.layers.find((l) => l.field === 'title')
  let page = detach(master, 'story')
  page = type(page, 'story', 'fr', 'Lomé')
  page = type(page, 'portrait', 'fr', 'Nouvelles dates')
  page = type(page, 'story', 'en', 'Save the date')
  const masterRuns = structuredClone(titles(page).runs)
  const view = pageForSize(page, 'story')
  const moved = update(view, titles(view), { x: 0.21 })
  page = { ...page, ...sharedPatch(page, 'story', moved) }
  assert.equal(titles(page).x, 0.21)
  for (const size of ['portrait', 'wide', 'custom-800x600']) {
    assert.equal(copyForSize(page, size, 'fr').title, 'Nouvelles dates')
    assert.equal(copyForSize(page, size, 'en').title, 'Save the date')
  }
  assert.equal(copyForSize(page, 'story', 'fr').title, 'Lomé')
  assert.equal(copyForSize(page, 'story', 'en').title, 'Save the date')
  assert.equal(titles(pageForSize(page, 'story')).runs.fr[0].to, 4)
  assert.deepEqual(titles(page).runs, masterRuns)
  assert.notDeepEqual(titles(page).runs, titles(view).runs)
  const [saved, clone] = importProject(
    JSON.stringify({ ...createProject(), pages: [page, clonePage(page)] }),
  ).pages
  assert.equal(copyForSize(saved, 'story', 'fr').title, 'Lomé')
  const reset = detach(clone, 'story')
  assert.equal(reset.copyOverrides, undefined)
  assert.equal(copyForSize(reset, 'story', 'fr').title, 'Nouvelles dates')
  assert.equal(master.fr.title, 'Portes ouvertes')
  assert.equal(titles(master).runs.fr[0].to, 6)
})
test('field-level reset, explicit empty values and required image attribution remain independent', () => {
  let page = detach(original(), 'custom-800x600', 'en', 'caption')
  page = detach(page, 'custom-800x600', 'en', 'alt')
  page = detach(page, 'custom-800x600', 'fr', 'alt')
  const patch = { en: { ...page.en, caption: '', alt: 'A new description' } }
  page = { ...page, ...sharedPatch(page, 'custom-800x600', patch) }
  assert.equal(copyForSize(page, 'custom-800x600', 'en').caption, '')
  assert.equal(copyForSize(page, 'custom-800x600', 'en').alt, 'A new description')
  assert.notEqual(page.en.alt, 'A new description')
  page = addCredit(page, (c) => c + ' Photo credit')
  assert.equal(copyForSize(page, 'custom-800x600', 'en').caption, ' Photo credit')
  assert.ok(copyForSize(page, 'wide', 'fr').caption.endsWith(' Photo credit'))
  page = detach(page, 'custom-800x600', 'en', 'alt')
  assert.equal(page.copyOverrides['custom-800x600'].en.alt, undefined)
  assert.ok(page.copyOverrides['custom-800x600'].fr.alt)
  assert.ok(page.copyOverrides['custom-800x600'].en.caption)
})
test('portable files reject malformed overrides before changing a project', () => {
  const row = { fr: { title: { value: 'Court' } } }
  for (const copyOverrides of [
    {},
    { unknown: row },
    { 'custom-020x50': row },
    { story: { de: row.fr } },
    { story: { fr: { wrong: { value: '' } } } },
    { story: { fr: { title: { value: 'a'.repeat(4001) } } } },
    { story: { fr: { title: { value: 'x', runs: [{ from: 0, to: 2 }] } } } },
    { story: { fr: { alt: { value: 'x', runs: [] } } } },
    { story: { fr: { title: {} } } },
  ]) {
    const doc = createProject()
    doc.pages[0].copyOverrides = copyOverrides
    assert.throws(() => importProject(JSON.stringify(doc)))
  }
})
