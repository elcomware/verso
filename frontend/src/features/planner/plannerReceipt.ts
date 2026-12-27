import { QueueError } from './queueMessages.ts'

// Only the local publishing service can acknowledge a saved job or status.
// Never treat an empty or unrelated response as proof of a change.
type ExpectedJob = {
  review?: unknown
  profileID?: string
  following?: { id: string; scheduledAt: string; localTime: string }[]
  id: string
  channel: string
  account?: string
  auto?: boolean
  scheduledAt: string
}

type ChangedJob = { id: string; status: 'confirmed' | 'cancelled' }

export function checkQueueReceipt(result: unknown, expected: ExpectedJob | ChangedJob) {
  if (result && typeof result === 'object') {
    const job = result as Record<string, unknown>
    if ('status' in expected) {
      if (expected.id && job.id === expected.id && job.status === expected.status) return
    } else if (
      (expected.review
        ? job.status === 'awaiting'
        : job.status === 'queued' || (!expected.auto && job.status === 'manual')) &&
      job.id === expected.id &&
      job.channel === expected.channel &&
      (!expected.profileID || (job.target as { id?: string })?.id === expected.profileID) &&
      (!expected.following ||
        (job.seriesId === expected.id &&
          Array.isArray(job.following) &&
          job.following.length === expected.following.length &&
          job.following.every(
            (v, i) =>
              v?.id === expected.following![i].id &&
              v.localTime === expected.following![i].localTime &&
              Date.parse(v.scheduledAt) === Date.parse(expected.following![i].scheduledAt),
          ))) &&
      job.account === (expected.account || '') &&
      job.auto === !!expected.auto &&
      typeof job.scheduledAt === 'string' &&
      Date.parse(job.scheduledAt) === Date.parse(expected.scheduledAt)
    )
      return
  }
  throw new QueueError('receipt')
}

export function retryTime(item: { retryAt?: string }) {
  return item.retryAt ? Date.parse(item.retryAt) || 0 : 0
}

// Datetime-local inputs display whole minutes. Round up a partial minute
// so the prefilled replacement is never earlier than the provider allows.
export function suggestedTime(item: { scheduledAt: string; retryAt?: string }) {
  return new Date(
    Math.max(
      Date.parse(item.scheduledAt),
      Date.now() + 3600000,
      Math.ceil(retryTime(item) / 60000) * 60000,
    ),
  )
}
