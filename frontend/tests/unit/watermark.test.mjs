import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chooseMark, markRules, parseMark, emptyMark } from '../../src/features/export/watermarkPolicy.ts'

test('normal paid rules require Studio attribution on Free even after downgrade', () => {
  for (const plan of ['Free','Mini','Max','Ultimate']) {
    const rule = markRules(plan)
    assert.equal(rule.visible(false), true)
    assert.equal(rule.visible(true), plan === 'Free')
    assert.equal(markRules(plan, 'off').visible(false), false)
    assert.equal(markRules(plan, 'optional').visible(true), false)
    assert.equal(markRules(plan, 'required').visible(true), true)
    assert.equal(markRules(plan, 'unknown').visible(true), true)
    assert.equal(markRules(plan, 'paid', 'free, Ultimate').visible(true), plan !== 'Ultimate')
  }
})
test('an explicit unbranded override differs from using the workspace mark', () => {
  const mine = parseMark({ ...emptyMark, name: ' School ' })
  assert.equal(chooseMark(mine).name,'School')
  assert.equal(chooseMark(mine, emptyMark).name,'')
  assert.throws(() => parseMark({ ...mine, logo:'https://example.org/not-local.png' }))
  assert.throws(() => parseMark({ ...mine, corner:'middle' }))
})
