// Only the local publishing service can acknowledge a saved job or status.
// Never treat an empty or unrelated response as proof of a change.
type ExpectedJob = {
  id: string
  channel: string
  account?: string
  auto?: boolean
  scheduledAt: string
}

export function checkQueueReceipt(result: unknown, expected: ExpectedJob | 'confirmed' | 'cancelled') {
  if (result && typeof result === 'object') {
    const job = result as Record<string, unknown>
    if (typeof expected === 'string') {
      if (job.status === expected) return
    } else if (
      (job.status === 'queued' || (!expected.auto && job.status === 'manual')) &&
      job.id === expected.id &&
      job.channel === expected.channel &&
      job.account === (expected.account || '') &&
      job.auto === !!expected.auto &&
      typeof job.scheduledAt === 'string' &&
      Date.parse(job.scheduledAt) === Date.parse(expected.scheduledAt)
    )
      return
  }
  throw Error('The change was not confirmed. Refresh the queue before trying again.')
}
