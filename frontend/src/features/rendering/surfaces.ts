import type { Treatment } from './artwork.ts'

// One tile per material, independent of the document, seed and display size.
// Layer the surface in design coordinates so stills and video share a grain.
type Material = 'paper' | 'linen' | 'steel'
const tiles = new Map<Material, HTMLCanvasElement>()
const side = 384

function makeTile(material: Material) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = side
  const c = tile.getContext('2d')!
  let state = 397
  const noise = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
  if (material === 'linen') {
    // Alternate the warp and weft at each crossing. Uneven thread widths
    // break up long straight lines without introducing a seam at the repeat.
    for (let y = 0; y < side; y += 8) {
      for (let x = 0; x < side; x += 8) {
        c.save()
        c.translate(x + 4, y + 4)
        if ((x + y) % 16) c.rotate(Math.PI / 2)
        const width = 4 + noise() * 2
        c.fillStyle = 'rgba(0,0,0,0.33)'
        c.fillRect(-4, -width / 2 + 1, 8, width)
        c.fillStyle = 'rgba(255,255,255,0.46)'
        c.fillRect(-4, -width / 2, 8, 1.4)
        c.fillStyle = 'rgba(255,255,255,0.18)'
        c.fillRect(-4, -width / 2 + 2, 8, 1)
        c.restore()
      }
    }
  } else {
    const steel = material === 'steel'
    // Wrap the ends of individual fibres or brush marks at the tile edge.
    for (let i = 0; i < (steel ? 2500 : 5200); i++) {
      const x = noise() * side,
        y = noise() * side
      const a = steel ? 0 : noise() * Math.PI
      const len = steel ? 9 + noise() * 125 : 2 + noise() ** 3 * 20
      const dx = Math.cos(a) * len,
        dy = Math.sin(a) * len
      const offset = x + dx > side ? -side : x + dx < 0 ? side : 0
      c.strokeStyle = noise() < 0.52 ? '#000' : '#fff'
      c.globalAlpha = 0.11 + noise() * 0.35
      c.lineWidth = steel ? 0.55 + noise() * 0.9 : 0.6 + noise() * 1.6
      c.beginPath()
      for (const u of offset ? [0, offset] : [0]) {
        for (const v of y + dy > side ? [0, -side] : [0]) {
          c.moveTo(x + u, y + v)
          c.quadraticCurveTo(x + u + dx / 2, y + v + dy / 2 + (steel ? 0 : 1.5), x + u + dx, y + v + dy)
        }
      }
      c.stroke()
    }
  }
  tiles.set(material, tile)
  return tile
}

// Index 6 is reserved for solid fill. The other slots follow art.ts.
const recommendations: Material[] = [
  'steel',
  'linen',
  'paper',
  'steel',
  'linen',
  'steel',
  'paper',
  'paper',
  'linen',
  'paper',
  'steel',
  'linen',
  'paper',
  'steel',
  'steel',
  'paper',
  'steel',
  'paper',
  'linen',
]
export function drawSurface(
  c: CanvasRenderingContext2D,
  style: number,
  w: number,
  h: number,
  options?: Treatment,
) {
  if (
    !options?.material ||
    options.material === 'plain' ||
    !options.depth ||
    typeof document === 'undefined'
  )
    return
  const material = options.material === 'auto' ? recommendations[style] : options.material
  if (!material) return
  const texture = c.createPattern(tiles.get(material) ?? makeTile(material), 'repeat')
  if (!texture) return
  c.save()
  const strength = options.depth / 100
  c.globalAlpha = strength * (material === 'linen' ? 0.32 : 0.38)
  c.fillStyle = texture
  c.fillRect(0, 0, w, h)
  if (material === 'steel') {
    const reflection = c.createLinearGradient(0, 0, w, h * 0.24)
    for (const [stop, alpha] of [
      [0, 0],
      [0.38, 0.04],
      [0.57, 0.22],
      [0.73, 0.02],
      [1, 0.07],
    ]) {
      reflection.addColorStop(stop, 'rgba(255,255,255,' + alpha + ')')
    }
    c.globalAlpha = strength
    c.fillStyle = reflection
    c.fillRect(0, 0, w, h)
  }
  c.restore()
}
