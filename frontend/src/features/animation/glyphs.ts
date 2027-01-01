import {outlineStroke,paintGlyphOutline} from '../typography/textOutline'
import {setFont,type Item} from '../rendering/scene'
import type {ObjectMotion} from './objectMotion.ts'
import {alphaContours} from './glyphContour.ts'
import {distance,strokeTo,type InkContour,type InkPoint} from './strokeMeasure.ts'
import type {InkTip} from './strokePaths.ts'

type Context=CanvasRenderingContext2D
type Part=Item['rows'][number]['parts'][number]
type Letter={text:string;part:Part;x:number;y:number;right:number;row:number}
type Layout={letters:Letter[];cuts:number[];words:number[][];lines:number[][]}
const layouts=new Map<string,Layout>()
const outlines=new Map<string,InkContour[]>()
const segments=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):undefined
let scratch:Context|undefined
let vertices=0
function brush() {
  if(!scratch){
    scratch=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!
    document.fonts?.addEventListener('loadingdone',()=>{
      layouts.clear()
      outlines.clear()
      vertices=0
    })
  }
  return scratch
}

// Keep each combining accent, emoji sequence and joined character together.
function split(text:string) {
  return segments?Array.from(segments.segment(text),g=>g.segment):Array.from(text)
}

function typeset(item:Item):Layout {
  const pad=item.l.padding
  const key=JSON.stringify([item.w,item.face,item.bold,item.tracking,item.align,pad,item.rows])
  const known=layouts.get(key)
  if(known)return known
  const c=brush(),letters:Letter[]=[],words:number[][]=[],lines:number[][]=[]
  const cuts:number[]=[]
  const left=item.w*(pad?.left??0),top=item.w*(pad?.top??0)
  const available=item.w-left-item.w*(pad?.right??0)
  let prevBottom=0
  for(const [i,row] of item.rows.entries()){
    const y=top+row.top
    cuts.push((prevBottom+y)/2)
    prevBottom=y+row.size
    let x=left+(available-row.width)*(item.align==='center'?.5:item.align==='right'?1:0)
    let space=true
    const line:number[]=[]
    for(const run of row.parts){
      setFont(c,item,run,run.size)
      let prefix='',pen=x
      for(const text of split(run.value)){
        prefix+=text
        // Measure prefixes, so kerning pairs keep their real advances and
        // the final boundary agrees with the shaped run in the renderer.
        const right=x+(prefix===run.value?run.width:c.measureText(prefix).width)
        if(/^\s+$/u.test(text))space=true
        else {
          if(space)words.push([])
          space=false
          line.push(letters.length)
          words[words.length-1].push(letters.length)
          letters.push({text,part:run,x:pen,y:y+run.offset,right,row:i})
        }
        pen=right
      }
      x+=run.width
    }
    if(line.length)lines.push(line)
  }
  const result={letters,cuts,lines,words}
  if(layouts.size>=24)layouts.delete(layouts.keys().next().value!)
  layouts.set(key,result)
  return result
}

// Use the exact face, weight, script sizing, tracking and baseline from the
// canvas. Read a single glyph on a transparent surface, never an entire design
// that could include photographs, highlight rectangles or lettering nearby.
function glyph(item:Item,g:Letter) {
  const c=brush(),size=g.part.size
  setFont(c,item,g.part,size)
  const thickness=outlineStroke(item.l,size)
  const key=[c.font,c.letterSpacing,g.text,thickness].join('\0')
  const known=outlines.get(key)
  if(known){
    outlines.delete(key)
    outlines.set(key,known)
    return known
  }
  c.textBaseline='top'
  c.textAlign='left'
  const m=c.measureText(g.text)
  const left=Math.max(0,m.actualBoundingBoxLeft),top=Math.max(0,m.actualBoundingBoxAscent)
  const width=Math.max(size*.25,left+m.actualBoundingBoxRight)
  const height=Math.max(size*.25,top+m.actualBoundingBoxDescent)
  const scale=Math.min(128/size,384/(width+thickness),384/(height+thickness))
  const pad=thickness/2
  const x0=left+pad+3/scale,y0=top+pad+3/scale
  c.canvas.width=Math.ceil((width+thickness)*scale)+6
  c.canvas.height=Math.ceil((height+thickness)*scale)+6
  c.scale(scale,scale)
  setFont(c,item,g.part,size)
  c.textBaseline='top'
  c.textAlign='left'
  paintGlyphOutline(c,item.l,size,g.text,x0,y0)
  c.fillText(g.text,x0,y0)
  const raster=c.getImageData(0,0,c.canvas.width,c.canvas.height)
  const paths=alphaContours(raster.data,raster.width,raster.height,scale,x0,y0)
  const cost=(list:InkContour[])=>list.reduce((n,p)=>n+p.points.length,0)
  outlines.set(key,paths)
  vertices+=cost(paths)
  while(outlines.size>512||vertices>250000){
    const first=outlines.keys().next().value!
    vertices-=cost(outlines.get(first)!)
    outlines.delete(first)
  }
  return paths
}

function mask(c:Context,item:Item,data:Layout,g:Letter,x:number) {
  const bleed=Math.max(256,item.w,item.h,item.size*3)
  const top=g.row?data.cuts[g.row]:-bleed
  const bottom=data.cuts[g.row+1]??item.h+bleed
  c.save()
  c.globalCompositeOperation='destination-in'
  c.globalAlpha=1
  c.fillStyle='#000'
  c.beginPath()
  if(g.row)c.rect(-bleed,-bleed,item.w+2*bleed,top+bleed)
  c.rect(-bleed,top,bleed+x,bottom-top)
  c.fill()
  c.restore()
}

function traceLetter(c:Context,item:Item,g:Letter,s:ObjectMotion,t:number):InkTip {
  const paths=glyph(item,g)
  const length=paths.reduce((n,path)=>n+path.length,0)
  if(!length)return {x:g.x+t*(g.right-g.x),y:g.y+g.part.size*.65}
  const flights=paths.map((path,i)=>{
    if(!i)return 0
    const gap=distance(paths[i-1].points.at(-1)!,path.points[0])
    return gap>(s.penLiftThreshold??2)?Math.min(.25*gap,length*.16/paths.length):0
  })
  let travel=t*(length+flights.reduce((x,y)=>x+y,0))
  c.save()
  c.translate(g.x,g.y)
  c.strokeStyle=s.strokeColor??g.part.ink??item.ink
  c.lineWidth=s.strokeWidth??Math.max(.8,g.part.size*.022)
  c.lineCap=s.lineCap??'round'
  c.lineJoin=s.lineJoin??'round'
  c.setLineDash(s.dashArray??[])
  let tip:InkPoint=paths[0].points[0],lift:number|undefined
  for(const [i,path] of paths.entries()){
    if(travel<flights[i]&&flights[i]){
      const next=path.points[0],u=Math.max(0,travel/flights[i])
      tip={x:tip.x+(next.x-tip.x)*u,y:tip.y+(next.y-tip.y)*u}
      lift=Math.sin(Math.PI*u)
      break
    }
    travel-=flights[i]
    tip=strokeTo(c,path,travel,false)
    travel-=path.length
    if(travel<=0)break
  }
  c.restore()
  return {x:g.x+tip.x,y:g.y+tip.y,lift}
}

function penAt(item:Item,g:Letter,end=false):InkPoint {
  const contours=glyph(item,g)
  const p=end?contours.at(-1)?.points.at(-1):contours[0]?.points[0]
  return p?{x:g.x+p.x,y:g.y+p.y}:{x:end?g.right:g.x,y:g.y+g.part.size*.65}
}

// Called on a fresh isolated layer. Preserve the already typeset pixels for
// completed units, including all rich runs, rather than drawing substitute text.
export function writeText(c:Context,item:Item,s:ObjectMotion,p:number):InkTip|undefined {
  const data=typeset(item)
  const {letters,words,lines}=data
  const last=letters.at(-1)
  if(p>=1)return last?penAt(item,last,true):undefined
  if(!last||p<=0){
    c.save()
    c.resetTransform()
    c.clearRect(0,0,c.canvas.width,c.canvas.height)
    c.restore()
    return last?penAt(item,letters[0]):undefined
  }
  const line=s.writeMode==='line_wipe'
  const groups=line?lines:s.writeMode==='word_by_word'?words:undefined
  const position=Math.max(0,p)*(groups?.length??letters.length)
  const index=Math.floor(position),fraction=position-index
  const group=groups?.[index]??[index]
  const first=letters[group[0]],end=letters[group[group.length-1]]
  const cursor=first.x+(end.right-first.x)*fraction
  const active=group.findIndex(i=>cursor<=letters[i].right)
  const selected=active<0?group.length-1:active
  const g=letters[group[selected]]
  const phase=Math.max(0,Math.min(1,(cursor-g.x)/Math.max(.01,g.right-g.x)))
  mask(c,item,data,first,line?cursor:first.x)
  if(!line)for(let i=0;i<selected;i++)traceLetter(c,item,letters[group[i]],s,1)
  if(line&&cursor<g.x)return {x:cursor,y:g.y+g.part.size*.65,lift:1}
  // Travel to the next letter with the nib off the paper. Lift a little
  // longer on a line break without connecting the end of one row to the next.
  const next=letters[group[selected]+1]
  if(next){
    const from=penAt(item,g,true),to=penAt(item,next)
    const gap=distance(from,to)
    if(gap>(s.penLiftThreshold??2)){
      const contact=g.row===next.row?.9:.75
      const tip=traceLetter(c,item,g,s,Math.min(1,phase/contact))
      if(phase<=contact)return tip
      const t=(phase-contact)/(1-contact)
      return {x:from.x+t*(to.x-from.x),y:from.y+t*(to.y-from.y),lift:Math.sin(t*Math.PI)}
    }
  }
  return traceLetter(c,item,g,s,phase)
}
