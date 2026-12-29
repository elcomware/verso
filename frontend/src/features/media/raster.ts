export function rasterFormat(prefix: string) {
  if (prefix.startsWith('\xff\xd8\xff')) return 'JPEG'
  if (prefix.startsWith('\x89PNG\r\n\x1a\n')) return 'PNG'
  if (prefix.startsWith('RIFF') && prefix.slice(8, 12) === 'WEBP') return 'WebP'
}

// Match the project validator's PNG type and dimension bounds without decoding
// every pixel on every edit. File import also asks the browser to decode it.
export function validLayerPhoto(url: unknown): url is string {
  if (typeof url !== 'string') return false
  if (url.startsWith('data:image/jpeg;base64,')) return true
  const prefix = 'data:image/png;base64,'
  if (!url.startsWith(prefix)) return false
  const data = url.slice(prefix.length)
  if (data.length < 44 || data.length > 16 << 20 || data.length % 4 || /[^A-Za-z0-9+/]/.test(data.replace(/={1,2}$/, ''))) return false
  const header = atob(data.slice(0, 32))
  if (rasterFormat(header) !== 'PNG' || header.slice(8, 16) !== '\x00\x00\x00\x0dIHDR') return false
  const size = new DataView(Uint8Array.from(header.slice(16), c => c.charCodeAt(0)).buffer)
  const width = size.getUint32(0), height = size.getUint32(4)
  return width > 0 && height > 0 && width <= 8192 && height <= 8192 && width * height <= 16_000_000
}
