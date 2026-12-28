import { renderFace } from '../typography/localFonts'
import { animateLine, titleProgress, type TitleMotion } from '../animation/brandMotion'
import { pageForSize } from '../projects/copyVariants'
import { layoutFormat } from '../projects/formats'
import { readable, mix } from '../brand/brand'
import { formatInfo, accents, type Page, type Format, type Locale } from '../projects/model'
import { stack, content, inkAt, fields, type Layer, type Emphasis } from '../layers/layers'
import { photoFrame, photoScale } from '../canvas/geometry'
type Ctx = CanvasRenderingContext2D
type Part = Emphasis & { value: string; width: number; size: number; offset: number }
type Row = { parts: Part[]; width: number; top: number; size: number }
export type Item = {
  l: Layer
  x: number
  y: number
  w: number
  h: number
  raw: string
  align: 'left' | 'center' | 'right'
  face: NonNullable<Layer['face']>
  size: number
  nominal: number
  leading: number
  tracking: number
  ink: string
  bold: boolean
  rows: Row[]
}
export type Scene = {
  w: number
  h: number
  items: Item[]
  overflow: boolean
  overflowLayer?: string
  motion: number
}
let ruler: Ctx
function setFont(c: Ctx, item: Item, part: Emphasis, size: number) {
  c.font =
    (part.italic ? 'italic ' : '') +
    ((part.bold ?? item.bold) ? '700 ' : '400 ') +
    size +
    'px ' +
    renderFace(part.typeface ?? item.face)
  c.letterSpacing = item.tracking + 'px'
}

// Measure at artboard scale. Preview, print and motion share line breaks.
function typeset(item: Item, lang: Locale, banner: boolean) {
  const c = (ruler ??= document.createElement('canvas').getContext('2d')!)
  const text = banner ? item.raw.replace(/\n/g, ' ') : item.raw
  const spans = item.l.runs?.[lang] || []
  const line = (from: number, to: number): Row => {
    const stops = [from, ...spans.flatMap((s) => [s.from, s.to]).filter((n) => n > from && n < to), to]
    const parts: Part[] = []
    let size = item.size
    for (let i = 0; i < stops.length - 1; i++) {
      const start = stops[i],
        value = text.slice(start, stops[i + 1])
      if (!value) continue
      const style = inkAt(item.l, lang, start)
      const base = item.size * ((style.scale ?? 100) / 100)
      const px = style.script ? base * 0.7 : base
      size = Math.max(size, base)
      setFont(c, item, style, px)
      parts.push({ ...style, value, size: px, offset: 0, width: c.measureText(value).width })
    }
    return { parts, size, top: 0, width: parts.reduce((s, r) => s + r.width, 0) }
  }
  let start = 0,
    pos = 0
  for (const token of text.match(/\n|[^\S\n]+|[^\s]+/gu) ?? []) {
    if (token === '\n') {
      item.rows.push(line(start, pos))
      start = ++pos
      continue
    }
    const end = pos + token.length
    if (!token.trim() || line(start, end).width <= item.w + 0.01) {
      pos = end
      continue
    }
    if (pos > start) {
      item.rows.push(line(start, start + text.slice(start, pos).trimEnd().length))
      start = pos
    }
    if (line(start, end).width > item.w + 0.01) {
      for (const ch of token) {
        if (pos > start && line(start, pos + ch.length).width > item.w + 0.01) {
          item.rows.push(line(start, pos))
          start = pos
        }
        pos += ch.length
      }
    }
    pos = end
  }
  item.rows.push(line(start, pos))
  // Align mixed sizes on a common baseline. Scripts reserve the normal
  // line box so x² and H₂O do not push the following lines down.
  let top = 0
  for (const row of item.rows) {
    row.top = top
    for (const part of row.parts) {
      const base = item.size * ((part.scale ?? 100) / 100)
      part.offset = (row.size - base) * 0.8 + (part.script === 'sub' ? base * 0.35 : 0)
    }
    top += row.size * item.leading
  }
  item.h = top
}
export function compose(p: Page, format: Format, lang: Locale, t = 0): Scene {
  p = pageForSize(p, format)
  const [width, height] = formatInfo(format),
    w = 1080,
    h = (height * w) / width,
    k = Math.min(1, h / 1000)
  const a = p.brand?.accent ?? accents[p.accent],
    fg = p.brand ? (p.light ? p.brand.ink : p.brand.paper) : p.light ? '#111722' : '#F9FBFF'
  const banner = layoutFormat(format) === 'cover'
  const items = stack(p).map((l) => {
    const f = l.field
    const align = l.align ?? (f && f !== 'footer' ? p.align : 'left')
    const nominal = l.size ?? { label: 23, title: p.size, body: 36, footer: 25 }[f ?? 'title']
    const legacy = !p.brand && p.style < 6
    const size = Math.max(
      l.size !== undefined ? 1 : f === 'title' ? 8 : legacy && (f === 'label' || f === 'body') ? 15 : 14,
      // Typeset explicit poster slots against their portrait reference height.
      nominal *
        (p.edition && f && h >= 900 ? Math.min(1, h / 1350) : f === 'title' && banner ? 0.36 : k),
    )
    const leading =
      l.leading ?? (f === 'title' ? 1.09 : f === 'body' ? 1.37 : legacy && f === 'label' ? 1.3 : 1.22)
    const tracking = l.tracking ?? (f === 'label' ? 2 : 0)
    const ink =
      l.ink ??
      (p.brand
        ? f === 'label'
          ? readable(p.brand, p.light)
          : l.kind === 'text'
            ? f === 'body'
              ? mix(fg, p.light ? p.brand.paper : p.brand.ink, 0.1)
              : fg
            : a
        : f === 'label'
          ? p.light
            ? '#78551B'
            : a
          : f === 'body'
            ? p.light
              ? '#38455C'
              : '#D5DDE8'
            : l.kind === 'text'
              ? fg
              : a)
    const x =
      l.x !== undefined
        ? l.x * w
        : f === 'footer'
          ? 154
          : align === 'center'
            ? w * 0.085
            : l.kind === 'brand'
              ? 86
              : (p.x * w) / 100
    const available = Math.max(48, w - x - 64)
    const baseWidth =
      l.kind === 'brand'
        ? p.logo === 'mark'
          ? Math.max(48, 112 * k)
          : Math.max(158, 295 * k)
        : f === 'body' && align !== 'center' && !p.picture
          ? Math.min(available, h > 830 ? 635 : 565)
          : align === 'center'
            ? w * 0.83
            : available
    // Positioned text with no fixed width hugs its longest line. Its x
    // coordinate is the alignment anchor, so edits grow in the right direction.
    // Unpositioned template slots keep their original responsive margins.
    const hug = l.kind === 'text' && l.x !== undefined && l.w === undefined
    const anchor = align === 'center' ? 0.5 : align === 'right' ? 1 : 0
    const room = anchor === 0.5 ? 2 * Math.min(x, w - x) : anchor ? x : w - x
    const bw = hug ? Math.max(0.01 * w, room) : l.w === undefined ? baseWidth : l.w * w

    const bh =
      l.kind === 'brand'
        ? bw * (p.brand?.logo ? 0.36 : p.logo === 'mark' ? 226 / 445 : 250 / 1573)
        : (l.h ?? 0.14) * h
    const item: Item = {
      l,
      x,
      y: l.y !== undefined ? l.y * h : l.kind === 'brand' ? h * 0.075 : h * 0.893,
      w: bw,
      h: bh,
      raw: content(p, l, lang),
      face:
        l.face ??
        (f === 'title' ? p.brand?.heading : undefined) ??
        p.brand?.font ??
        (f === 'title' ? 'Montserrat' : 'Inter'),
      size,
      nominal,
      align,
      leading,
      tracking,
      ink,
      bold: l.bold ?? f !== 'body',
      rows: [],
    }
    if (l.kind === 'text') {
      typeset(item, lang, banner && !!f)
      if (hug) {
        item.w = Math.min(bw, Math.max(w * 0.01, ...item.rows.map((row) => Math.ceil(row.width + 0.5))))
        item.x = Math.max(0, Math.min(w - item.w, x - item.w * anchor))
      }
    }
    return item
  })
  // Untimed exports may pan the background. Hold the reading position.
  let cursor = (h * p.y) / 100
  for (const field of fields.slice(0, 3)) {
    const item = items.find((it) => it.l.field === field)
    if (!item || item.l.hidden || !item.raw) continue
    if (field === 'body') cursor += 32 * k
    if (item.l.y === undefined) item.y = cursor
    cursor += item.h + (field === 'label' ? 26 * k : 0)
  }
  const visible = items.filter(({ l }) => !l.hidden && !(l.kind === 'brand' && p.logo === 'none'))
  const hasFooter = visible.some((it) => it.l.field === 'footer' && it.l.y === undefined && it.raw)
  const overset = visible.find(
    (it) =>
      it.l.kind === 'text' &&
      it.raw &&
      (it.y + it.h > h + 1 ||
        it.x + it.w > w + 1 ||
        it.rows.some((row) => row.width > it.w + 1) ||
        (it.l.field &&
          it.l.field !== 'footer' &&
          it.l.y === undefined &&
          hasFooter &&
          it.y + it.h > h * 0.893 - 7)),
  )
  return { w, h, items, overflow: !!overset, overflowLayer: overset?.l.id, motion: t }
}

// Load the bounded path catalogue only if a visible element needs it.
let drawVector: typeof import('../layers/elements/draw').drawElement | undefined

export async function drawScene(
  c: Ctx,
  scene: Scene,
  p: Page,
  logo: HTMLImageElement | null,
  load: (src: string) => Promise<HTMLImageElement>,
  omit: string,
  title?: TitleMotion,
) {
  for (const item of scene.items) {
    const { l, x, y, w, h } = item
    if (l.hidden || l.id === omit) continue
    c.save()
    c.globalAlpha = l.opacity ?? 1
    c.translate(x + w / 2, y + h / 2)
    c.rotate(((l.angle ?? 0) * Math.PI) / 180)
    c.translate(-w / 2, -h / 2)
    c.fillStyle = item.ink
    if (l.kind === 'brand') {
      if (logo && p.brand?.logo) {
        const scale = Math.min(w / logo.width, h / logo.height)
        c.drawImage(logo, 0, (h - logo.height * scale) / 2, logo.width * scale, logo.height * scale)
      } else if (logo) {
        if (p.logo === 'full') c.drawImage(logo, 208, 135, 1573, 250, 0, 0, w, h)
        if (p.logo === 'mark') c.drawImage(logo, 33, 143, 445, 226, 0, 0, w, h)
      }
    } else if (l.kind === 'element' && l.elementId) {
      drawVector ??= (await import('../layers/elements/draw')).drawElement
      drawVector(c, l.elementId, w, h, item.ink, l.elementPaper)
    } else if (l.kind === 'image' && l.photo) {
      const img = await load(l.photo)
      drawPhoto(c, item, img, scene.motion)
    } else if (l.kind === 'ellipse') {
      c.beginPath()
      c.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      c.fill()
    } else if (l.kind === 'text') {
      if (l.textBackground) {
        c.fillStyle = l.textBackground
        c.fillRect(0, 0, w, h)
      }
      if (l.field === 'footer' && item.raw && x > 80) {
        c.fillStyle = p.brand?.accent ?? accents[p.accent]
        c.fillRect(-68, item.size * 0.52, 50, item.size * 0.2)
      }
      c.textAlign = 'left'
      c.textBaseline = 'top'
      const animate = l.field === 'title' && title ? title : undefined
      const phase = animate ? titleProgress(animate, l.window) : 1
      item.rows.forEach((row, i) => {
        const top = row.top
        let left = item.align === 'left' ? 0 : (w - row.width) / (item.align === 'center' ? 2 : 1)
        if (animate) {
          c.save()
          animateLine(c, animate.timing.effect, phase, i, item.rows.length, left, row.width, row.size)
        }
        for (const run of row.parts) {
          const y = top + run.offset
          setFont(c, item, run, run.size)
          if (run.highlight) {
            c.fillStyle = run.highlight
            c.fillRect(left, y, run.width, run.size * 1.04)
          }
          c.fillStyle = run.ink ?? item.ink
          c.fillText(run.value, left, y)
          const stroke = Math.max(1, run.size * 0.045)
          if (run.underline) c.fillRect(left, y + run.size, run.width, stroke)
          if (run.strike) c.fillRect(left, y + run.size * 0.55, run.width, stroke)
          left += run.width
        }
        if (animate) c.restore()
      })
    } else if (l.kind === 'box' && l.photoShade) {
      // Leave the subject visible between the masthead and lower caption.
      // Opacity, colour and placement remain normal editable layer controls.
      const gradient = c.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, item.ink)
      gradient.addColorStop(0.115, item.ink + 'ed')
      gradient.addColorStop(0.285, item.ink + '29')
      gradient.addColorStop(0.435, item.ink + 'ad')
      gradient.addColorStop(0.59, item.ink + 'da')
      gradient.addColorStop(1, item.ink)
      c.fillStyle = gradient
      c.fillRect(0, 0, w, h)
    } else if (l.id === 'wash' && l.kind === 'box') {
      const gradient = c.createLinearGradient(0, h, 0, h * 0.46)
      gradient.addColorStop(0, item.ink)
      gradient.addColorStop(1, item.ink + '00')
      c.fillStyle = gradient
      c.fillRect(0, 0, w, h)
    } else c.fillRect(0, 0, w, h)
    c.restore()
  }
}


// The scratch surface contains only this photo, so destination-in never
// changes previous layers. Size it for the actual preview or export, not the
// untrimmed source. Rendering is synchronous between acquiring and drawing it.
let scratch: HTMLCanvasElement | undefined
let idle: ReturnType<typeof setTimeout> | undefined
export function releasePhotoScratch() {
  clearTimeout(idle)
  if (scratch) scratch.width = 0
  scratch = undefined
}
function drawPhoto(c: Ctx, it: Item, img: HTMLImageElement, motion: number) {
  const { l, w, h } = it
  const frame = photoFrame(it)
  const scale = photoScale(it, img) * (1 + motion * 0.035)
  // Trim is in screen-facing image axes. Flipping mirrors the source while
  // keeping the crop window, clipping path and feather handles stationary.
  const left = l.flipX ? frame.width - w - frame.x : frame.x
  const top = l.flipY ? frame.height - h - frame.y : frame.y
  const sx = (img.width - frame.width / scale) * (l.cropX ?? 0.5) + left / scale
  const sy = (img.height - frame.height / scale) * (l.cropY ?? 0.5) + top / scale
  function draw(target: Ctx) {
    target.save()
    if (l.mask) {
      target.beginPath()
      if (l.mask === 'ellipse') target.ellipse(w/2, h/2, w/2, h/2, 0, 0, Math.PI * 2)
      else if (l.mask === 'round') {
        const r = Math.min(w, h) * 0.14
        target.moveTo(r, 0)
        target.arcTo(w, 0, w, h, r)
        target.arcTo(w, h, 0, h, r)
        target.arcTo(0, h, 0, 0, r)
        target.arcTo(0, 0, w, 0, r)
      } else {
        target.moveTo(w/2, 0)
        target.lineTo(w, h/2)
        target.lineTo(w/2, h)
        target.lineTo(0, h/2)
      }
      target.closePath()
      target.clip()
    }
    if (l.flipX || l.flipY) {
      target.translate(l.flipX ? w : 0, l.flipY ? h : 0)
      target.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1)
    }
    target.drawImage(img, sx, sy, w / scale, h / scale, 0, 0, w, h)
    target.restore()
  }
  const f = l.feather
  if (!f?.strength) {
    draw(c)
    return
  }
  // Align scratch pixels with the destination, even for fractional frames.
  // This avoids a second interpolation pass on the fully opaque region.
  const { a, b, c: skew, d, e, f: ty } = c.getTransform()
  const x = Math.max(0, Math.floor(e + Math.min(0, a * w) + Math.min(0, skew * h)))
  const y = Math.max(0, Math.floor(ty + Math.min(0, b * w) + Math.min(0, d * h)))
  const right = Math.ceil(e + Math.max(0, a * w) + Math.max(0, skew * h))
  const bottom = Math.ceil(ty + Math.max(0, b * w) + Math.max(0, d * h))
  const pw = Math.min(c.canvas.width, right) - x
  const ph = Math.min(c.canvas.height, bottom) - y
  if (pw <= 0 || ph <= 0) return
  scratch ??= document.createElement('canvas')
  if (scratch.width !== pw) scratch.width = pw
  if (scratch.height !== ph) scratch.height = ph
  const mask = scratch.getContext('2d')!
  mask.clearRect(0, 0, pw, ph)
  mask.save()
  mask.setTransform(a, b, skew, d, e - x, ty - y)
  draw(mask)
  const fade = mask.createLinearGradient(
    f.x * frame.width - frame.x, f.y * frame.height - frame.y,
    f.toX * frame.width - frame.x, f.toY * frame.height - frame.y,
  )
  fade.addColorStop(0, 'rgba(0,0,0,' + (1 - f.strength) + ')')
  fade.addColorStop(1, '#000')
  mask.globalCompositeOperation = 'destination-in'
  mask.fillStyle = fade
  mask.fillRect(0, 0, w, h)
  mask.restore()
  c.save()
  c.resetTransform()
  c.drawImage(scratch, x, y)
  c.restore()
  // Reuse while cropping, feathering or rendering a sequence. Do not pin
  // the last 4096 × 4096 mask (up to 64 MiB) for the rest of the session.
  clearTimeout(idle)
  idle = setTimeout(releasePhotoScratch, 1200)
}
