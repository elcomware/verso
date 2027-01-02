import { projectCategory } from './category.ts'
import { validPageGroups,type OutlineGroup } from './pageGroups.ts'
import { validImageSources,type ImageSource } from '../../ports/imageSource.ts'
import { isVideoProject, maxVideoScenes, maxVideoSeconds } from '../plans/plans.ts'
import { validCharacters, type Character } from '../video/characters/parts.ts'
import { validContainers, type Container } from "../layers/containers.ts"
import { validComments, type ReviewComment } from '../review/reviewComments.ts'
import { validApprovedCopy, validChannelCaptions, type ApprovedTerm, type ChannelCaptions } from '../publishing/copy.ts'
import { validCopyOverrides, type CopyOverrides } from './copyVariants.ts'
import {validTrackEq,type EqBand} from '../video/parametricEq.ts'
import {validCaptionFormatting,type CaptionFormatting} from '../publishing/manualCaptionFormatting.ts'
import { validFormat, type Format } from './formats.ts'
export { formats, formatInfo, type Format } from './formats.ts'
import { validTrack, type Captions } from '../animation/captions.ts'
import { type Timing, validTiming } from '../animation/timing.ts'
import { mergeVideoSource, type VideoSource } from '../animation/videoSource.ts'
import { neutral, withBrand, validBrand, validBackground, type Brand, type Background } from '../brand/brand.ts'
import { validLayers, type Layer } from '../layers/layers.ts'
import { artNames } from '../rendering/art.ts'
import { additionalNames, validArtwork, type Artwork } from '../rendering/artwork.ts'
import {validPrototype,type Prototype,type Frame} from '../mockup/model.ts'
export type Copy = {
  label: string
  title: string
  body: string
  footer: string
  caption: string
  alt: string
}
export type Page = {
  outlineGroups?: OutlineGroup[]
  frame?: Frame
  channelCaptions?: ChannelCaptions
  captionFormatting?: CaptionFormatting
  copyOverrides?: CopyOverrides
  edition?: string
  /** Independent page metadata; never written into artwork or brand identity. */
  collectionName?: string
  ownTheme?: boolean
  brand?: Brand
  background?: Background
  artwork?: Artwork
  fill?: string
  layers?: Layer[]
  containers?: Container[]
  id: string
  style: number
  light: boolean
  accent: 'gold' | 'silver' | 'bronze'
  picture: string
  zoom: number
  shade: number
  x: number
  y: number
  size: number
  align: 'left' | 'center'
  logo: 'full' | 'mark' | 'none'
  duration: number
  timing?: Timing
  en: Copy
  fr: Copy
}
export type Locale = 'en' | 'fr'
export const projectContentTypes = ['poster','carousel','infographic','diagram','video','mockup'] as const
export type ProjectContentType = typeof projectContentTypes[number]
export type Summary = {
  id: string; revision: number; updated: string; name: string
  contentType?: ProjectContentType; format?: Format
}
// A design destination never selects a publishing account or grants posting consent.
export const platforms = [
  'Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'YouTube', 'X', 'Pinterest', 'Threads',
  'WhatsApp', 'Bluesky', 'Mastodon', 'Snapchat', 'Other',
] as const
export type Platform = (typeof platforms)[number]
export type Project = Summary & {
  mockup?: Prototype
  characters?: Character[]
  reviewComments?: ReviewComment[]
  approvedCopy?: ApprovedTerm[]
  schema: 1 | 2
  locale: Locale
  pages: Page[]
  format: Format
  platform?: Platform
  presetVersion?: 1
  creativeMode?: 'video'|'whiteboard'|'2d'|'3d'
  imageSources?:ImageSource[]
  ownerRestricted?: boolean
  narrationScript?: Partial<Record<Locale,string[]>>
  videoProject?: boolean
  /** Global output attenuation; unset legacy films use unity. */
  masterGain?: number
  musicDuckDb?: number
  masterLimiter?: boolean
  masterLimiterMode?: 'true-peak'
  masterEq?: EqBand[]
  captions?: Captions
  captionsFr?: Captions
}
export const families = [
  'Interlock',
  'Contour',
  'Grid',
  'Orbit',
  'Panels',
  'Horizon',
  ...artNames,
  'Solid',
  ...additionalNames,
]
export const accents = { gold: '#D4A853', silver: '#C4CBD4', bronze: '#B88746' }
export function id() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
    n.toString(16).padStart(8, '0'),
  ).join('')
}
const copy = (label: string, title: string, body: string, footer = ''): Copy => ({
  label,
  title,
  body,
  footer,
  caption: [title.replaceAll('\n', ' '), body].filter(Boolean).join('\n\n'),
  alt: '',
})
export const templates = [
  {
    name: 'Announcement',
    en: copy(
      'ANNOUNCEMENT',
      'A new chapter\nbegins.',
      'Share what’s changing and why it matters to your audience.',
    ),
    fr: copy(
      'ANNONCE',
      'Un nouveau\nchapitre.',
      'Présentez les nouveautés et ce qu’elles changent pour votre public.',
    ),
  },
  {
    name: 'Founder’s note',
    en: copy(
      'A FOUNDER’S NOTE',
      'Listen first.\nThen build.',
      'Every good solution starts with an honest conversation.',
    ),
    fr: copy(
      'LE MOT DU FONDATEUR',
      'Écouter avant\nde créer.',
      'Toute bonne solution commence par un dialogue sincère.',
    ),
  },
  {
    name: 'Website checklist',
    en: copy(
      'WEBSITE CHECKLIST',
      'After the\nhomepage,\nwhat next?',
      'Three questions to ask about your website.',
    ),
    fr: copy(
      'VOTRE SITE WEB',
      'Après la page\nd’accueil,\net ensuite ?',
      'Trois questions à vous poser sur votre site.',
    ),
  },
  {
    name: 'Impact in numbers',
    en: copy(
      'OUR APPROACH',
      '03 steps.\nOne purpose.',
      'Discover what’s needed. Develop a solution. Deploy it with care.',
    ),
    fr: copy(
      'NOTRE APPROCHE',
      '03 étapes.\nUn objectif.',
      'Découvrir les besoins. Développer la solution. La déployer avec soin.',
    ),
  },
  {
    name: 'Brand spotlight',
    en: copy(
      'BRAND & IDENTITY',
      'Make every\ndetail count.',
      'From your letterhead to your website, every touchpoint tells your story.',
    ),
    fr: copy(
      'IDENTITÉ DE MARQUE',
      'Chaque détail\ncompte.',
      'Du papier à en-tête à votre site, chaque détail raconte votre histoire.',
    ),
  },
  {
    name: 'Conversation starter',
    en: copy(
      'LET’S TALK',
      'What would\nmake work\neasier?',
      'Tell us about one task you would love to simplify.',
    ),
    fr: copy(
      'PARLONS-EN',
      'Comment vous\nfaciliter le\ntravail ?',
      'Parlez-nous d’une tâche que vous aimeriez simplifier.',
    ),
  },
]
export function makePage(index = 0, brand: Brand = neutral): Page {
  const t = templates[index]
  return withBrand(
    {
      id: id(),
      style: [10, 7, 8, 9, 6, 11][index],
      light: index % 2 === 1,
      accent: 'gold',
      picture: '',
      zoom: 100,
      shade: 65,
      x: 8,
      y: 31,
      size: 98,
      align: 'left',
      logo: 'full',
      duration: 5,
      en: { ...t.en },
      fr: { ...t.fr },
    },
    brand,
  )
}
export function blankPage(brand: Brand = neutral): Page {
  return {
    ...makePage(0, brand),
    style: 12,
    light: true,
    logo: 'none',
    en: copy('', '', ''),
    fr: copy('', '', ''),
  }
}
export function createProject(brand: Brand = neutral): Project {
  return {
    schema: 2,
    id: id(),
    name: 'Untitled post',
    revision: 0,
    updated: new Date().toISOString(),
    locale: 'en',
    format: 'portrait',
    pages: [makePage(0, brand)],
  }
}
export function clonePage(page: Page) {
  const copy = structuredClone(page)
  copy.id = id()
  for (const layer of copy.layers ?? []) {
    if(layer.interaction?.target===page.id) layer.interaction.target=copy.id
  }
  return copy
}
export function privateDesign(project: Project) {
  // Earlier standalone studio deliveries have a reserved brand title but no edition.
  return project.ownerRestricted === true || /^elcomware\s+[—–-]\s+/i.test(project.name) ||
    project.pages.some(page => page.edition === 'account-brand')
}

// Collection names are optional metadata, not a public campaign claim or
// a rendered copy field. Reject invisible control characters and bound
// the same UTF-16 length as the native portable project validator.
export function validCollectionName(value:unknown):boolean {
  return value===undefined||value===''||(typeof value==='string'&&value.length<=80&&
    value.trim()===value&&!!value.trim()&&!/[\p{Cc}\p{Cs}]/u.test(value))
}

export function importProject(text: string): Project {
  const p = JSON.parse(text)
  if (
    !p ||
    ![1, 2].includes(p.schema) ||
    typeof p.name !== 'string' ||
    !validFormat(p.format) ||
    (p.contentType !== undefined && !projectContentTypes.includes(p.contentType)) ||
    (p.presetVersion !== undefined && p.presetVersion !== 1) ||
    (p.reviewComments !== undefined && (p.schema !== 2 || !validComments(p.reviewComments))) ||
    (p.approvedCopy !== undefined && (p.schema !== 2 || !validApprovedCopy(p.approvedCopy))) ||
    (p.characters !== undefined && (p.schema !== 2 || !validCharacters(p.characters))) ||
    (p.captionsFr !== undefined && !validTrack(p.captionsFr)) ||
    (p.captions !== undefined && !validTrack(p.captions)) ||
    (p.creativeMode!==undefined&&!['video','2d','3d','whiteboard'].includes(p.creativeMode)) ||
    (p.imageSources!==undefined&&!validImageSources(p.imageSources)) ||
    (p.ownerRestricted!==undefined && p.ownerRestricted!==true) ||
    (p.narrationScript!==undefined&&(!p.narrationScript||typeof p.narrationScript!=='object'||Array.isArray(p.narrationScript)||
      Object.entries(p.narrationScript).some(([locale,lines])=>!['en','fr'].includes(locale)||!Array.isArray(lines)||lines.length>maxVideoScenes||lines.some(l=>typeof l!=='string'||new TextEncoder().encode(l).length>10000)))) ||
    (p.masterGain!==undefined&&(!Number.isFinite(p.masterGain)||p.masterGain<0||p.masterGain>1)) ||
    (p.musicDuckDb!==undefined&&(!Number.isFinite(p.musicDuckDb)||p.musicDuckDb<0||p.musicDuckDb>24)) ||
    (p.masterLimiter!==undefined&&typeof p.masterLimiter!=='boolean') ||
    (p.masterLimiterMode!==undefined&&(p.masterLimiterMode!=='true-peak'||p.masterLimiter!==true)) ||
    (p.masterEq!==undefined&&!validTrackEq(p.masterEq)) ||
    (p.videoProject !== undefined && typeof p.videoProject !== 'boolean') ||
    (p.platform !== undefined && !platforms.includes(p.platform)) ||
    !['en', 'fr'].includes(p.locale) ||
    !Array.isArray(p.pages) ||
    !p.pages.length ||
    p.pages.length > (isVideoProject(p)?maxVideoScenes:20)
  )
    throw Error('Choose a valid Verso project.')
  if(!validPageGroups(p.pages,p.schema))throw Error('Invalid page groups.')
  const ids = new Set<string>()
  let durationTenths=0
  const videoSources=new Map<string,VideoSource>()
  for (const pg of p.pages) {
    if (!pg || typeof pg.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(pg.id) || ids.has(pg.id))
      throw Error('Invalid page identifier.')
    ids.add(pg.id)
    if (pg.channelCaptions !== undefined && (p.schema !== 2 || !validChannelCaptions(pg.channelCaptions)))
      throw Error('Invalid channel captions.')
    if(pg.captionFormatting!==undefined&&(p.schema!==2||!validCaptionFormatting(pg.captionFormatting)))
      throw Error('Invalid manual caption formatting.')
    // A portable v1 still may predate the duration field. Preserve every
    // explicit value for normal validation, including invalid zeros.
    if (p.schema === 1 && pg.duration === undefined) pg.duration = 5
    if (
      (pg.copyOverrides !== undefined && (p.schema !== 2 || !validCopyOverrides(pg.copyOverrides))) ||
      (pg.collectionName !== undefined && (p.schema !== 2 || !validCollectionName(pg.collectionName))) ||
      (pg.ownTheme !== undefined && typeof pg.ownTheme !== 'boolean') ||
      (pg.fill !== undefined && (typeof pg.fill !== 'string' || !/^#[a-f0-9]{6}$/i.test(pg.fill))) ||
      (pg.brand !== undefined && !validBrand(pg.brand)) ||
      (pg.artwork !== undefined && (p.schema !== 2 || !validArtwork(pg.artwork))) ||
      (pg.background !== undefined && !validBackground(pg.background))
    )
      throw Error('Invalid embedded theme or background.')
    if (
      pg.edition !== undefined &&
      (typeof pg.edition !== 'string' || !/^[a-z-]{1,50}$/.test(pg.edition))
    )
      throw Error('Invalid starter name.')
    if (!validLayers(pg) || !validContainers(pg)) throw Error('Invalid text formatting or layer geometry.')
    if (
      typeof pg.light !== 'boolean' ||
      !['left', 'center'].includes(pg.align) ||
      !['mark', 'full', 'none'].includes(pg.logo)
    )
      throw Error('Invalid page style.')
    if (
      pg.x < 0 ||
      pg.x > 90 ||
      pg.y < 0 ||
      pg.y > 90 ||
      pg.size < 32 ||
      pg.size > 150 ||
      pg.zoom < 50 ||
      pg.zoom > 160 ||
      (pg.timing !== undefined && (p.schema === 1 || !validTiming(pg.timing, pg.duration))) ||
      !Number.isInteger(pg.duration * (pg.timing?.source ? 10 : 1)) ||
      pg.duration < 1 ||
      pg.duration > 15 ||
      pg.shade < 0 ||
      pg.shade > 100
    )
      throw Error('Layout outside the supported range.')
    const source=pg.timing?.source as VideoSource|undefined
    if(source){
      const prior=videoSources.get(source.asset)
      videoSources.set(source.asset,prior?mergeVideoSource(prior,source):source)
    }
    if (
      !Number.isInteger(pg.style) ||
      !families[pg.style] ||
      !Object.hasOwn(accents, pg.accent) ||
      typeof pg.picture !== 'string' ||
      (pg.picture && !pg.picture.startsWith('data:image/jpeg;base64,'))
    )
      throw Error('This page has unsupported media or styling.')
    for (const key of ['x', 'y', 'shade', 'zoom', 'size', 'duration'])
      if (!Number.isFinite(pg[key])) throw Error('Invalid layout settings.')
    durationTenths+=Math.round(pg.duration*10)
    if(durationTenths>maxVideoSeconds*10)throw Error('This video exceeds the 20-minute limit.')
    for (const lang of ['en', 'fr'])
      for (const key of Object.keys(templates[0].en))
        if (typeof pg[lang]?.[key] !== 'string') throw Error('Missing text field.')
  }
  if(p.masterGain!==undefined && projectCategory(p)!=='video') throw Error('Master gain requires a video project.')
  if(p.masterEq!==undefined && projectCategory(p)!=='video') throw Error('Master EQ requires a video project.')
  if(p.masterLimiter!==undefined && projectCategory(p)!=='video') throw Error('Master limiter requires a video project.')
  if(p.musicDuckDb!==undefined && projectCategory(p)!=='video') throw Error('Music ducking requires a video project.')
  if(p.creativeMode!==undefined && projectCategory(p)!=='video') throw Error('Video modes require a video project.')
  if(!validPrototype(p))throw Error('Invalid mockup or frame settings.')
  return {
    ...p,
    schema: 2,
    name: p.name.slice(0, 78) + ' (copy)',
    updated: new Date().toISOString(),
    revision: 0,
    id: id(),
  }
}
