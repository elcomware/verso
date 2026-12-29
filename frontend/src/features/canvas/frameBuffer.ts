export type Damage = { x: number; y: number; w: number; h: number }

export function copyPixels(canvas: HTMLCanvasElement, source: HTMLCanvasElement, rect?: Damage) {
  const { width, height } = source
  if (canvas.width !== width || canvas.height !== height) {
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    rect = undefined
  }
  const ctx = canvas.getContext('2d')!
  if (rect) {
    const { x, y, w, h } = rect
    if (w > 0 && h > 0) {
      ctx.clearRect(x, y, w, h)
      ctx.drawImage(source, x, y, w, h, x, y, w, h)
    }
  } else {
    // Replace transparent pixels too, without resizing the backing store.
    ctx.globalCompositeOperation = 'copy'
    try { ctx.drawImage(source, 0, 0) }
    finally { ctx.globalCompositeOperation = 'source-over' }
  }
  return ctx
}

// Keep only the newest queued render while an older image is decoding.
// Never draw a stale page onto a different project or a live drag preview.
export function frameBuffer() {
  type Work = () => Promise<void>
  let pending: Work | undefined
  let active = false
  let buffer: HTMLCanvasElement | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  let revision = 0

  function release() {
    clearTimeout(idle)
    if (!active && buffer) {
      buffer.width = 0
      buffer = undefined
    }
  }
  async function run() {
    active = true
    clearTimeout(idle)
    while (pending) {
      const job = pending
      pending = undefined
      await job()
    }
    active = false
    // Typing and nudging can reuse one buffer. Release its extra copy
    // promptly on an idle editor, especially for 4096 px projects.
    if (buffer) idle = setTimeout(release, buffer.width * buffer.height > 4_000_000 ? 160 : 1200)
  }
  function submit(paint: (c: HTMLCanvasElement) => Promise<unknown>,
                  target: () => HTMLCanvasElement | null, fail: () => void) {
    const id = ++revision
    const job = async () => {
      const c = buffer ??= document.createElement('canvas')
      try {
        await paint(c)
        const board = id === revision && target()
        if (board) copyPixels(board, c)
      } catch {
        if (id === revision) fail()
      } finally {
        if (id !== revision && !pending) {
          c.width = 0
          buffer = undefined
        }
      }
    }
    pending = job
    if (!active) void run()
    return () => {
      if (revision === id) revision++
      if (pending === job) pending = undefined
    }
  }
  function clear() {
    revision++
    pending = undefined
    release()
  }
  return { submit, clear }
}

// Only transient gestures and live typing may use display resolution.
// Keep a valid pixel on the shortest side at very small zoom levels.
export function interactionScale(width: number, height: number, displayWidth: number, dpr: number) {
  return Math.max(1 / Math.min(width, height),
    Math.min(1, displayWidth * (dpr || 1) / width, Math.sqrt(1_600_000 / (width * height))))
}
