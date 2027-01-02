import { isBookCover, coverSize, type BookCover } from './bookCover.ts'
import type { Block } from './articleText.ts'

export type Columns = 1 | 2 | 3
export type ContentsOptions = {
  title: string
  include: 'pages'|'chapters'|'sections'
  front: boolean
  matterGroups?:boolean
  numbers: boolean
  links: boolean
  list: 'numbered'|'plain'
  font: 'serif'|'sans'
  leader: 'none'|'dots'|'rule'
}
export const defaultContents:ContentsOptions = {
  title:'',include:'pages',front:true,matterGroups:false,numbers:true,links:true,list:'plain',font:'serif',leader:'none',
}
/** Physical trim margins in millimetres. In fixed mode inside/outside
 * mean left/right; mirror mode swaps them on physical verso pages. */
export type BookMargins = {top:number;bottom:number;inside:number;outside:number;mirror?:boolean}
export type BookLayout = {
  columns: Columns
  accent: string
  author: string
  style: 'classic' | 'journal' | 'modern'
  toc: boolean
  contents?: ContentsOptions
  paper?: 'A4'|'A5'|'Letter'
  cover?: BookCover
  margins?: BookMargins
}
export type PrintBlock = {
  division?: string
  matterGroup?: string
  pageTitle?: string
  /** Dedicated image sheet; ordinary prose and recording blocks cannot use it. */
  photoPage?: boolean
  part?: 'front'|'body'|'back'
  role?: 'article'|'law'|'point'|'section'|'inset'
  mark?: 'circle'|'square'|'diamond'|'number'|'check'|'bar'
  rule?: 'solid'|'double'|'dotted'|'dashed'|'ornament'
  bookmark?: string
  accent?: string
  columns?: Columns
}
export const defaultLayout:BookLayout = { columns:1,accent:'#176857',author:'',toc:true,style:'classic',paper:'A4' }
const short=(v:unknown,n:number)=>typeof v==='string'&&[...v].length<=n&&!/[\p{Cc}]/u.test(v)
const color=(v:unknown)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
const fields=(v:object, keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))
export function bookMargins(layout:BookLayout):BookMargins {
  return layout.margins ?? (layout.paper==='A5' ?
    {top:13,bottom:16,inside:13,outside:13,mirror:false} :
    {top:16,bottom:19,inside:18,outside:18,mirror:false})
}
export function validBookMargins(m:BookMargins):boolean {
  return fields(m,['top','bottom','inside','outside','mirror']) &&
    [m.top,m.bottom,m.inside,m.outside].every(n=>Number.isInteger(n)&&n>=8&&n<=32) &&
    (m.mirror===undefined||typeof m.mirror==='boolean')
}
// CSS :left/:right use physical pages after fragmentation (including ranges
// and covers), not editorial folio numbers. Bleed/crop allowances add outside trim.
export function printMargins(layout:BookLayout,border=0) {
  const m=bookMargins(layout),mm=(v:number)=>v+border+'mm'
  const normal=layout.margins?
    [m.top,m.outside,m.bottom,m.inside].map(mm).join(' '):
    [m.top,m.outside,m.bottom].map(mm).join(' ')
  return {normal,mirror:m.mirror?[
    '@page :left {margin-left:'+mm(m.outside)+';margin-right:'+mm(m.inside)+';}',
    '@page :right {margin-left:'+mm(m.inside)+';margin-right:'+mm(m.outside)+';}',
  ].join('\n'):''}
}
// The editor is an approximation of explicit authored sheets, not the
// browser's physical print pagination. Facing view starts with a left sheet.
// Use proportional trim-width padding, including vertical dimensions.
export function editorialMargins(layout:BookLayout,page:number) {
  const m=layout.margins
  if(!m)return undefined
  const {trim,height}=coverSize(layout.paper||'A4',0)
  const verso=!!m.mirror&&page%2===0
  const scaled=(v:number)=>'min('+v/trim*100+'%, '+v/trim*824+'px)'
  return {'--book-margin-top':scaled(m.top),'--book-margin-bottom':scaled(m.bottom),
    '--book-margin-left':scaled(verso?m.outside:m.inside),'--book-margin-right':scaled(verso?m.inside:m.outside),
    '--book-trim-ratio':trim+' / '+height}
}
export function validBookLayout(v:BookLayout):boolean {
  const c=v?.contents
  return fields(v,['columns','accent','author','style','toc','paper','cover','contents','margins']) &&
    (c===undefined || (fields(c,Object.keys(defaultContents)) && short(c.title,100) &&
      ['pages','chapters','sections'].includes(c.include) && ['plain','numbered'].includes(c.list) &&
      ['sans','serif'].includes(c.font) && ['none','dots','rule'].includes(c.leader) &&
      [c.front,c.numbers,c.links].every(x=>typeof x==='boolean') && (c.matterGroups===undefined||typeof c.matterGroups==='boolean'))) &&
    [1,2,3].includes(v.columns) && color(v.accent) && short(v.author,160) &&
    ['classic','journal','modern'].includes(v.style) && typeof v.toc==='boolean' &&
    [undefined,'A4','A5','Letter'].includes(v.paper) && (v.cover===undefined||isBookCover(v.cover)) &&
    (v.margins===undefined||validBookMargins(v.margins))
}
export function validPrint(v:PrintBlock):boolean {
  return fields(v,['division','matterGroup','pageTitle','part','role','mark','rule','bookmark','columns','accent','photoPage']) &&
    (v.photoPage===undefined||typeof v.photoPage==='boolean') &&
    (v.division===undefined||short(v.division,100)) && (v.matterGroup===undefined||short(v.matterGroup,100)) && (v.pageTitle===undefined||short(v.pageTitle,100)) &&
    [undefined,'front','body','back'].includes(v.part) &&
    [undefined,'article','law','point','section','inset'].includes(v.role) &&
    [undefined,'circle','square','diamond','number','check','bar'].includes(v.mark) &&
    [undefined,'solid','double','dotted','dashed','ornament'].includes(v.rule) &&
    (v.bookmark===undefined||short(v.bookmark,72)) && (v.accent===undefined||color(v.accent)) &&
    [undefined,1,2,3].includes(v.columns)
}
export const partNames = { front:['Front matter','Pages liminaires'], body:['Main text','Corps du livre'], back:['Back matter','Annexes'] }
export const roleNames = { article:['Article','Article'], law:['Law','Loi'], point:['Point','Point'], section:['Section','Section'], inset:['Inset','Encart'] }
export const marks = { circle:'●',square:'■',diamond:'◆',number:'1',check:'✓',bar:'▎' }
// Editorial folios count explicit sheets. The title and generated contents
// are unnumbered. Physical overflow during printing does not add a sheet.
type Matter = NonNullable<PrintBlock['part']>
const numerals = [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],
  [50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']] as const
export function folio(part:Matter,offset:number,mainPages:number) {
  if(part!=='front')return String(offset+1+(part==='back'?mainPages:0))
  let n=offset+1,text=''
  for(const [amount,glyph] of numerals)while(n>=amount){text+=glyph;n-=amount}
  return text
}

export const fullPagePhoto=(b:Block|undefined)=>b?.kind==='image'&&b.print?.photoPage===true

export function bookStructure(blocks:Block[],fr:boolean,design=defaultLayout) {
  let part:NonNullable<PrintBlock['part']>='body', chapter=0, note=0, sheet=1, color=design.accent
  let previousDivision='',number=''
  const totals={front:0,body:0,back:0}
  const count={article:0,law:0,point:0,section:0,inset:0}
  return blocks.map((b,i)=>{
    const p=b.print
    const starts=!!p?.part && (i===0||p.part!==part)
    if(p?.part) part=p.part
    if(b.kind==='h2') {
      if(part==='body')chapter++
      color=p?.accent||design.accent
    }
    const newPage=i===0||blocks[i-1].kind==='pagebreak'||starts||fullPagePhoto(b)||
      (fullPagePhoto(blocks[i-1])&&b.kind!=='pagebreak')
    if(i>0&&newPage)sheet++
    if(newPage)number=folio(part,totals[part]++,totals.body)
    const division=part==='body'&&newPage&&p?.division&&(starts||p.division!==previousDivision)?p.division:''
    if(newPage)previousDivision=p?.division||''
    const role=part==='body'?p?.role:undefined
    const label=role&&role!=='inset'?roleNames[role][fr?1:0]+' '+(++count[role]):''
    const marker=p?.mark==='number'?String(++note):p?.mark?marks[p.mark]:''
    return {part,starts,division,label,marker,sheet,folio:number,chapter:part==='body'?chapter:0,accent:p?.accent||color,
      anchor:b.kind!=='h2'?'block-'+(i+1):part==='body'?'chapter-'+chapter:part+'-'+(i+1)}
  })
}

// The canonical structure numbers only main-text chapter headings. Matter
// headings and subheadings remain in their own navigation/export structure.
export function mainChapterCount(lines:ReturnType<typeof bookStructure>) {
  return lines.reduce((total,line)=>Math.max(total,line.chapter),0)
}
