import assert from 'node:assert/strict'
import test from 'node:test'
import {
  build, check, defaults, maxCount, size, source, start, validState, vote,
} from '../../src/verso-agent/index.ts'
import { read, storageKey, storeDraft } from '../../src/features/wizard/storage.ts'

function admissions(lang = 'en') {
  const state = start(lang)
  const fr = lang === 'fr'
  state.brief.topic = fr ? 'Inscriptions scolaires et pièces demandées plusieurs fois' :
    'School admissions, parents, duplicate document requests'
  state.brief.action = fr ? 'Examinez un dossier cette semaine.' : 'Review one application this week.'
  state.title = fr ? 'Un seul dossier pour les parents' : 'Helping parents apply once'
  state.keep = 'parents'
  state.chosen = ['carousel', 'post', 'article']
  state.active = 'carousel'
  return state
}

function generate(state, kind, opts, budget = defaults(kind, 5).budget) {
  const { count } = defaults(kind, 5)
  const fr = state.brief.lang === 'fr'
  const result = build(state, kind, count, budget, 5, fr, opts)
  assert.ok(result.ok, result.error)
  assert.equal(check(result.draft, kind, 5, fr), '')
  return result.draft
}

// Restore the descriptor after each test, including in Node versions with a
// built-in localStorage getter. Only this fixture receives writes.
function memory(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map()
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
  return storage
}

test('five-page English and French carousels keep the headline, action and caption under revision', () => {
  for (const lang of ['en', 'fr']) {
    const state = admissions(lang)
    const initial = generate(state, 'carousel')
    initial.copy.sections[0].body = 'Long '.repeat(50).trim()
    assert.ok(size(initial.copy) > 70)
    initial.copy.sections[3].locked = true
    initial.captionLocked = true
    initial.copy.caption = lang === 'fr' ? 'Une légende approuvée.' : 'Approved introductory copy.'
    state.variants.carousel = initial
    const before = structuredClone(state)
    const next = generate(state, 'carousel', { renew: true }, 70)
    assert.equal(next.copy.sections.length + 1, 5)
    assert.ok(size(next.copy) <= 70)
    assert.equal(next.copy.title, state.title)
    assert.ok(next.copy.title.includes(state.keep))
    assert.deepEqual(next.copy.sections[3], before.variants.carousel.copy.sections[3])
    assert.equal(next.copy.sections[3].body, state.brief.action)
    assert.equal(next.copy.caption, initial.copy.caption)
    assert.equal(next.captionLocked, true)
    assert.deepEqual(state, before)
  }
})

test('a targeted rewrite leaves edited neighbours, captions and all other formats intact', () => {
  const state = admissions()
  for (const kind of state.chosen) {
    const v = generate(state, kind)
    v.copy.sections[0].body = 'My ' + kind + ' introduction.'
    v.copy.caption = 'My ' + kind + ' caption.'
    state.variants[kind] = v
  }
  const original = structuredClone(state)
  const next = generate(state, 'carousel', { one: 1, renew: true })
  assert.deepEqual(state, original)
  state.variants.carousel = next
  const old = original.variants.carousel.copy
  assert.notDeepEqual(next.copy.sections[1], old.sections[1])
  for (const i of [0, 2, 3]) assert.deepEqual(next.copy.sections[i], old.sections[i])
  assert.equal(next.copy.caption, old.caption)
  assert.equal(next.source, source(state))
  state.brief.audience = 'School leaders'
  assert.notEqual(source(state), next.source)
  assert.deepEqual(state.variants.post, original.variants.post)
  assert.deepEqual(state.variants.article, original.variants.article)
})

test('conflicts and exhausted alternatives never discard the approved draft', () => {
  const state = admissions()
  const v = generate(state, 'carousel')
  state.variants.carousel = v
  for (const s of v.copy.sections) s.locked = true
  v.captionLocked = true
  const before = structuredClone(state)
  for (const [count, budget, pages, opts] of [
    [4, 10, 5], [3, 110, 5], [4, 110, 4], [4, 110, 5, { one: 2, renew: true }],
    [4, 110, 5, { renew: true }], [4, 0, 5], [4, 5001, 5], [2.5, 110, 5],
  ]) {
    const result = build(state, 'carousel', count, budget, pages, false, opts)
    assert.equal(result.ok, false)
    assert.ok(result.error.trim())
    assert.deepEqual(state, before)
  }
})

test('word limits count the title and all sections and check the caption separately', () => {
  assert.equal(maxCount('carousel', 5), 4)
  assert.equal(maxCount('video', 3), 2)
  assert.equal(maxCount('post', 5), 1)
  const v = generate(admissions(), 'post')
  v.copy = { title: 'One day', sections: [{ title: 'Start', body: 'Here\n  now' }], caption: 'A'.repeat(4000) }
  assert.equal(size(v.copy), 5)
  v.budget = 5
  assert.equal(check(v, 'post', 1, false), '')
  v.budget = 4
  assert.ok(check(v, 'post', 1, false))
  v.budget = 5
  v.copy.caption += '!'
  assert.ok(check(v, 'post', 1, false))
})

test('feedback is bounded and pausing it or starting fresh preserves existing preferences', () => {
  const state = admissions()
  const initial = structuredClone(state)
  const declined = vote(state.prefs, 'question', -20)
  assert.equal(declined.weights.question, -8)
  const promoted = vote(declined, 'question', 30)
  assert.equal(promoted.weights.question, 8)
  assert.equal(declined.weights.question, -8)
  const paused = { ...promoted, learn: false }
  assert.deepEqual(vote(paused, 'advice', 1), paused)
  assert.deepEqual(start('fr', paused).prefs, paused)
  assert.deepEqual(start('fr').prefs.weights, {})
  assert.deepEqual(state, initial)
})

test('resume restores per-format edits, locks and saved facts only in the chosen workspace', t => {
  memory(t)
  const state = admissions('fr')
  state.prefs = vote(state.prefs, 'benefit', 1)
  state.prefs.facts.push({ lang: 'fr', text: 'Les inscriptions ouvrent lundi.' })
  state.stage = 3
  state.cover = { id: 'sample', alt: 'Un formulaire' }
  for (const kind of state.chosen) {
    const draft = generate(state, kind)
    draft.copy.sections[0].locked = true
    draft.copy.caption = 'Légende ' + kind
    state.variants[kind] = draft
  }
  const saved = storeDraft('client-a', state, null)
  assert.ok(saved.text)
  assert.deepEqual(read('client-a', 'en'), { state, text: saved.text, failed: false })
  assert.deepEqual(read('client-b', 'en'), { state: start('en'), text: null, failed: false })
  assert.equal(validState(state), true)
})

test('stale writers, inaccessible storage and quota errors keep the last successful save', t => {
  const storage = memory(t)
  const state = admissions()
  const first = storeDraft('draft', state, null)
  assert.ok(first.text)
  state.brief.audience = 'Parents'
  const second = storeDraft('draft', state, first.text)
  assert.ok(second.text)
  assert.notEqual(first.text, second.text)
  assert.equal(storeDraft('draft', state, first.text).text, second.text)
  state.brief.audience = 'Staff'
  assert.equal(storeDraft('draft', state, first.text).error, 'conflict')
  storage.setItem = () => { throw new Error('quota') }
  assert.equal(storeDraft('draft', state, second.text).error, 'unavailable')
  assert.equal(read('draft', 'en').state.brief.audience, 'Parents')
  storage.getItem = () => { throw new Error('blocked') }
  assert.equal(storeDraft('draft', state, second.text).error, 'unavailable')
  assert.deepEqual(read('draft', 'fr'), { state: start('fr'), text: null, failed: true })
})

test('malformed or incompatible data cannot overwrite the original on disk', t => {
  const storage = memory(t)
  const state = admissions()
  state.variants.carousel = generate(state, 'carousel')
  const key = storageKey('draft')
  for (const bad of [
    { ...state, version: 99 }, { ...state, chosen: ['post', 'post'] },
    { ...state, brief: { ...state.brief, facts: [null] } },
    { ...state, prefs: { ...state.prefs, weights: { advice: 9 } } },
    { ...state, variants: { carousel: { ...state.variants.carousel, count: 2 } } },
  ]) {
    assert.equal(validState(bad), false)
    assert.equal(storeDraft('draft', bad, null).error, 'invalid')
    assert.equal(storage.getItem(key), null)
  }
  for (const raw of ['{', 'null', JSON.stringify({ ...state, version: 99 })]) {
    storage.setItem(key, raw)
    assert.equal(read('draft', 'en').failed, true)
    assert.equal(storeDraft('draft', state, null).error, 'conflict')
    assert.equal(storage.getItem(key), raw)
  }
})
