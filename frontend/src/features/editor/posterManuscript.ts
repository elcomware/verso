import {stack,type Layer} from '../layers/layers.ts'
import type {Page} from '../projects/model.ts'

export function writingDivider(layer:Layer,dividerNames:readonly string[]) {
  return layer.kind==='line'&&(layer.id.startsWith('divider-')||!!layer.name&&dividerNames.includes(layer.name))
}

// Write still shows inline media, all text and writing dividers in their
// real order. Full-page image frames and other visual-only objects belong
// in a compact selectable Design disclosure, not before the manuscript.
export function posterVisualLayers(page:Page,dividerNames:readonly string[]) {
  return stack(page).filter(l=>{
    if(l.hidden||l.kind==='text'||writingDivider(l,dividerNames))return false
    if(l.kind==='brand')return page.logo!=='none'
    if(l.kind==='image')return l.x!==undefined&&l.y!==undefined&&
      l.x<=.02&&l.y<=.02&&(l.w??0)>=.96&&(l.h??0)>=.96
    return true
  })
}
