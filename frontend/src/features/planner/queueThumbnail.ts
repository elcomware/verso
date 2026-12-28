import { queueRequest } from './queueRequest'

// A schedule may show twelve posts at once. Fetch and decode just one list
// thumbnail at a time. Never cache a delivery across permission checks.
let pending = Promise.resolve()

async function thumbnail(path: string, signal: AbortSignal): Promise<string> {
  if (signal.aborted) return ''
  const { image } = await queueRequest<{ image: string }>(path, { signal })
  if (signal.aborted) return ''
  const prefix = /^data:(image\/(?:jpeg|png));base64,/.exec(image)
  if (!prefix) throw Error('Invalid queue image')
  // Older WebKit still displays the original image with CSS cropping.
  if (typeof createImageBitmap === 'undefined') return image
  const raw = atob(image.slice(prefix[0].length))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const source = await createImageBitmap(new Blob([bytes], { type: prefix[1] }))
  const tile = document.createElement('canvas')
  try {
    if (signal.aborted) return ''
    // Match object-fit:cover on the 44 by 54 CSS pixel list slot. Preserve
    // transparency at up to 3x density. The social preview keeps the original.
    const density = Math.min(3, Math.ceil(window.devicePixelRatio || 1))
    tile.width = 44 * density
    tile.height = 54 * density
    const scale = Math.max(tile.width / source.width, tile.height / source.height)
    const w = source.width * scale, h = source.height * scale
    const ctx = tile.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, (tile.width - w)/2, (tile.height - h)/2, w, h)
    return tile.toDataURL('image/png')
  } finally {
    source.close()
    tile.width = 0
  }
}

export function queueThumbnail(path: string, signal: AbortSignal): Promise<string> {
  const image = pending.then(() => thumbnail(path, signal))
  // A failed or cancelled row must not block the next visible one.
  pending = image.then(() => {}, () => {})
  return image
}
