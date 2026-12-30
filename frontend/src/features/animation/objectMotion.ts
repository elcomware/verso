import {validPoses,type Pose} from './poses.ts'
import type { LayerKind } from '../layers/properties.ts'
import { validMotionPath } from './motionPath.ts'

// Times use milliseconds. Coordinates in motion paths use a 1000 × 1000
// local box. The paths describe the reveal, never replacement artwork.
export type MotionDirection = 'bottom_right'|'bottom_left'|'top'|'right'|'left'|'bottom'
export type ObjectMotion = {
  poses?:Pose[]
  startTime?:number
  clipOffset?:number
  afterPrevious?:boolean
  drawDuration?:number
  pauseAfter?:number
  voiceoverAnchorId?:number
  easingCurve?:'linear'|'easeInOutQuad'
  exitEffect?:'none'|'hand_erase'|'fade_out'|'slide_out'|'wipe_left'
  exitDuration?:number
  exitStart?:number
  interactionType?:'draw_trace'|'scribble_reveal'|'hand_slide_in'|'hand_place'|'show'|'fade'|'rise'|'slide'|'pop'
  presenterEnabled?:boolean
  handAssetId?:'marker'|'chalk'|'stylus'|'hand'|'pen'
  shortCuff?:boolean
  handSide?:'left'|'right'
  handSize?:number // Percent of the nominal presenter size.
  skinTone?:'light'|'medium'|'dark'
  toolTipX?:number
  toolTipY?:number
  entryDirection?:MotionDirection
  exitDirection?:MotionDirection
  handJitter?:number
  jitterHz?:number
  cameraAction?:'hold'|'pan_to_object'|'zoom_to_fit'|'zoom_out_scene'
  cameraTransitionDuration?:number
  cameraPadding?:number
  anchorX?:number
  anchorY?:number
  scaleX?:number
  scaleY?:number
  paths?:string[]
  glyphPaths?:string[]
  strokeOrder?:number[]
  reversePaths?:number[]
  strokeWidth?:number
  strokeColor?:string
  lineCap?:'round'|'butt'|'square'
  lineJoin?:'round'|'bevel'|'miter'
  dashArray?:number[]
  penLiftThreshold?:number
  fillMode?:'none'|'instant_pop'|'fade_in'|'hand_scribble'
  fillDelay?:number
  fillDuration?:number
  revealMaskPath?:string
  revealBrushWidth?:number
  writeMode?:'character_by_character'|'word_by_word'|'line_wipe'
}

const range=(low:number,high:number)=>(v:number)=>Number.isFinite(v)&&v>=low&&v<=high
const flag=(v:boolean)=>typeof v==='boolean'
const oneOf=(...choices:string[])=>(s:string)=>choices.includes(s)
const direction=oneOf('bottom_right','bottom_left','top','right','left','bottom')
const scale=(v:number)=>range(-8,8)(v)&&Math.abs(v)>=.01
const maxPaths=256
const paths=(values:string[])=>Array.isArray(values)&&values.length>0&&values.length<=maxPaths&&
  Array.from(values).every(validMotionPath)
const indices=(values:number[])=>Array.isArray(values)&&values.length<=maxPaths&&
  new Set(values).size===values.length&&Array.from(values).every(n=>Number.isInteger(n)&&n>=0&&n<maxPaths)
type Rules={ [K in keyof ObjectMotion]-?:(value:NonNullable<ObjectMotion[K]>)=>boolean }
const rules:Rules={
  poses:validPoses,
  startTime:range(0,300000),clipOffset:range(0,300000),afterPrevious:flag,drawDuration:range(50,60000),pauseAfter:range(0,60000),
  voiceoverAnchorId:n=>Number.isInteger(n)&&n>=1&&n<=500,easingCurve:oneOf('linear','easeInOutQuad'),
  exitEffect:oneOf('none','hand_erase','fade_out','slide_out','wipe_left'),
  exitDuration:range(50,60000),exitStart:range(0,300000),
  interactionType:oneOf('draw_trace','scribble_reveal','hand_slide_in','hand_place','show','fade','rise','slide','pop'),
  presenterEnabled:flag,handAssetId:oneOf('marker','chalk','stylus','hand','pen'),
  shortCuff:flag,handSide:oneOf('left','right'),handSize:range(60,140),
  skinTone:oneOf('light','medium','dark'),toolTipX:range(-500,500),toolTipY:range(-500,500),
  entryDirection:direction,exitDirection:direction,handJitter:range(0,10),jitterHz:range(0,20),
  cameraAction:oneOf('hold','pan_to_object','zoom_to_fit','zoom_out_scene'),
  cameraTransitionDuration:range(0,60000),cameraPadding:range(0,500),
  anchorX:range(0,1),anchorY:range(0,1),scaleX:scale,scaleY:scale,
  paths,glyphPaths:paths,strokeOrder:indices,reversePaths:indices,
  strokeWidth:range(.1,100),strokeColor:s=>typeof s==='string'&&/^#[a-f0-9]{6}$/i.test(s),
  lineCap:oneOf('round','butt','square'),lineJoin:oneOf('round','bevel','miter'),
  dashArray:a=>Array.isArray(a)&&a.length>0&&a.length<=32&&Array.from(a).every(n=>Number.isFinite(n)&&n>0&&n<=500),
  penLiftThreshold:range(0,500),fillMode:oneOf('none','instant_pop','fade_in','hand_scribble'),
  fillDelay:range(0,60000),fillDuration:range(0,60000),revealMaskPath:validMotionPath,
  revealBrushWidth:range(1,1500),writeMode:oneOf('character_by_character','word_by_word','line_wipe'),
}

export function validObjectMotion(s:ObjectMotion,kind:LayerKind):boolean{
  if(!s||typeof s!=='object'||Array.isArray(s))return false
  for(const [key,value] of Object.entries(s)){
    if(!Object.hasOwn(rules,key))return false
    const test=rules[key as keyof Rules] as (value:unknown)=>boolean
    if(value!==undefined&&!test(value))return false
  }
  const count=(kind==='text'?s.glyphPaths:undefined)?.length??s.paths?.length??s.glyphPaths?.length??maxPaths
  if(s.strokeOrder?.some(i=>i>=count)||s.reversePaths?.some(i=>i>=count))return false
  const all=[...s.paths??[],...s.glyphPaths??[]]
  return all.length<=maxPaths&&all.reduce((size,p)=>size+p.length,s.revealMaskPath?.length??0)<=65536
}
