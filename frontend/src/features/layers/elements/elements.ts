import { contrast, mix, neutral } from '../../brand/brand.ts'
import { formatInfo, type Format } from '../../projects/formats.ts'
import type { Page } from '../../projects/model.ts'

export const categories = {
  Geometry: ['Shapes', 'Formes', .26],
  Icons: ['Icons', 'Icônes', .14],
  Markers: ['Markers', 'Repères', .12],
  Callouts: ['Callouts', 'Encadrés', .42],
  Connectors: ['Connectors', 'Connecteurs', .34],
  Flowchart: ['Flowcharts', 'Organigrammes', .32],
  Rules: ['Dividers', 'Séparateurs', .58],
  Illustrations: ['Illustrations', 'Illustrations', .58],
} as const

// The picker and layer inspector expose the same catalogue. People and
// hand-drawn artwork are filters and can overlap an asset's main category.
export const elementGroups = {
  Drawable: ['Hand-drawn artwork', 'Dessins à la main'],
  People: ['People', 'Personnages'],
  ...categories,
} as const

// Only the preview surface changes. Neither the inserted ink nor the layer's
// paper should depend on the editor theme.
export function previewPaper(ink:string, paper?:string) {
  if(paper && contrast(ink,paper)>=4.5)return paper
  for(const background of ['#F2F6F5','#192F38','#FFFFFF']){
    if(contrast(ink,background)>=4.5)return background
  }
  return '#000000'
}

export interface ElementAsset {
  id: number
  category: keyof typeof categories
  en: string
  fr: string
  width: number
  height: number
  drawReady?: boolean
  person?: boolean
  keywords?: string
  fills?: ElementPath[]
  paths: ElementPath[]
}

// Paths are compiled into the app, never read from a project. All coordinates
// are in the asset viewBox, including gradient endpoints.
export type ElementPath = {
  d: string
  linePaint?: string
  fillPaint?: string
  stroke?: number
  dash?: number[]
  opacity?: number
  tone?: number
  gradient?: [x1: number, y1: number, x2: number, y2: number, startTone: number, endTone: number]
}

export function elementTone(ink: string, tone = 0) {
  return tone ? mix(ink, tone < 0 ? '#000000' : '#ffffff', Math.abs(tone)) : ink
}

export function searchWords(item:ElementAsset){
  return [item.keywords, item.drawReady?'doodle hand drawing draw by hand sketch whiteboard explainer dessin à la main tableau animation':'',
    item.person?'people person character personnages personne':''].join(' ')
}
const normal = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function filterElements(items: ElementAsset[], group: string, query: string) {
  const terms = normal(query).trim().split(/\s+/)
  return items.filter(item => {
    if(group==='People' ? !item.person : group==='Drawable' ? !item.drawReady : group && item.category!==group)return false
    const [en, fr] = categories[item.category]
    const text = normal([item.en, item.fr, en, fr, searchWords(item)].join(' '))
    return terms.every(word => text.includes(word))
  })
}

export function elementColors(page: Page) {
  const b = page.brand ?? neutral
  const paper = page.fill ?? (page.light ? page.brand?.paper ?? '#ffffff' : page.brand?.ink ?? '#101820')
  const ink = [b.ink, b.paper, '#203b4c', '#ffffff'].find(c => contrast(c, paper) >= 4.5)
  return { paper, ink: ink ?? '#000000' }
}

export function elementFrame(item: ElementAsset, format: Format) {
  const [width, height] = formatInfo(format)
  const aspect = (item.height * width) / (item.width * height)
  const w = Math.min(categories[item.category][2], .4 / aspect)
  const h = w * aspect
  return { w, h, x: (1 - w) / 2, y: (1 - h) / 2 }
}

// The poster's first browse surface uses existing permanent catalogue IDs.
// This is a shortlist, never a second asset catalogue or new project kind.
export function elementOverview(items:ElementAsset[]){
  const picks=(ids:number[],category:ElementAsset['category'])=>ids.flatMap(id=>{
    const item=items.find(a=>a.id===id&&a.category===category)
    return item?[item]:[]
  })
  return {
    shapes:picks([59,50,49,47,53,51,48,56],'Geometry'),
    illustrations:picks([238,233,191,221],'Illustrations'),
  }
}
