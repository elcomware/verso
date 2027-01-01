import { validObjectMotion, type ObjectMotion } from '../animation/objectMotion.ts'
import type { Layer } from './layers.ts'

// The same capabilities apply to toolbar, template, library and pasted objects.
export const capabilities = {
  text: ["frame","type","padding"],
  brand: ["frame","paper","mirror"],
  image: ["frame","paper","ratio","crop"],
  element: ["frame","mirror","ratio","vector"],
  line: ["mirror","line","stroke","ratio"],
  box: ["mirror","shape","stroke","ratio","finish"],
  ellipse: ["mirror","shape","stroke","ratio","finish"],
} as const
export type LayerKind = keyof typeof capabilities
type Capability = (typeof capabilities)[LayerKind][number]
export function supports(l:Pick<Layer,'kind'>, feature:Capability) {
  return (capabilities[l.kind] as readonly Capability[] | undefined)?.includes(feature) ?? false
}
export function canFinish(l:Layer) {
  return supports(l,'finish') && !l.decoration && !l.photoShade && l.id!=='wash'
}
export const strokeStyles = ["solid","dashed","dotted"] as const
export const lineCaps = ["flat","round","arrow","dot"] as const
export const textures = ["dots","grid","lines","diagonal","cross"] as const
export const shadowStyles = ["small","medium","large","custom"] as const
export const blends = ["multiply","screen","overlay","darken","lighten","soft-light","difference"] as const
export const entrances = ["fade","rise","slide","pop"] as const
export const shadows = {
  small:{x:0,y:3,blur:6,opacity:.2},
  medium:{x:0,y:9,blur:18,opacity:.25},
  large:{x:0,y:18,blur:36,opacity:.32},
}
export const shadeInk='#101828'
export function shadowValues(l:Layer) {
  if(l.shadow && l.shadow!=='custom') return shadows[l.shadow]
  return {x:l.shadowX??0,y:l.shadowY??9,blur:l.shadowBlur??18,opacity:l.shadowOpacity??.25}
}
// Insets are fractions of the box width, so type scales with its frame.
export type Padding = {top:number;right:number;bottom:number;left:number}
export type SizeLimits = Partial<Record<'minW'|'maxW'|'minH'|'maxH',number>>
export type LayerProperties = {
  motion?:ObjectMotion
  limits?:SizeLimits
  padding?: Padding
  strokeEdges?: number
  strokeStyle?: typeof strokeStyles[number]
  lineStart?: typeof lineCaps[number]
  lineEnd?: typeof lineCaps[number]
  gradientInk?: string
  gradientAngle?: number
  texture?: typeof textures[number]
  textureInk?: string
  textureOpacity?: number
  shadow?: typeof shadowStyles[number]
  shadowX?: number
  shadowY?: number
  shadowBlur?: number
  shadowOpacity?: number
  shadowInk?: string
  blendMode?: typeof blends[number]
  entrance?: typeof entrances[number]
  entranceDelay?: number
  entranceDuration?: number
  textOutlineWidth?: number
  textOutlineInk?: string
  frameWidth?: number
  frameInk?: string
  frameRadius?: number
  frameStyle?: typeof strokeStyles[number]
  frameEdges?: number
  framePaper?: string
  lockRatio?: boolean
  mirrorX?: boolean
  mirrorY?: boolean
}
export function validProperties(l:Layer) {
  if(l.motion!==undefined&&!validObjectMotion(l.motion,l.kind))return false
  if(l.limits!==undefined) {
    const r=l.limits
    if(!r||!Object.keys(r).length||Object.keys(r).some(k=>!['minW','maxW','minH','maxH'].includes(k)))return false
    for(const [min,max,defaultMin] of [[r.minW,r.maxW,.01],[r.minH,r.maxH,.001]] as const) {
      if(min!==undefined&&(!Number.isFinite(min)||min<defaultMin||min>1))return false
      if(max!==undefined&&(!Number.isFinite(max)||max<(min??defaultMin)||max>1))return false
    }
  }
  const p=l.padding
  if (p!==undefined && (!supports(l,'padding') || !p || Object.keys(p).length!==4 ||
    ![p.left,p.top,p.bottom,p.right].every(n=>Number.isFinite(n)&&n>=0&&n<=.4))) return false
  if (l.strokeEdges!==undefined && !(Number.isInteger(l.strokeEdges) && l.strokeEdges>=1 && l.strokeEdges<=15)) return false
  if (!supports(l,'shape') && [l.strokeEdges].some(v=>v!==undefined)) return false
  if (l.strokeStyle!==undefined && !(strokeStyles.includes(l.strokeStyle))) return false
  if (!supports(l,'stroke') && [l.strokeStyle].some(v=>v!==undefined)) return false
  if (l.lineStart!==undefined && !(lineCaps.includes(l.lineStart))) return false
  if (l.lineEnd!==undefined && !(lineCaps.includes(l.lineEnd))) return false
  if (!supports(l,'line') && [l.lineStart,l.lineEnd].some(v=>v!==undefined)) return false
  if (l.gradientInk!==undefined && !(typeof l.gradientInk==='string' && /^#[0-9a-f]{6}$/i.test(l.gradientInk))) return false
  if (l.gradientAngle!==undefined && !(Number.isFinite(l.gradientAngle) && l.gradientAngle>=-180 && l.gradientAngle<=180)) return false
  if (l.texture!==undefined && !(textures.includes(l.texture))) return false
  if (l.textureInk!==undefined && !(typeof l.textureInk==='string' && /^#[0-9a-f]{6}$/i.test(l.textureInk))) return false
  if (l.textureOpacity!==undefined && !(Number.isFinite(l.textureOpacity) && l.textureOpacity>=0 && l.textureOpacity<=1)) return false
  if (!canFinish(l) && [l.gradientInk,l.gradientAngle,l.texture,l.textureInk,l.textureOpacity].some(v=>v!==undefined)) return false
  if (l.shadow!==undefined && !(shadowStyles.includes(l.shadow))) return false
  if (l.shadowX!==undefined && !(Number.isFinite(l.shadowX) && l.shadowX>=-150 && l.shadowX<=150)) return false
  if (l.shadowY!==undefined && !(Number.isFinite(l.shadowY) && l.shadowY>=-150 && l.shadowY<=150)) return false
  if (l.shadowBlur!==undefined && !(Number.isFinite(l.shadowBlur) && l.shadowBlur>=0 && l.shadowBlur<=100)) return false
  if (l.shadowOpacity!==undefined && !(Number.isFinite(l.shadowOpacity) && l.shadowOpacity>=0 && l.shadowOpacity<=1)) return false
  if (l.shadowInk!==undefined && !(typeof l.shadowInk==='string' && /^#[0-9a-f]{6}$/i.test(l.shadowInk))) return false
  if (l.blendMode!==undefined && !(blends.includes(l.blendMode))) return false
  if (l.entrance!==undefined && !(entrances.includes(l.entrance))) return false
  if (l.entranceDelay!==undefined && !(Number.isFinite(l.entranceDelay) && l.entranceDelay>=0 && l.entranceDelay<=60000)) return false
  if (l.entranceDuration!==undefined && !(Number.isFinite(l.entranceDuration) && l.entranceDuration>=50 && l.entranceDuration<=10000)) return false
  if (l.kind!=='text' && (l.textOutlineWidth!==undefined||l.textOutlineInk!==undefined)) return false
  if (l.textOutlineWidth!==undefined && !(Number.isFinite(l.textOutlineWidth) && l.textOutlineWidth>=0 && l.textOutlineWidth<=30)) return false
  if (l.textOutlineInk!==undefined && !(typeof l.textOutlineInk==='string' && /^#[0-9a-f]{6}$/i.test(l.textOutlineInk))) return false
  if (l.frameWidth!==undefined && !(Number.isFinite(l.frameWidth) && l.frameWidth>=0 && l.frameWidth<=50)) return false
  if (l.frameInk!==undefined && !(typeof l.frameInk==='string' && /^#[0-9a-f]{6}$/i.test(l.frameInk))) return false
  if (l.frameRadius!==undefined && !(Number.isFinite(l.frameRadius) && l.frameRadius>=0 && l.frameRadius<=50)) return false
  if (l.frameStyle!==undefined && !(strokeStyles.includes(l.frameStyle))) return false
  if (l.frameEdges!==undefined && !(Number.isInteger(l.frameEdges) && l.frameEdges>=1 && l.frameEdges<=15)) return false
  if (!supports(l,'frame') && [l.frameWidth,l.frameInk,l.frameRadius,l.frameStyle,l.frameEdges].some(v=>v!==undefined)) return false
  if (l.framePaper!==undefined && !(typeof l.framePaper==='string' && /^#[0-9a-f]{6}$/i.test(l.framePaper))) return false
  if (!supports(l,'paper') && [l.framePaper].some(v=>v!==undefined)) return false
  if (l.lockRatio!==undefined && !(typeof l.lockRatio==='boolean')) return false
  if (!supports(l,'ratio') && [l.lockRatio].some(v=>v!==undefined)) return false
  if (l.mirrorX!==undefined && !(typeof l.mirrorX==='boolean')) return false
  if (l.mirrorY!==undefined && !(typeof l.mirrorY==='boolean')) return false
  if (!supports(l,'mirror') && [l.mirrorX,l.mirrorY].some(v=>v!==undefined)) return false
  return true
}
