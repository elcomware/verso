import { blankPage, createProject, formatInfo, type Format, type Locale, type Page } from '../model.ts'
import { neutral } from '../brand.ts'
import { tune } from '../artwork.ts'
import type { Layer } from '../layers.ts'
import type { BuiltIn } from '../fonts/faces.ts'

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
export function patternDesign(brief:Brief, format:Format, locale:Locale) {
  const [ink,paper,accent] = brief.palette
  const brand = {...neutral, ink,paper,accent, heading:brief.face}
  const page:Page = {...blankPage(brand),style:brief.style,light:brief.light,shade:0}
  for (const lang of ['en','fr'] as const) {
    const [label,title,body,footer] = brief[lang]
    page[lang] = {label,title,body,footer,caption:title.replace('\n',' ')+'. '+body,alt:''}
  }
  const [w,h]=formatInfo(format)
  const wide=w/h>1.5
  const size=wide ? brief.size*.77 : brief.size
  const layers: Layer[] = [
    {id:'label',name:'Collection',kind:'text',field:'label',x:.076,y:.08,w:.83,size:25,face:'Mono',tracking:3},
    {id:'rule',name:'Accent',kind:'box',x:.076,y:.166,w:.066,h:.005},
    {id:'title',name:'Headline',kind:'text',field:'title',x:.07,y:.214,w:wide?.76:.82,size,face:brief.face,tracking:-2,
      bold:!['Display','LiberationSerif'].includes(brief.face),leading:1.02},
    {id:'body',name:'Introduction',kind:'text',field:'body',x:.078,y:.52,w:.53,face:'Inter',size:32,leading:1.28},
    {id:'footer',name:'Details',kind:'text',field:'footer',x:.078,y:.875,w:.72,face:'DM',size:24,tracking:1.8,bold:true},
    {id:'brand',name:'Logo',kind:'brand',x:.742,y:.068,w:.18},
  ]
  page.layers=layers
  Object.assign(page,tune(page,format,{mask:52,scale:108,intensity:95}))
  return {...createProject(brand),format,locale,name:brief.name,pages:[page]}
}
