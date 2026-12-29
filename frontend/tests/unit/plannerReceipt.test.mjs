import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkQueueReceipt } from '../../src/features/planner/plannerReceipt.ts'
import { QueueError, queueMessage } from '../../src/features/planner/queueMessages.ts'

test('cancellation and manual handoff apply only to the selected delivery', () => {
  for (const status of ['confirmed', 'cancelled']) {
    const expected = { id: 'selected', status }
    checkQueueReceipt(expected, expected)
    for (const result of [null, { status }, { id: 'another', status }, { ...expected, status: 'queued' }]) {
      assert.throws(() => checkQueueReceipt(result, expected), { code: 'receipt' })
    }
  }
})

test('a replacement must match the selected profile even when display names coincide', () => {
  const expected = { id: 'next', channel: 'linkedin', account: 'Studio', profileID: 'page', scheduledAt: '2030-04-01T08:00:00Z' }
  const receipt = { ...expected, status: 'queued', auto: false, target: { id: 'page' } }
  checkQueueReceipt(receipt, expected)
  assert.throws(() => checkQueueReceipt({ ...receipt, target: { id: 'person' } }, expected), QueueError)
})

test('queue failures are translated from stable service codes', () => {
  assert.match(queueMessage(new QueueError('conflict'), 'fr'), /Actualisez/)
  assert.match(queueMessage(new QueueError('receipt')), /not confirmed/)
  for (const value of ['body of an unrelated error', 'constructor', null]) {
    assert.equal(queueMessage(new QueueError(value), 'fr'), queueMessage(new QueueError('storage'), 'fr'))
  }
})
