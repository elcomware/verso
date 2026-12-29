import type { Decoration, Layer } from '../layers/layers.ts'
import { strokeColour } from '../layers/shape.ts'

type Context = CanvasRenderingContext2D
type Contour = readonly [left:number, top:number, width:number, height:number, path:string]
type Screen = readonly [width:number, height:number, radius:number, pitch:number, row:number]

// Build these paths once. Their detail stays fixed when someone resizes the object.
const repeat = (count:number, draw:(i:number)=>string) =>
  Array.from({length:count},(_,i)=>draw(i)).join('')

function rosette(){
  const xy = (step:number,r:number) => {
    const theta=step*Math.PI/12
    return (50+r*Math.cos(theta)).toFixed(3)+' '+(50+r*Math.sin(theta)).toFixed(3)
  }
  return 'M'+xy(-.5,47.5)+repeat(24,i=>'Q'+xy(i,i%2?42:52.9)+' '+xy(i+.5,47.5))+'Z'
}

function rings(){
  const circle=(r:number,clockwise:number)=>
    'M'+(50-r)+' 50a'+r+' '+r+' 0 0 '+clockwise+' '+(r*2)+' 0a'+r+' '+r+' 0 0 '+clockwise+' '+(-r*2)+' 0Z'
  // Opposite winding cuts the centre out of each band, preserving anything beneath it.
  return repeat(5,i=>circle(50-i*9,1)+circle(48.6-i*9,0))
}

// The gradient and all three curves meet their opposite edge at the same colour,
// height and slope, including when an adjoining panel is mirrored horizontally.
const tide = 'M0 48C42 48 44 1 99 1S190 79 243 79S315 22 350 22C374 22 382 48 400 48'
const undertow = 'M0 63C45 63 52 30 96 30S185 88 243 88S308 47 350 47C373 47 379 63 400 63'
const trace = 'M0 56C39 56 62 13 102 13S184 86 243 86S317 27 350 27C379 27 383 56 400 56'
const closeWave = 'V100H0Z'

// Each contour is the original design path in its own view box. The layer's
// transform, colours and frame remain independent of the template.
const shapes = {
  pinstripe: [0,0,14,1, repeat(7,i=>'M'+(i*2)+' 0h1v1h-1Z')],
  pennant: [0,0,84,100,'M0 0H84V76L42 100L0 76Z'],
  arc: [0,0,300,100,'M0 0C66 86 234 86 300 0V100H0Z'],
  spark: [0,0,100,100,
    'M46 0H54V32H46ZM46 68H54V100H46ZM0 46H32V54H0ZM68 46H100V54H68Z'+
    'M12 18L18 12L40 34L34 40ZM60 66L66 60L88 82L82 88ZM12 82L34 60L40 66L18 88ZM60 34L82 12L88 18L66 40Z'],
  ticket: [0,0,144,160,'M0 0'+ 'h3a6 6 0 0 0 12 0h3'.repeat(8)+'V160'+'h-3a6 6 0 0 0 -12 0h-3'.repeat(8)+'Z'],
  rosette: [0,0,100,100,rosette()],
  rail: [0,0,208,24,'M0 24L24 0H184L208 24Z'],
  port: [0,0,118,100,'M50 0H118V100H50A50 50 0 0 1 50 0Z'],
  current: [0,0,400,100,tide+closeWave],
  echo: [0,0,100,100,rings()],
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
  if (centre && (name === 'capsule' || name === 'current')) {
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
  if (name === 'current') {
    c.scale(w/400,h/100)
    const alpha=c.globalAlpha
    c.globalAlpha=alpha*.24
    c.fillStyle=ink
    c.fill(new Path2D(undertow+closeWave))
    c.globalAlpha=alpha*.58
    c.lineWidth=.64
    c.strokeStyle='#ffffff'
    c.stroke(new Path2D(trace))
  }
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
