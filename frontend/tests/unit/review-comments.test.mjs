import test from 'node:test'
import assert from 'node:assert/strict'
import { clonePage, createProject, importProject, makePage } from '../../src/features/projects/model.ts'
import {
  commentAnchor,
  displayMoment,
  locateComment,
  maxComments,
  parseMoment,
  validComments,
} from '../../src/features/review/reviewComments.ts'

const note = { id: 'n', revision: 7, createdMs: 5, locale: 'fr', text: 'À vérifier', state: 'open' }

test('Comments keep original revision coordinates in portable copies and follow moved pages, never clones', () => {
  const p = createProject()
  const [a] = p.pages,
    b = makePage(),
    c = makePage()
  p.pages = [a, b, c]
  const page = { ...note, ...commentAnchor(p, 2) }
  const timed = { ...note, ...commentAnchor(p, 0, 8000), id: 'second', state: 'resolved' }
  assert.equal(timed.pageId, b.id)
  assert.deepEqual(timed.moment, { atMs: 8000, offsetMs: 3000 })
  p.reviewComments = [page, timed]
  p.pages = [c, a, b]
  const copy = importProject(JSON.stringify(p))
  assert.notEqual(copy.id, p.id)
  assert.equal(copy.reviewComments[0].projectId, p.id)
  assert.equal(copy.reviewComments[0].pageNumber, 3)
  assert.equal(copy.reviewComments[0].revision, 7)
  assert.deepEqual(copy.reviewComments[1], timed)
  assert.deepEqual(locateComment(copy, page), { index: 0, ms: 0 })
  assert.deepEqual(locateComment(copy, timed), { index: 2, ms: 13000 })
  copy.pages[2].duration = 3
  assert.equal(locateComment(copy, timed), undefined)
  copy.pages[0] = clonePage(c)
  assert.equal(locateComment(copy, page), undefined)
  assert.doesNotThrow(() => importProject(JSON.stringify(copy)))
})

test('Review time accepts French decimals, uses exact cut boundaries and excludes the end', () => {
  const p = createProject()
  p.pages[0].duration = 4.1
  p.pages.push(makePage())
  for (const ms of [0, 4099, 4100, 9099, 70009, 299999]) assert.equal(parseMoment(displayMoment(ms)), ms)
  assert.equal(parseMoment('0:04,1'), 4100)
  for (const invalid of ['', '0:60', '-1:00', '00:08.0001', '1:2', '00:08x'])
    assert.ok(Number.isNaN(parseMoment(invalid)))
  assert.equal(commentAnchor(p, 0, 4099).pageNumber, 1)
  assert.equal(commentAnchor(p, 0, 4100).pageNumber, 2)
  assert.deepEqual(commentAnchor(p, 0, 4100).moment, { atMs: 4100, offsetMs: 0 })
  for (const ms of [-1, NaN, 9100, 1.5]) assert.equal(commentAnchor(p, 0, ms), undefined)
})

test('Review annotations are bounded and validated on import', () => {
  const p = createProject()
  const first = { ...note, ...commentAnchor(p, 0, 0) }
  const full = Array.from({ length: maxComments }, (_, i) => ({ ...first, id: 'n' + i }))
  assert.ok(validComments(full))
  assert.ok(validComments([{ ...first, text: '👋'.repeat(600) }]))
  for (const list of [
    [],
    [first, first],
    [...full, first],
    ...[
      { id: ' ' },
      { pageId: '' },
      { projectId: '/' },
      { pageNumber: 21 },
      { revision: 0 },
      { createdMs: 0 },
      { text: '  ' },
      { text: '👋'.repeat(601) },
      { locale: 'it' },
      { state: 'pending' },
      { moment: { atMs: 0 } },
      { moment: { atMs: 900, offsetMs: 0 } },
      { moment: { atMs: 15000, offsetMs: 15000 } },
      { privateText: 'scratchpad' },
    ].map((overrides) => [{ ...first, ...overrides }]),
  ]) {
    assert.equal(validComments(list), false)
    assert.throws(() => importProject(JSON.stringify({ ...p, reviewComments: list })))
  }
})
