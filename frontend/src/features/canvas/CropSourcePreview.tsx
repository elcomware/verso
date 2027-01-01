import {useLayoutEffect,useRef} from 'react'
import type {Item} from '../rendering/scene'
import {photoSourceWindow} from './geometry'

// Live-only source context. The normal composed bitmap underneath still owns
// masks, tone, feather, opacity, blending and the final crop. Never paint any
// of this overlay inside the visible crop or include it in project/output data.
export function CropSourcePreview({item,source,pageWidth,pageHeight,scale}:{
  item:Item; source:HTMLImageElement; pageWidth:number;pageHeight:number;scale:number
}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const target=canvas.current
    if(!target)return
    const density=Math.min(1,Math.max(.01,scale*window.devicePixelRatio),2048/Math.max(pageWidth,pageHeight))
    target.width=Math.max(1,Math.ceil(pageWidth*density))
    target.height=Math.max(1,Math.ceil(pageHeight*density))
    const c=target.getContext('2d')
    if(!c)return
    const {x,y,w,h,l}=item
    const {sx,sy,scale:sourceScale}=photoSourceWindow(item,source)
    const sourceX=-sx*sourceScale,sourceY=-sy*sourceScale
    const sourceW=source.width*sourceScale,sourceH=source.height*sourceScale
    c.scale(target.width/pageWidth,target.height/pageHeight)
    c.translate(x+w/2,y+h/2)
    c.rotate((l.angle??0)*Math.PI/180)
    c.translate(-w/2,-h/2)
    c.translate(l.flipX?w:0,l.flipY?h:0)
    c.scale(l.flipX?-1:1,l.flipY?-1:1)
    c.beginPath()
    c.rect(sourceX,sourceY,sourceW,sourceH)
    c.rect(0,0,w,h)
    c.clip('evenodd')
    c.drawImage(source,sourceX,sourceY,sourceW,sourceH)
    return ()=>{target.width=0}
  },[item,source,pageWidth,pageHeight,scale])
  return <canvas ref={canvas} className="crop-source-preview" aria-hidden="true"
    style={{position:'absolute',inset:0,width:pageWidth,height:pageHeight,pointerEvents:'none'}}/>
}
