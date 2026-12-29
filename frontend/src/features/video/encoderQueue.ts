// encodeQueueSize counts requests still waiting for the codec, not pictures
// accepted by the codec whose output callbacks have not reached the muxer.
export function encoderQueue(width: number, height: number, incomplete: string, signal?: AbortSignal) {
  const requestLimit = 3
  // Bound both counts. At 4K, keep only three unacknowledged pictures.
  const outputLimit = Math.max(requestLimit, Math.min(6, Math.floor(64 * 1024 * 1024 / (width * height * 4))))
  let failed = false
  let interrupt: (() => void) | undefined
  function fail() {
    failed = true
    interrupt?.()
  }

  // Called serially after each submitted picture, then once to finish.
  async function wait(encoder: VideoEncoder, sent: number, received: () => number, final = false) {
    signal?.throwIfAborted()
    if (failed) throw Error(incomplete)
    const drain = final || sent - received() >= outputLimit
    if (!drain && encoder.encodeQueueSize < requestLimit) return
    const canNotify = 'ondequeue' in encoder && typeof encoder.addEventListener === 'function'
    await new Promise<void>((resolve, reject) => {
      let done = false
      let timer: ReturnType<typeof setTimeout> | undefined
      function settle(error?: unknown) {
        if (done) return
        done = true
        clearTimeout(timer)
        interrupt = undefined
        signal?.removeEventListener('abort', stop)
        if (canNotify) encoder.removeEventListener('dequeue', ready)
        if (error !== undefined) reject(error)
        else resolve()
      }
      function stop() {
        settle(signal?.reason ?? Error(incomplete))
      }
      function ready() {
        if (encoder.encodeQueueSize < requestLimit) settle()
      }
      function flush() {
        if (canNotify) encoder.removeEventListener('dequeue', ready)
        // A broken implementation must not trap the export dialog forever.
        timer = setTimeout(fail, 30000)
        try {
          encoder.flush().then(() => {
            if (received() !== sent) fail()
            else settle()
          }, fail)
        } catch {
          fail()
        }
      }
      interrupt = stop
      signal?.addEventListener('abort', stop, { once: true })
      if (drain || !canNotify) return flush()
      encoder.addEventListener('dequeue', ready)
      // A few WebViews expose the event without firing it reliably.
      timer = setTimeout(() => {
        if (encoder.encodeQueueSize >= requestLimit) flush()
        else settle()
      }, 250)
      ready()
    })
    signal?.throwIfAborted()
    if (failed) throw Error(incomplete)
  }
  return { wait, fail, get failed() { return failed } }
}
