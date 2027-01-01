import type { Rights } from '../creative/access.ts'
import { pathOf } from './folderTree.ts'
import type { Emphasis, Layer, Span } from './layers.ts'
import { shadowValues } from './properties.ts'

// Only the fields edited by the action are billable. Existing artwork, copy,
// animation, library provenance and unchanged formatting do not gate movement.
const properties = [
  'name', 'angle', 'opacity', 'lockRatio', 'mirrorX', 'mirrorY', 'limits', 'padding',
  'leading', 'align', 'textOutlineWidth', 'textOutlineInk', 'textBackground', 'blendMode', 'elementPaper', 'elementPalette',
  'gradientInk', 'gradientAngle', 'texture', 'textureInk', 'textureOpacity',
  'cornerRadius', 'strokeWidth', 'strokeInk', 'outlineOnly', 'strokeEdges', 'strokeStyle',
  'lineStart', 'lineEnd', 'frameWidth', 'frameInk', 'frameRadius', 'frameStyle',
  'frameEdges', 'framePaper', 'shadow', 'shadowInk', 'photo', 'photoFit', 'mask',
  'flipX', 'flipY', 'trim', 'feather', 'cropX', 'cropY', 'zoom',
] as const satisfies readonly (keyof Layer)[]
const styles = [
  'bold','italic','underline','strike','highlight','ink','scale','typeface','script',
] as const satisfies readonly (keyof Emphasis)[]

// Insets, crop boxes, colour maps and limits are flat records. A deep copy or
// a different property order during a save is not an edit.
function same(a:unknown,b:unknown){
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
  return Object.keys(a).length===Object.keys(b).length&&
    Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&Reflect.get(b,k)===v)
}

function styleKey(before:Emphasis,after:Emphasis,rights:Rights){
  for(const prop of styles){
    if(before[prop]===after[prop])continue
    const key='layer.'+(prop==='typeface'?'font':prop==='script'?
      ((after.script??before.script)==='sub'?'subscript':'superscript'):prop)
    if(!rights.enabled(key))return key
  }
}

// Walk run boundaries, not characters. A selection can split one bold span
// into three pieces when only the middle word changes colour.
function rangeKey(before:Span[],after:Span[],rights:Rights){
  let a=0,b=0,at=0
  while(a<before.length||b<after.length){
    const left=before[a],right=after[b]
    const key=styleKey(left?.from<=at?left:{},right?.from<=at?right:{},rights)
    if(key)return key
    at=Math.min(left?.from>at?left.from:left?.to??Infinity,right?.from>at?right.from:right?.to??Infinity)
    if(left?.to<=at)a++
    if(right?.to<=at)b++
  }
}

export function blockedEditKey(prev:Layer,next:Layer,rights:Rights):string|undefined {
  if(prev===next)return
  const denied=(id:string)=>!rights.enabled('layer.'+id)
  if(!!prev.locked!==!!next.locked&&denied('lock'))return 'layer.lock'
  if(!!prev.hidden!==!!next.hidden&&denied('visibility'))return 'layer.visibility'
  if(prev.folderId!==next.folderId||prev.folderName!==next.folderName||prev.ancestors!==next.ancestors){
    const before=pathOf(prev),after=pathOf(next)
    if(before.some(f=>!after.some(g=>g.id===f.id))&&denied('ungroup'))return 'layer.ungroup'
    if(after.some(f=>!before.some(g=>g.id===f.id))&&denied('group'))return 'layer.group'
    if(after.some(f=>before.some(g=>g.id===f.id&&g.name!==f.name))&&denied('groupName'))return 'layer.groupName'
  }
  // Dragging a resize handle can re-anchor a layer and scale its typography.
  const resized=prev.w!==next.w||prev.h!==next.h
  if(resized&&denied('resize'))return 'layer.resize'
  if(!resized&&(prev.x!==next.x||prev.y!==next.y)&&denied('move'))return 'layer.move'
  if(!resized&&prev.size!==next.size&&denied('size'))return 'layer.size'
  if(!resized&&prev.tracking!==next.tracking&&denied('tracking'))return 'layer.tracking'
  if(prev.face!==next.face&&denied('font'))return 'layer.font'
  for(const prop of properties){
    if(!same(prev[prop],next[prop])&&denied(prop))return 'layer.'+prop
  }
  if(next.shadow==='custom'){
    const before=shadowValues(prev),after=shadowValues(next)
    for(const [field,key] of [['x','shadowX'],['y','shadowY'],['blur','shadowBlur'],['opacity','shadowOpacity']] as const){
      if(before[field]!==after[field]&&denied(key))return 'layer.'+key
    }
  }
  const key=styleKey(prev,next,rights)
  if(key)return key
  if(prev.runs===next.runs)return
  for(const lang of ['en','fr'] as const){
    // Inserting, deleting or correcting words shifts existing styles with
    // the text. Page-bound fields supply their resolved copy at this boundary.
    if(prev[lang]!==next[lang]||prev.runs?.[lang]===next.runs?.[lang])continue
    const blocked=rangeKey(prev.runs?.[lang]??[],next.runs?.[lang]??[],rights)
    if(blocked)return blocked
  }
}
