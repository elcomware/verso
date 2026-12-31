import { isBookCover, type BookCover } from './bookCover.ts'
import type { Block } from './articleText.ts'

export type Columns = 1 | 2 | 3
export type ContentsOptions = {
  title: string
  include: 'pages'|'chapters'|'sections'
  front: boolean
  numbers: boolean
  links: boolean
  list: 'numbered'|'plain'
  font: 'serif'|'sans'
  leader: 'none'|'dots'|'rule'
}
export const defaultContents:ContentsOptions = {
  title:'',include:'pages',front:true,numbers:true,links:true,list:'plain',font:'serif',leader:'none',
}
export type BookLayout = {
  columns: Columns
  accent: string
  author: string
  style: 'classic' | 'journal' | 'modern'
  toc: boolean
  contents?: ContentsOptions
  paper?: 'A4'|'A5'|'Letter'
  cover?: BookCover
}
export type PrintBlock = {
  division?: string
  pageTitle?: string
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
export function validBookLayout(v:BookLayout):boolean {
  const c=v?.contents
  return fields(v,['columns','accent','author','style','toc','paper','cover','contents']) &&
    (c===undefined || (fields(c,Object.keys(defaultContents)) && short(c.title,100) &&
      ['pages','chapters','sections'].includes(c.include) && ['plain','numbered'].includes(c.list) &&
      ['sans','serif'].includes(c.font) && ['none','dots','rule'].includes(c.leader) &&
      [c.front,c.numbers,c.links].every(x=>typeof x==='boolean'))) &&
    [1,2,3].includes(v.columns) && color(v.accent) && short(v.author,160) &&
    ['classic','journal','modern'].includes(v.style) && typeof v.toc==='boolean' &&
    [undefined,'A4','A5','Letter'].includes(v.paper) && (v.cover===undefined||isBookCover(v.cover))
}
export function validPrint(v:PrintBlock):boolean {
  return fields(v,['division','pageTitle','part','role','mark','rule','bookmark','columns','accent']) &&
    (v.division===undefined||short(v.division,100)) && (v.pageTitle===undefined||short(v.pageTitle,100)) &&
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
    const newPage=i===0||blocks[i-1].kind==='pagebreak'||starts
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
