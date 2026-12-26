import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, makePage, templates, formats, clonePage, importProject } from '../src/model.ts'

test('every bilingual starter survives a portable project round trip', () => {
  for (const [index] of templates.entries()) {
    const original = createProject()
    original.pages = [makePage(index)]
    original.revision = 4
    const copy = importProject(JSON.stringify(original))
    assert.notEqual(copy.id, original.id)
    assert.equal(copy.revision, 0)
    assert.deepEqual(copy.pages, original.pages)
    assert.ok(copy.pages[0].fr.title && copy.pages[0].en.title)
    assert.notEqual(clonePage(copy.pages[0]).id, original.pages[0].id)
  }
})

test('all formats have even-sized frames suitable for H.264', () => {
  for (const [width, height] of Object.values(formats)) {
    assert.ok(width > 0 && height > 0 && !(width % 2 || height % 2))
  }
})

test('unsafe or incompatible project data fails before entering the editor', () => {
  for (const mutation of [
    { duration: 0 },
    { duration: 9000 },
    { style: 99 },
    { logo: 'old' },
    { picture: 'https://example.org' },
    { x: -4 },
    { fr: null },
  ]) {
    const project = createProject()
    Object.assign(project.pages[0], mutation)
    assert.throws(() => importProject(JSON.stringify(project)))
  }
  const p = createProject()
  p.pages.push(p.pages[0])
  assert.throws(() => importProject(JSON.stringify(p)))
})
