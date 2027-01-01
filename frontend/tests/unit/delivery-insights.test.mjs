import assert from 'node:assert/strict'
import {test} from 'node:test'
import {totals,scheduledCounts} from '../../src/features/planner/deliveryInsights.ts'
const record=(status,extra={})=>({status,scheduledAt:'2027-01-01T01:00:00Z',...extra})
test('local confirmation, actual verified receipts and review statuses remain distinct',()=>{
  const rows=[
    record('confirmed'), record('published',{receipt:'real-receipt',verifiedAt:'2027-01-01T01:03:00Z'}),
    record('held'),record('failed'),record('awaiting'),record('manual'),record('queued'),
    record('unknown'),record('cancelled'),record('confirmed',{replacedBy:'next'}),record('published',{replacedBy:'next',receipt:'superseded',verifiedAt:'2027-01-01T01:03:00Z'})
  ]
  assert.deepEqual(totals(rows),{posted:2,attention:4,upcoming:1,manual:1,verified:1,held:1,failed:1,awaiting:1,ready:1,cancelled:3})
  assert.deepEqual([...scheduledCounts(rows,'UTC')],[['2027-01-01',2]])
  assert.deepEqual([...scheduledCounts(rows,'America/New_York')],[['2026-12-31',2]])
  assert.equal(totals([record('published')]).verified,0,'No receipt is not proof of a verified provider delivery')
})
