import { test } from 'node:test'
import assert from 'node:assert/strict'
import { expandSchedule, initialRule, formatted, captionText } from '../../src/features/planner/socialSchedule.ts'
const rule = (frequency, opts = {}) => ({ ...initialRule, frequency, ...opts })
const expand = (wall, zone, f, opts) => expandSchedule(wall, zone, rule(f, opts), 0)
test('series use the local clock across calendar and daylight changes', () => {
  const plan = expand('2027-03-07T09:00', 'America/New_York', 'weekly')
  assert.deepEqual(
    plan.rows.map((m) => m.at.toISOString()),
    ['2027-03-07T14:00:00.000Z', '2027-03-14T13:00:00.000Z', '2027-03-21T13:00:00.000Z'],
  )
  assert.equal(expand('2027-03-13T02:30', 'America/New_York', 'daily').error, 'gap')
  assert.equal(expand('2027-11-07T01:30', 'America/New_York', 'once').error, 'fold')
  const at = (fold) =>
    expand('2027-11-07T01:30', 'America/New_York', 'once', { fold }).rows[0].at.toISOString()
  assert.equal(at('earlier'), '2027-11-07T05:30:00.000Z')
  assert.equal(at('later'), '2027-11-07T06:30:00.000Z')
  assert.equal(expand('2027-01-31T15:30', 'Africa/Lome', 'monthly').error, 'short')
  assert.equal(expand('2027-01-30T15:30', 'Africa/Lome', 'weekly', { count: 64 }).error, 'count')
  assert.equal(expand('2027-01-30T15:30', 'Africa/Lome', 'weekly', { interval: 0 }).error, 'count')
  assert.deepEqual(
    expand('2027-01-06T09:00', 'Africa/Lome', 'weekly', { days: [4, 0], interval: 2 }).rows.map(
      (m) => m.wall,
    ),
    ['2027-01-07T09:00', '2027-01-10T09:00', '2027-01-21T09:00'],
  )
})
test('legacy captions stay literal and rich copy converts visibly to plain text', () => {
  const s = '**Hello** *世界* __Lomé__\n<img> #Atelier'
  assert.equal(captionText(s, false), s)
  assert.equal(captionText(s, true), 'Hello 世界 Lomé\n<img> #Atelier')
  assert.equal(formatted(s)[0].mark, 'bold')
  assert.equal(formatted(s)[4].mark, 'underline')
})
