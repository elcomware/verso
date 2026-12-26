import { type Format, type Page, type Locale, formats, accents } from './model'
type Ctx = CanvasRenderingContext2D
const images = new Map<string, Promise<HTMLImageElement>>()
function load(src: string) {
  let img = images.get(src)
  if (!img) {
    const el = new Image()
    el.src = src
    img = el.decode().then(() => el)
    if (images.size > 25) images.clear()
    images.set(src, img)
  }
  return img
}
export const fonts = Promise.all([
  document.fonts.load('700 40px Montserrat'),
  document.fonts.load('700 40px Inter'),
  document.fonts.load('400 40px Inter'),
])
function path(c: Ctx, points: number[][], color: string | CanvasGradient, weight = 0) {
  c.beginPath()
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  if (weight) {
    c.strokeStyle = color
    c.lineWidth = weight
    c.stroke()
  } else {
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
}
function gradient(c: Ctx, x: number, y: number, u: number, v: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, u, v)
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col))
  return g
}
export function pattern(c: Ctx, p: Page, w: number, h: number, t = 0) {
  const light = p.light,
    a = accents[p.accent],
    base = light ? '#F9FAFB' : '#0E131D',
    shade = light ? '#DDE2EB' : '#222D40',
    rim = light ? '#C5CCD6' : '#38455B'
  const metal = gradient(c, w * 0.53, h, w, h * 0.47, '#795520', a, '#F8E4B3', a, '#966426')
  c.fillStyle = gradient(c, 0, 0, w, h, shade, base, base, shade)
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(w * 0.82, h * 0.76)
  let z = (p.zoom / 100) * (1 + 0.05 * t)
  c.scale(z, z)
  c.translate(-w * 0.82, -h * 0.76)
  const line = (v: number[][], col: string | CanvasGradient, width = 0) =>
    path(
      c,
      v.map(([x, y]) => [x * w, y * h]),
      col,
      width,
    )
  switch (p.style) {
    case 0: {
      for (let i = 0; i < 35; i++) {
        const b = i * 0.012
        line(
          [
            [0.24 + b, 1.12],
            [0.94 + b, 0.42],
            [0.68 + b, -0.1],
          ],
          rim,
          1.5,
        )
      }
      line(
        [
          [0.31, 1.1],
          [0.88, 0.53],
          [0.65, 0.07],
          [1.3, -0.1],
          [1.3, 1.1],
        ],
        gradient(c, w * 0.58, h * 0.91, w, h * 0.32, base, shade, rim, shade, base),
      )
      line(
        [
          [0.33, 1.1],
          [0.9, 0.53],
          [0.63, -0.01],
        ],
        a,
        3,
      )
      line(
        [
          [0.37, 1.12],
          [0.968, 0.526],
          [0.625, -0.16],
          [0.685, -0.16],
          [1.03, 0.526],
          [0.43, 1.12],
        ],
        metal,
      )
      line(
        [
          [0.5, 1.1],
          [1.1, 0.5],
          [0.8, -0.1],
        ],
        light ? '#ADB6C4' : '#8B95A5',
        2.5,
      )
      for (let i = 0; i < 20; i++)
        line(
          [
            [0.53 + i * 0.009, 1.1],
            [1.13 + i * 0.009, 0.5],
          ],
          rim,
          1,
        )
      break
    }
    case 1:
      for (let i = 0; i < 68; i++) {
        const d = i * h * 0.007
        c.beginPath()
        c.moveTo(-20, h * 0.86 + d * 0.45)
        c.bezierCurveTo(0.42 * w, 0.53 * h + d, 0.71 * w, 1.02 * h + d * 0.48, w * 1.15, 0.04 * h + d)
        c.strokeStyle = i % 19 === 0 ? a : rim
        c.lineWidth = i % 19 === 0 ? 3 : 1.6
        c.stroke()
      }
      break
    case 2:
      c.globalAlpha = 0.45
      for (let i = 0; i < 30; i++) {
        line(
          [
            [i / 12, 0],
            [i / 12, 1],
          ],
          rim,
          1,
        )
        line(
          [
            [0, i / 16],
            [1, i / 16],
          ],
          rim,
          1,
        )
      }
      c.globalAlpha = 1
      for (let i = 0; i < 6; i++) {
        const x = 0.44 + i * 0.098,
          y = 0.88 - i * 0.082
        line(
          [
            [x, 1.1],
            [x, y],
            [1.12, y],
          ],
          rim,
          2.4,
        )
        c.beginPath()
        c.arc(x * w, y * h, 8, 0, Math.PI * 2)
        c.fillStyle = a
        c.fill()
      }
      break
    case 3:
      for (let i = 0; i < 40; i++) {
        c.beginPath()
        c.ellipse(w * 1.08, h * 0.86, w * (0.25 + i * 0.013), w * (0.19 + i * 0.014), -0.52, 0, Math.PI * 2)
        c.strokeStyle = i % 16 === 0 ? a : rim
        c.lineWidth = i % 16 === 0 ? 5 : 1.5
        c.stroke()
      }
      break
    case 4:
      for (let i = 0; i < 6; i++) {
        const d = i * 0.095
        line(
          [
            [0.2 + d, 1.03],
            [0.74 + d, 0.48],
            [1 + d, 0.48],
            [0.46 + d, 1.03],
          ],
          gradient(c, w * (0.5 + d), h * 0.54, w * (0.7 + d), h * 0.86, base, rim, shade, base),
        )
        line(
          [
            [0.2 + d, 1.03],
            [0.74 + d, 0.48],
            [1 + d, 0.48],
          ],
          i === 2 ? metal : rim,
          i === 2 ? 20 : 2,
        )
      }
      break
    case 5:
      for (let i = 0; i < 12; i++) {
        const y = 0.81 + i * 0.015
        line(
          [
            [0, y],
            [0.44, y],
            [1.1, y - 0.27],
          ],
          i === 3 ? a : rim,
          i === 3 ? 8 : 2,
        )
      }
      line(
        [
          [0.062, 0.158],
          [0.062, 0.056],
          [0.24, 0.056],
        ],
        a,
        4,
      )
      break
  }
  c.restore()
  // Keep close-set detail out of the reading area, especially on low banners.
  if (p.style !== 0) {
    const fade = c.createLinearGradient(0, 0, w, 0)
    fade.addColorStop(0, base + 'EA')
    fade.addColorStop(h < 830 ? 0.46 : 0.36, base + 'BB')
    fade.addColorStop(0.81, base + '00')
    c.fillStyle = fade
    c.fillRect(0, 0, w, h)
  }
}
function lines(c: Ctx, txt: string, max: number) {
  const out: string[] = []
  for (const row of txt.split('\n')) {
    let current = ''
    for (const word of row.split(/\s+/)) {
      if (current && c.measureText(current + ' ' + word).width > max) {
        out.push(current)
        current = ''
      }
      for (const ch of (current ? ' ' : '') + word) {
        if (current && c.measureText(current + ch).width > max) {
          out.push(current)
          current = ''
        }
        current += ch
      }
    }
    out.push(current)
  }
  return out
}
export async function paint(
  canvas: HTMLCanvasElement,
  p: Page,
  format: Format,
  locale: Locale,
  scale = 1,
  t = 0,
) {
  const [width, height] = formats[format]
  const [logo, pic] = await Promise.all([
    load('/assets/' + (p.logo === 'mark' ? 'ew' : p.light ? 'ink' : 'light') + '.png'),
    p.picture ? load(p.picture) : null,
    fonts,
  ])
  const w = 1080,
    h = (height * w) / width,
    x = (p.x / 100) * w
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const c = canvas.getContext('2d')!
  c.scale(canvas.width / w, canvas.height / h)
  pattern(c, p, w, h, t)
  if (pic) {
    const ratio = Math.max(w / pic.width, h / pic.height) * (1 + t * 0.04),
      pw = pic.width * ratio,
      ph = pic.height * ratio
    c.drawImage(pic, (w - pw) / 2, (h - ph) / 2, pw, ph)
    c.fillStyle = p.light ? '#f8fafc' : '#0f131b'
    c.globalAlpha = p.shade / 100
    c.fillRect(0, 0, w, h)
    c.globalAlpha = 1
  }
  const banner = format === 'cover',
    k = Math.min(1, h / 1000),
    a = accents[p.accent],
    fg = p.light ? '#111722' : '#F9FBFF',
    copy = p[locale]
  const logoY = h * 0.075
  if (p.logo === 'full') {
    let lw = Math.max(158, 295 * k)
    c.drawImage(logo, 208, 135, 1573, 250, 86, logoY, lw, (lw * 250) / 1573)
  }
  if (p.logo === 'mark') {
    const lw = Math.max(48, 112 * k)
    c.drawImage(logo, 33, 143, 445, 226, 86, logoY, lw, (lw * 226) / 445)
  }
  const center = p.align === 'center',
    max = center ? w * 0.83 : Math.max(48, w - x - 64),
    cx = center ? w * 0.5 : x
  c.textAlign = p.align
  c.textBaseline = 'top'
  let y = (h * p.y) / 100 + 10 * t * k
  const drawText = (s: string, size: number, font: string, col: string, spacing: number) => {
    if (!s) return
    c.fillStyle = col
    c.font = font.replace('@', String(size))
    for (const row of lines(
      c,
      s,
      !center && !p.picture && font.startsWith('400') ? Math.min(max, h > 830 ? 635 : 565) : max,
    )) {
      c.fillText(row, cx, y)
      y += size * spacing
    }
  }
  if (copy.label) {
    const size = Math.max(15, 23 * k)
    c.letterSpacing = '2px'
    drawText(copy.label.toUpperCase(), size, '700 @px Inter', p.light ? '#78551B' : a, 1.3)
    c.letterSpacing = '0px'
    y += 26 * k
  }
  drawText(
    banner ? copy.title.replace(/\s*\n\s*/g, ' ') : copy.title,
    p.size * (banner ? 0.36 : k),
    '700 @px Montserrat',
    fg,
    1.09,
  )
  if (copy.body) {
    y += 32 * k
    drawText(copy.body, Math.max(15, 36 * k), '400 @px Inter', p.light ? '#38455C' : '#D5DDE8', 1.37)
  }
  const footerY = h * 0.893
  if (copy.footer) {
    c.textAlign = 'left'
    c.fillStyle = a
    c.fillRect(86, footerY + 13 * k, 50, 5 * k)
    c.fillStyle = fg
    c.font = '700 ' + Math.max(14, 25 * k) + 'px Inter'
    c.fillText(copy.footer, 154, footerY, 750)
  }
  return (
    y > (copy.footer ? footerY - 12 : h * 0.985) ||
    (p.logo !== 'none' && (h * p.y) / 100 < logoY + Math.max(28, 58 * k) + 12)
  )
}
export function renderBlob(cv: HTMLCanvasElement, type = 'image/png', quality = 0.93): Promise<Blob> {
  return new Promise((resolve, reject) =>
    cv.toBlob(
      (v) =>
        v && v.type === type ? resolve(v) : reject(Error('This format is unavailable on this device.')),
      type,
      quality,
    ),
  )
}
export async function photo(file: File) {
  if (!/^image\/(jpeg|webp|png)$/.test(file.type) || file.size > 20 * 1024 * 1024)
    throw Error('Use a JPEG, PNG or WebP up to 20 MB.')
  const src = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = src
    await image.decode()
    const cv = document.createElement('canvas')
    const f = Math.min(1, 2400 / Math.max(image.width, image.height))
    cv.width = image.width * f
    cv.height = image.height * f
    cv.getContext('2d')!.drawImage(image, 0, 0, cv.width, cv.height)
    return cv.toDataURL('image/jpeg', 0.89)
  } finally {
    URL.revokeObjectURL(src)
  }
}
