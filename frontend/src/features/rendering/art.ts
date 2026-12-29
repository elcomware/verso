import { drawParts, type DrawPart } from './artParts.ts'
import { drawSurface } from './surfaces.ts'
import { mix, type Brand } from '../brand/brand.ts'
import type { Treatment } from './artwork.ts'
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
function alloy(c: Context, p: Palette, t: number, part: DrawPart) {
  const { shadow, mid, glint, high, metal, oxide, foil } = p
  const sweep = t * 50
  part(0, () => {
    const side = gradient(c, 785, 635, 1070, 515, shadow, mid, high, mid, shadow)
    plane(c, side, [-865, -2690], [906, 692], [1660, 1500], [1710, -2690])
    line(c, glint + '44', 1.5, [-865, -2690], [906, 692])
    for (let i = 1; i < 65; i++) {
      const x = i * 5
      line(c, shadow + '44', 1, [-865 + x, -2690], [906 + x, 692])
    }
  })
  part(1, () => {
    const bronze = gradient(
      c,
      840,
      870 + sweep,
      1130,
      250 + sweep,
      oxide,
      metal,
      foil,
      metal,
      oxide,
      metal,
    )
    // A lowered surface behind the front bevel creates the interlock.
    plane(c, bronze, [662, 1250], [550, 1250], [1015, 362], [1360, 1015], [1250, 1015], [1015, 574])
    line(c, foil, 2, [550, 1250], [1015, 362], [1360, 1015])
    line(c, oxide, 7, [662, 1250], [1015, 574], [1250, 1015])
  })
  part(2, () => {
    const steel = gradient(c, 200, 1080, 1100, 750, shadow, mid, high, mid, shadow)
    const substrate = gradient(c, 633, 780, 698, 745, shadow + '00', shadow + '77', shadow)
    plane(c, substrate, [715, 433], [1250, 1440], [800, 1450], [330, 1090])
    plane(c, steel, [101, 1600], [687, 480], [1460, 1940])
    line(c, glint + 'aa', 2, [101, 1600], [687, 480], [1460, 1940])
    plane(c, gradient(c, 600, 1020, 1000, 805, mid, shadow, mid), [687, 480], [687, 1400], [1175, 1400])
    line(c, glint + '4a', 1, [687, 480], [687, 1400])
    const chamfer = gradient(c, 420, 1120 + sweep, 804, 610 + sweep, oxide, metal, foil, metal, oxide)
    plane(c, chamfer, [320, 1300], [302, 1300], [687, 565], [1086, 1320], [1068, 1320], [687, 599])
    line(c, foil, 1.8, [302, 1300], [687, 565], [1086, 1320])
  })
  part(3, () => {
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
  })
}

// Curved acoustic fins modelled as tapered ribs. Vary each face angle
// continuously so the lighting rolls across the facade.
function cadence(c: Context, p: Palette, t: number, part: DrawPart) {
  const { mid, shadow, high, glint, metal, oxide, foil } = p
  for (let i = 0; i < 32; i++) {
    part(i, () => {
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
    })
  }
}

// A stack of circular cuts resembles blind embossing on archival paper.
function relief(c: Context, p: Palette, t: number, part: DrawPart) {
  const { shadow, paper, mid, high, glint, oxide, foil, metal } = p
  const x = 1240 - 8 * t,
    y = 1190 - 15 * t
  for (let i = 0; i < 8; i++) {
    part(i, () => {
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
    })
  }
}

// A cropped corner seen from the plaza. Each mullion and each floor
// is projected onto one of two planes sharing a vanishing point.
function atrium(c: Context, p: Palette, t: number, part: DrawPart) {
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
    part(sign < 0 ? 0 : 1, () => {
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
    })
  }
  part(2, () => {
    const inlay = gradient(c, 860, 390, 855, 1200, metal, foil, metal, oxide)
    plane(c, inlay, station(-6, 0), station(7, 0), station(7, 1.8), station(-6, 1.8))
    line(c, foil, 2, station(-6, 0), station(-6, 1.8))
  })
}

// Folded satin, with narrow facets of metallic thread.
function swell(c: Context, p: Palette, t: number, part: DrawPart) {
  const { shadow, mid, high, glint, metal, oxide, foil } = p
  for (let i = 0; i < 6; i++) {
    part(i, () => {
      const wave = (d: number) => {
        c.moveTo(-1250, 1220)
        c.bezierCurveTo(-130, -50 + 285 * i + d, 470, 1570 - 85 * i + d, 1380, 0 + 167 * i + d)
        c.lineTo(2360, 2000)
        c.lineTo(-1250, 2000)
      }
      c.beginPath()
      wave(0)
      c.fillStyle = gradient(
        c,
        145 + 120 * i,
        860 + t * 15,
        1180,
        610,
        mid,
        shadow,
        mid,
        high,
        mid,
        shadow,
      )
      c.fill()
      stroke(c, glint + '77', 1.8)
      if (i === 2) {
        c.beginPath()
        wave(3)
        stroke(c, gradient(c, 250, 810, 1100, 590, oxide, metal, foil, metal, oxide), 11)
      }
    })
  }
}

// An engraved, partial dial. Division density is independent of frame rate.
function meridian(c: Context, p: Palette, t: number, part: DrawPart) {
  const { paper, shadow, mid, glint, rule, metal, oxide, foil } = p
  c.translate(1100, 900)
  const circle = (r: number, paint: Paint, size: number) => {
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    stroke(c, paint, size)
  }
  c.rotate(t * 0.038)
  part(0, () => {
    for (let j = -9; j <= 8; j++) {
      const d = j * 80
      line(c, rule + '25', 1, [d, -1400], [d, 1160])
      line(c, rule + '25', 1, [-725, d], [1250, d])
    }
  })
  part(1, () => {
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
  })
  part(2, () => {
    const metalRing = gradient(c, -600, 100, 40, -670, oxide, metal, foil, metal, oxide)
    circle(509, metalRing, 9)
  })
  part(3, () => {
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
  })
  part(4, () => {
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6)
      line(c, i === 1 ? metal : rule + '7c', 1.5, [-630, 0], [-566, 0])
      c.beginPath()
      c.arc(-593, 0, 6, 0, Math.PI * 2)
      c.fillStyle = paper
      c.fill()
      stroke(c, metal, 2)
    }
  })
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

// The second composition for each family uses fewer shapes, a broader tonal
// range and one fine accent. Geometry lives in a 1000-unit square, leaving
// enough bleed to crop or reflect around any of the four corners.
function fold(c: Context, p: Palette, t: number, part: DrawPart) {
  const { paper, metal, shadow, high, glint } = p
  const crease = 590 + t * 12
  part(0, () => {
    plane(
      c,
      gradient(c, 560, 540, 990, 930, high, mix(paper, metal, 0.24), mix(paper, metal, 0.6)),
      [-320, 1450],
      [1410, -270],
      [1490, 1450],
    )
  })
  part(1, () => {
    plane(
      c,
      gradient(c, 580, 830, 810, 490, mix(paper, shadow, 0.44), high, paper),
      [-380, 1410],
      [crease, 514],
      [1350, 1300],
    )
  })
  part(2, () => {
    plane(
      c,
      gradient(c, 690, 720, 1260, 805, mix(paper, metal, 0.8), mix(paper, metal, 0.38), paper),
      [crease, 514],
      [1460, -319],
      [1420, 1410],
    )
  })
  part(3, () => {
    line(c, glint + 'd0', 2, [-160, 1207], [crease, 514], [1440, 1433])
    line(c, metal, 4, [-180, 1284], [crease, 572], [1430, 1485])
  })
}
function reed(c: Context, p: Palette, t: number, part: DrawPart) {
  const { metal, paper, glint } = p
  c.translate(1120, 1130)
  c.rotate(-0.02 * t)
  for (let i = 0; i < 19; i++) {
    const angle = 0.0875
    c.rotate(angle)
    part(i, () => {
      const r = 880 - 16 * i + 65 * Math.cos(i * 0.34)
      const shade = mix(paper, metal, 0.24 + (0.38 * i) / 19)
      plane(c, gradient(c, -r, -r * angle, -r, 0, shade, paper), [0, 0], [-r, 0], [-r, -r * angle])
      line(c, i === 8 ? metal : glint + 'a2', i === 8 ? 4 : 1, [0, 0], [-r, 0])
    })
  }
}
function halo(c: Context, p: Palette, t: number, part: DrawPart) {
  const { metal, paper, glint } = p,
    x = 868 + t * 12,
    y = 775 - t * 8
  part(0, () => {
    const bloom = c.createRadialGradient(x, y, 0, x, y, 620)
    bloom.addColorStop(0, mix(metal, paper, 0.28))
    bloom.addColorStop(0.4, mix(metal, paper, 0.46))
    bloom.addColorStop(1, paper + '00')
    c.fillStyle = bloom
    c.fillRect(x - 620, y - 620, 1240, 1240)
  })
  for (const [j, r] of [419, 333, 262].entries()) {
    part(j + 1, () => {
      c.beginPath()
      c.arc(x + j * 28, y + j * 35, r, 0, Math.PI * 2)
      c.fillStyle = gradient(c, x - r, y - r, x + r, y + r, glint + '38', paper + '06', metal + '78')
      c.fill()
      stroke(c, j === 0 ? metal + 'ac' : glint + 'a8', j === 0 ? 2.3 : 1.5)
    })
  }
}
function arcade(c: Context, p: Palette, t: number, part: DrawPart) {
  const { paper, metal, shadow, glint } = p
  for (let j = 0; j < 5; j++) {
    part(j, () => {
      const x = 885 + j * 29 + t * 8,
        y = 610 + j * 33,
        r = 431 - j * 56
      c.beginPath()
      c.moveTo(x - r, 1520)
      c.arc(x, y, r, Math.PI, 2 * Math.PI)
      c.lineTo(x + r, 1520)
      c.fillStyle = gradient(
        c,
        x - r,
        y - 110,
        x + r,
        y + 320,
        mix(paper, metal, 0.14 + j * 0.1),
        mix(paper, shadow, 0.06 + j * 0.12),
        paper,
      )
      c.fill()
      stroke(c, j === 1 ? metal : glint + 'b5', j === 1 ? 4 : 2)
    })
  }
}
function petal(c: Context, p: Palette, t: number, part: DrawPart) {
  const { metal, paper, glint } = p
  c.translate(1020, 1085)
  c.rotate(-0.3 + t * 0.015)
  for (let j = 0; j < 7; j++) {
    const l = 695 + 108 * Math.sin(j * 2.11)
    c.rotate(0.32)
    part(j, () => {
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-l * 0.28, 180, -l * 0.84, 152, -l, 0)
      c.bezierCurveTo(-l * 0.58, -180, -l * 0.25, -188, 0, 0)
      c.fillStyle = gradient(c, -l, 20, 0, 0, metal + '6f', mix(metal, paper, 0.23) + 'ad', paper + '03')
      c.fill()
      stroke(c, glint + '85', 1.5)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(-l * 0.42, -55, -l, 0)
      stroke(c, metal + '90', 1.5)
    })
  }
}
function survey(c: Context, p: Palette, t: number, part: DrawPart) {
  const { metal } = p
  for (let j = 0; j < 34; j++) {
    part(j, () => {
      const r = 156 + j * 18
      c.beginPath()
      for (let n = 0; n <= 140; n++) {
        const a = (n * Math.PI) / 70
        const delta = r * (1 + 0.095 * Math.cos(a * 4 + j * 0.051) + 0.045 * Math.sin(7 * a + 0.2 * t))
        c.lineTo(1010 + delta * Math.cos(a) - j * 1.4, 885 + delta * Math.sin(a) + j * 2)
      }
      c.closePath()
      stroke(c, metal + (j % 7 ? 'a5' : 'ef'), j % 7 ? 1.55 : 3.5)
    })
  }
}
// Verso originals. All geometry is resolution-independent. Keep copy away
// from the active corner and use the shared material, motion and crop controls.
function prism(c: Context, p: Palette, t: number) {
  const { metal, foil, shadow, high, oxide } = p
  c.translate(834, 715)
  // Three separated optical surfaces. Circuit traces stop at the edges.
  const glass = gradient(
    c,
    -280,
    -120,
    240,
    148,
    foil + 'c0',
    metal + '60',
    high + '80',
    metal + 'dd',
    oxide,
  )
  for (let i = 2; i >= 0; i--) {
    c.save()
    c.translate(0, (i - 1) * (101 + 15 * t))
    c.transform(0.88, 0.47, -0.88, 0.47, 0, 0)
    const face = () => {
      c.beginPath()
      c.roundRect(-181, -181, 362, 362, 30)
    }
    for (const depth of [11, 6, 0]) {
      c.save()
      c.translate(depth, depth)
      face()
      c.fillStyle = depth === 11 ? shadow + '90' : depth ? oxide : glass
      c.fill()
      stroke(c, depth ? metal : foil, 2)
      c.restore()
    }
    face()
    c.clip()
    if (i === 0) {
      for (let j = 0; j < 4; j++) {
        c.rotate(Math.PI / 2)
        for (let k = -3; k <= 3; k++) {
          const x = k * 16
          line(c, foil + 'd0', 2, [x, 52], [x, 90], [x * 1.7, 120], [x * 1.7, 156])
          c.beginPath()
          c.arc(x * 1.7, 156, 3, 0, Math.PI * 2)
          c.fillStyle = foil
          c.fill()
        }
      }
      c.fillStyle = oxide
      c.fillRect(-54, -54, 108, 108)
      c.fillStyle = gradient(c, -45, -45, 45, 45, foil, metal, high)
      c.fillRect(-43, -43, 86, 86)
    } else {
      c.fillStyle = foil + 'bb'
      for (let x = -165; x < 170; x += 20) for (let y = -165; y < 170; y += 20) c.fillRect(x, y, 3, 3)
    }
    c.restore()
  }
}
function spectrum(c: Context, p: Palette, t: number) {
  // Paths share two narrow waists and diverge towards a luminous edge.
  const glow = c.createRadialGradient(837, 796, 0, 837, 796, 422)
  glow.addColorStop(0, p.metal + '88')
  glow.addColorStop(1, p.metal + '00')
  c.fillStyle = glow
  c.fillRect(400, 300, 900, 950)
  for (let j = 0; j < 2; j++) {
    const ink = gradient(
      c,
      330,
      1060,
      1080,
      440,
      p.metal + '11',
      p.metal,
      j ? p.oxide : p.foil,
      p.metal,
      p.glint,
    )
    for (let i = 0; i < 72; i++) {
      const u = i / 71,
        phase = Math.sin(Math.PI * u + t * 0.8)
      c.beginPath()
      c.moveTo(-170, 1100 - 120 * u)
      c.bezierCurveTo(340, 780 + 380 * u, 582, 1160 - 750 * u, 786, 800 + 54 * phase)
      c.bezierCurveTo(900, 620 + 415 * u, 934, 340 - 370 * phase + 420 * j, 1280, 240 + 450 * u)
      c.globalAlpha = (j ? 0.43 : 0.92) * (0.36 + 0.64 * phase * phase)
      stroke(c, ink, i % 12 === 0 ? 3.2 : 1.45)
    }
  }
  c.globalAlpha = 1
}
function folio(c: Context, p: Palette, t: number) {
  // A stitched book block with a cloth cover and fanned paper signatures.
  c.translate(700, 1130)
  c.rotate(-0.22)
  for (let i = 0; i <= 14; i++) {
    c.save()
    c.rotate(-0.2 + i * (0.072 + t * 0.006))
    const cover = i % 7 === 0
    const page = gradient(
      c,
      0,
      -540,
      272,
      -324,
      cover ? p.oxide : p.mid,
      cover ? p.metal : p.high,
      cover ? p.foil : p.paper,
    )
    c.beginPath()
    c.moveTo(0, 72)
    c.lineTo(0, -494)
    c.quadraticCurveTo(123, -568, 266, -493)
    c.lineTo(266, 0)
    c.closePath()
    c.fillStyle = page
    c.fill()
    stroke(c, p.shadow + '85', 1.25)
    if (cover) {
      for (let k = 0; k < 70; k++) line(c, p.oxide + '47', 1, [18 + k * 3.3, -474], [18 + k * 3.3, -52])
      line(c, p.foil, 3, [23, -466], [23, -20])
      line(c, p.foil, 2, [44, -456], [197, -456])
      line(c, p.foil, 2, [44, -444], [157, -444])
    }
    c.restore()
  }
}
function observatory(c: Context, p: Palette, t: number) {
  c.translate(846, 797)
  for (let i = 0; i < 6; i++) {
    const a = i * 0.44 - 0.87
    c.beginPath()
    c.ellipse(0, 0, 345, 103 + i * 17, a, 0, Math.PI * 2)
    stroke(c, i % 2 ? p.metal : p.rule + '9a', i === 3 ? 2.8 : 1.3)
    c.save()
    c.rotate(a)
    const angle = 0.62 + i * 2.42 + t * 0.28
    c.beginPath()
    c.arc(345 * Math.cos(angle), (103 + i * 17) * Math.sin(angle), i === 2 ? 16 : 7, 0, Math.PI * 2)
    c.fillStyle = p.metal
    c.fill()
    c.restore()
  }
  const lens = c.createRadialGradient(-52, -78, 8, 0, 0, 146)
  lens.addColorStop(0, p.foil)
  lens.addColorStop(0.41, p.metal)
  lens.addColorStop(0.94, p.oxide)
  lens.addColorStop(1, p.shadow)
  c.beginPath()
  c.arc(0, 0, 143, 0, Math.PI * 2)
  c.fillStyle = lens
  c.fill()
  c.save()
  c.clip()
  for (let i = -154; i < 151; i += 7) line(c, p.shadow + '59', 1.8, [-150, i], [150, i - 35])
  c.restore()
  c.beginPath()
  c.ellipse(0, 0, 345, 154, -0.87, 0, Math.PI)
  stroke(c, p.glint, 4)
}
function delta(c: Context, p: Palette, t: number) {
  // Survey contours on layered banks. The river follows two distinct bends.
  const bank = (k: number) => {
    c.beginPath()
    c.moveTo(1120 + k, 120)
    c.bezierCurveTo(682 + k, 412, 1210 + k, 610, 804 + k, 724 + t * 14)
    c.bezierCurveTo(545 + k, 798, 990 + k, 1060, 112 + k, 1090)
  }
  for (let i = -6; i < 6; i++) {
    const k = i * 54
    bank(k)
    c.lineTo(1700, 1450)
    c.lineTo(1700, -120)
    c.closePath()
    c.fillStyle = i === 0 ? p.foil : mix(p.metal, p.paper, Math.abs(i) * 0.135)
    c.fill()
    for (let j = 1; j <= 5; j++) {
      bank(k + j * 9)
      stroke(c, j === 5 ? p.oxide + 'bc' : p.shadow + '55', j === 5 ? 2 : 1)
    }
  }
  bank(23)
  stroke(c, p.oxide, 24)
  stroke(c, p.glint, 2)
  for (const [x, y] of [
    [840, 720],
    [767, 895],
    [970, 465],
  ]) {
    c.beginPath()
    c.arc(x, y, 14, 0, 2 * Math.PI)
    c.fillStyle = p.foil
    c.fill()
    stroke(c, p.oxide, 4)
  }
}
function loom(c: Context, p: Palette, t: number) {
  c.translate(873, 872)
  c.rotate(0.44 + t * 0.022)
  // Narrow woven strips alternate the over-and-under direction at every join.
  function strip(theta: number, u: number, v: number, len: number, ink: string) {
    c.save()
    c.rotate(theta)
    c.translate(u, v)
    c.fillStyle = gradient(c, 0, 0, 48, 0, p.shadow, ink, ink, mix(ink, p.foil, 0.34), p.oxide)
    c.fillRect(0, 0, 48, len)
    for (let i = 3; i < 48; i += 4) line(c, p.glint + '54', 1, [i, 0], [i, len])
    c.restore()
  }
  const colors = [p.oxide, p.metal, p.high, p.metal, p.foil, p.oxide]
  for (let i = 0; i < 6; i++) {
    strip(0, i * 53 - 174, -1040, 2080, colors[i])
    strip(Math.PI / 2, i * 53 - 174, -1040, 2080, colors[5 - i])
  }
  for (let i = 0; i < 6; i++)
    for (let j = i % 2; j < 6; j += 2) strip(0, i * 53 - 174, j * 53 - 176, 52, colors[i])
}

const tints = [
  '#637C94',
  '#A68152',
  '#CE765F',
  '#A7725C',
  '#49816B',
  '#31747C',
  '#427ECD',
  '#6B58D4',
  '#AC5535',
  '#C88A32',
  '#278577',
  '#BA553B',
]
const compositions = [
  alloy,
  cadence,
  relief,
  atrium,
  swell,
  meridian,
  undefined,
  fold,
  reed,
  halo,
  arcade,
  petal,
  survey,
  prism,
  spectrum,
  folio,
  observatory,
  delta,
  loom,
]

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
  options?: Treatment,
): void {
  const tone =
    options?.role === 'ink'
      ? (brand?.ink ?? '#202226')
      : options?.role === 'paper'
        ? (brand?.paper ?? '#FAF9F6')
        : accent.toLowerCase() === '#85878b' && style >= 7
          ? (tints[style - 7] ?? accent)
          : accent
  const p = palette(light, tone, brand)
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
    ...(t === 0
      ? [
          style, tone, zoom, options?.anchor, options?.intensity, options?.skew,
          options?.seed, options?.material, options?.depth, JSON.stringify(options?.parts),
        ]
      : ['finish']),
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
  const flipX = options?.anchor.endsWith('left'),
    flipY = options?.anchor.startsWith('top')
  if (flipX || flipY) {
    c.translate(flipX ? w : 0, flipY ? h : 0)
    c.scale(flipX ? -1 : 1, flipY ? -1 : 1)
  }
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
  if (options?.skew) c.transform(1, 0, Math.tan((options.skew * Math.PI) / 180), 1, 0, 0)
  if (options?.seed) {
    // Never depend on Math.random, wall time or output resolution.
    let word = Math.imul(options.seed, 2654435761) >>> 0
    const sample = () => {
      word = (Math.imul(1664525, word) + 1013904223) >>> 0
      return word / 4294967296 - 0.5
    }
    c.rotate(sample() * 0.49)
    c.translate(sample() * 175, sample() * 140)
  }
  c.translate(-976, -979)
  const compose = compositions[style] ?? alloy
  compose(c, p, t, drawParts(c, style + 6, options?.parts, !!flipX, !!flipY))
  c.restore()
  if (cacheable && t !== 0 && working) c.drawImage(working.tile, 0, 0, w, h)
  else finish(c, p, w, h)
  drawSurface(c, style, w, h, options)
  if (options && options.intensity < 100) {
    c.globalAlpha = 1 - options.intensity / 100
    c.fillStyle = p.paper
    c.fillRect(0, 0, w, h)
  }
  c.restore()
  if (c !== target) target.drawImage(c.canvas, 0, 0, w, h)
}
