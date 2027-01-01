import { shadeInk } from '../layers/properties.ts'
import type { Layer } from '../layers/layers.ts'
import type { CSSProperties } from 'react'

type Outline = Pick<Layer,'textOutlineWidth'|'textOutlineInk'>
export const outlineStroke = (layer: Outline, size:number) => size*(layer.textOutlineWidth??0)/100
export const outlineInk = (layer: Outline) => layer.textOutlineInk??shadeInk

// Stroke the actual glyph path, not its text box. The caller then fills the
// run with its original rich-text colour, keeping counters and fill visible.
export function paintGlyphOutline(c:CanvasRenderingContext2D,l:Outline,size:number,text:string,x:number,y:number) {
  const width=outlineStroke(l,size)
  if(!(width>0))return
  c.save()
  c.lineWidth=width
  c.lineJoin='round'
  c.strokeStyle=outlineInk(l)
  c.strokeText(text,x,y)
  c.restore()
}

// em follows the actual font size of each inline run, including superscripts.
export function outlineCSS(layer:Outline): CSSProperties {
  return layer.textOutlineWidth ? {
    WebkitTextStrokeWidth:(layer.textOutlineWidth/100)+'em',
    WebkitTextStrokeColor:outlineInk(layer),
    paintOrder:'stroke fill',
  } : {}
}
