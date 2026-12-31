import { studioFetch } from '../../adapters/platform'

// Only the count crosses into the exit UI. The native transport can finish
// after cancellation, so bound the wait separately from aborting the fetch.
export async function pendingDelivery(signal: AbortSignal): Promise<number> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const abort = () => controller.abort()
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
  signal.addEventListener('abort', abort, {once:true})
  try {
    const timeout = new Promise<never>((_,reject) => {
      controller.signal.addEventListener('abort', () => reject(new DOMException('Cancelled','AbortError')), {once:true})
      timer = setTimeout(abort,7000)
    })
    const read = async () => {
      const response = await studioFetch('/api/deliveries',{cache:'no-store',signal:controller.signal})
      if (!response.ok) throw Error('Schedule unavailable')
      const jobs: {auto:boolean;status:string}[] = await response.json()
      return jobs.filter(job => job.auto && ['queued','sending'].includes(job.status)).length
    }
    return await Promise.race([read(),timeout])
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',abort)
  }
}
