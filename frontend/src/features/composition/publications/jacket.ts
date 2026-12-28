import type { BookCover, CoverElement } from '../../articles/bookCover'
import type { Recipe } from '../recipe'

const bounds = (x:number,y:number,w:number,h:number) => ({x,y,w,h})

// Covers are expressed in the editor’s integer grid, in percent of one face.
// The subtitle and back copy stay with their source volume. No bitmap of
// this art enters the book, so every piece can move after generation.
export function jacket(source:BookCover, r:Recipe):BookCover {
  const {paper,ink,tint,accent,secondary,ornament,pattern,rhythm,layout} = r
  const elements:CoverElement[]=[]
  const primary = pattern%2?accent:secondary
  const alternate = pattern%2?secondary:accent
  const serif = r.style==='editorial' || r.style==='vintage'
  const phase = (r.seed%719)*Math.PI/360
  const c:BookCover = {
    ...source,front:paper,ink,accent,back:ink,backInk:paper,spine:primary,spineInk:paper,
    font:serif?'serif':'sans', graphic:'none',scale:92+rhythm*3,elements,
  }
  function draw(kind:'box'|'ellipse', colour:string,x:number,y:number,w:number,h:number){
    elements.push({kind, panel:'front',ink:colour,x,y,w,h,text:'',size:24})
  }

  if(layout===0){
    c.template='folio'
    c.align='center'
    c.positions={title:bounds(10,10,80,20),subtitle:bounds(11,32,78,8),byline:bounds(10,88,80,6)}
    const rings=9+2*rhythm
    for(let i=0;i<rings;i++){
      const t=i/rings
      const w=Math.round(81-t*71),h=Math.round(41-t*37)
      const angle=phase+t*(.7+pattern/6)
      const x=Math.round(50-w/2+t*(5+ornament)*Math.cos(angle))
      const y=Math.round(64-h/2+t*5*Math.sin(angle))
      draw('ellipse',i%2?paper:i<rings*.4?ink:i<rings*.8?primary:alternate,x,y,w,h)
    }
  }else if(layout===1){
    c.template='orbit'
    c.align='left'
    c.positions={title:bounds(8,48,84,22),subtitle:bounds(8,73,84,10),byline:bounds(8,89,84,7)}
    const theta=pattern*Math.PI/8
    for(let y=0;y<4;y++)for(let x=0;x<6;x++){
      const v=x*Math.cos(theta)+y*Math.sin(theta)
      const w=Math.round(8+5*Math.cos(phase+v*(.8+rhythm*.2)))
      const h=Math.max(2,Math.round(w*.72))
      const tone=(x+y+ornament)%4
      draw('ellipse',tone<2?ink:tone===2?primary:alternate,
        Math.round(15+x*14-w/2),Math.round(10+y*10-h/2),w,h)
    }
  }else if(layout===2){
    // The series' architectural plan, cup, open book, etc. keep their
    // original geometry and negative space under a new four-ink palette.
    c.template='bloom'
    c.align=ornament%2?'center':'left'
    const colours=new Map<string,string>([[source.front,paper],[source.ink,ink],[source.accent,primary]])
    for(const shape of source.elements??[]){
      elements.push({...shape,ink:colours.get(shape.ink)??alternate})
    }
  }else{
    c.template='atlas'
    c.align='left'
    c.positions={title:bounds(8,4,84,21),subtitle:bounds(8,27,84,9),byline:bounds(8,89,84,6)}
    for(let j=0;j<3;j++)for(let i=0;i<4;i++){
      const x=8+21*i, y=40+15*j
      const type=(i*(pattern+1)+j*(ornament+1)+r.seed)%4
      const field=[ink,primary,alternate,tint][(i+j*(rhythm+1))%4]
      draw('box',field,x,y,21,15)
      if(type<2)draw('ellipse',field===tint?ink:paper,x,y,21,15)
      else if(type===2)draw('box',field===tint?primary:tint,x,y,10,15)
      else draw('ellipse',field===tint?alternate:paper,x+5,y+4,11,7)
    }
  }
  return c
}
