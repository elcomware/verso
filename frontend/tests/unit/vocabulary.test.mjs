import test from 'node:test'
import assert from 'node:assert/strict'
import { wordKey, checkKey, maxWords, decode, term, personalSpeller, saveWords, remembered } from '../../src/features/spelling/remembered.ts'
import { start, build, validState } from '../../src/verso-agent/index.ts'

test('accept only bounded, normalised lexical tokens and reject malformed stores', () => {
  assert.equal(term('  L’E\u0301cole  '), "l'école")
  assert.equal(term('CŒUR-de-lion'), 'cœur-de-lion')
  assert.equal(term('A'.repeat(48)), 'a'.repeat(48))
  for (const value of ['a', 'x'.repeat(49), 'one line', 'http://example.com', '@name', 'text\ntext', 'test@example.test', 'abc--def', '_hidden', 'a1b'])
    assert.equal(term(value), '')
  assert.deepEqual(decode(null), [])
  assert.deepEqual(decode('["École","école","VALLORA"]'), ['école','vallora'])
  for (const raw of [undefined, '{', '{}', '["OK",1]', '["two words"]', 'x'.repeat(150001), JSON.stringify(Array(maxWords+1).fill('aab'))])
    assert.equal(decode(raw), undefined)
})

test('private spelling suggestions honour English possessives and French elisions', () => {
  const en = personalSpeller(['vallora'], 'en')
  assert.ok(en.has('Vallora’s'))
  assert.ok(en.suggest('Vallorra').includes('Vallora'))
  const fr = personalSpeller(['évodie'], 'fr')
  assert.ok(fr.has('d’Évodie'))
  assert.ok(fr.suggest('l’Evodie').includes('l’Évodie'))
  assert.equal(fr.has('Vallora'), false)
  assert.equal(personalSpeller([], 'en'), undefined)
})

test('writes are guarded by the read revision and language, including removal', t => {
  const saved = new Map()
  const key = wordKey('a','fr')
  assert.notEqual(key, wordKey('b','fr'))
  assert.notEqual(key, wordKey('a','en'))
  assert.notEqual(checkKey('a'), checkKey('b'))
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'window',{value:new EventTarget(), configurable:true})
  Object.defineProperty(globalThis,'localStorage',{value:{
    setItem:(k,v) => saved.set(k,v), getItem:k => saved.get(k) ?? null, removeItem:k => saved.delete(k),
  }, configurable:true})
  t.after(() => {
    delete globalThis.window
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  assert.equal(saveWords(key, ['Vallora','VALLORA'], null), true)
  assert.deepEqual(remembered(key), ['vallora'])
  assert.deepEqual(remembered(wordKey('b','fr')), [])
  assert.equal(saveWords(key, [], null), false)
  assert.equal(saveWords(key, ['one line'], saved.get(key)), false)
  assert.equal(saveWords(key, Array(maxWords + 1).fill('word'), saved.get(key)), false)
  assert.deepEqual(remembered(key), ['vallora'])
  assert.equal(saveWords(key, [], saved.get(key)), true)
  assert.equal(saved.has(key), false)
  Object.defineProperty(globalThis, 'localStorage', { get:()=>{throw Error('Storage disabled')}, configurable:true })
  assert.deepEqual(remembered(key), [])
  assert.equal(saveWords(key, ['word'], null), false)
})

test('approved source notes stay out of generated content even after selection', () => {
  const s = start('en')
  const text = 'Follow the private-example timetable.'
  const source = 'Private reference XYZ'
  s.brief.topic = 'School admissions'
  s.title = 'School admissions'
  s.prefs.facts = [{lang:'en',text,source}]
  assert.equal(validState(s), true)
  const draft = () => {
    const result = build(s, 'article', 4, 320, 5, false)
    assert.equal(result.ok, true)
    return JSON.stringify(result.draft)
  }
  assert.doesNotMatch(draft(), /private-example|Private reference/)
  s.brief.facts = [text]
  assert.match(draft(), /private-example/)
  assert.doesNotMatch(draft(), /Private reference/)
  s.prefs.facts[0].source = 'a'.repeat(161)
  assert.equal(validState(s), false)
  s.prefs.facts[0].source = 17
  assert.equal(validState(s), false)
})
