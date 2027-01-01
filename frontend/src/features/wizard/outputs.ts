import { badgeShape, numberLabel as number } from '../creative/parts.ts'
import { blankPage, createProject, formatInfo, type Format, type Page, type Platform, type Project } from '../projects/model.ts'
import { contrast, mix, neutral, readable, validBrand, type Brand } from '../brand/brand.ts'
import { channelFor, writeChannel, type PostCaptions } from '../publishing/copy.ts'
import { defaults } from '../animation/timing.ts'
import { safeArea } from '../publishing/placement.ts'
import { compose } from '../rendering/scene.ts'
import { reviewedTemplate } from '../composition/reviewed'
import { fontAvailable } from '../typography/localFonts'
import type { Layer } from '../layers/layers.ts'
import type { Pick } from '../articles/Articles.tsx'
import { validRecording } from '../articles/recording.ts'
import {prepareWhiteboard} from './whiteboard.ts'
import type { Brief, Copy, Kind, Language } from '../../verso-agent/index.ts'

export type WizardPhoto = { url: string; credit?: string; alt: string }
export type WizardAudio = { src: string; name: string }
export type WizardDocument = Copy & {
  kind: 'article' | 'book'
  lang: Language
  network: keyof PostCaptions
  photo?: WizardPhoto
  audio?: WizardAudio
}

const control = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u
const shortLine = (s: string, n: number) => s.length <= n && !/\p{Cc}/u.test(s)
function prepare(copy: Copy, kind: Kind, lang: Language, photo?: WizardPhoto) {
  const fr = lang === 'fr'
  const document = kind === 'article' || kind === 'book'
  const limit = document ? 16000 : 4000
  if (!copy.title.trim() || !shortLine(copy.title, 300))
    throw Error(fr ? 'Utilisez un titre de 300 caractères maximum sur une ligne.' : 'Use a single-line title of up to 300 characters.')
  const count = copy.sections.length
  if (kind === 'post' ? count !== 1 : count < 2 || count > 8)
    throw Error(fr ? 'Vérifiez le nombre de sections pour ce format.' : 'Check the number of sections for this format.')
  for (const [i, s] of copy.sections.entries()) {
    if (!s.title.trim() || !s.body.trim() || s.title.length > limit || s.body.length > limit ||
        control.test(s.title) || control.test(s.body))
      throw Error((fr ? 'Vérifiez le texte de la section ' : 'Check the text in section ') + (i + 1) + '.')
  }
  if (photo) {
    const url = photo.url
    if (!url.startsWith('data:image/jpeg;base64,/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(url.slice(23)) ||
        (url.length - 23) % 4 !== 0 || (document && url.length > 614400))
      throw Error(fr ? 'Choisissez une image JPEG locale plus petite.' : 'Choose a smaller local JPEG image.')
    if (!photo.alt.trim() || !shortLine(photo.alt, 600))
      throw Error(fr ? 'Décrivez la photo en 600 caractères maximum.' : 'Describe the photo in up to 600 characters.')
    if (!shortLine(photo.credit ?? '', 1000))
      throw Error(fr ? 'Vérifiez le crédit de la photo.' : 'Check the photo credit.')
  }
  const credit = photo?.credit?.trim()
  const caption = credit && !copy.caption.includes(credit)
    ? [copy.caption, credit].filter(Boolean).join('\n\n') : copy.caption
  if (caption.length > 4000 || control.test(caption))
    throw Error(fr ? 'Limitez la légende et le crédit à 4 000 caractères.' : 'Keep the caption and credit within 4,000 characters.')
  return caption
}

// Do not load the optional articles implementation in editions without it.
// The document editor constructs a fresh draft in the active workspace.
export function documentDraft(copy: Copy, kind: 'book' | 'article', brief: Brief,
  platform: Platform, photo?: WizardPhoto, audio?: WizardAudio): Pick {
  const caption = prepare(copy, kind, brief.lang, photo)
  if (audio && (!audio.name.trim() || !shortLine(audio.name, 180) || !validRecording('audio', audio.src)))
    throw Error(brief.lang === 'fr' ? 'Choisissez un court enregistrement WAV local valide.' : 'Choose a valid, short local WAV recording.')
  const network = channelFor(platform)?.id ?? 'linkedin'
  return { wizard: {
    kind, lang: brief.lang, network, title: copy.title, caption,
    sections: copy.sections.map(({ title, body }) => ({ title, body })),
    ...(photo && { photo: { ...photo } }),
    ...(audio && { audio: { src: audio.src, name: audio.name } }),
  } }
}


const defaultKit: Brand = {
  ...neutral, paper: '#FAF8F1', ink: '#123F3D', accent: '#C98248',
  font: 'DM', heading: 'Manrope',
}

// A pale-on-pale kit should still open. Strengthen the foreground of
// generated artwork only, leaving the embedded brand and library untouched.
function palette(brand: Brand) {
  if (contrast(brand.ink, brand.paper) >= 4.5) return brand
  const target = contrast('#000000', brand.paper) >= 4.5 ? '#000000' : '#FFFFFF'
  for (let step = 1; step < 20; step++) {
    const ink = mix(brand.ink, target, step / 20)
    if (contrast(ink, brand.paper) >= 4.5) return { ...brand, ink }
  }
  return { ...brand, ink: target }
}

function aspect(platform: Platform, kind: Kind): Format {
  if (kind === 'video' || ['TikTok', 'Snapchat', 'YouTube'].includes(platform)) return 'story'
  if (platform === 'Pinterest') return 'pin'
  if (kind === 'infographic' || kind === 'diagram') return 'portrait'
  if (['Facebook', 'X', 'Mastodon', 'Bluesky', 'WhatsApp'].includes(platform)) return 'square'
  return 'portrait'
}

// Every visible word stays on a native editable layer. The shared renderer
// checks actual line wrapping at export size, including the user's kit font.
function sheet(page: Page, format: Format, lang: Language) {
  const layers: Layer[] = []
  page.layers = layers
  const slots = new Map<string, { height: number; min: number }>()
  function box(id: string, x: number, y: number, w: number, h: number, ink: string) {
    const layer: Layer = { id, kind: 'box', x, y, w, h, ink }
    layers.push(layer)
    return layer
  }
  function text(id: string, value: string, x: number, y: number, w: number, h: number, size: number,
    min: number, ink: string, opts: Partial<Layer> = {}) {
    const layer: Layer = { id, kind: 'text', x, y, w, size, ink, bold: false, tracking: 0, leading: 1.16, ...opts }
    if (layer.field) page[lang][layer.field] = value
    else layer[lang] = value
    layers.push(layer)
    slots.set(id, { height: h, min })
    return layer
  }
  function fit(groups: Layer[][] = []) {
    for (;;) {
      const scene = compose(page, format, lang)
      let resized = false
      for (const item of scene.items) {
        const slot = slots.get(item.l.id)
        if (!slot || !item.raw) continue
        const height = scene.h * slot.height
        if (item.h <= height && item.rows.every(r => r.width <= item.w + 1)) {
          // A French space before punctuation can wrap a question mark
          // onto a line of its own. Keep the author's actual text intact.
          if (item.nominal > slot.min && item.rows.length > 1 &&
              item.rows.some(r => /^[?!:;»]+$/u.test(r.parts.map(p => p.value).join('').trim())) &&
              !/(^|\n)\s*[?!:;»]+\s*($|\n)/u.test(item.raw)) {
            item.l.size = item.nominal - 1
            resized = true
          }
          continue
        }
        if (item.nominal <= slot.min) {
          const context = item.l.name || item.l.id
          throw Error(lang === 'fr'
            ? context + ' · Raccourcissez ce passage ou choisissez un format plus long.'
            : context + ' · Shorten this text or choose a longer format.')
        }
        item.l.size = Math.max(slot.min, Math.floor(item.nominal * Math.min(.92, Math.sqrt(height / item.h))))
        resized = true
      }
      if (!resized) return scene
      // Repeated entries share one type scale, regardless of line count.
      for (const group of groups) {
        const size = Math.min(...group.map(l => l.size!))
        for (const layer of group) layer.size = size
      }
    }
  }
  return { box, text, fit, layers }
}

type Layout = {
  whiteboard?:boolean
  lang: Language
  kit: Brand
  original: Brand
  format: Format
  platform: Platform
  photo?: WizardPhoto
}

function slide(config: Layout, title: string, body: string, label: string, index: number, pages: number) {
  const { kit, lang, format, platform } = config
  const photo = index === 0 && config.photo
  const fr = lang === 'fr'
  const page = blankPage({ ...config.original })
  const { layers, box, text, fit } = sheet(page, format, lang)
  page.light = !!config.whiteboard || index % 2 === 1 && index < pages - 1
  page.fill = page.light ? kit.paper : kit.ink
  const ink = photo ? '#FFFFFF' : page.light ? kit.ink : kit.paper
  const accent = photo ? '#F3D6A2' : readable(kit, page.light)
  const safe = safeArea(platform, format)
  const top = safe.top / 100, end = 1 - safe.bottom / 100
  const x = .075, width = 1 - x - safe.right / 100
  if (photo) {
    layers.push({ id: 'photo', kind: 'image', x: 0, y: 0, w: 1, h: 1, photoFit: 'fill', photo: photo.url })
    Object.assign(box('shade', 0, 0, 1, 1, '#101C1B'), { photoShade: true, opacity: .71 })
    page[lang].alt = photo.alt
  }
  if (kit.logo) {
    page.logo = 'full'
    layers.push({ id: 'logo', kind: 'brand', x, y: top, w: .22 })
  } else if (kit.name !== neutral.name) {
    text('brand-name', kit.name, x, top, width * .68, .065, 30, 17, ink, { bold: true })
  } else {
    box('rule', x, top + .012, .114, .006, accent)
  }
  if (pages > 1) {
    text('page-number', number(index + 1) + '  /  ' + number(pages), x + width - .2, top, .2, .05,
      28, 20, ink, { face: 'Mono', align: 'right' })
    const gap = .009, span = (width - (pages - 1) * gap) / pages
    for (let n = 0; n < pages; n++) {
      const dash = box('progress-' + n, x + n * (span + gap), end - .008, span, .0035, ink)
      dash.opacity = n <= index ? 1 : .24
    }
  }
  // Bound independently, then place the actual text together. Short text
  // should not leave a full empty slot between the heading and the body.
  const space = end - top - .18
  const group: Layer[] = []
  if (label) group.push(text('label', label, x, top, width, space * .18, 33, 21, accent,
    { field: 'label', bold: true, name: fr ? 'Surtitre' : 'Eyebrow' }))
  if (title) group.push(text('headline', title, x, top, width, space * (body ? label ? .39 : .47 : .92),
    index ? 95 : 118, 32, ink, { field: 'title', bold: true, leading: 1.07, name: fr ? 'Titre' : 'Headline' }))
  if (body) group.push(text('detail', body, x, top, width, space * (title ? label ? .43 : .53 : .92),
    index ? 47 : 42, 20, ink, { field: 'body', leading: 1.24, name: fr ? 'Texte' : 'Body' }))
  const scene = fit()
  const heights = group.map(layer => scene.items.find(i => i.l === layer)!.h / scene.h)
  const total = heights.reduce((a, b) => a + b, 0) + .025 * (group.length - 1)
  let y = top + .085 + Math.max(0, end - top - .13 - total) * (photo ? .78 : .47)
  group.forEach((layer, n) => { layer.y = y; y += heights[n] + .025 })
  return page
}

// A diagram expresses the approved sequence. A Yes/No branch would invent
// conditions, and a data chart would require quantities the user never gave us.
function overview(config: Layout, copy: Copy, diagram: boolean) {
  const { kit, lang, format, platform, photo } = config
  const fr = lang === 'fr'
  const page = blankPage({ ...config.original })
  page.fill = kit.paper
  const { layers, box, text, fit } = sheet(page, format, lang)
  const safe = safeArea(platform, format)
  const top = safe.top / 100, end = 1 - safe.bottom / 100
  const left = .075, width = 1 - left - safe.right / 100
  const [w, h] = formatInfo(format)
  const start = top + (end - top) * .27
  const step = (end - start) / copy.sections.length
  if (photo) {
    layers.push({ id: 'photo', kind: 'image', x: 0, y: 0, w: 1, h: start - .025, photoFit: 'fill', photo: photo.url })
    page[lang].alt = photo.alt
    Object.assign(box('shade', 0, 0, 1, start - .025, '#101C1B'), { photoShade: true, opacity: .73 })
  } else {
    box('band', 0, 0, 1, start - .025, kit.ink)
  }
  const ink = photo ? '#FFFFFF' : kit.paper
  const titleSlot = start - top - .055
  const headline = text('headline', copy.title, left, top, width, titleSlot, 78, 27, ink,
    { field: 'title', bold: true, leading: 1.05, name: fr ? 'Titre' : 'Headline' })

  const accent = readable(kit, true)
  const diameter = Math.min(.095, step * h / w * .65)
  const gutter = left + .055
  if (diagram) box('connector', gutter - .005, start + step / 2, .01, step * (copy.sections.length - 1), accent)
  const limit = Math.min(step * .78, .21)
  const linePairs = copy.sections.map((s, i) => {
    const n = i + 1
    const center = start + step * (i + .5)
    const label = 'Section ' + number(n)
    if (diagram) {
      // Separate activatable shapes and lines keep the diagram editable.
      layers.push(badgeShape('node-'+n,{x:gutter-diameter/2,y:center-diameter*w/h/2,
        w:diameter,h:diameter*w/h},kit.ink,50))
      box('edge-' + n, gutter + diameter / 2, center - .001, .095 - diameter / 2, .002, accent)
      box('panel-' + n, gutter + .095, center - step * .46, width - .15, step * .92, mix(kit.paper, kit.ink, .065))
    } else if (i) {
      box('rule-' + n, left, center - step / 2, width, .0015, mix(kit.paper, kit.ink, .24))
    }
    const size = diagram ? Math.round(diameter * 360) : Math.min(65, Math.round(step * h / w * 540))
    text('number-' + n, number(n), left, center - size / 1080 * w / h * .54, .11, step * .8, size, 14,
      diagram ? kit.paper : accent, { face: 'Mono', align: 'center', bold: true, leading: 1 })
    const inset = diagram ? .175 : .145
    const span = width - inset - (diagram ? .025 : 0)
    const title = text('step-' + n, s.title, left + inset, center, span, limit * .40,
      48, 18, kit.ink, { name: label, bold: true, leading: 1.08, face: kit.heading ?? kit.font })
    const detail = text('note-' + n, s.body, left + inset, center, span, limit * .56,
      36, 16, kit.ink, { name: (fr ? 'Texte ' : 'Detail ') + number(n), leading: 1.18 })
    return { title, detail, center }
  })
  const scene = fit([linePairs.map(r => r.title), linePairs.map(r => r.detail)])
  headline.y = top + (titleSlot - scene.items.find(i => i.l === headline)!.h / scene.h) / 2
  for (const { title, detail, center } of linePairs) {
    const titleHeight = scene.items.find(i => i.l === title)!.h / scene.h
    const bodyHeight = scene.items.find(i => i.l === detail)!.h / scene.h
    const gap = limit * .04
    title.y = center - (titleHeight + gap + bodyHeight) / 2
    detail.y = title.y + titleHeight + gap
  }
  return page
}

export function visual(copy: Copy, kind: Kind, brief: Brief, platform: Platform, brand?: Brand,
  photo?: WizardPhoto, reviewedSeed?: number): Project {
  const lang = brief.lang
  if (kind === 'book' || kind === 'article') throw Error(lang === 'fr' ? 'Utilisez l’éditeur de texte.' : 'Open this in the document editor.')
  const caption = prepare(copy, kind, lang, photo)
  const original = brand ?? defaultKit
  if (!validBrand(original))
    throw Error(lang === 'fr' ? 'Vérifiez le kit de marque.' : 'Check the brand kit.')
  const format = aspect(platform, kind)
  const whiteboard=kind==='video'&&brief.videoMode==='whiteboard'
  if(whiteboard&&photo)throw Error(lang==='fr'?'Retirez la photo pour préparer cette version dessinée.':'Remove the photo to prepare this drawing version.')
  const config = { original, kit: palette(original), lang, format, platform, photo, whiteboard }
  let pages: Page[]
  if(reviewedSeed!==undefined&&!photo&&(kind==='post'||kind==='carousel'||kind==='infographic')){
    if(brand&&(!fontAvailable(brand.font)||!fontAvailable(brand.heading??brand.font)||!fontAvailable(brand.labelStyle?.face??brand.font)))
      throw Error(lang==='fr'?'Restaurez les polices du kit avant de préparer cet ensemble.':'Restore the selected brand fonts before preparing this set.')
    const styled=reviewedTemplate(copy,kind,brief,platform,format,reviewedSeed,brand,brand?config.kit:undefined)
    if(!styled)throw Error(lang==='fr'?'Aucune composition lisible. Raccourcissez le texte ou choisissez un format plus long.':'No readable composition. Shorten the approved text or choose a longer format.')
    pages=styled
  } else if (kind === 'post') {
    const section = copy.sections[0]
    pages = [slide(config, copy.title, section.body, section.title, 0, 1)]
  } else if (kind === 'diagram' || kind === 'infographic') {
    pages = [overview(config, copy, kind === 'diagram')]
  } else {
    const count = copy.sections.length + 1
    pages = [slide(config, copy.title, '', '', 0, count),
      ...copy.sections.map((s, i) => slide(config, s.title, s.body, '', i + 1, count))]
  }
  const channel = channelFor(platform)
  pages.forEach((page, i) => {
    const entry = page[lang]
    if (i) entry.caption = [entry.title, entry.body].filter(Boolean).join('\n\n')
    else {
      entry.caption = caption
      if (channel) Object.assign(page, writeChannel(page, lang, channel.id, caption))
    }
    if (kind === 'video') {
      page.duration = Math.min(15, Math.max(4, Math.ceil([entry.title, entry.body].join(' ').trim().split(/\s+/u).length / 2.5)))
      page.timing = { ...defaults, effect: 'Rise', keys: [] }
    }
  })
  // The project name is a short file label. Its complete title remains
  // editable on the cover, even if the library's display name is shorter.
  const name = Array.from(copy.title.trim()).slice(0, 78).join('')
  const project:Project={ ...createProject(), contentType:kind==='post'?'poster':kind, name, pages, platform, locale: lang, format,
    ...(kind === 'video' && { videoProject: true }) }
  return whiteboard?prepareWhiteboard(project):project
}
