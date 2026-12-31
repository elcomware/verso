// AVC levels from H.264 Annex A. A picture occupies a whole number of
// 16 × 16 macroblocks, including partial blocks at the right and bottom.
const levels = [
  // level_idc, MaxFS, MaxMBPS
  [31, 3600, 108000],
  [32, 5120, 216000],
  [40, 8192, 245760],
  [42, 8704, 522240],
  [50, 22080, 589824],
  [51, 36864, 983040],
  [52, 36864, 2073600],
  [60, 139264, 4177920],
] as const

export function h264Configs(width: number, height: number, framerate: number): VideoEncoderConfig[] {
  if (width % 2 || height % 2 || !(width > 0 && height > 0 && framerate > 0)) return []
  const cols = Math.ceil(width / 16), rows = Math.ceil(height / 16)
  const level = levels.find(([, area, throughput]) =>
    cols * rows <= area && Math.max(cols, rows) ** 2 <= 8 * area && cols * rows * framerate <= throughput,
  )
  if (!level) return []
  // Target ~8 Mb/s for 1080p30. Faster animation gets a higher budget
  // while allowing the encoder to reuse information between adjacent frames.
  const bitrate = 100_000 * Math.max(10, Math.round(80 * width * height / (1920 * 1080) * Math.sqrt(framerate / 30)))
  return ['64', '42'].map(profile => ({
    codec: 'avc1.' + profile + '00' + level[0].toString(16),
    width, height, bitrate, framerate, avc: { format: 'avc' },
  }))
}

// isConfigSupported can be optimistic, especially with large canvases.
// Require one real keyframe and MP4 decoder metadata at the requested size.
async function testFrame(config: VideoEncoderConfig, signal?: AbortSignal) {
  const canvas = document.createElement('canvas')
  canvas.width = config.width
  canvas.height = config.height
  let accepted = false
  let encoder: VideoEncoder | undefined
  const close = () => {
    if (encoder && encoder.state !== 'closed') encoder.close()
  }
  try {
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return false
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    encoder = new VideoEncoder({
      output(chunk, meta) {
        const decoder = meta?.decoderConfig
        accepted = chunk.type === 'key' && chunk.byteLength > 0 && !!decoder?.description &&
          (decoder.codedWidth ?? config.width) === config.width &&
          (decoder.codedHeight ?? config.height) === config.height
      },
      error() { accepted = false },
    })
    signal?.addEventListener('abort', close, { once: true })
    encoder.configure(config)
    const frame = new VideoFrame(canvas, { timestamp: 0, duration: Math.round(1e6 / config.framerate!) })
    try {
      encoder.encode(frame, { keyFrame: true })
    } finally {
      frame.close()
    }
    await encoder.flush()
    return accepted
  } finally {
    signal?.removeEventListener('abort', close)
    close()
    canvas.width = canvas.height = 0
  }
}

export async function probeH264(width: number, height: number, fps: number, signal?: AbortSignal, quality: 'high' | 'standard' | 'compact' = 'high') {
  signal?.throwIfAborted()
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return
  for (const config of h264Configs(width, height, fps)) {
    if (config.bitrate) {
      const factor = quality === 'compact' ? 0.4 : quality === 'standard' ? 0.7 : 1
      config.bitrate = Math.round(config.bitrate * factor)
    }
    try {
      const { supported } = await VideoEncoder.isConfigSupported(config)
      signal?.throwIfAborted()
      if (supported && await testFrame(config, signal)) return config
    } catch {
      // Try the other profile only for device errors, never for cancellation.
      signal?.throwIfAborted()
    }
  }
}

// Suggested sizes are never substituted for the selected canvas.
export function alternatives(width: number, height: number, fps: number) {
  const sizes: [number, number, number][] = []
  const even = (px: number) => Math.max(128, 2 * Math.floor(px / 2))
  for (const edge of [Math.max(width, height), 1920, 1280]) {
    if (edge > Math.max(width, height)) continue
    const scale = edge / Math.max(width, height)
    const w = even(width * scale), h = even(height * scale)
    for (const rate of new Set([fps, Math.min(fps, 30)])) {
      if (w === width && h === height && rate === fps) continue
      if (!sizes.some(([x, y, r]) => x === w && y === h && r === rate)) sizes.push([w, h, rate])
    }
  }
  return sizes
}

// Some Chromium software encoders accept level 6 but return an AVC record
// tagged 5.1 for 4096 × 2304 at 60 fps. That undersells the required decoder
// throughput. Raise the minimum decoder level in both avcC and the embedded
// sequence parameter sets, never lowering it or modifying encoded pictures.
export function avcMetadata(meta: EncodedVideoChunkMetadata | undefined, config: VideoEncoderConfig) {
  const decoder = meta?.decoderConfig
  const source = decoder?.description
  const level = parseInt(config.codec.slice(-2), 16)
  if (!decoder || !source || level < 60) return meta
  const bytes = ArrayBuffer.isView(source)
    ? new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    : new Uint8Array(source)
  if (bytes[0] !== 1 || bytes.length < 7) throw Error('Invalid H.264 decoder record.')
  if (bytes[3] >= level) return meta
  const record = bytes.slice()
  record[3] = level
  const count = record[5] & 31
  if (!count) throw Error('Missing H.264 sequence parameters.')
  let at = 6
  for (let i = 0; i < count; i++) {
    const length = 256 * record[at] + record[at + 1]
    at += 2
    if (length < 4 || at + length > record.length || (record[at] & 31) !== 7)
      throw Error('Invalid H.264 sequence parameters.')
    record[at + 3] = Math.max(record[at + 3], level)
    at += length
  }
  return {
    ...meta,
    decoderConfig: { ...decoder, codec: decoder.codec.slice(0, -2) + level.toString(16), description: record.buffer },
  }
}
