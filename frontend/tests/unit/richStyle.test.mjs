import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createProject, importProject } from '../../src/features/projects/model.ts'
import { letterCase, mark, stack, update, validTextRuns } from '../../src/features/layers/layers.ts'
import { validCopyOverrides } from '../../src/features/projects/copyVariants.ts'
import { applyRichStyle, changeRichCase, reviseRichText, richCSS } from '../../src/features/typography/richStyle.ts'

test('ranges preserve a pasted link and independent styles as a user edits selections', () => {
  const href = 'https://example.org/report'
  const original = [{ from: 0, to: 6, href }]
  const a = applyRichStyle(original, 2, 5, { scale: 125, script: 'super', strike: true })
  const b = applyRichStyle(a, 0, 5, { highlight: '#123ABC' })
  const c = applyRichStyle(b, 2, 5, { highlight: undefined, scale: undefined, script: undefined, strike: undefined })
  assert.deepEqual(c, [{ from: 0, to: 2, href, highlight: '#123ABC' }, { from: 2, to: 6, href }])
  assert.deepEqual(reviseRichText(c, 'Book 2', 'Bóook 2'), [{ from: 0, to: 3, href, highlight: '#123ABC' }, { from: 3, to: 7, href }])
  assert.equal(richCSS(b[1]).fontSize, '87.5%')
  assert.equal(richCSS({ underline: true, strike: true }).textDecoration, 'underline line-through')
  assert.deepEqual(original, [{ from: 0, to: 6, href }])
})

test('case changes map UTF-16 ranges across expansions and accents and keep the other language', () => {
  const text = '🌸 Straße · Lomé'
  const source = [{ from: 7, to: 8, bold: true }, { from: 12, to: 16, script: 'sub' }]
  const upper = changeRichCase(text, source, 3, 9, 'upper')
  assert.equal(upper.text, '🌸 STRASSE · Lomé')
  assert.equal(upper.to, 10)
  assert.deepEqual(upper.runs, [{ from: 7, to: 9, bold: true }, { from: 13, to: 17, script: 'sub' }])
  const p = createProject().pages[0]
  const layer = stack(p).find(l => l.id === 'title')
  p.en.title = 'au cœur de lomé'
  const en = mark(layer, 'en', p.en.title.length, 11, 15, { highlight: '#334455', ink: '#ffffff' })
  const next = { ...p, ...update(p, layer, en) }
  const changed = letterCase(next, stack(next).find(l => l.id === 'title'), 'en', 0, 0, 'title')
  const page = { ...next, ...changed.patch }
  assert.equal(page.en.title, 'Au Cœur De Lomé')
  assert.deepEqual(page.fr, p.fr)
  assert.deepEqual(stack(page).find(l => l.id === 'title').runs.en, en.runs.en)
  const saved = importProject(JSON.stringify({ ...createProject(), pages: [page] }))
  assert.equal(saved.pages[0].en.title, page.en.title)
})

test('rich canvas and detached copy reject invalid paint, size, scripts and split surrogate pairs', () => {
  for (const props of [
    { script: 'normal' }, { scale: 301 }, { scale: 0 }, { scale: 50.5 },
    { strike: 1 }, { highlight: '#f000' }, { ink: 'red' }, { from: 1 }, { to: 1 },
    { href: 'https://example.org' },
  ]) {
    const runs = [{ from: 0, to: 2, ...props }]
    assert.equal(validTextRuns(runs, '🌞'), false)
    assert.equal(validCopyOverrides({ wide: { fr: { title: { value: '🌞', runs } } } }), false)
  }
  assert.ok(validTextRuns([{ from: 0, to: 2, scale: 300, script: 'sub', strike: true }], '🌞'))
})
