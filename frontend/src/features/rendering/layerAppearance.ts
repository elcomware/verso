import type { Layer } from '../layers/layers'
import { shadeInk, shadowValues } from '../layers/properties'
import { drawShape } from './shape'

type Context=CanvasRenderingContext2D
export function maskPath(c:Context,l:Layer,w:number,h:number) {
  c.beginPath()
  if(l.mask==='ellipse') c.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2)
  else if(l.mask==='leftHalf') c.ellipse(w,h/2,w,h/2,0,Math.PI/2,Math.PI*1.5)
  else if(l.mask==='rightHalf') c.ellipse(0,h/2,w,h/2,0,-Math.PI/2,Math.PI/2)
  else if(l.mask==='diamond') {
    c.moveTo(w/2,0);c.lineTo(w,h/2);c.lineTo(w/2,h);c.lineTo(0,h/2)
  } else c.roundRect(0,0,w,h,Math.min(w,h)*(l.mask==='round' ? .14 : (l.frameRadius??0)/100))
  c.closePath()
}

export function startFrame(c:Context,l:Layer,w:number,h:number) {
  c.save()
  if((l.frameRadius&&!l.mask) || (l.mask && l.framePaper)) {
    maskPath(c,l,w,h)
    c.clip()
  }
  if(l.framePaper) {
    c.fillStyle=l.framePaper
    c.fillRect(0,0,w,h)
  }
  if(l.mirrorX || l.mirrorY) {
    c.translate(l.mirrorX?w:0,l.mirrorY?h:0)
    c.scale(l.mirrorX?-1:1,l.mirrorY?-1:1)
  }
}

export function finishFrame(c:Context,l:Layer,w:number,h:number) {
  c.restore()
  if(!l.frameWidth)return
  const ink=l.frameInk??shadeInk
  if(l.mask) {
    c.save()
    maskPath(c,l,w,h)
    c.clip()
    const size=Math.min(w,h)*l.frameWidth/100
    c.lineWidth=size*2
    c.strokeStyle=ink
    if(l.frameStyle==='dashed')c.setLineDash([4*size,2*size])
    if(l.frameStyle==='dotted'){c.setLineDash([.001,3*size]);c.lineCap='round'}
    c.stroke()
    c.restore()
  } else drawShape(c,{id:'frame',kind:'box',cornerRadius:l.frameRadius,outlineOnly:true,strokeWidth:l.frameWidth,
    strokeInk:ink,strokeEdges:l.frameEdges,strokeStyle:l.frameStyle},w,h,ink)
}

// Composite the finished silhouette once. Individual glyphs, border segments
// and paths must not cast overlapping shadows or blend against each other.
export function isolateLayer(target:Context,l:Layer,w:number,h:number,force=false,outlineBleed=0) {
  if(!l.shadow && !l.blendMode && !force)return
  const m=target.getTransform()
  const scale=Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d))
  const bleed=l.kind==='text'?Math.max(l.field==='footer'?72:0,(l.size??60)*.6)+outlineBleed:1
  const width=w+2*bleed,height=h+2*bleed
  const ratio=Math.min(scale,4096/Math.max(width,height),Math.sqrt(12000000/(width*height)))
  const buffer=document.createElement('canvas')
  buffer.width=Math.ceil(width*ratio)
  buffer.height=Math.ceil(height*ratio)
  const c=buffer.getContext('2d')!
  c.scale(ratio,ratio)
  c.translate(bleed,bleed)
  return {c,finish(){
    if(l.blendMode)target.globalCompositeOperation=l.blendMode
    if(l.shadow){
      const shadow=shadowValues(l)
      target.shadowBlur=shadow.blur*scale
      target.shadowOffsetX=shadow.x*scale
      target.shadowOffsetY=shadow.y*scale
      target.shadowColor=(l.shadowInk??shadeInk)+Math.round(255*shadow.opacity).toString(16).padStart(2,'0')
    }
    target.drawImage(buffer,-bleed,-bleed,buffer.width/ratio,buffer.height/ratio)
    buffer.width=0
  }}
}
