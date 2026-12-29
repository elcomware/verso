import { loadAvcTable } from './decoderMp4'

// Borrow one full-resolution frame at a time. Repeated timestamps share a
// frame, and the next forward request releases anything no longer needed.
// The caller draws immediately. The decoder owns and closes every frame.
export async function sequentialDecoder(file: File, video: HTMLVideoElement) {
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') return
  let decoder: VideoDecoder | undefined
  let closed = false, done = false, flushing = false
  let sent = 0, received = 0, target = 0
  let wake: (() => void) | undefined
  const pending: VideoFrame[] = []

  function close() {
    closed = true
    if (decoder && decoder.state !== 'closed') decoder.close()
    for (const frame of pending) frame.close()
    pending.length = 0
    wake?.()
  }

  try {
    const track = await loadAvcTable(file, video)
    if (!track || typeof VideoFrame === 'undefined') return
    // With no explicit colour tag, browsers may choose BT.601 for SD video
    // while WebCodecs defaults to BT.709. Match the actual preview decoder.
    const first = new VideoFrame(video)
    const { matrix, primaries, transfer, fullRange } = first.colorSpace
    first.close()
    const config = { ...track.config, colorSpace: { matrix, primaries, transfer, fullRange } }
    if (!(await VideoDecoder.isConfigSupported(config)).supported) return
    const { count, keys, order, timestamp, data, at: sampleAt } = track
    function pump() {
      if (closed || flushing || !decoder) return
      try {
        // Keep the queue short while allowing decoder-internal reorder delay.
        while (sent < count && decoder.decodeQueueSize < 4 && pending.length < 3 && sent - received < 24) {
          const index = order[sent]
          decoder.decode(new EncodedVideoChunk({
            type: keys[sent] ? 'key' : 'delta',
            timestamp: timestamp(index),
            duration: timestamp(index + 1) - timestamp(index),
            data: data(sent),
          }))
          sent++
        }
        if (sent === count) {
          flushing = true
          void decoder.flush().then(() => { done = true; wake?.() }, close)
        }
      } catch { close() }
    }

    decoder = new VideoDecoder({
      output(frame) {
        const space = frame.colorSpace
        if (closed || frame.timestamp !== timestamp(received++) ||
            space.matrix !== matrix || space.primaries !== primaries ||
            space.transfer !== transfer || space.fullRange !== fullRange ||
            frame.displayWidth !== config.codedWidth || frame.displayHeight !== config.codedHeight) {
          frame.close()
          close()
          return
        }
        if (frame.timestamp < target) frame.close()
        else pending.push(frame)
        wake?.()
        pump()
      },
      error: close,
    })
    decoder.configure(config)
    decoder.ondequeue = pump

    async function at(seconds: number) {
      const index = sampleAt(seconds)
      const next = timestamp(index)
      if (closed || next < target) return
      if (!sent) {
        // A trimmed cut may begin far into its source. Start at the closest
        // preceding sync sample, falling back on long or open GOPs.
        let key = index
        while (key && !keys[key]) key--
        if (index - key > 300 || order[key] !== key) return
        sent = received = key
      } else if (index > received + 300) return
      target = next
      while (pending.length && pending[0].timestamp < target) pending.shift()!.close()
      pump()
      while (!closed && !done && !pending.length) {
        await new Promise<void>(resolve => {
          const timer = setTimeout(close, 1500)
          wake = () => { clearTimeout(timer); wake = undefined; resolve() }
        })
      }
      return pending[0]?.timestamp === target ? pending[0] : undefined
    }
    return { at, close }
  } catch {
    close()
    return
  }
}
