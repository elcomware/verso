import test from 'node:test'
import assert from 'node:assert/strict'
import { createProject, clonePage, importProject, makePage } from '../../src/features/projects/model.ts'
import { stack, content, inkAt, update, mark, revise, validLayers } from '../../src/features/layers/layers.ts'

const title = (page) => stack(page).find((layer) => layer.field === 'title')
const portable = (project) => importProject(JSON.stringify(project))

test('a legacy document imports as a new editable project, preserving the original artwork and text', () => {
  const legacy = createProject()
  legacy.schema = 1
  legacy.revision = 12
  delete legacy.pages[0].brand
  legacy.pages[0].logo='full'
  legacy.pages[0].style = 5
  const copy = portable(legacy)
  assert.equal(copy.schema, 2)
  assert.equal(copy.revision, 0)
  assert.notEqual(copy.id, legacy.id)
  assert.deepEqual(copy.pages, legacy.pages)
  const p = copy.pages[0]
  assert.equal(content(p, title(p), 'fr'), legacy.pages[0].fr.title)
  const moved = { ...p, ...update(p, title(p), { x: 0, y: 0.42, w: 0.7 }) }
  assert.equal(title(moved).x, 0)
  assert.equal(title(moved).w, 0.7)
  assert.equal(title(moved).y, 0.42)
  assert.equal(title(p).x, undefined)
  assert.equal(title(makePage()).x, undefined)
  assert.throws(() => portable({ ...legacy, schema: 900 }))
})

test('UTF-16 word ranges preserve explicit false and keep the other language independent', () => {
  const doc = createProject()
  const p = doc.pages[0]
  p.fr.title = '👋 Lomé'
  p.en.title = 'Hello'
  const l = { ...title(p), bold: true }
  const french = { ...l, ...mark(l, 'fr', p.fr.title.length, 3, 7, { bold: false, ink: '#D4A853' }) }
  const styled = { ...french, ...mark(french, 'en', 5, 0, 5, { italic: true }) }
  doc.pages = [{ ...p, ...update(p, l, styled) }]
  const restored = portable(doc).pages[0]
  const result = title(restored)
  assert.equal(inkAt(result, 'fr', 2).bold, true)
  assert.equal(inkAt(result, 'fr', 3).bold, false)
  assert.equal(inkAt(result, 'fr', 6).ink, '#D4A853')
  assert.equal(inkAt(result, 'fr', 7).ink, undefined)
  assert.equal(inkAt(result, 'en', 3).ink, undefined)
  assert.equal(inkAt(result, 'en', 3).italic, true)
  assert.equal(inkAt(result, 'fr', 3).italic, undefined)
  assert.deepEqual(result.runs, styled.runs)
})

test('partially overlapping styles split and merge into disjoint adjacent runs', () => {
  const l = { kind: 'text', id: 'note', en: 'abcdef' }
  const a = { ...l, ...mark(l, 'en', 6, 1, 5, { underline: true }) }
  const b = { ...a, ...mark(a, 'en', 6, 3, 6, { bold: true }) }
  assert.deepEqual(b.runs.en, [
    { from: 1, to: 3, underline: true },
    { from: 3, to: 5, underline: true, bold: true },
    { from: 5, to: 6, bold: true },
  ])
  const c = { ...b, ...mark(b, 'en', 6, 0, 3, { bold: true }) }
  assert.deepEqual(c.runs.en, [
    { from: 0, to: 1, bold: true },
    { from: 1, to: 5, bold: true, underline: true },
    { from: 5, to: 6, bold: true },
  ])
  assert.equal(inkAt(a, 'en', 3).bold, undefined)
  assert.equal(validLayers({ layers: [c] }), true)
})

test('editing a template field translates ranges and preserves page metadata and other copy', () => {
  const p = makePage()
  p.fr.title = 'À Lomé'
  const l = title(p)
  const style = mark(l, 'fr', 6, 2, 6, { italic: true })
  const a = { ...p, ...update(p, l, style) }
  const b = { ...a, ...revise(a, title(a), 'fr', 'Vivre à Lomé') }
  assert.deepEqual(title(b).runs.fr, [{ from: 8, to: 12, italic: true }])
  assert.equal(b.fr.title, 'Vivre à Lomé')
  assert.equal(b.fr.caption, p.fr.caption)
  assert.deepEqual(b.en, p.en)
  const c = { ...b, ...revise(b, title(b), 'fr', 'Vivre à Lo–mé') }
  assert.deepEqual(title(c).runs.fr, [{ from: 8, to: 13, italic: true }])
  const cleared = { ...c, ...revise(c, title(c), 'fr', '') }
  assert.deepEqual(title(cleared).runs.fr, [])
  assert.equal(cleared.fr.title, '')
  assert.equal(title(a).runs.fr[0].from, 2)
  assert.ok(validLayers(cleared))
})

test('changing a free text layer on a duplicated page leaves the source and template fields intact', () => {
  const doc = createProject()
  const p = doc.pages[0]
  const note = {
    id: 'note',
    kind: 'text',
    en: 'Discover',
    fr: 'Découvrir',
    runs: { fr: [{ from: 0, to: 9, underline: true }] },
  }
  p.layers = [...stack(p), note]
  const copy = clonePage(p)
  const changed = { ...copy, ...revise(copy, note, 'en', 'Deploy') }
  const moved = {
    ...changed,
    ...update(changed, note, { x: 0.5, y: 0.3, angle: -16, hidden: true, locked: true }),
  }
  doc.pages.push(moved)
  const [source, edited] = portable(doc).pages
  assert.notEqual(source.id, edited.id)
  assert.deepEqual(source.layers.at(-1), note)
  assert.equal(edited.layers.at(-1).en, 'Deploy')
  assert.equal(edited.layers.at(-1).fr, 'Découvrir')
  assert.equal(edited.layers.at(-1).runs.fr[0].underline, true)
  assert.equal(edited.layers.at(-1).angle, -16)
  assert.equal(edited.layers.at(-1).locked, true)
  assert.deepEqual(source.en, edited.en)
  assert.deepEqual(source.fr, edited.fr)
})

test('transparent working copies round trip only on image layers', () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII='
  const doc = createProject()
  const layer = { id: 'cutout', kind:'image', photo:png }
  doc.pages[0].layers = [layer]
  assert.equal(portable(doc).pages[0].layers[0].photo, png)
  const oversized = Buffer.from(png.split(',')[1], 'base64')
  oversized.writeUInt32BE(8193, 16)
  for (const bad of ['data:image/png;base64,PHN2Zy8+', png.replace('png','webp'),
    png.slice(0,-1)+'!', 'data:image/png;base64,'+oversized.toString('base64')]) {
    layer.photo = bad
    assert.throws(() => portable(doc))
  }
  layer.photo = png
  layer.kind = 'box'
  assert.throws(() => portable(doc))
  layer.kind = 'image'
  doc.pages[0].picture = png
  assert.throws(() => portable(doc))
})

test('portable import rejects invalid layers before the editor attempts to draw them', () => {
  const l = { id: 'note', kind: 'text', en: 'abc', fr: 'Lomé' }
  const bad = [
    { kind: 'mystery' },
    { id: 'bad id' },
    { align: 'end' },
    { face: 'Unknown' },
    { bold: 'false' },
    { locked: 1 },
    { x: -0.1 },
    { y: 1.1 },
    { w: 0 },
    { h: 0 },
    { size: '20' },
    { size: 401 },
    { tracking: 30 },
    { angle: -181 },
    { opacity: 1.1 },
    { leading: 0.6 },
    { ink: 'blue' },
    { en: 1 },
    { fr: 'a'.repeat(4001) },
    { field: 'caption' },
    { kind: 'image' },
    { kind: 'image', photo: 'https://example.org/a.jpg' },
    { runs: { en: [{ from: 0, to: 4 }] } },
    {
      runs: {
        fr: [
          { from: 1, to: 3 },
          { from: 2, to: 4 },
        ],
      },
    },
    { runs: { en: [{ from: 0, to: 1, bold: 2 }] } },
    { runs: { fr: [{ from: 0.5, to: 4 }] } },
    { runs: { en: [{ from: 0, to: 0 }] } },
    { runs: { fr: [{ from: 0, to: 4, ink: '#fff' }] } },
  ]
  const invalid = bad.map((props) => [{ ...l, ...props }])
  invalid.push(
    [l, l],
    [
      { ...l, field: 'title' },
      { ...l, id: 'other', field: 'title' },
    ],
    Array.from({ length: 65 }, (_, i) => ({ ...l, id: 'text-' + i })),
  )
  for (const layers of invalid) {
    const doc = createProject()
    doc.pages[0].layers = layers
    assert.throws(() => portable(doc), JSON.stringify(layers).slice(0, 150))
  }
})
