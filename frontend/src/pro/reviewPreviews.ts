// The open reviews view owns this memory. Never persist a client proof or
// store a full-size download here. A hit still requires live authorisation.
export class ReviewPreviews {
  private entries = new Map<string, string>()
  private generation = 0
  get size() { return this.entries.size }
  get bytes() {
    // Conservative UTF-16 bound on the JPEG data URLs.
    let bytes = 0
    for (const src of this.entries.values()) bytes += 2 * src.length
    return bytes
  }
  clear() {
    ++this.generation
    this.entries.clear()
  }
  async read(key: string, allowed: () => Promise<boolean>, download: () => Promise<string>, signal?: AbortSignal) {
    const generation = this.generation
    const hit = this.entries.get(key)
    try {
      if (hit && !await allowed()) throw Error('Review access unavailable')
      const src = hit || await download()
      if (signal?.aborted || this.generation !== generation || !src.startsWith('data:image/jpeg;base64,')) throw Error('Preview unavailable')
      const budget = 2 * 1024 * 1024
      if (src.length * 2 <= budget) {
        this.entries.delete(key)
        this.entries.set(key, src)
        while (this.entries.size > 4 || this.bytes > budget) {
          this.entries.delete(this.entries.keys().next().value!)
        }
      }
      return src
    } catch (e) {
      if (!signal?.aborted && this.generation === generation) this.clear()
      throw e
    }
  }
}

// Wails requests can finish after cancellation. Check the returned signal
// before displaying, caching or saving the response, even after a 200.
type RequestKind = 'list' | 'preview' | 'action'

export class ReviewRequests {
  private pending = new Map<RequestKind, AbortController>()

  begin(kind: RequestKind) {
    this.pending.get(kind)?.abort()
    const request = new AbortController()
    this.pending.set(kind, request)
    return request.signal
  }

  cancel(kind: RequestKind) {
    this.pending.get(kind)?.abort()
    this.pending.delete(kind)
  }

  clear() {
    for (const request of this.pending.values()) request.abort()
    this.pending.clear()
  }
}

const channel = 'studio-review-reset'
export function closeOtherReviews() {
  try {
    const sender = new BroadcastChannel(channel)
    sender.postMessage('clear')
    sender.close()
  } catch { /* No cross-tab messaging in this host. */ }
}
export function observeAccountChange(close: () => void) {
  try {
    const receiver = new BroadcastChannel(channel)
    receiver.onmessage = close
    return () => receiver.close()
  } catch { return () => {} }
}
