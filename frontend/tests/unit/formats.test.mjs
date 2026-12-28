import test from 'node:test'
import assert from 'node:assert/strict'
import { formatInfo, formats, layoutFormat, validFormat } from '../../src/features/projects/formats.ts'
import { ruleFor, reviewRequired, guideInset, targetOf } from '../../src/features/publishing/placement.ts'
import { createProject, importProject, platforms } from '../../src/features/projects/model.ts'
import { toggleSize } from '../../src/features/rendering/artwork.ts'

test('Studio editing guides cover all destinations and monthly review has an exact UTC boundary', () => {
  for (const platform of platforms)
    for (const [format, [w, h]] of Object.entries(formats)) {
      const rule = ruleFor(platform, format, 2)
      assert.deepEqual([rule.version, rule.channel, rule.width, rule.height], [1, platform, w, h])
      assert.equal(rule.route, platform === 'Other' ? 'file-export' : 'manual-handoff')
      assert.ok(rule.source && rule.placement && rule.checkedOn)
      const review = Date.parse(rule.reviewDue)
      assert.equal(reviewRequired(rule, review - 1), false)
      assert.equal(reviewRequired(rule, review), true)
    }
  assert.equal(ruleFor('YouTube', 'story', 1).placement, 'Shorts')
  assert.equal(ruleFor('Instagram', 'portrait', 2).placement, 'Carousel')
  assert.equal(guideInset('YouTube', 'story'), '12% 15% 22% 7%')
  assert.equal(guideInset('LinkedIn', 'custom-2000x500'), '8% 5% 10% 24%')
  assert.equal(targetOf({ pages: [], format: 'cover' }), 'LinkedIn')
})
test('portable sizes preserve artwork, reject unknown versions and never silently change dimensions', () => {
  const p = createProject()
  p.presetVersion = 1
  for (const [id, shape] of [
    ['custom-128x512', 'story'],
    ['custom-4096x1024', 'cover'],
    ['custom-977x881', 'square'],
    ['custom-4096x4096', 'square'],
    ['custom-1600x900', 'landscape'],
  ]) {
    p.format = id
    Object.assign(p.pages[0], toggleSize(p.pages[0], id))
    assert.equal(layoutFormat(id), shape)
    const q = importProject(JSON.stringify(p))
    assert.deepEqual(q.pages[0].artwork, p.pages[0].artwork)
    assert.equal(q.format, id)
    assert.equal('custom-' + formatInfo(id).slice(0, 2).join('x'), id)
  }
  for (const id of [
    'custom-128x513',
    'custom-4097x1024',
    'custom-127x128',
    'custom-0128x128',
    'custom-128.0x128',
    'custom-128x128\n',
    'custom-999999x999999',
    '128x128',
    '__proto__',
    ['portrait'],
    null,
  ]) {
    assert.equal(validFormat(id), false)
    assert.throws(() => importProject(JSON.stringify({ ...p, format: id })))
  }
  assert.throws(() => importProject(JSON.stringify({ ...p, presetVersion: 2 })))
})
