import { validISBN, validPlacements, isbnSVG, type Piece, type Bounds, type Placements } from './coverLayout.ts'
import { validPhoto } from './articleText.ts'

// Cover overlays use integer percentages of the selected face. The spine
// uses its reading direction, so the same controls work on all three faces.
export type CoverPanel='back'|'front'|'spine'
export type CoverElement = {
  panel:CoverPanel; kind:'text'|'photo'|'rule'|'box'|'ellipse'
  x:number; y:number; w:number; h:number
  ink:string; size:number; text:string; src?:string
}
export const maxCoverElements=24
function validElements(layers: CoverElement[]) {
  return Array.isArray(layers) && layers.length<=maxCoverElements &&
    layers.filter(l=>l?.kind==='photo').length<=2 && layers.every(l=>
      l && typeof l==='object' && Object.keys(l).every(k=>['panel','kind','x','y','w','h','ink','size','text','src'].includes(k)) &&
      ['front','spine','back'].includes(l.panel) && ['text','photo','rule','box','ellipse'].includes(l.kind) &&
      [l.x,l.y,l.w,l.h,l.size].every(Number.isInteger) && l.x>=0 && l.y>=0 && l.w>=1 && l.h>=1 &&
      l.x+l.w<=100 && l.y+l.h<=100 && l.size>=8 && l.size<=120 &&
      typeof l.text==='string' && [...l.text].length<=320 && !/\p{Cc}/u.test(l.text.replaceAll('\n','')) &&
      typeof l.ink==='string' && /^#[0-9a-f]{6}$/i.test(l.ink) &&
      (l.kind==='photo'? validPhoto(l.src) : l.src===undefined)
    )
}

// The editor, gallery and print file all use this same vector spread.
// Unit coordinates are per panel. Physical width is two trims plus the selected spine.
export type BookCover = {
  template: 'folio' | 'atlas' | 'orbit' | 'bloom'
  font: 'serif' | 'sans' | 'mono'
  align: 'left' | 'center' | 'right'
  graphic: 'arch' | 'mountains' | 'orbits' | 'botanical' | 'none'
  front: string
  back: string
  spine: string
  ink: string
  backInk: string
  spineInk: string
  accent: string
  title: string
  subtitle: string
  byline: string
  spineTitle: string
  blurb: string
  publisher: string
  spineMM: number
  scale: number
  elements?: CoverElement[]
  frontPhoto?: string
  frontPhotoShade?: number
  isbn?: string
  positions?: Placements
}

const looks = {
  folio: {
    front:'#152a43', ink:'#fff5e2', accent:'#e7b667', spine:'#e7b667', spineInk:'#152a43',
    back:'#152a43', backInk:'#fff5e2', font:'serif', align:'center', graphic:'arch',
  },
  atlas: {
    front:'#f7f1df', ink:'#143e37', accent:'#e67f45', spine:'#173f35', spineInk:'#f7f1df',
    back:'#214d43', backInk:'#f7f1df', font:'sans', align:'left', graphic:'mountains',
  },
  orbit: {
    front:'#203dcc', ink:'#f7f8ff', accent:'#ff8250', spine:'#ff8250', spineInk:'#162364',
    back:'#141f52', backInk:'#f7f8ff', font:'sans', align:'left', graphic:'orbits',
  },
  bloom: {
    front:'#f5d8c7', ink:'#522031', accent:'#cf4624', spine:'#722535', spineInk:'#ffebd8',
    back:'#f5d8c7', backInk:'#522031', font:'serif', align:'center', graphic:'botanical',
  },
} as const

export function makeBookCover(template: BookCover['template'] = 'folio'): BookCover {
  return {template, ...looks[template], title:'', subtitle:'', byline:'', spineTitle:'', publisher:'',
    blurb:'', scale:100, spineMM:12}
}

const swatches = ['front','ink','spine','spineInk','back','backInk','accent'] as const
const lines = ['title','subtitle','byline','spineTitle','publisher'] as const
const fields = Object.keys(makeBookCover())
export function isBookCover(value: unknown): value is BookCover {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v = value as BookCover
  const within = (n:number, min:number, max:number) => Number.isInteger(n) && n >= min && n <= max
  return Object.keys(value).every(k=>fields.includes(k)||['elements','positions','isbn','frontPhoto','frontPhotoShade'].includes(k)) &&
    (v.frontPhoto===undefined||validPhoto(v.frontPhoto)) && (v.frontPhotoShade===undefined||!!v.frontPhoto&&within(v.frontPhotoShade,0,70)) &&
    (v.isbn===undefined||validISBN(v.isbn)) && (v.positions===undefined||validPlacements(v.positions)) &&
    (v.elements===undefined||validElements(v.elements)) && fields.every(k => Object.hasOwn(v, k)) &&
    typeof v.template === 'string' && Object.hasOwn(looks, v.template) &&
    ['serif','sans','mono'].includes(v.font) && ['left','center','right'].includes(v.align) &&
    ['arch','mountains','orbits','botanical','none'].includes(v.graphic) &&
    within(v.spineMM, 4, 60) && within(v.scale, 60, 140) &&
    swatches.every(k => typeof v[k] === 'string' && /^#[0-9a-f]{6}$/i.test(v[k])) &&
    lines.every(k => typeof v[k] === 'string' && [...v[k]].length <= 160 && !/\p{Cc}/u.test(v[k])) &&
    typeof v.blurb === 'string' && [...v.blurb].length <= 800 && !/\p{Cc}/u.test(v.blurb.replaceAll('\n',''))
}

export type CoverPaper = 'A4' | 'A5' | 'Letter'
export type CoverFace = 'spread' | 'back' | 'spine' | 'front'
export function coverSize(paper: CoverPaper, spineMM: number) {
  const [trim, height] = paper === 'A5' ? [148,210] : paper === 'Letter' ? [215.9,279.4] : [210,297]
  return {trim, height, width: Number((trim * 2 + spineMM).toFixed(1))}
}

const escape = (s: string) => s.replace(/[\p{Cc}\uFFFE\uFFFF]/gu, ' ').replaceAll('&','&amp;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
const fonts = {
  serif:'Georgia, Times New Roman, serif', sans:'Arial, Helvetica, sans-serif', mono:'Courier New, monospace',
}
type TextBox = {
  x:number; y:number; w:number; h:number; size:number; ink:string
  font?:BookCover['font']; align?:BookCover['align']; bold?:boolean; italic?:boolean
  baseline?:'top'|'middle'|'bottom'; leading?:number; single?:boolean
}

// Measure in the browser when available. For headless HTML export the SVG
// textLength still enforces the line widths without scripts or remote fonts.
let context: CanvasRenderingContext2D | null | undefined
function textBox(raw:string, box:TextBox) {
  const text = raw.trim()
  if (!text) return ''
  const {x,y,w,h,ink,align='left',font='sans',bold,italic,baseline='middle',leading=1.16} = box
  if (context === undefined && typeof document !== 'undefined') context = document.createElement('canvas').getContext('2d')
  if (context) context.font = (italic?'italic ':'') + (bold?'700 ':'400 ') + '100px ' + fonts[font]
  const cache = new Map<string,number>()
  function width(word:string) {
    const measured = cache.get(word)
    if (measured !== undefined) return measured
    const result = context ? context.measureText(word).width / 100 :
      [...word].reduce((n,c) => n + (font === 'mono' ? .6 : /[ iljI.,!]/.test(c) ? .29 :
        /[wmMW@]/.test(c) ? .89 : /[^\u0000-\u02FF]/.test(c) ? 1 : /[A-Z]/.test(c) ? .69 : .53), 0)
    cache.set(word, result)
    return result
  }
  function wrap(size:number) {
    if (box.single) return [text]
    const result:string[] = []
    const max = w/size
    for (const para of text.split(/\n+/)) {
      let line = '', used = 0
      for (const word of para.trim().split(/\s+/)) {
        if (line && used + width(' ') + width(word) > max) {
          result.push(line)
          line = ''
          used = 0
        }
        if (width(word) > max) {
          for (const ch of word) {
            if (line && used + width(ch) > max) {
              result.push(line)
              line = ''
              used = 0
            }
            line += ch
            used += width(ch)
          }
        } else {
          if (line) { line += ' '; used += width(' ') }
          line += word
          used += width(word)
        }
      }
      result.push(line)
    }
    return result
  }
  let size = Math.min(box.size, h/leading, box.single ? w/width(text) : Infinity)
  let rows = wrap(size)
  if (rows.length * leading * size > h) {
    let lo = 0, hi = size
    for (let i=0; i<10; i++) {
      const mid = (lo+hi)/2
      const draft = wrap(mid)
      if (draft.length * leading * mid <= h) { lo = mid; rows = draft }
      else hi = mid
    }
    size = lo
  }
  const free = h - rows.length*leading*size
  const start = y + (baseline === 'top' ? 0 : baseline === 'bottom' ? free : free/2)
  const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start'
  const left = x + (align === 'center' ? w/2 : align === 'right' ? w : 0)
  const copy = rows.map((line,i) => {
    const pos = start + size * (leading * (i + .5) + .335)
    const length = Math.min(w, width(line) * size)
    return length ? '<text x="'+left+'" y="'+pos+'" textLength="'+length+'" lengthAdjust="spacingAndGlyphs">'+escape(line)+'</text>' : ''
  }).join('')
  return '<g fill="'+ink+'" font-family="'+fonts[font]+'" font-size="'+size+'" text-anchor="'+anchor+
    '" font-weight="'+(bold?700:400)+'" font-style="'+(italic?'italic':'normal')+'">'+copy+'</g>'
}

function motif(c: BookCover) {
  const {graphic, accent, ink, front} = c
  const repeat = (n:number, fn:(i:number)=>string) => Array.from({length:n},(_,i)=>fn(i)).join('')
  if (graphic === 'arch') {
    const arches = repeat(9, i => {
      const x = 94 + i*17, r = 300-x
      return '<path d="M'+x+' 317V218a'+r+' '+r+' 0 0 1 '+(2*r)+' 0V317"/>'
    })
    return `<g stroke="${accent}" fill="none" stroke-width="3">${arches}
      <path d="M67 318H533M98 330H502" stroke-width="2"/></g>
      <circle cx="300" cy="221" r="36" fill="${accent}"/>
      <path d="M300 265V317M35 238H65M535 238H565" stroke="${ink}" stroke-width="2"/>`
  }
  if (graphic === 'mountains') return `
    <circle cx="434" cy="99" r="93" fill="${accent}"/>
    <path fill="${ink}" opacity=".22" d="M0 139L104 72 164 99 240 49 344 132 395 111 486 157 600 82V340H0Z"/>
    <path fill="${ink}" opacity=".44" d="M0 194L109 112 143 128 202 80 351 197 478 110 600 179V340H0Z"/>
    <path fill="${ink}" opacity=".72" d="M0 114L98 151 144 141 275 227 340 237 463 165 549 200 600 154V340H0Z"/>
    <path fill="${ink}" d="M0 201Q142 198 315 274Q455 204 600 213V340H0Z"/>
    <path fill="${front}" opacity=".8" d="M250 340Q432 301 301 278Q403 292 344 340Z"/>`
  if (graphic === 'orbits') return `
    <circle cx="388" cy="170" r="164" fill="${accent}"/>
    <g fill="none" stroke="${ink}" stroke-width="2.7" transform="translate(300 166) rotate(-23)">
      ${repeat(12, i=>'<ellipse rx="'+(284-i*14)+'" ry="'+(115-i*5)+'"/>')}
    </g><circle cx="120" cy="148" r="31" fill="${ink}"/><circle cx="527" cy="227" r="13" fill="${front}"/>`
  if (graphic === 'botanical') return `
    <g stroke="${ink}" stroke-width="4" fill="none">
      <path d="M234 325Q317 254 289 128M252 306Q339 199 435 176M270 284Q228 198 157 200"/>
    </g>
    <g fill="${ink}">
      <path d="M275 286Q123 298 95 188Q235 164 275 286M304 240Q388 120 509 166Q445 268 304 240"/>
      <path d="M246 317Q340 244 422 282Q361 336 246 317"/>
    </g>
    <g transform="translate(280 120)" fill="${accent}">
      ${repeat(10,i=>'<ellipse cy="-54" ry="57" rx="28" transform="rotate('+(i*36)+')"/>')}
      <circle r="31" fill="${ink}"/><circle r="8" fill="${front}"/>
    </g>
    <path fill="none" stroke="${front}" stroke-width="2.5" d="M258 280Q180 219 102 191M311 238Q413 193 501 169M270 310L410 284"/>`
  return ''
}

export function frontGrid(c:BookCover) {
  const {template}=c
  const folio = template === 'folio'
  const full = c.graphic === 'none'
  const artFirst = template === 'orbit' || template === 'bloom'
  const place = c.frontPhoto ? .11 : full ? .3 : artFirst ? .52 : folio ? .105 : .08
  const width = folio ? 482 : 508
  const region = c.frontPhoto ? .34 : full ? .39 : .32
  const sub = c.subtitle.trim() ? region * .28 : 0
  return {folio,place,width,region,sub,artHeight:folio?.4:.42,artY:artFirst?.055:folio?.455:.445}
}

// Preserve existing physical coordinates when there are no overrides.
// Only a moved or resized part adopts the new percentage grid.
function region(c:BookCover,key:Piece,w:number,h:number,fallback:Bounds) {
  const r=c.positions?.[key]
  return r?{x:r.x*w/100,y:r.y*h/100,w:r.w*w/100,h:r.h*h/100}:fallback
}
function piece(key:Piece|number,content:string) {
  return '<g data-piece="'+key+'">'+content+'</g>'
}
function frontPanel(c:BookCover, h:number, title:string, author:string) {
  const {template,front,ink,align,font,scale,accent} = c
  const {folio,place,width,region:area,sub,artHeight:rh,artY:ry}=frontGrid(c)
  const margin = (600-width)/2
  const areaFor=(key:Piece,y:number,height:number)=>region(c,key,600,h,{x:margin,y:y*h,w:width,h:height*h})
  const art=region(c,'graphic',600,h,{x:0,y:ry*h,w:600,h:rh*h})
  const graphic=c.frontPhoto?'':piece('graphic',`<g transform="translate(${art.x} ${art.y}) scale(${art.w/600} ${art.h/340})">${motif(c)}</g>`)
  const border = folio&&!c.frontPhoto ? `<rect x="22" y="22" width="556" height="${h-44}" stroke="${accent}" stroke-width="2" fill="none"/>
    <path d="M260 57H340M300 49V65" stroke="${accent}" stroke-width="2"/>` : ''
  const byline = piece('byline',textBox(author,{...areaFor('byline',.89,.065),size:21,ink,align,bold:true}))
  const heading = piece('title',textBox(title,{...areaFor('title',place,area-sub),size:(folio?81:76)*scale/100,
    ink,align,font,bold:font==='sans',italic:template==='bloom'&&font==='serif',
    leading:1.08,baseline:sub?'bottom':'middle'}))
  const subtitle = piece('subtitle',textBox(c.subtitle,{...areaFor('subtitle',place+area-sub+.012,sub),size:24,
    ink,align,baseline:'top'}))
  return `<rect width="600" height="${h}" fill="${front}"/>${c.frontPhoto?`<image data-cover-background="true" width="600" height="${h}" href="${c.frontPhoto}" preserveAspectRatio="xMidYMid slice"/><rect width="600" height="${h}" fill="#000" opacity="${(c.frontPhotoShade??25)/100}"/>`:graphic}${border}${heading}${subtitle}${byline}`
}

function backPanel(c:BookCover,h:number,title:string,author:string) {
  const {back,backInk:ink,font,accent,align}=c
  const area=(key:Piece,y:number,height:number,w=480)=>region(c,key,600,h,{x:60,y:y*h,w,h:height*h})
  const heading=piece('backTitle',textBox(title,{...area('backTitle',.08,.165),size:39,ink,font,align,bold:font==='sans'}))
  const description=textBox(c.blurb,{...area('blurb',.303,.445),size:22,ink,font,leading:1.34,baseline:'top'})
  const imprint=piece('publisher',textBox(c.publisher||author,{...area('publisher',.836,.085,c.isbn?294:480),size:18,ink,align,bold:true}))
  const rule=(key:Piece,y:number)=>{
    const b=area(key,y-.015,.03)
    return piece(key,`<path stroke="${ink}" opacity=".6" d="M${b.x} ${b.y+b.h/2}h${b.w}"/>`)
  }
  const rules=rule('upperRule',.265)+rule('lowerRule',c.isbn?.795:.807)
  const b=area('blurb',.303,.445)
  const k=Math.min(b.w/600,b.h/340,.65)
  const mark=c.blurb.trim()||c.elements?.some(l=>l.panel==='back'&&l.kind==='photo')?''
    :`<g transform="translate(${b.x+b.w/2-300*k} ${b.y+b.h/2-170*k}) scale(${k})">${motif({...c,front:back,ink,accent})}</g>`
  return `<rect width="600" height="${h}" fill="${back}"/>${rules}${heading}${piece('blurb',description+mark)}${imprint}`
}

function spinePanel(c:BookCover,s:number,h:number,title:string,author:string) {
  const ink=c.spineInk
  const copy=piece('spineTitle',textBox(c.spineTitle.trim()||title,{
    ...region(c,'spineTitle',h,s,{x:h*.09,y:0,w:(author?.54:.81)*h,h:s}),
    size:Math.min(27,s*.62),ink,font:c.font,bold:true,single:true}))
  const name=piece('spineAuthor',textBox(author,{
    ...region(c,'spineAuthor',h,s,{x:h*.67,y:0,w:h*.26,h:s}),size:Math.min(18,s*.55),ink,align:'right',single:true}))
  return `<rect width="${s}" height="${h}" fill="${c.spine}"/>
    <circle cx="${s/2}" cy="${h*.05}" r="${Math.min(9,s*.25)}" fill="${ink}"/>
    <g transform="translate(${s} 0) rotate(90)">${copy}${name}</g>`
}

function extras(c:BookCover,panel:CoverPanel,height:number,spine:number) {
  const spineMode=panel==='spine'
  const w=(spineMode?height:600)/100, h=(spineMode?spine:height)/100
  const draw=(e:CoverElement)=>{
    const x=e.x*w,y=e.y*h,width=e.w*w,high=e.h*h
    const area=`x="${x}" y="${y}" width="${width}" height="${high}"`
    switch(e.kind) {
      case 'text': return textBox(e.text,{x,y,w:width,h:high,size:e.size,ink:e.ink,align:c.align,font:c.font})
      case 'photo': return `<image ${area} href="${e.src}" preserveAspectRatio="xMidYMid slice"><title>${escape(e.text)}</title></image>`
      case 'ellipse': return `<ellipse cx="${x+width/2}" cy="${y+high/2}" rx="${width/2}" ry="${high/2}" fill="${e.ink}"/>`
      case 'rule': return `<path d="M${x} ${y+high/2}h${width}" stroke="${e.ink}" stroke-width="${Math.min(high,e.size/10)}"/>`
      case 'box': return `<rect ${area} fill="${e.ink}"/>`
    }
  }
  let svg=(c.elements||[]).map((el,i)=>el.panel===panel?piece(i,draw(el)):'').join('')
  // Protect the white margin even when an imported photo spans the back.
  if(panel==='back'&&c.isbn)svg+=piece('isbn',isbnSVG(c.isbn,region(c,'isbn',600,height,{x:63*w,y:81*h,w:28*w,h:16*h})))
  return svg&&spineMode?`<g transform="translate(${spine} 0) rotate(90)">${svg}</g>`:svg
}

export function bookCoverSVG(c:BookCover, title:string, author:string, paper:CoverPaper='A4', face:CoverFace='spread') {
  if (!isBookCover(c)) throw new Error('Invalid cover')
  const {trim,height} = coverSize(paper,c.spineMM)
  const h = height*600/trim, s=c.spineMM*600/trim
  const name = c.title.trim() || title.trim()
  const by = c.byline.trim() || author.trim()
  const spread = face === 'spread'
  const width = spread ? 1200+s : face === 'spine' ? s : 600
  const group = (panel:Exclude<CoverFace,'spread'>, x:number, draw:()=>string) =>
    face === panel || spread ? '<g data-panel="'+panel+'" transform="translate('+(spread?x:0)+' 0)">'+draw()+extras(c,panel,h,s)+'</g>' : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${h}" role="img">
    <title>${escape(name)}</title>
    ${group('back',0,()=>backPanel(c,h,name,by))}
    ${group('spine',600,()=>spinePanel(c,s,h,name,by))}
    ${group('front',600+s,()=>frontPanel(c,h,name,by))}
  </svg>`
}

export function bookCoverHTML(c:BookCover,title:string,author:string,paper:CoverPaper='A4') {
  const art = bookCoverSVG(c,title,author,paper)
  const {width,height} = coverSize(paper,c.spineMM)
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(c.title.trim() || title)}</title>
<style>
  @page {size:${width}mm ${height}mm; margin:0}
  body {margin:0; print-color-adjust:exact; -webkit-print-color-adjust:exact}
  svg {display:block; width:100%; height:auto}
  @media screen {
    body {min-height:100vh; display:grid; place-items:center; background:#e8eae8}
    svg {max-width:min(96vw,${width/height*94}vh); box-shadow:0 6px 30px #18212d20}
  }
  @media print {
    html,body {width:100%; height:100%}
    svg {height:100%; position:absolute; inset:0}
  }
</style></head><body>${art}</body></html>`
}
