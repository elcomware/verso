import type { Model3D } from './model'
import { modelPlayer } from './render'

// A derived image never replaces the original asset or its animated take.
export async function derive(
  file: File,
  model: Model3D,
  time: number,
  duration: number,
  kind: 'still' | 'strip' | 'outline',
) {
  const player = modelPlayer(),
    canvas = document.createElement('canvas')
  const count = kind === 'strip' ? 8 : 1,
    size = count === 1 ? 1024 : 384
  canvas.width = count * size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  try {
    for (let i = 0; i < count; i++) {
      const frame = await player.frame(
        model.asset,
        async () => file,
        { ...model, x: 50, y: 50, size: 96 },
        count === 1 ? time : (i * duration) / count,
        1,
        false,
      )
      ctx.save()
      ctx.translate(i * size, 0)
      frame(ctx, size, size)
      ctx.restore()
    }
    if (kind === 'outline') {
      const pixels = ctx.getImageData(0, 0, size, size),
        data = pixels.data,
        source = data.slice()
      for (let i = 0; i < data.length; i += 4) {
        const edge =
          source[i + 3] > 127 && [-4, 4, -size * 4, size * 4].some((d) => source[i + 3 + d * 3] < 128)
        data[i] = data[i + 1] = data[i + 2] = 24
        data[i + 3] = edge ? 255 : 0
      }
      ctx.putImageData(pixels, 0, 0)
    }
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG')))),
    )
  } finally {
    player.dispose()
    canvas.width = 0
  }
}
