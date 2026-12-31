import type { PhotoTone } from '../layers/photoTone.ts'

// Build three small transfer curves once per draw. Work in the already sized
// photo buffer so masked pixels, underlying layers and source bytes are safe.
export function toneCurves(tone:PhotoTone) {
  const red=new Uint8ClampedArray(256),green=new Uint8ClampedArray(256),blue=new Uint8ClampedArray(256)
  const exposure=2**(tone.exposure/100)
  const contrast=2**(tone.contrast/100)
  for(let i=0;i<256;i++){
    const value=i/255
    const light=value*value
    const dark=(1-value)*(1-value)
    const correction=(tone.highlights*light+tone.shadows*dark)*.004
    const output=((value*exposure+correction-.5)*contrast+.5)*255
    const warmth=tone.warmth*value*(1-value)*1.6
    red[i]=output+warmth
    green[i]=output
    blue[i]=output-warmth
  }
  return {red,green,blue}
}

export function applyPhotoTone(context:CanvasRenderingContext2D,tone:PhotoTone){
  const {red,green,blue}=toneCurves(tone)
  const {width,height}=context.canvas
  // A tall poster should not require another full-resolution RGBA buffer.
  for(let y=0;y<height;y+=128){
    const strip=context.getImageData(0,y,width,Math.min(128,height-y))
    const {data}=strip
    for(let n=0;n<data.length;n+=4){
      if(!data[n+3])continue
      data[n]=red[data[n]]
      data[n+1]=green[data[n+1]]
      data[n+2]=blue[data[n+2]]
    }
    context.putImageData(strip,0,y)
  }
}
