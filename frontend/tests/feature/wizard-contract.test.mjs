import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { versoAgent as api, formats } from '../../src/verso-agent/index.ts'

const limits = { available: formats, pages: 5, language: 'en' }

test('the package runs in isolation, with only its public entry, no client or host services', t => {
  const root = new URL('../../src/verso-agent/', import.meta.url)
  const temp = mkdtempSync(join(tmpdir(), 'verso-agent-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  cpSync(root, temp, { recursive: true })
  const manifest = JSON.parse(readFileSync(join(temp, 'package.json')))
  assert.equal(manifest.exports, './index.ts')
  assert.equal(manifest.private, true)
  assert.deepEqual(Object.keys(manifest.dependencies ?? {}), [])
  for (const name of readdirSync(temp).filter(n => n.endsWith('.ts'))) {
    const code = readFileSync(join(temp, name), 'utf8')
    for (const [, spec] of code.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g))
      assert.match(spec, /^\.\/[a-z]+\.ts$/i)
    assert.doesNotMatch(code, /\b(?:localStorage|indexedDB|window|document|navigator|fetch|XMLHttpRequest|WebSocket|process)\s*(?:\.\w|\()/)
  }
  const run = () => execFileSync(process.execPath, ['example.mjs'], { cwd: temp, encoding: 'utf-8', env: {} })
  const output = run()
  assert.equal(output, run())
  const demo = JSON.parse(output)
  assert.equal(demo.mode, 'none')
  assert.equal(demo.version, 1)
  assert.equal(demo.stage, 4)
  assert.deepEqual(demo.drafts, ['carousel', 'post'])
  assert.equal(demo.match.domain, 'admissions')
  assert.equal(demo.match.points, 4)
  assert.equal(demo.options.length, 6)
  assert.ok(demo.options.every(o => o.title.includes('parents')))
  assert.notDeepEqual(demo.before, demo.after)
  assert.equal(demo.locked.locked, true)
  assert.equal(demo.locked.body, 'Send each family a checklist before asking for documents.')
  assert.equal(demo.words, 57)
  assert.match(demo.rejected, /at least 45 words/)
})

test('only explicit choices advance. Invalid inputs do not alter the campaign', () => {
  const blank = api.start('en')
  assert.equal(api.modeDecision().mode, api.mode)
  assert.equal(api.advance(blank, limits).code, 'topic-required')
  const b = { ...blank.brief, topic: 'Orchard map' }
  assert.equal(api.advance({ ...blank, brief: b }, limits).code, 'fact-required')
  assert.equal(api.explain(b).domain, null)
  const first = api.advance({ ...blank, brief: { ...b, facts: ['  Plot A  ', 'Plot A'] } }, limits)
  assert.deepEqual(first.state.brief.facts, ['Plot A'])
  assert.deepEqual(blank.brief.facts, [])
  assert.equal(api.advance({ ...first.state, chosen: [] }, limits).code, 'format-required')
  assert.equal(api.advance(first.state, { ...limits, available: [] }).code, 'unavailable')
  const second = api.advance(first.state, limits).state
  const snapshot = JSON.stringify(second)
  assert.equal(api.advance(second, limits).code, 'title-required')
  assert.equal(api.advance({ ...second, keep: 'map', title: 'Plot A' }, limits).code, 'phrase-required')
  assert.equal(JSON.stringify(second), snapshot)
})

test('public workflow guards stale drafts, target bounds and the Review boundary', () => {
  const s = api.start('en')
  s.brief.topic = 'School admissions'
  const first = api.advance(s, limits).state
  const choices = { ...first, chosen: [...formats], active: 'carousel' }
  const second = api.advance(choices, limits).state
  const title = api.headings(second.brief)[0]
  const submitted = { ...second, ...title }
  const generated = api.advance(submitted, limits)
  assert.deepEqual(generated.warnings, {})
  assert.deepEqual(submitted.variants, {})
  const drafts = generated.state
  assert.equal(Object.keys(drafts.variants).length, 7)
  assert.ok(api.validState(JSON.parse(JSON.stringify(drafts))))
  const { count, budget } = drafts.variants.carousel
  for (const one of [-1, 1.2, count]) {
    assert.equal(api.build(drafts, 'carousel', count, budget, 5, false, { one }).ok, false)
  }
  assert.equal(api.advance({ ...drafts, title: 'Changed' }, limits).code, 'draft-pending')
  assert.equal(api.advance(drafts, { ...limits, pages: 3 }).code, 'limits')
  const final = api.advance(drafts, limits)
  assert.equal(final.state.stage, 4)
  assert.equal(api.advance(final.state, limits).code, 'in-review')
  const revisited = api.advance({ ...final.state, stage: 2 }, limits).state
  assert.deepEqual(revisited.prefs, final.state.prefs)
  assert.deepEqual(revisited.variants, final.state.variants)
})

test('explanation reports the actual ranked order including a chosen preference', () => {
  const s = api.start('fr')
  s.brief.topic = 'Inscriptions scolaires'
  const weights = { contrast: 3, problem: -3 }
  const report = api.explain(s.brief, weights)
  assert.equal(report.ranking[0].angle, 'contrast')
  assert.deepEqual(report.ranking.map(r => r.angle), api.headings(s.brief, { weights }).map(h => h.angle))
  assert.ok(report.cues.length > 0)
})

test('declining a recognised subject removes the matching voice from every operation', () => {
  const state = api.start('en')
  state.brief.topic = 'School admissions'
  state.brief.literal = true
  assert.equal(api.analyse(state.brief).recognised, false)
  assert.equal(api.explain(state.brief).domain, null)
  assert.equal(api.advance(state, limits).code, 'fact-required')
  state.brief.facts = ['Check the start date on the public calendar.']
  const step = api.advance(state, limits)
  assert.equal(step.ok, true)
  assert.ok(api.headings(state.brief).every(h => !h.title.includes('parents')))
  const result = api.build({ ...state, title: 'Our calendar' }, 'article', 4, 320, 5, false)
  assert.equal(result.draft.copy.sections[0].body, state.brief.facts[0])
  assert.ok(!JSON.stringify(result.draft.copy).includes('parents'))
  assert.equal(api.validState({ ...state, brief: { ...state.brief, literal: 1 } }), false)
})
