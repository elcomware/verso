import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, makePage, templates, formats, clonePage, importProject } from '../../src/features/projects/model.ts'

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
    { fill: 'red' },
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

test('new projects are neutral and personal kit snapshots keep projects independent', async () => {
  const { neutral, withBrand } = await import('../../src/features/brand/brand.ts')
  for (const i of templates.keys()) {
    const p = makePage(i)
    assert.equal(p.logo, 'none')
    assert.ok(!JSON.stringify(p).toLowerCase().includes('elcomware'))
    assert.equal(p.en.footer, '')
    assert.equal(p.fr.footer, '')
  }
  const pg = makePage()
  const branded = withBrand(pg, { ...neutral, name: 'My own label', ink: '#261223' })
  branded.layers = [
    { id: 'footer', kind: 'text', field: 'footer', runs: { en: [{ from: 3, to: 7, italic: true }] } },
  ]
  const next = withBrand(branded, { ...neutral, name: 'XX' })
  assert.equal(next.en.footer, 'XX')
  assert.equal(next.layers[0].runs.en, undefined)
  assert.equal(branded.en.footer, 'My own label')
  assert.equal(pg.en.footer, '')
  for (const patch of [
    { brand: { ...neutral, logo: 'https://invalid.tld/logo.png' } },
    { background: { name: 'x', src: 'data:image/svg+xml,<svg/>' } },
    { brand: { ...neutral, font: 'remote' } },
    { brand: { ...neutral, heading: 'unsupported' } },
  ]) {
    const doc = createProject()
    Object.assign(doc.pages[0], patch)
    assert.throws(() => importProject(JSON.stringify(doc)))
  }
})

test('design network survives portable files even at an identical size', () => {
  const doc = { ...createProject(), format: 'story' }
  for (const platform of ['YouTube','Instagram','TikTok','Other', undefined]) {
    const opened = importProject(JSON.stringify({ ...doc, platform }))
    assert.equal(opened.platform, platform)
    assert.equal(opened.format, doc.format)
  }
  assert.throws(() => importProject(JSON.stringify({ ...doc, platform: 'bad network' })))
})

test('Optional music ducking belongs only to video and survives a complete project copy',()=>{
 const p=createProject()
 assert.equal(importProject(JSON.stringify(p)).musicDuckDb,undefined)
 for(const value of [0,12,24]) {
   const next=importProject(JSON.stringify({...p,videoProject:true,musicDuckDb:value}))
   assert.equal(next.musicDuckDb,value)
 }
 for(const value of [-1,25,null,'12'])assert.throws(()=>importProject(JSON.stringify({...p,videoProject:true,musicDuckDb:value})))
 assert.throws(()=>importProject(JSON.stringify({...p,musicDuckDb:12})))
})
