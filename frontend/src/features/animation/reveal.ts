import type { Item } from '../rendering/scene'
import { objectFrame, type FrameLayer, type Sample } from './engine'
import { traceInk, type InkTip } from './strokePaths'
import { measurePath,strokeTo,type InkContour } from './strokeMeasure'
import { writeText } from './glyphs'
import type { ObjectMotion } from './objectMotion'
import type { Presenter } from './presenter'
import { handTransitMs, handOffset, travel } from './handMotion'
type Context=CanvasRenderingContext2D

// Alternate diagonal passes of a round brush across the complete frame.
const masks=new Map<string,InkContour[]>()
function sweep(w:number,h:number,width:number,custom?:string) {
  const key=[w,h,width,custom].join(':')
  const cached=masks.get(key)
  if(cached)return cached
  let lines:InkContour[]
  if(custom)lines=measurePath(custom,{x:0,y:0,width:1000,height:1000},w,h)
  else {
    const n=Math.max(1,Math.ceil((w+h)/(width*.85)))
    const points:{x:number;y:number}[]=[]
    let length=0
    for(let i=0;i<=n;i++) {
      const d=(w+h)*i/n
      const a={x:Math.max(0,d-h),y:Math.min(h,d)},b={x:Math.min(w,d),y:Math.max(0,d-w)}
      for(const point of i%2?[a,b]:[b,a]){
        const prev=points.at(-1)
        if(prev)length+=Math.hypot(point.x-prev.x,point.y-prev.y)
        points.push(point)
      }
    }
    lines=[{points,length}]
  }
  if(masks.size>=24)masks.delete(masks.keys().next().value!)
  masks.set(key,lines)
  return lines
}
function mirror(c:Context,item:Item){
  const {l,w,h}=item
  if(l.mirrorX||l.mirrorY){
    c.translate(l.mirrorX?w:0,l.mirrorY?h:0)
    c.scale(l.mirrorX?-1:1,l.mirrorY?-1:1)
  }
}
function point(item:Item,tip:InkTip){
  return {...tip,x:item.l.mirrorX?item.w-tip.x:tip.x,y:item.l.mirrorY?item.h-tip.y:tip.y}
}
function mask(c:Context,it:Item,s:ObjectMotion,p:number,erase=false) {
  const paths=sweep(it.w,it.h,s.revealBrushWidth??50,erase?undefined:s.revealMaskPath)
  const paper=document.createElement('canvas')
  paper.width=c.canvas.width;paper.height=c.canvas.height
  const brush=paper.getContext('2d')!
  brush.setTransform(c.getTransform())
  mirror(brush,it)
  brush.lineWidth=s.revealBrushWidth??50
  brush.lineJoin=brush.lineCap='round'
  let travel=paths.reduce((sum,path)=>sum+path.length,0)*p
  let pos:InkTip={x:0,y:0}
  for(const path of paths){
    pos=strokeTo(brush,path,travel,false)
    if(travel<=path.length)break
    travel-=path.length
  }
  c.save()
  c.resetTransform()
  c.globalCompositeOperation=erase?'destination-out':'destination-in'
  c.drawImage(paper,0,0)
  c.restore()
  paper.width=0
  return point(it,pos)
}
function attenuate(c:Context,alpha:number) {
  c.save()
  c.resetTransform()
  c.globalAlpha=alpha
  c.globalCompositeOperation='destination-in'
  c.fillStyle='#000'
  c.fillRect(0,0,c.canvas.width,c.canvas.height)
  c.restore()
}

// Apply the reveal on an isolated object so erasing never affects its siblings.
function develop(c:Context,it:Item,f:Sample):InkTip|undefined {
  const {l,w,h}=it,s=l.motion!
  const {kind,draw,fill,out}=f
  let tip:InkTip|undefined
  const writing=l.kind==='text'&&!s.glyphPaths?.length&&!s.paths?.length
  if(kind==='draw_trace'&&writing){
    if(draw<1||s.presenterEnabled)tip=writeText(c,it,s,draw)
  }else if(kind==='draw_trace'&&(fill<1||s.presenterEnabled)){
    const colouring=fill>0&&s.fillMode==='hand_scribble'
    if(colouring&&fill<1)tip=mask(c,it,s,fill)
    else if(colouring)tip=point(it,sweep(w,h,s.revealBrushWidth??50,s.revealMaskPath).at(-1)?.points.at(-1)??{x:w,y:h})
    else if(fill<1)attenuate(c,fill)
    if(!colouring||fill<1){
      c.save()
      mirror(c,it)
      if(colouring)c.globalCompositeOperation='destination-over'
      else c.globalAlpha=1-fill
      const end=traceInk(c,it,s,draw)
      if(!tip&&end)tip=point(it,end)
      c.restore()
    }
  }else if(kind==='scribble_reveal'&&(draw<1||s.presenterEnabled)){
    tip=draw<1?mask(c,it,s,draw):point(it,sweep(w,h,s.revealBrushWidth??50,s.revealMaskPath).at(-1)?.points.at(-1)??{x:w,y:h})
  }else if(kind==='hand_slide_in'||kind==='hand_place'){
    tip={x:w*(kind==='hand_slide_in'?(s.handSide==='left'?.15:.85):.5),y:h*.45}
  }
  if(s.exitEffect==='hand_erase'&&out>0)tip=mask(c,it,s,out,true)
  return tip
}

export function transformObject(c:Context,item:Item,f:Sample,w:number,h:number) {
  const s=item.l.motion!,left=1-f.draw
  if(f.kind==='fade'||f.kind==='rise'||f.kind==='pop'||f.kind==='slide')c.globalAlpha*=f.draw
  if(f.kind==='rise')c.translate(0,Math.min(120,item.h*.65)*left)
  if(f.kind==='slide')c.translate(-Math.min(180,item.w)*left,0)
  if(s.exitEffect==='fade_out')c.globalAlpha*=1-f.out
  if(s.exitEffect==='slide_out') {
    const end=travel(s.exitDirection??'left')
    c.translate(f.out*end.x*(w+item.w),f.out*end.y*(h+item.h))
  }
  const scale=f.kind==='pop'?.65+.35*f.draw:f.kind==='hand_place'?1+.2*left:1
  const ax=(s.anchorX??.5)*item.w,ay=(s.anchorY??.5)*item.h
  c.translate(ax,ay)
  const sx=s.scaleX??1,sy=s.scaleY??1
  c.scale(sx,sy)
  if(left>0&&(f.kind==='hand_slide_in'||f.kind==='hand_place')){
    // Travel with the object from the closest screen edge, accounting
    // for its rotated bounds and the current camera. Choose the route
    // from the resting position so the placement zoom cannot flip it.
    const m=c.getTransform()
    const centre=m.transformPoint({x:item.w/2-ax,y:item.h/2-ay})
    const {width,height}=c.canvas
    const distance=f.kind==='hand_place'?left*left:left
    const dx=(Math.abs(m.a)*item.w+Math.abs(m.c)*item.h)*scale/2
    const dy=(Math.abs(m.b)*item.w+Math.abs(m.d)*item.h)*scale/2
    const offset=handOffset(centre,width,height,s.handSide,s.entryDirection,{x:dx,y:dy})
    m.e+=distance*(offset.x+(centre.x-m.e)*(1-scale))
    m.f+=distance*(offset.y+(centre.y-m.f)*(1-scale))
    c.setTransform(m)
  }
  c.scale(scale,scale)
  c.translate(-ax,-ay)
  if(f.out>0&&s.exitEffect==='wipe_left'){
    c.beginPath()
    c.rect(-item.w,-item.h,item.w*(2-f.out),item.h*3)
    c.clip()
  }
}
function eraserActive(f:Sample,s:ObjectMotion) {
  // Allow the drawing tool to withdraw before bringing in the eraser.
  const lead=s.presenterEnabled&&f.exit-f.filled>=2*handTransitMs?handTransitMs:0
  return s.exitEffect==='hand_erase'&&f.time>=f.exit-lead
}

export function needsSurface(f:Sample,s:ObjectMotion){
  return ((f.kind==='draw_trace'||f.kind==='scribble_reveal')&&
    ((s.presenterEnabled&&f.time<f.filled+handTransitMs)||f.fill<1||f.draw<1))||
    eraserActive(f,s)
}
export function presenterAt(target:Context,c:Context,it:Item):Presenter|undefined{
  const f=(it.l as FrameLayer)[objectFrame]!,s=it.l.motion!
  const erase=eraserActive(f,s)
  const drawn=erase&&f.out===1?point(it,{x:it.w,y:it.h}):develop(c,it,f)
  const t=erase&&f.out===0?point(it,{x:0,y:0}):drawn
  if(!s.presenterEnabled||!t)return
  const tip=target.getTransform().transformPoint(t)
  const activeUntil=erase?f.stop:s.fillMode==='hand_scribble'?f.filled:f.end
  if(f.time>=activeUntil+handTransitMs)return
  return {tip:{x:tip.x,y:tip.y,lift:t.lift},settings:s,frame:f,erase,activeUntil,group:it.l.ancestors?.[0]?.id??it.l.folderId}
}
