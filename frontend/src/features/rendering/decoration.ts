import type { Decoration, Layer } from '../layers/layers.ts'
import { strokeColour } from '../layers/shape.ts'

type Context = CanvasRenderingContext2D
type Contour = readonly [left:number, top:number, width:number, height:number, path:string]
type Screen = readonly [width:number, height:number, radius:number, pitch:number, row:number]

// Each contour is the original design path in its own view box. The layer's
// transform, colours and frame remain independent of the template.
const shapes = {
  // The two waves meet at the same height with a horizontal tangent.
  wave: [0, 0, 1080, 216, 'M0 90C154 90 207 0 382 0S676 165 850 165C950 165 1000 90 1080 90V216H0Z'],
  swell: [0, 0, 1080, 338, 'M0 212C208 212 157 0 397 0C635 0 654 87 789 87S941 212 1080 212V338H0Z'],
  halfDisc: [0, 0, 100, 200, 'M100 0A100 100 0 0 0 100 200Z'],
  footer: [0, 181.7, 243, 61.3,
    'M0 181.7C0 199.6 14.5 214.15 32.45 214.15H88.15C96.4 214.15 102.1 217.74 106.6 223.87' +
    'C110.12 228.75 115.2 231.67 121.5 231.67S132.88 228.75 136.4 223.87' +
    'C140.9 217.74 146.6 214.15 154.85 214.15H210.55C228.5 214.15 243 199.6 243 181.7V243H0Z'],
  panel: [29.7, 62.3, 183.6, 124.2,
    'M35.7 62.3H89.55C94.05 62.3 97.25 65.25 97.25 70.05C97.25 74.55 100.29 77.85 104.92 77.85' +
    'H138.08C142.71 77.85 145.75 74.55 145.75 70.05C145.75 65.25 148.95 62.3 153.45 62.3' +
    'H207.3A6 6 0 0 1 213.3 68.3V180.5A6 6 0 0 1 207.3 186.5H35.7A6 6 0 0 1 29.7 180.5' +
    'V68.3A6 6 0 0 1 35.7 62.3Z'],
  lowerDiagonal: [0, 0, 41.3, 117.4, 'M0 117.4L41.3 0V117.4Z'],
  diagonalField: [0, 0, 190, 190, 'M0 72.6L25.5 0H190V190H0Z'],
  taperedEdge: [0, 0, 75.6, 190, 'M0 0H75.6L9.7 190H0Z'],
} as const satisfies Partial<Record<Decoration, Contour>>

const screens = {
  halftone: [99, 51, 2.62, 14.75, 6.43],
  halftoneFine: [93, 36.3, 2.07, 12.88, 5.57],
  halftoneBand: [190, 45.6, 2.08, 12.85, 5.55],
  halftoneShort: [92.3, 45.6, 2.08, 12.85, 5.55],
} as const satisfies Partial<Record<Decoration, Screen>>

function dot(c: Context, x: number, y: number, r: number) {
  c.moveTo(x + r, y)
  c.arc(x, y, r, 0, Math.PI * 2)
}

// Keep iteration counts tied to the pattern, even for extreme user aspect ratios.
function halftone(c: Context, w: number, h: number, screen: Screen) {
  const [width, height, radius, pitch, row] = screen
  c.scale(w / width, h / height)
  c.beginPath()
  for (let i = 0; (i + .5) * row < height + radius; i++) {
    for (let x = pitch * (i % 2 ? .75 : .25); x < width + radius; x += pitch)
      dot(c, x, (i + .5) * row, radius)
  }
  c.fill()
}

function grid(c: Context, w: number, h: number, ink: string) {
  c.scale(w / 243, h / 243)
  const opacity = c.globalAlpha
  c.globalAlpha = opacity * .145
  c.strokeStyle = ink
  c.lineWidth = .43
  c.beginPath()
  for (let x = 21.75; x < 243; x += 25) {
    c.moveTo(x, 0)
    c.lineTo(x, 243)
  }
  for (let y = 13.45; y < 243; y += 25) {
    c.moveTo(0, y)
    c.lineTo(243, y)
  }
  c.stroke()
  c.globalAlpha = opacity * .137
  c.beginPath()
  for (let x = 21.75; x < 243; x += 25)
    for (let y = 13.45; y < 243; y += 25) dot(c, x, y, 1.37)
  c.fill()
}

function paint(c: Context, name: Decoration, w: number, h: number, ink: string, centre?: string) {
  c.fillStyle = ink
  if (name === 'grid') return grid(c, w, h, ink)
  if (Object.hasOwn(screens, name)) return halftone(c, w, h, screens[name as keyof typeof screens])
  if (centre && name === 'capsule') {
    const gradient = c.createLinearGradient(0, 0, w, 0)
    gradient.addColorStop(0, ink)
    gradient.addColorStop(.5, centre)
    gradient.addColorStop(1, ink)
    c.fillStyle = gradient
  } else if (centre && name === 'panel') {
    const [, , width, height] = shapes.panel
    c.scale(w / width, h / height)
    w = width
    h = height
    const gradient = c.createRadialGradient(91.8, 54, 0, 91.8, 54, 110)
    gradient.addColorStop(0, centre)
    gradient.addColorStop(.83, ink)
    c.fillStyle = gradient
  }
  c.fillRect(0, 0, w, h)
}

export function drawDecoration(c: Context, l: Layer, w: number, h: number, ink: string, name: Decoration) {
  c.save()
  const edge = new Path2D()
  const short = Math.min(w, h)
  const radius = ((l.cornerRadius ?? 0) / 100) * short
  if (Object.hasOwn(shapes, name)) {
    const [x, y, width, height, d] = shapes[name as keyof typeof shapes]
    edge.addPath(new Path2D(d), new DOMMatrix().scale(w / width, h / height).translate(-x, -y))
    if (radius) {
      c.beginPath()
      c.roundRect(0, 0, w, h, radius)
      c.clip()
    }
  } else {
    edge.roundRect(0, 0, w, h, radius)
  }
  c.clip(edge)
  if (!l.outlineOnly) {
    c.save()
    paint(c, name, w, h, ink, l.elementPaper)
    c.restore()
  }
  if (l.strokeWidth) {
    // Clipping the outer half of the stroke keeps it inside the layer.
    c.strokeStyle = strokeColour(l, ink)
    c.lineWidth = short * l.strokeWidth / 50
    c.stroke(edge)
  }
  c.restore()
}
