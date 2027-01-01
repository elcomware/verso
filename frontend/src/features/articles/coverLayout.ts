import type { BookCover, CoverPanel } from './bookCover.ts'

export type Bounds = {x:number;y:number;w:number;h:number}
export const faces = {
  title:'front',subtitle:'front',byline:'front',graphic:'front',spineTitle:'spine',spineAuthor:'spine',
  backTitle:'back',blurb:'back',publisher:'back',isbn:'back',upperRule:'back',lowerRule:'back',
} as const satisfies Record<string,CoverPanel>
export type Piece = keyof typeof faces
export type Placements = Partial<Record<Piece,Bounds>>
export function validPlacements(value:unknown):value is Placements {
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  return Object.entries(value).every(([name,b])=>Object.hasOwn(faces,name)&&b&&typeof b==='object'&&
    Object.keys(b).every(k=>['x','y','w','h'].includes(k))&&[b.x,b.y,b.w,b.h].every(Number.isInteger)&&
    b.x>=0&&b.y>=0&&b.w>0&&b.h>0&&b.x+b.w<=100&&b.y+b.h<=100&&
    (name!=='isbn'||(b.w===28&&b.h===16)))
}

// The editor, keyboard controls and renderer use one coordinate system.
// Spine X runs along the reading direction. A book without overrides keeps
// responsive template positions when the author changes the artwork.
export function coverLayout(c:BookCover,author:string):Record<Piece,Bounds> {
  const folio=c.template==='folio'
  const full=c.graphic==='none'
  const artFirst=c.template==='orbit'||c.template==='bloom'
  const place=c.frontPhoto?11:full?30:artFirst?52:folio?11:8
  const region=c.frontPhoto?34:full?39:32
  const sub=c.subtitle.trim()?Math.round(region*.28):0
  const margin=folio?10:8
  const box=(x:number,y:number,w:number,h:number)=>({x,y,w,h})
  return {
    title:box(margin,place,100-2*margin,region-sub),
    subtitle:box(margin,place+region-sub+1,100-2*margin,sub||9),
    byline:box(margin,89,100-2*margin,7),
    graphic:box(0,artFirst?6:folio?46:45,100,folio?40:42),
    spineTitle:box(9,0,author?54:81,100),
    spineAuthor:box(67,0,26,100),
    backTitle:box(10,8,80,17),
    blurb:box(10,30,80,45),
    publisher:box(10,84,c.isbn?49:80,9),
    isbn:box(63,81,28,16),
    upperRule:box(10,25,80,3),
    lowerRule:box(10,c.isbn?78:79,80,3),
    ...c.positions,
  }
}

// Check the prefix and check digit only. Assignment is the publisher's
// responsibility. Never invent an identifier for a draft.
export function validISBN(value:unknown):value is string {
  return typeof value==='string'&&/^(?:978|979[1-9])\d+$/.test(value)&&value.length===13&&
    [...value].reduce((sum,d,i)=>sum+(i%2?3:1)*Number(d),0)%10===0
}
export function isbnDigits(input:string) {
  const clean=input.trim().replace(/^ISBN(?:-13)?\s*:?\s*/i,'').replace(/[\s‐‑–-]/g,'')
  return validISBN(clean)?clean:''
}

// EAN-13, with parity selected by the initial digit 9 of a Bookland code.
// Twelve modules of white space on either edge remain part of the symbol.
export function isbnBars(digits:string) {
  if(!validISBN(digits))throw Error('Invalid ISBN-13')
  const left=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011']
  const right=left.map(word=>word.replace(/[01]/g,bit=>bit==='1'?'0':'1'))
  const head=[...digits.slice(1,7)].map((d,i)=>'LGGLGL'[i]==='L'?left[+d]:[...right[+d]].reverse().join(''))
  return '101'+head.join('')+'01010'+[...digits.slice(7)].map(d=>right[+d]).join('')+'101'
}
export function isbnSVG(digits:string,{x,y,w,h}:Bounds) {
  const bars=[...isbnBars(digits)].map((bit,i)=>{
    const guard=i<3||i>91||(i>=45&&i<=49)
    return bit==='1'?'M'+(12+i)+' 12h1v'+(guard?74:69)+'h-1Z':''
  }).join('')
  const scale=Math.min(w/119,h/93)
  // Keep the full symbol proportional even when the paper ratio changes.
  return `<g transform="translate(${x+(w-119*scale)/2} ${y+(h-93*scale)/2}) scale(${scale})" fill="#000">
    <rect width="119" height="93" fill="#fff"/><path d="${bars}"/>
    <g font-family="monospace" font-size="9">
      <text x="59.5" y="9" text-anchor="middle">ISBN ${digits}</text>
      <text x="3" y="90">${digits[0]}</text>
      <text x="18" y="90" textLength="36" lengthAdjust="spacingAndGlyphs">${digits.slice(1,7)}</text>
      <text x="65" y="90" textLength="36" lengthAdjust="spacingAndGlyphs">${digits.slice(7)}</text>
    </g></g>`
}
