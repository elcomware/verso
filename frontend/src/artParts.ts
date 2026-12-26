// The immutable key is the persisted style number and the drawing index.
// Several strokes can describe one object, such as the bevel on a folded plane.
type Labels = [string, string]
function sequence(en: string, fr: string, total: number): Labels[] {
  return Array.from({ length: total }, (_, i) => [en + ' ' + (i + 1), fr + ' ' + (i + 1)])
}

export const pieces: Partial<Record<number, Labels[]>> = {
  6: [
    ['Milled face', 'Face usinée'],
    ['Recessed inlay', 'Incrustation'],
    ['Central bevel', 'Biseau central'],
    ['Front edge', 'Bord avant'],
  ],
  7: sequence('Fin', 'Ailette', 32),
  8: sequence('Embossed ring', 'Anneau en relief', 8),
  9: [
    ['Left façade', 'Façade gauche'],
    ['Right façade', 'Façade droite'],
    ['Metal joint', 'Joint métallique'],
  ],
  10: sequence('Pleat', 'Pli', 6),
  11: [
    ['Grid', 'Grille'],
    ['Divisions', 'Graduations'],
    ['Brass rim', 'Bord en laiton'],
    ['Lens', 'Lentille'],
    ['Markers', 'Repères'],
  ],
  13: [
    ['Back plane', 'Plan arrière'],
    ['Front fold', 'Pli avant'],
    ['Right flap', 'Rabat droit'],
    ['Crease', 'Rainure'],
  ],
  14: sequence('Blade', 'Lame', 19),
  15: [['Glow', 'Lueur'], ...sequence('Disc', 'Disque', 3)],
  16: sequence('Arch', 'Arche', 5),
  17: sequence('Leaf', 'Feuille', 7),
  18: sequence('Contour', 'Courbe', 34),
}

export const apertures = {
  none: ['Full shape', 'Forme entière'],
  circle: ['Circle', 'Cercle'],
  diamond: ['Diamond', 'Losange'],
  arch: ['Arch', 'Arche'],
}
export type Part = {
  x: number
  y: number
  angle: number
  scale: number
  opacity: number
  mask: keyof typeof apertures
}
export type Parts = Partial<Record<string, Part>>
export const originalPart: Part = { x: 0, y: 0, angle: 0, scale: 100, opacity: 100, mask: 'none' }
const keys = new Set(
  Object.entries(pieces).flatMap(([style, labels]) => labels!.map((_, i) => style + '/' + i)),
)
export function validParts(parts: Parts) {
  const bound = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max
  return (
    !!parts &&
    typeof parts === 'object' &&
    !Array.isArray(parts) &&
    Object.entries(parts).every(
      ([key, p]) =>
        keys.has(key) &&
        !!p &&
        bound(p.x, -75, 75) &&
        bound(p.y, -75, 75) &&
        bound(p.angle, -180, 180) &&
        bound(p.scale, 25, 200) &&
        bound(p.opacity, 0, 100) &&
        typeof p.mask === 'string' &&
        Object.hasOwn(apertures, p.mask),
    )
  )
}
export function changePart(parts: Parts | undefined, key: string, next?: Part): Parts | undefined {
  const result = { ...parts }
  if (!next || (Object.keys(originalPart) as (keyof Part)[]).every((k) => next[k] === originalPart[k]))
    delete result[key]
  else result[key] = next
  return Object.keys(result).length ? result : undefined
}
export function clearStyle(parts: Parts | undefined, style: number) {
  if (!parts) return
  const rest = Object.fromEntries(Object.entries(parts).filter(([key]) => !key.startsWith(style + '/')))
  return Object.keys(rest).length ? rest : undefined
}

// Component transforms and apertures live in the output frame. A rightward
// drag always moves right, including patterns reflected around a left corner.
export type DrawPart = (index: number, draw: () => void) => void
export function drawParts(
  ctx: CanvasRenderingContext2D,
  style: number,
  parts: Parts | undefined,
  left: boolean,
  top: boolean,
): DrawPart {
  if (!parts) return (_, draw) => draw()
  const { width, height } = ctx.canvas
  const radius = Math.min(width, height) * 0.33
  const x = left ? radius * 0.78 : width - radius * 0.78
  const y = top ? radius * 0.78 : height - radius * 0.78
  return (index, draw) => {
    const part = parts[style + '/' + index]
    if (!part) return draw()
    if (!part.opacity) return
    ctx.save()
    const matrix = ctx.getTransform()
    ctx.resetTransform()
    ctx.translate(x + (width * part.x) / 100, y + (height * part.y) / 100)
    ctx.rotate((part.angle * Math.PI) / 180)
    ctx.scale(part.scale / 100, part.scale / 100)
    if (part.mask !== 'none') {
      ctx.beginPath()
      if (part.mask === 'circle') ctx.arc(0, 0, radius, 0, 2 * Math.PI)
      if (part.mask === 'diamond') {
        ctx.moveTo(0, -radius)
        ctx.lineTo(radius, 0)
        ctx.lineTo(0, radius)
        ctx.lineTo(-radius, 0)
      }
      if (part.mask === 'arch') {
        const r = radius * 0.77
        ctx.moveTo(-r, radius)
        ctx.arc(0, 0, r, Math.PI, Math.PI * 2)
        ctx.lineTo(r, radius)
      }
      ctx.closePath()
      ctx.clip()
    }
    ctx.translate(-x, -y)
    ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f)
    ctx.globalAlpha *= part.opacity / 100
    draw()
    ctx.restore()
  }
}

// The sample changes one named component. Keep the surrounding plate, colours,
// local sizing and any changes to neighbouring shapes intact.
export const examples: Partial<Record<number, [number, Part]>> = {
  6: [2, { ...originalPart, angle: -4, scale: 108, mask: 'diamond' }],
  7: [5, { ...originalPart, x: -3, opacity: 88, mask: 'arch' }],
  8: [3, { ...originalPart, x: -3, y: -1, mask: 'circle' }],
  9: [0, { ...originalPart, mask: 'arch' }],
  10: [2, { ...originalPart, y: -4, angle: 5, mask: 'circle' }],
  11: [2, { ...originalPart, scale: 108, mask: 'diamond' }],
  13: [1, { ...originalPart, x: -6, angle: -8, scale: 92, mask: 'diamond' }],
  14: [8, { ...originalPart, angle: 9, scale: 112, mask: 'diamond' }],
  15: [1, { ...originalPart, x: -8, y: -3, scale: 115, mask: 'arch' }],
  16: [1, { ...originalPart, x: -3, scale: 112, mask: 'arch' }],
  17: [2, { ...originalPart, x: -4, y: -5, angle: 18, mask: 'circle' }],
  18: [14, { ...originalPart, angle: -12, scale: 108, mask: 'diamond' }],
}
