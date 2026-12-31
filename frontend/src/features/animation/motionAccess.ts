import type { Layer } from '../layers/layers.ts'
import { motionKind } from './engine.ts'
import type { ObjectMotion } from './objectMotion.ts'
import type { Timing } from './timing.ts'

// These IDs are stable across languages. The catalogue defines tiers and
// parent gates. Never infer membership from a saved project's display names.
export const optionKey = (group:string, value:string) =>
  group + '.' + value.toLowerCase().replaceAll(/[^a-z0-9]+/g,'_')

export function handAccess(m:ObjectMotion,pose:'write'|'touch'|'erase') {
  const tool=pose==='write'?m.handAssetId??'marker':pose==='touch'?'hand':'eraser'
  return ['motion.hand','motion.tool.'+tool,'motion.side.'+(m.handSide??'right'),
    'motion.tone.'+(m.skinTone??'medium'),'motion.sleeve.'+(m.shortCuff?'short':'standard')]
}

// Evaluate the resulting animation, including implied defaults. This covers
// grouped drawings, pasted layers, imported paths and direct controls alike.
// Hidden settings retained when switching effects do not gate the new effect.
export function getMotionAccess(l:Layer):string[] {
  const m=l.motion
  if(!m)return l.entrance?['motion.entrance.'+l.entrance]:[]
  const kind=motionKind(l)
  const keys=['motion.enabled','motion.effect.'+kind]
  if(m.poses)keys.push('motion.keyframe','video.animation')
  if(m.exitEffect&&m.exitEffect!=='none'){
    keys.push('motion.exit.'+m.exitEffect)
    if(m.exitStart!==undefined)keys.push('motion.when.time')
  }
  if(m.afterPrevious)keys.push('motion.start.after')
  if(m.voiceoverAnchorId)keys.push('motion.start.cue','motion.cue')
  if(m.easingCurve)keys.push(optionKey('motion.easing',m.easingCurve))
  if(m.cameraAction)keys.push('motion.camera.'+m.cameraAction)
  if(kind==='draw_trace'){
    if(l.kind==='text'&&!m.glyphPaths&&!m.paths)keys.push('motion.writing.'+(m.writeMode??'character_by_character'))
    else {
      keys.push('motion.fill.'+(m.fillMode??'instant_pop'))
      if(m.lineCap)keys.push('motion.cap.'+m.lineCap)
      if(m.lineJoin)keys.push('motion.join.'+m.lineJoin)
      if(m.dashArray)keys.push('motion.pattern.'+(m.dashArray[0]===1?'dots':'dash'))
      if(m.strokeWidth)keys.push('motion.weight.custom')
      if(m.strokeOrder)keys.push('motion.sequence')
      if(m.reversePaths?.length)keys.push('motion.reverse')
    }
    if(m.paths||m.glyphPaths)keys.push('motion.strokes')
  }
  if((kind==='scribble_reveal'||(kind==='draw_trace'&&m.fillMode==='hand_scribble'))&&m.revealMaskPath)
    keys.push('motion.mask')
  if(m.entryDirection&&(m.presenterEnabled||kind==='hand_place'||kind==='hand_slide_in'))
    keys.push('motion.from.'+m.entryDirection)
  if(m.exitDirection&&(m.presenterEnabled||m.exitEffect==='slide_out'))keys.push('motion.to.'+m.exitDirection)
  if(m.presenterEnabled){
    if(kind==='draw_trace'||kind==='scribble_reveal')keys.push(...handAccess(m,'write'))
    if(kind==='hand_place'||kind==='hand_slide_in')keys.push(...handAccess(m,'touch'))
    if(m.exitEffect==='hand_erase')keys.push(...handAccess(m,'erase'))
  }
  return keys
}

// A plain still carries default timing even when the video editor is closed.
// Do not block an ordinary image, or read-only playback, for these defaults.
export function getSceneAccess(t?:Timing):string[] {
  const keys:string[]=[]
  if(!t)return keys
  if(t.effect!=='Still'&&t.effect!=='None'){
    keys.push(optionKey('motion.scene',t.effect),optionKey('motion.phase',t.phase),optionKey('motion.curve',t.ease))
  }
  if(t.keys.length)keys.push('motion.keyframe')
  if(t.roll)keys.push('video.roll')
  if(t.model)keys.push('video.stage')
  if(t.stage)keys.push(t.stage.setting==='illustrated'?'video.cast2d':'video.stage')
  if(t.wheel)keys.push('video.lesson')
  if(t.lesson)keys.push('video.lesson.'+t.lesson.topic)
  if(t.dissolve)keys.push('video.dissolve')
  if(t.speed!==1)keys.push('video.speed')
  if(t.crop)keys.push('video.crop')
  if(t.clipGain)keys.push('audio.clip')
  if(t.fps&&t.fps!==30)keys.push('video.fps.'+t.fps)
  for(const k of ['contrast','brightness','saturation'] as const)if(t[k]!==100)keys.push('video.'+k)
  return keys
}
