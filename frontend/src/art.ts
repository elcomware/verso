import { mix, type Brand } from './brand.ts'
// Material studies in the EW palette. Draw in vector space for every export,
// including video, with the same point of focus across all aspect ratios.
export const artNames = ['Alloy', 'Cadence', 'Relief', 'Atrium', 'Swell', 'Meridian']

type Context = CanvasRenderingContext2D
type Paint = CanvasGradient | string
type Point = [number, number]

function gradient(c: Context, x: number, y: number, u: number, v: number, ...stops: string[]) {
  const ramp = c.createLinearGradient(x, y, u, v)
  stops.forEach((color, i) => ramp.addColorStop(i / (stops.length - 1), color))
  return ramp
}

function stroke(c: Context, ink: Paint, width: number) {
  c.strokeStyle = ink
  c.lineWidth = width
  c.stroke()
}

function line(c: Context, ink: Paint, width: number, ...points: Point[]) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  stroke(c, ink, width)
}

function plane(c: Context, ink: Paint, ...points: Point[]) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = ink
  c.fill()
}

function palette(light: boolean, accent: string, brand?: Brand) {
  if (brand) {
    const base = light ? brand.paper : brand.ink
    const ink = light ? brand.ink : brand.paper
    const shade = (value: number) => mix(base, ink, value)
    return {
      paper: base,
      shadow: light ? shade(0.43) : mix(base, '#000000', 0.74),
      mid: shade(light ? 0.14 : 0.085),
      high: light ? mix(base, '#FFFFFF', 0.85) : shade(0.26),
      glint: light ? '#ffffff' : shade(0.78),
      rule: shade(0.54),
      metal: accent,
      oxide: mix(accent, brand.ink, 0.68),
      foil: mix(accent, brand.paper, 0.8),
    }
  }
  const silver = accent.toLowerCase() === '#c4cbd4'
  return {
    paper: light ? '#f8f8f7' : '#0f131b',
    shadow: light ? '#939fae' : '#03070d',
    mid: light ? '#d2d9df' : '#222d3b',
    high: light ? '#ffffff' : '#445168',
    glint: light ? '#ffffff' : '#a9b7cd',
    rule: light ? '#687583' : '#b3c5e1',
    metal: accent,
    oxide: silver ? '#596776' : '#775323',
    foil: silver ? '#f6fbff' : '#ffedc1',
  }
}
type Palette = ReturnType<typeof palette>

// Two milled chamfers pick up the same travelling reflection. The narrow
// inlay changes material with the selected titanium, bronze or gold finish.
function alloy(c: Context, p: Palette, t: number) {
  const { shadow, mid, glint, high, metal, oxide, foil } = p
  const sweep = t * 50
  const side = gradient(c, 785, 635, 1070, 515, shadow, mid, high, mid, shadow)
  plane(c, side, [-865, -2690], [906, 692], [1660, 1500], [1710, -2690])
  line(c, glint + '44', 1.5, [-865, -2690], [906, 692])
  for (let i = 1; i < 65; i++) {
    const x = i * 5
    line(c, shadow + '44', 1, [-865 + x, -2690], [906 + x, 692])
  }
  const bronze = gradient(c, 840, 870 + sweep, 1130, 250 + sweep, oxide, metal, foil, metal, oxide, metal)
  const steel = gradient(c, 200, 1080, 1100, 750, shadow, mid, high, mid, shadow)
  // A lowered surface behind the front bevel creates the interlock.
  plane(c, bronze, [662, 1250], [550, 1250], [1015, 362], [1360, 1015], [1250, 1015], [1015, 574])
  line(c, foil, 2, [550, 1250], [1015, 362], [1360, 1015])
  line(c, oxide, 7, [662, 1250], [1015, 574], [1250, 1015])
  const substrate = gradient(c, 633, 780, 698, 745, shadow + '00', shadow + '77', shadow)
  plane(c, substrate, [715, 433], [1250, 1440], [800, 1450], [330, 1090])
  plane(c, steel, [101, 1600], [687, 480], [1460, 1940])
  line(c, glint + 'aa', 2, [101, 1600], [687, 480], [1460, 1940])
  plane(c, gradient(c, 600, 1020, 1000, 805, mid, shadow, mid), [687, 480], [687, 1400], [1175, 1400])
  line(c, glint + '4a', 1, [687, 480], [687, 1400])
  const chamfer = gradient(c, 420, 1120 + sweep, 804, 610 + sweep, oxide, metal, foil, metal, oxide)
  plane(c, chamfer, [320, 1300], [302, 1300], [687, 565], [1086, 1320], [1068, 1320], [687, 599])
  line(c, foil, 1.8, [302, 1300], [687, 565], [1086, 1320])
  plane(
    c,
    gradient(c, 650, 1020, 1090, 640, shadow, mid, high, mid),
    [580, 1400],
    [1270, 80],
    [1550, 700],
    [1500, 1440],
  )
  line(c, glint + '88', 1.5, [580, 1400], [1270, 80])
  for (let i = 1; i < 34; i++) {
    const x = i * 6
    line(c, glint + '35', 1.2, [580 + x, 1400], [1270 + x, 80])
  }
}

// Curved acoustic fins modelled as tapered ribs. Vary each face angle
// continuously so the lighting rolls across the facade.
function cadence(c: Context, p: Palette, t: number) {
  const { mid, shadow, high, glint, metal, oxide, foil } = p
  for (let i = 0; i < 32; i++) {
    const u = i / 31,
      x = 1100 + 530 * u,
      y = 1140 + 330 * u
    const curve = (d: number) => {
      c.moveTo(x + d + 1000, -3200)
      c.lineTo(x + d - 107, -630)
      c.bezierCurveTo(520 + 510 * u + d, 160, 1280 - 125 * u + d, 850 + 510 * u, 60 + u * 320, y + d)
    }
    c.beginPath()
    curve(0)
    c.lineTo(2500, 2000)
    c.lineTo(2500, -3200)
    c.closePath()
    const edge = 920 + u * 365 - t * 20
    const gilded = i === 4 || i === 5
    c.fillStyle = gilded
      ? gradient(c, edge, 115, edge - 160, 1150, oxide, metal, foil, metal, oxide)
      : gradient(c, edge, -70, edge - 360, 1130, mid, shadow, mid, high, mid, shadow)
    c.fill()
    c.beginPath()
    curve(0)
    stroke(c, gilded ? foil : glint + '76', 1.5)
    c.beginPath()
    curve(4)
    stroke(c, gilded ? oxide + '88' : shadow + '90', 3)
  }
}

// A stack of circular cuts resembles blind embossing on archival paper.
function relief(c: Context, p: Palette, t: number) {
  const { shadow, paper, mid, high, glint, oxide, foil, metal } = p
  const x = 1240 - 8 * t,
    y = 1190 - 15 * t
  for (let i = 0; i < 8; i++) {
    const r = 850 - i * 81
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    const surface = c.createRadialGradient(x, y, 0, x, y, r)
    surface.addColorStop(0, mid)
    surface.addColorStop(0.82, paper)
    surface.addColorStop(0.96, paper)
    surface.addColorStop(0.994, high)
    surface.addColorStop(1, mid)
    c.fillStyle = i === 3 ? gradient(c, 500, 1270, 1380, 670, oxide, metal, foil, metal, oxide) : surface
    c.fill()
    stroke(c, glint + 'a0', 1.5)
    c.beginPath()
    c.arc(x, y, r - 1, 0, Math.PI * 2)
    stroke(c, shadow + '33', 2)
    c.beginPath()
    c.arc(x, y, r - 81, 0, Math.PI * 2)
    const depth = c.createRadialGradient(x, y, r - 81, x, y, r)
    depth.addColorStop(0, shadow + 'aa')
    depth.addColorStop(0.22, shadow + '66')
    depth.addColorStop(0.9, shadow + '00')
    c.strokeStyle = depth
    c.lineWidth = 95
    c.stroke()
  }
}

// A cropped corner seen from the plaza. Each mullion and each floor
// is projected onto one of two planes sharing a vanishing point.
function atrium(c: Context, p: Palette, t: number) {
  const { mid, shadow, high, glint, metal, oxide, foil } = p
  const tip: Point = [865 - 10 * t, 390 + 20 * t]
  const station = (s: number, level: number): Point => {
    const perspective = 1 + level * 0.52
    return [
      tip[0] + s * perspective - 65 * level,
      tip[1] + Math.abs(s) * (s < 0 ? 0.82 : 0.45) * perspective + 620 * level,
    ]
  }
  for (const sign of [-1, 1]) {
    const top = station(sign * 1150, 0),
      end = station(sign * 1150, 3)
    const wall =
      sign < 0
        ? gradient(c, 480, 940, 810, 510, shadow, mid, high, mid)
        : gradient(c, 865, 790, 1265, 490, shadow, mid, high)
    plane(c, wall, tip, top, end, station(0, 3))
    for (let layer = 1; layer < 19; layer++) {
      const k = layer / 14
      line(c, shadow + 'ac', 4, station(0, k), station(sign * 1050, k))
      line(c, glint + '54', 1, station(0, k + 0.004), station(sign * 1050, k + 0.004))
    }
    for (let i = 34; i >= 0; i--) {
      const x = 22 * i * sign
      plane(
        c,
        gradient(c, 700, 500, 960, 1010, shadow, mid, shadow),
        station(x, 0),
        station(x + 9 * sign, 0),
        station(x + 9 * sign, 2.1),
        station(x, 2.1),
      )
      line(c, sign < 0 ? glint + '8a' : glint + '56', 2, station(x, 0), station(x, 2.1))
      line(c, shadow, 3, station(x + 9 * sign, 0), station(x + 9 * sign, 2.1))
    }
    line(c, glint + 'ba', 2, tip, top)
  }
  const inlay = gradient(c, 860, 390, 855, 1200, metal, foil, metal, oxide)
  plane(c, inlay, station(-6, 0), station(7, 0), station(7, 1.8), station(-6, 1.8))
  line(c, foil, 2, station(-6, 0), station(-6, 1.8))
}

// Folded satin, with narrow facets of metallic thread.
function swell(c: Context, p: Palette, t: number) {
  const { shadow, mid, high, glint, metal, oxide, foil } = p
  for (let i = 0; i < 6; i++) {
    const wave = (d: number) => {
      c.moveTo(-1250, 1220)
      c.bezierCurveTo(-130, -50 + 285 * i + d, 470, 1570 - 85 * i + d, 1380, 0 + 167 * i + d)
      c.lineTo(2360, 2000)
      c.lineTo(-1250, 2000)
    }
    c.beginPath()
    wave(0)
    c.fillStyle = gradient(c, 145 + 120 * i, 860 + t * 15, 1180, 610, mid, shadow, mid, high, mid, shadow)
    c.fill()
    stroke(c, glint + '77', 1.8)
    if (i === 2) {
      c.beginPath()
      wave(3)
      stroke(c, gradient(c, 250, 810, 1100, 590, oxide, metal, foil, metal, oxide), 11)
    }
  }
}

// An engraved, partial dial. Division density is independent of frame rate.
function meridian(c: Context, p: Palette, t: number) {
  const { paper, shadow, mid, glint, rule, metal, oxide, foil } = p
  c.translate(1100, 900)
  const circle = (r: number, paint: Paint, size: number) => {
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    stroke(c, paint, size)
  }
  c.rotate(t * 0.038)
  for (let j = -9; j <= 8; j++) {
    const d = j * 80
    line(c, rule + '25', 1, [d, -1400], [d, 1160])
    line(c, rule + '25', 1, [-725, d], [1250, d])
  }
  for (const r of [640, 593, 516, 500, 480, 365]) circle(r, rule + '80', 1.4)
  for (let i = 0; i < 180; i++) {
    const a = (i * Math.PI) / 90
    const l = i % 15 === 0 ? 423 : i % 5 === 0 ? 450 : 468
    line(
      c,
      rule + '99',
      i % 5 === 0 ? 2 : 1,
      [480 * Math.cos(a), 480 * Math.sin(a)],
      [l * Math.cos(a), l * Math.sin(a)],
    )
  }
  const metalRing = gradient(c, -600, 100, 40, -670, oxide, metal, foil, metal, oxide)
  circle(509, metalRing, 9)
  const lens = c.createRadialGradient(-110, -160, 45, 0, 0, 365)
  lens.addColorStop(0, paper)
  lens.addColorStop(0.92, mid)
  lens.addColorStop(1, shadow)
  c.beginPath()
  c.arc(0, 0, 365, 0, Math.PI * 2)
  c.fillStyle = lens
  c.fill()
  stroke(c, glint, 2)
  circle(350, rule + '88', 1)
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6)
    line(c, i === 1 ? metal : rule + '7c', 1.5, [-630, 0], [-566, 0])
    c.beginPath()
    c.arc(-593, 0, 6, 0, Math.PI * 2)
    c.fillStyle = paper
    c.fill()
    stroke(c, metal, 2)
  }
}

// A small, fixed seed texture prevents banding without introducing shimmer
// or allocating a screen-sized image on each frame.
let grainTile: HTMLCanvasElement | undefined
function grain(c: Context, w: number, h: number) {
  if (typeof document === 'undefined') return
  if (!grainTile) {
    grainTile = document.createElement('canvas')
    grainTile.width = grainTile.height = 141
    const ctx = grainTile.getContext('2d')!
    const pixels = ctx.createImageData(141, 141)
    let seed = 924
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = seed >>> 24
      pixels.data[i + 3] = 5
    }
    ctx.putImageData(pixels, 0, 0)
  }
  const texture = c.createPattern(grainTile, 'repeat')
  if (texture) {
    c.fillStyle = texture
    c.fillRect(0, 0, w, h)
  }
}

const compositions = [alloy, cadence, relief, atrium, swell, meridian]

function finish(c: Context, p: Palette, w: number, h: number) {
  // Leave the mark, headline, body and web address clean.
  c.save()
  c.scale(w, h)
  const quiet = c.createRadialGradient(0.16, 0.39, 0.31, 0.16, 0.39, 0.91)
  quiet.addColorStop(0, p.paper + 'ff')
  quiet.addColorStop(0.35, p.paper + 'ed')
  quiet.addColorStop(0.69, p.paper + '32')
  quiet.addColorStop(1, p.paper + '00')
  c.fillStyle = quiet
  c.fillRect(0, 0, 1, 1)
  c.restore()
  grain(c, w, h)
}

// While typing, reuse the current static plate. For animation, recompute
// the light and geometry and reuse just the paper and grain overlay.
// The entire cache is one native-resolution surface, including on phones.
let working: { key: string; tile: HTMLCanvasElement } | undefined
export function artwork(
  c: Context,
  style: number,
  light: boolean,
  accent: string,
  zoom: number,
  w: number,
  h: number,
  t = 0,
  brand?: Brand,
): void {
  const p = palette(light, accent, brand)
  const width = c.canvas.width,
    height = c.canvas.height
  const area = width * height
  const cacheable = area >= 180000 && area <= 2100000 && typeof document !== 'undefined'
  const key = [
    width,
    height,
    w,
    h,
    light,
    brand?.ink,
    brand?.paper,
    ...(t === 0 ? [style, accent, zoom] : ['finish']),
  ].join('/')
  if (cacheable && working?.key === key && t === 0) {
    c.drawImage(working.tile, 0, 0, w, h)
    return
  }
  const target = c
  if (cacheable && working?.key !== key) {
    const tile = working?.tile ?? document.createElement('canvas')
    tile.width = width
    tile.height = height
    const ctx = tile.getContext('2d')!
    ctx.scale(width / w, height / h)
    if (t !== 0) finish(ctx, p, w, h)
    else c = ctx
    working = { key, tile }
  }
  c.save()
  const surface = c.createRadialGradient(w * 0.91, 0, 0, w * 0.9, h * 0.1, Math.max(w, h * 0.73))
  surface.addColorStop(0, p.mid)
  surface.addColorStop(0.64, p.paper)
  surface.addColorStop(1, brand ? p.paper : light ? '#f1efea' : '#101620')
  c.fillStyle = surface
  c.fillRect(0, 0, w, h)
  c.save()
  const unit = Math.min(w, Math.max(w * 0.54, h * 1.34)) / 1000
  const magnify = Math.min(1.6, Math.max(0.5, zoom / 100)) * (1 + t * 0.022)
  c.translate(w - unit * 24, h - unit * 21)
  c.scale(unit * magnify, unit * magnify)
  c.translate(-976, -979)
  const compose = compositions[style] ?? alloy
  compose(c, p, t)
  c.restore()
  if (cacheable && t !== 0 && working) c.drawImage(working.tile, 0, 0, w, h)
  else finish(c, p, w, h)
  c.restore()
  if (c !== target) target.drawImage(c.canvas, 0, 0, w, h)
}
