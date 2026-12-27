async function decode(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

// Count the source (often an inline data URL) and estimated RGBA bytes. Only
// settled images are retained. Concurrent paints share an in-progress decode.
export function imageCache(decodeImage = decode, budget = 24 * 1024 * 1024, limit = 16, idleMs = 0) {
  const pending = new Map<string, Promise<HTMLImageElement>>()
  const ready = new Map<string, { image: Promise<HTMLImageElement>; bytes: number }>()
  let retained = 0
  let idle: ReturnType<typeof setTimeout> | undefined
  function keepWarm() {
    if (idleMs <= 0) return
    clearTimeout(idle)
    idle = setTimeout(clear, idleMs)
  }
  function load(src: string): Promise<HTMLImageElement> {
    const hit = ready.get(src)
    if (hit) {
      ready.delete(src)
      ready.set(src, hit)
      keepWarm()
      return hit.image
    }
    const decoding = pending.get(src)
    if (decoding) return decoding
    const image = decodeImage(src).then((element) => {
      // A disposed renderer may already have released this request.
      if (pending.get(src) !== image) return element
      pending.delete(src)
      const bytes = 4 * element.naturalWidth * element.naturalHeight + src.length * 2
      if (bytes <= budget && limit > 0) {
        while (ready.size >= limit || retained + bytes > budget) {
          const [key, oldest] = ready.entries().next().value!
          ready.delete(key)
          retained -= oldest.bytes
        }
        ready.set(src, { image, bytes })
        retained += bytes
        keepWarm()
      }
      return element
    }, (error) => {
      if (pending.get(src) === image) pending.delete(src)
      throw error
    })
    pending.set(src, image)
    return image
  }
  function clear() {
    clearTimeout(idle)
    ready.clear()
    pending.clear()
    retained = 0
  }
  return { load, clear }
}
