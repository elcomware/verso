import { pageForSize } from '../projects/copyVariants'
import { formatInfo, type Page, type Locale, type Format } from '../projects/model'
import { paint } from './render'

// Keep a freeform illustration, including rotated groups, in its own coordinate
// system. Paint at the destination resolution, then centre on the paper colour.
// The destination's copy overrides still apply. Watermarks are applied later
// at output resolution. This never writes back to the source project.
export async function paintSize(canvas:HTMLCanvasElement, page:Page, size:Format, lang:Locale, scale=1, fitFrom?:Format, transparent=false) {
  if(!fitFrom || fitFrom===size)return paint(canvas,page,size,lang,scale,0,'',transparent?'transparent':false)
  const [sw,sh]=formatInfo(fitFrom)
  const [w,h]=formatInfo(size)
  const source=document.createElement('canvas')
  try{
    canvas.width=Math.max(1,Math.round(w*scale))
    canvas.height=Math.max(1,Math.round(h*scale))
    const factor=Math.min(canvas.width/sw,canvas.height/sh)
    const local=pageForSize(page,size)
    // Prevent compose() from re-applying the old size's text.
    const overflow=await paint(source,{...local,copyOverrides:undefined},fitFrom,lang,factor)
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle=page.fill ?? (page.light ? page.brand?.paper ?? '#ffffff' : page.brand?.ink ?? '#101820')
    ctx.fillRect(0,0,canvas.width,canvas.height)
    if(source.width&&source.height)
      ctx.drawImage(source,Math.floor((canvas.width-source.width)/2),Math.floor((canvas.height-source.height)/2))
    return overflow
  }finally{source.width=0}
}
