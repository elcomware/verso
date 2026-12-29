// The muxer writes media in order, then seeks back to fill the reserved
// fast-start header. Let the browser back finished chunks with disk. Seeking
// uses immutable Blob slices instead of copying a whole film into JS memory.
export function mp4Parts() {
  let parts: Blob[] = [], length = 0
  function onData(data: Uint8Array, position: number) {
    const piece = new Blob([data as BlobPart])
    if (position < length) {
      const file = new Blob(parts)
      parts = [file.slice(0, position), piece, file.slice(position + piece.size)]
    } else {
      if (position > length) parts.push(new Blob([new Uint8Array(position - length)]))
      parts.push(piece)
    }
    length = Math.max(length, position + piece.size)
  }
  return {
    output: { onData, chunked: true, chunkSize: 2 << 20 },
    finish: () => new Blob(parts, { type: 'video/mp4' }),
  }
}
