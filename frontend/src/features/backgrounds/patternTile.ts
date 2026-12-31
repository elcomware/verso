// Static SVG geometry only. Each repeat has the same outer dimensions and
// orientation at opposite edges, including when the motif is mirrored.
export const motifs = ['curves', 'petals', 'arcs'] as const
export type Tile = {
  motif: (typeof motifs)[number]
  size: 80 | 120 | 160 | 240
  rotation: 0 | 90 | 180 | 270
  colors: string[]
  mirror: boolean
  seed: number
}
export const defaultTile: Tile = {
  motif: 'curves',
  size: 160,
  rotation: 0,
  colors: ['#0c3839', '#db633d', '#f4c56e', '#fff6e5', '#a8bb9a'],
  mirror: false,
  seed: 0,
}
export function patternTile({ motif, size, rotation, colors, mirror, seed }: Tile) {
  if (
    colors.length !== 5 ||
    !colors.every((c) => /^#[\da-f]{6}$/i.test(c)) ||
    ![80, 120, 160, 240].includes(size) ||
    ![0, 90, 180, 270].includes(rotation) ||
    !Number.isSafeInteger(seed) ||
    seed < 0
  )
    throw Error('Invalid tile')
  const n = 960 / size
  const shapes: string[] = []
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const col = mirror && x % 2 ? x - 1 : x
      const index = (col + 3 * y + seed) % 5
      const bg = colors[[0, 3, 1, 4, 2][index]]
      const fg = colors[[4, 2, 0, 3, 1][index]]
      const angle = rotation + 90 * ((col + Math.floor(y / 2) + seed) % 4)
      const path =
        motif === 'petals'
          ? 'M0 100Q0 0 100 0Q100 100 0 100Z'
          : motif === 'arcs'
            ? 'M0 100A100 100 0 0 1 100 0V25A75 75 0 0 0 25 100ZM50 100A50 50 0 0 1 100 50V75A25 25 0 0 0 75 100Z'
            : 'M0 100A100 100 0 0 1 100 0V100Z'
      const dot =
        motif === 'curves' && index === 2 ? '<circle cx="69" cy="69" r="25" fill="' + bg + '"/>' : ''
      shapes.push(
        `<g transform="translate(${x * size} ${y * size}) scale(${size / 100}) ${mirror && x % 2 ? 'translate(100 0) scale(-1 1)' : ''} rotate(${angle} 50 50)"><rect width="100" height="100" fill="${bg}"/><path d="${path}" fill="${fg}"/>${dot}</g>`,
      )
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="960" viewBox="0 0 960 960">${shapes.join('')}</svg>`
}
