// A deliberately narrow demuxer for sequential exports. Anything outside the
// supported subset is left to the browser's normal media element.
const maxSamples = 120_000
const maxBytes = 32 * 1024 * 1024

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Unsupported AVC sample table')
}

function children(parent: DataView, type: string, start = 0) {
  const matches: DataView[] = []
  let count = 0
  for (let i = start; i < parent.byteLength;) {
    const size = parent.getUint32(i)
    check(++count <= 1024 && size >= 8 && size <= parent.byteLength - i)
    const name = String.fromCharCode(...new Uint8Array(parent.buffer, parent.byteOffset + i + 4, 4))
    if (name === type) matches.push(new DataView(parent.buffer, parent.byteOffset + i + 8, size - 8))
    i += size
  }
  return matches
}

function box(parent: DataView, type: string, start = 0) {
  const boxes = children(parent, type, start)
  check(boxes.length === 1)
  return boxes[0]
}

function table(parent: DataView, type: string, stride: number) {
  const view = box(parent, type)
  const count = view.getUint32(4)
  check(count > 0 && count <= maxSamples && view.byteLength === 8 + count * stride)
  return { count, view }
}

function sampleOffsets(stbl: DataView, mdat: DataView, count: number) {
  const sizes = box(stbl, 'stsz')
  const constant = sizes.getUint32(4)
  check(sizes.getUint32(8) === count && sizes.byteLength === 12 + (constant ? 0 : count * 4))
  const chunks = table(stbl, 'stco', 4)
  const runs = table(stbl, 'stsc', 12)
  const offsets = new Uint32Array(count)
  const lengths = new Uint32Array(count)
  let index = 0, end = mdat.byteOffset
  for (let r = 0; r < runs.count; r++) {
    const base = 8 + r * 12
    const start = runs.view.getUint32(base)
    const limit = r + 1 < runs.count ? runs.view.getUint32(base + 12) : chunks.count + 1
    const perChunk = runs.view.getUint32(base + 4)
    check((r || start === 1) && start < limit && limit <= chunks.count + 1)
    check(runs.view.getUint32(base + 8) === 1 && perChunk && perChunk <= count - index)
    for (let i = start; i < limit; i++) {
      const offset = chunks.view.getUint32(8 + 4 * (i - 1))
      check(offset >= end && perChunk <= count - index)
      end = offset
      for (let j = 0; j < perChunk; j++, index++) {
        const length = constant || sizes.getUint32(12 + 4 * index)
        check(length && end + length <= mdat.byteOffset + mdat.byteLength)
        offsets[index] = end
        lengths[index] = length
        end += length
      }
    }
  }
  check(index === count)
  return { offsets, lengths }
}

// Samples arrive in decode order. B frames require their composition offsets
// and the track edit to map each packet onto the presentation clock.
function presentation(trak: DataView, stbl: DataView, count: number, step: number) {
  let delay = 0
  if (children(trak, 'edts').length) {
    const edit = table(box(trak, 'edts'), 'elst', 12)
    check(edit.count === 1 && edit.view.getUint8(0) === 0 && edit.view.getUint32(16) === 65536)
    delay = edit.view.getInt32(12)
    check(delay >= 0)
  }
  const order = new Uint32Array(count)
  if (!children(stbl, 'ctts').length) {
    check(delay === 0)
    for (let i = 0; i < count; i++) order[i] = i
    return order
  }
  const data = table(stbl, 'ctts', 8)
  const version = data.view.getUint8(0)
  check(version <= 1)
  const seen = new Uint8Array(count)
  let i = 0
  for (let r = 0; r < data.count; r++) {
    const base = 8 + r * 8
    const length = data.view.getUint32(base)
    const shift = version ? data.view.getInt32(base + 4) : data.view.getUint32(base + 4)
    const difference = (shift - delay) / step
    check(length && length <= count - i && Number.isInteger(difference))
    for (let j = 0; j < length; j++, i++) {
      const pts = i + difference
      check(pts >= 0 && pts < count && !seen[pts])
      seen[pts] = 1
      order[i] = pts
    }
  }
  check(i === count && order[0] === 0)
  return order
}

type Display = Pick<HTMLVideoElement, 'videoWidth' | 'videoHeight' | 'duration'>
export function avcTable(buffer: ArrayBuffer, video: Display) {
  check(buffer.byteLength <= maxBytes)
  const file = new DataView(buffer)
  const moov = box(file, 'moov')
  const mdat = box(file, 'mdat')
  check(!children(file, 'moof').length && !children(moov, 'mvex').length)
  const tracks = children(moov, 'trak')
  check(tracks.length <= 16)
  const pictures = tracks.filter(t => box(box(t, 'mdia'), 'hdlr').getUint32(8) === 0x76696465) // vide
  check(pictures.length === 1)
  const trak = pictures[0]
  const tkhd = box(trak, 'tkhd')
  // Preserve the media element's handling of rotations and display transforms.
  const identity = [65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000]
  check(tkhd.getUint8(0) === 0 && identity.every((n,i) => tkhd.getUint32(40 + i * 4) === n))
  const mdia = box(trak, 'mdia')
  const mdhd = box(mdia, 'mdhd')
  const scale = mdhd.getUint32(12)
  check(mdhd.getUint8(0) === 0 && scale)
  const stbl = box(box(mdia, 'minf'), 'stbl')
  const stsd = box(stbl, 'stsd')
  check(stsd.getUint32(4) === 1)
  const entry = box(stsd, 'avc1', 8)
  const width = entry.getUint16(24), height = entry.getUint16(26)
  check(width === video.videoWidth && height === video.videoHeight && width * height <= 1920 * 1080)
  check(!children(entry, 'clap', 78).length)
  if (children(entry, 'pasp', 78).length) {
    const aspect = box(entry, 'pasp', 78)
    check(aspect.getUint32(0) === aspect.getUint32(4))
  }
  const avc = box(entry, 'avcC', 78)
  check(avc.byteLength >= 7 && avc.byteLength <= 65536 && avc.getUint8(0) === 1)
  const description = new Uint8Array(buffer, avc.byteOffset, avc.byteLength)
  const codec = 'avc1.' + Array.from(description.subarray(1,4), v => v.toString(16).padStart(2,'0')).join('')
  const times = table(stbl, 'stts', 8)
  const count = times.view.getUint32(8)
  const step = times.view.getUint32(12)
  check(times.count === 1 && count > 0 && count <= maxSamples && step && scale <= 240 * step)
  check(Math.abs(count * step / scale - video.duration) < .001)
  const order = presentation(trak, stbl, count, step)
  const keys = new Uint8Array(count)
  if (children(stbl, 'stss').length) {
    const sync = table(stbl, 'stss', 4)
    for (let i = 0; i < sync.count; i++) {
      const index = sync.view.getUint32(8 + i * 4) - 1
      check(index >= 0 && index < count && !keys[index])
      keys[index] = 1
    }
    check(keys[0])
  } else keys.fill(1)
  const { offsets, lengths } = sampleOffsets(stbl, mdat, count)
  return { config: { codec, description, codedWidth: width, codedHeight: height }, count, order, keys,
    at: (seconds: number) => Math.max(0, Math.min(count - 1, Math.floor((seconds + .0005) * scale / step))),
    timestamp: (index: number) => Math.round(index * step / scale * 1e6),
    data: (index: number) => new Uint8Array(buffer, offsets[index], lengths[index]),
  }
}

export async function loadAvcTable(file: File, video: Display) {
  if (file.size > maxBytes || !/^video\/mp4(?:;|$)/i.test(file.type)) return
  return avcTable(await file.arrayBuffer(), video)
}
