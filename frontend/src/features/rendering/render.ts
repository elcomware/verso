import {applyCamera} from '../animation/engine'
import { rasterFormat } from '../media/raster'
import { imageCache } from './imageCache'
import type { TitleMotion } from '../animation/brandMotion'
import { legacyMark } from '../brand/legacyMarks'
import { mix } from '../brand/brand'
import { artwork } from './art'
import { treatment } from './artwork'
import { protectCopy } from './artGuard'
import { compose, drawScene, releasePhotoScratch } from './scene'
import { type Format, type Page, type Locale, formatInfo, accents } from '../projects/model'
type Ctx = CanvasRenderingContext2D
// Short bursts of edits share decodes. Idle or background windows release
// their references independently of the separately managed video renderer.
const images = imageCache(undefined, 24 * 1024 * 1024, 16, 15_000)
export const { load } = images
export function releaseEditorImages() {
  images.clear()
  releasePhotoScratch()
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (document.hidden) releaseEditorImages()
})

// The library can show starter cards without loading the entire artwork
// font catalogue. Keep one shared readiness promise from the first paint.
function loadFonts() {
  return Promise.all([
    ...[
      '400 40px CormorantGaramond',
      'italic 400 40px CormorantGaramond',
      '400 40px Display',
      '700 40px DM',
      '400 40px DM',
      '700 40px Narrow',
      '400 40px Mono',
      '400 40px SpaceGrotesk',
      '400 40px Manrope',
      '400 40px PlayfairDisplay',
      '400 40px Fraunces',
      '400 40px Caveat',
      '400 40px CinzelDecorative',
      '400 40px GreatVibes',
      '400 40px Parisienne',
      '400 40px Prata',
      '400 40px Marcellus',
      '400 40px DMSerifDisplay',
      '400 40px BebasNeue',
      '400 40px Unbounded',
      '400 40px BricolageGrotesque',
    ].map((f) => document.fonts.load(f)),
    document.fonts.load('400 40px LiberationSerif'),
    document.fonts.load('700 40px Montserrat'),
    document.fonts.load('400 40px Montserrat'),
    document.fonts.load('700 40px Inter'),
    document.fonts.load('400 40px Inter'),
  ])
}
let ready: ReturnType<typeof loadFonts> | undefined
export const fonts: Pick<ReturnType<typeof loadFonts>, 'then'> = {
  then(resolve, reject) {
    ready ??= loadFonts().catch((error) => {
      ready = undefined
      throw error
    })
    return ready.then(resolve, reject)
  },
}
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
export function pattern(c: Ctx, p: Page, w: number, h: number, t = 0, format?: Format) {
  if (p.style === 12) {
    c.fillStyle = p.fill ?? (p.light ? (p.brand?.paper ?? '#ffffff') : (p.brand?.ink ?? '#101820'))
    c.fillRect(0, 0, w, h)
    return
  }
  if (p.style >= 6) {
    const options = treatment(p, format)
    return artwork(
      c,
      p.style - 6,
      p.light,
      p.brand?.accent ?? accents[p.accent],
      options.scale,
      w,
      h,
      t,
      p.brand,
      options,
    )
  }
  const light = p.light,
    a = p.brand?.accent ?? accents[p.accent],
    base = p.brand ? (light ? p.brand.paper : p.brand.ink) : light ? '#F9FAFB' : '#0E131D',
    shade = p.brand ? mix(base, light ? p.brand.ink : p.brand.paper, 0.11) : light ? '#DDE2EB' : '#222D40',
    rim = p.brand ? mix(base, light ? p.brand.ink : p.brand.paper, 0.25) : light ? '#C5CCD6' : '#38455B'
  const metal = p.brand
    ? gradient(
        c,
        w * 0.53,
        h,
        w,
        h * 0.47,
        mix(a, p.brand.ink, 0.5),
        a,
        mix(a, p.brand.paper, 0.75),
        a,
        mix(a, p.brand.ink, 0.55),
      )
    : gradient(c, w * 0.53, h, w, h * 0.47, '#795520', a, '#F8E4B3', a, '#966426')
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
        p.brand ? rim : light ? '#ADB6C4' : '#8B95A5',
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
export async function paint(
  canvas: HTMLCanvasElement,
  p: Page,
  format: Format,
  locale: Locale,
  scale = 1,
  t = 0,
  omit = '',
  backgroundProof: boolean | 'transparent' = false,
  title?: TitleMotion,
  prepared?: ReturnType<typeof compose>,
  split?: { index: number; foreground: HTMLCanvasElement },
  rollOffset = 0,
  lessonTime?: number,
  modelFrame?: (ctx:CanvasRenderingContext2D,w:number,h:number)=>void,
) {
  const transparentPaper=backgroundProof==='transparent'
  const [width, height] = formatInfo(format)
  const [logo, pic] = await Promise.all([
    p.logo === 'none'
      ? null
      : p.brand?.logo
        ? load(p.brand.logo)
        : legacyMark(p),
    transparentPaper ? null : p.picture ? load(p.picture) : p.background ? load(p.background.src) : null,
    fonts,
  ])
  const w = 1080,
    h = (height * w) / width
  const pw = Math.round(width * scale), ph = Math.round(height * scale)
  const c = canvas.getContext('2d')!
  if (canvas.width !== pw || canvas.height !== ph) {
    if (canvas.width !== pw) canvas.width = pw
    if (canvas.height !== ph) canvas.height = ph
  } else if (typeof c.reset === 'function') c.reset()
  else canvas.width = pw // Older WebKit also needs a fresh transform and clip.
  c.scale(canvas.width / w, canvas.height / h)
  const complete = prepared ?? compose(p, format, locale, t)
  applyCamera(c,complete.items,w,h)
  const options = treatment(p, format)
  if (p.timing?.lesson && !pic) {
    const {drawLesson} = await import('../video/guide/drawLesson')
    drawLesson(c,w,h,p.timing.lesson,lessonTime ?? p.duration*.82,p.duration,locale==='fr')
  } else if (!pic && !transparentPaper) pattern(c, p, w, h, t, format)
  if (pic) {
    const ratio = Math.max(w / pic.width, h / pic.height) * (1 + t * 0.04),
      pw = pic.width * ratio,
      ph = pic.height * ratio
    c.drawImage(pic, (w - pw) / 2, (h - ph) / 2, pw, ph)
    c.fillStyle = p.brand ? (p.light ? p.brand.paper : p.brand.ink) : p.light ? '#f8fafc' : '#0f131b'
    c.globalAlpha = options.overlay / 100
    c.fillRect(0, 0, w, h)
    c.globalAlpha = 1
  }
  // Use the same diagram for live playback, exported frames and static
  // previews. Keep text and other editable artwork above the diagram.
  if (p.timing?.wheel) {
    const { drawWheel } = await import('../video/wheel/render')
    c.save()
    drawWheel(c, w, h, p.timing.wheel, lessonTime ?? p.duration*.82, p.duration, locale)
    c.restore()
  } else if (!transparentPaper && (pic || (p.style >= 6 && p.style !== 12))) protectCopy(c, complete, p, options.mask)
  modelFrame?.(c,w,h)
  // Sample without the foreground glyphs, retaining the measured copy mask.
  if (rollOffset) c.translate(0, h * rollOffset)
  const scene = backgroundProof===true ? { ...complete, items:complete.items.filter(it => it.l.kind !== 'text') } : complete
  if (split) {
    // Keep the full scene for the copy mask. Cache everything above the
    // moving item once, including logos, clipped photos and typeset text.
    const { index, foreground } = split
    foreground.width = pw
    foreground.height = ph
    const upper = foreground.getContext('2d')!
    upper.scale(pw / w, ph / h)
    await drawScene(c, { ...scene, items: scene.items.slice(0, index) }, p, logo, load, omit, title)
    await drawScene(upper, { ...scene, items: scene.items.slice(index + 1) }, p, logo, load, omit, title)
  } else await drawScene(c, scene, p, logo, load, omit, title)
  return scene.overflow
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
// Inspect actual pixels. Opaque PNG/WebP photos stay compact JPEGs, even
// when their source file includes an unused alpha channel. Scan in strips
// so a large opaque photo doesn't require another full-size pixel buffer.
function hasAlpha(c: CanvasRenderingContext2D) {
  const {width, height} = c.canvas
  for (let y = 0; y < height; y += 96) {
    const {data} = c.getImageData(0, y, width, Math.min(96, height - y))
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return true
  }
  return false
}

export async function photo(file: Blob, mode: boolean | 'layer' = false, max = 2400) {
  if (!/^image\/(jpeg|webp|png)$/.test(file.type) || !file.size || file.size > 20 * 1024 * 1024)
    throw Error('Use a JPEG, PNG or WebP up to 20 MB.')
  const layer = mode === 'layer'
  if (layer) {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
    const kind = rasterFormat(String.fromCharCode(...bytes))
    if (!kind || file.type !== 'image/' + kind.toLowerCase()) throw Error('Choose a valid JPEG, PNG or WebP image.')
  }
  const src = URL.createObjectURL(file)
  const cv = document.createElement('canvas')
  try {
    const image = new Image()
    image.src = src
    await image.decode()
    const f = Math.min(1, (mode === true ? 640 : max) / Math.max(image.width, image.height))
    cv.width = Math.max(1, image.width * f)
    cv.height = Math.max(1, image.height * f)
    const inspect = layer && file.type !== 'image/jpeg'
    const c = cv.getContext('2d', {willReadFrequently:inspect})!
    c.drawImage(image, 0, 0, cv.width, cv.height)
    if (mode === true) return cv.toDataURL('image/png')
    if (!inspect || !hasAlpha(c)) return cv.toDataURL('image/jpeg', 0.89)

    // One working copy gets at most a quarter of the 16 MiB project limit.
    // Redraw from the original only when an unusually dense PNG exceeds it.
    const budget = 4 << 20
    for (;;) {
      const png = cv.toDataURL('image/png')
      if (!png.startsWith('data:image/png;base64,')) throw Error('Cannot prepare this image.')
      if (png.length <= budget) return png
      const ratio = .93 * Math.sqrt(budget / png.length)
      cv.width = Math.max(1, Math.floor(cv.width * ratio))
      cv.height = Math.max(1, Math.floor(cv.height * ratio))
      c.drawImage(image, 0, 0, cv.width, cv.height)
    }
  } finally {
    cv.width = 0
    URL.revokeObjectURL(src)
  }
}
