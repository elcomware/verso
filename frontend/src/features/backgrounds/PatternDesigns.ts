import { blankPage, createProject, formatInfo, type Format, type Locale, type Page } from '../projects/model.ts'
import { neutral } from '../brand/brand.ts'
import { tune } from '../rendering/artwork.ts'
import type { Layer } from '../layers/layers.ts'
import type { BuiltIn } from '../typography/faces.ts'

type Brief = {
  id:string; name:string; style:number; light:boolean; face:BuiltIn; size:number
  palette:[string,string,string]; en:[string,string,string,string]; fr:[string,string,string,string]
}
// Art direction lives in the same page model as user work. No flattened covers.
export const patterns: Brief[] = [
  { id:'pattern-prism', name:'Signal & form', style:19, light:false, face:'SpaceGrotesk',size:118,
    palette:['#101B35','#EEFAFF','#65DFD1'],
    en:['DESIGN  /  FORUM','Signal\n& form','A meeting of design and technology.','16 MAY     •     LOMÉ'],
    fr:['FORUM  /  DESIGN','Signe\n& forme','À la croisée du design et du numérique.','16 MAI     •     LOMÉ'] },
  { id:'pattern-petal',name:'The garden', style:17, light:true, face:'Fraunces', size:112,
    palette:['#482932','#FFF3E7','#AB5260'],
    en:['ATELIER   Nº 04','The quiet\ngarden','A study of colour, light and living forms.','BOTANICAL SERIES'],
    fr:['ATELIER   Nº 04','Jardin\nsecret','Une étude des couleurs et de la lumière.','SÉRIE BOTANIQUE'] },
  { id:'pattern-report',name:'Annual review',style:6,light:false,face:'Manrope',size:106,
    palette:['#132D2C','#F2F6EC','#E6BA73'],
    en:['ANNUAL REVIEW','Shared\nprogress','A year of working alongside local teams.','IMPACT REPORT    /    2026'],
    fr:['BILAN ANNUEL','Progrès\npartagés','Un an aux côtés des équipes locales.',"RAPPORT D’IMPACT    /    2026"] },
  { id:'pattern-folio',name:'Reading room',style:21,light:true,face:'PlayfairDisplay',size:110,
    palette:['#182942','#FCF5E6','#965636'],
    en:['THE READING ROOM','Open\nchapters','A new voice every Thursday.','BOOK CLUB    /    18.00'],
    fr:['LE SALON DU LIVRE','À livre\nouvert','Une nouvelle voix chaque jeudi.','LECTURE    /    18 H'] },
  { id:'pattern-reed',name:'Volume 01',style:7,light:false,face:'Narrow',size:136,
    palette:['#28172C','#FDF1E8','#FB9373'],
    en:['STUDIO SESSIONS','NIGHT\nVOICES','Three artists. One intimate stage.','VOLUME 01    /    20.00'],
    fr:['EN STUDIO','VOIX DU\nSOIR','Trois artistes. Une scène intime.','VOLUME 01    /    20 H'] },
  { id:'pattern-map',name:'Field journal',style:18,light:true,face:'LiberationSerif',size:114,
    palette:['#183732','#F2F0DF','#236A60'],
    en:['FIELD JOURNAL    /    08','Into the\nhills','Mapping the trails with local guides.','TRAVEL NOTES'],
    fr:['CARNET    /    08','Sur les\nhauteurs','Les sentiers vus par les guides locaux.','EN VOYAGE'] },
  { id:'pattern-halo',name:'Still point',style:8,light:false,face:'Display',size:118,
    palette:['#281C1A','#FFF4E1','#E5AD7A'],
    en:['SUNDAY SERIES','A still\npoint','Space for reflection and prayer.','SUNDAYS    /    09.00'],
    fr:['MÉDITATION','Un temps\nde paix','Un moment de réflexion et de prière.','DIMANCHE    /    9 H'] },
  { id:'pattern-arch',name:'Open house',style:16,light:true,face:'Montserrat',size:98,
    palette:['#273649','#EAF2F9','#305D7C'],
    en:['SCHOOL VISITS','Open\nhouse','Come meet our teachers and students.','SATURDAY    /    10.00'],
    fr:['RENCONTRES','Portes\nouvertes','Échangez avec les élèves et les professeurs.','SAMEDI    /    10 H'] },
]
// Keep the four text fields readable on a narrow cover and a tall Story.
// Size values are in the 1080-wide scene coordinate system. The scene renderer
// scales the heading separately on banners and honours each explicit frame.
export function patternSlots(brief: Brief, format: Format): Layer[] {
  const [w, h] = formatInfo(format)
  const cover = w / h >= 2.75
  const wide = !cover && w / h >= 1.25
  const tall = h / w > 1.55
  const scale = cover ? 0.27 : wide ? Math.min(1, h * 1.08 / w) : 1
  const title = cover ? 155 : wide ? Math.min(138, brief.size * 1.12) : brief.size * (tall ? 1.25 : 1.07)
  return [
    { id: 'label', name: 'Collection', kind: 'text', field: 'label',
      x: .076, y: cover ? .075 : .078, w: .64, size: Math.round((cover ? 18 : wide ? 23 : 30) / scale),
      face: 'Mono', tracking: cover ? 1.5 : 2.5 },
    { id: 'rule', name: 'Accent', kind: 'box',
      x: .076, y: cover ? .187 : .155, w: .066, h: cover ? .012 : .005 },
    { id: 'title', name: 'Headline', kind: 'text', field: 'title',
      x: .07, y: cover ? .245 : .2, w: cover ? .69 : .82, size: Math.round(title), face: brief.face,
      tracking: cover ? -1 : -2, bold: !['Display', 'LiberationSerif'].includes(brief.face), leading: 1.02 },
    { id: 'body', name: 'Introduction', kind: 'text', field: 'body',
      x: .078, y: cover ? .53 : wide ? .56 : tall ? .42 : .488, w: cover ? .665 : .52,
      face: 'Inter', size: Math.round((cover ? 22 : wide ? 27 : tall ? 44 : 39) / scale), leading: 1.2 },
    { id: 'footer', name: 'Details', kind: 'text', field: 'footer',
      x: .078, y: cover ? .812 : wide ? .861 : .875, w: .72, face: 'DM',
      size: Math.round((cover ? 18 : wide ? 23 : 29) / scale), tracking: 1.8, bold: true },
    { id: 'brand', name: 'Logo', kind: 'brand', x: .742, y: .068, w: .18 },
  ]
}

export function patternDesign(brief: Brief, format: Format, locale: Locale) {
  const [ink, paper, accent] = brief.palette
  const brand = { ...neutral, ink, paper, accent, heading: brief.face }
  const page: Page = {
    ...blankPage(brand), edition: brief.id, style: brief.style, light: brief.light, shade: 0,
    layers: patternSlots(brief, format),
  }
  for (const lang of ['en', 'fr'] as const) {
    const [label, title, body, footer] = brief[lang]
    const caption = title.replace('\n', ' ') + '. ' + body
    page[lang] = { label, title, body, footer, caption, alt: [label, caption, footer].join(' · ') }
  }
  Object.assign(page, tune(page, format, { mask: 60, scale: 108, intensity: 95 }))
  return { ...createProject(brand), format, locale, name: brief.name, pages: [page] }
}
