import { solo } from '../characters/parts.ts'
import { actionsForPresenter, isDepthWalk, type CastStyle, type Stage } from './validateStage.ts'

// Shared by the inspector swatches and the rendered mesh materials.
export const skinTones = {deep:0x9e5136, warm:0xd58455, light:0xf6b78c}
export const outfits = {teal:0x137e80, coral:0xdf5949, gold:0xf49a24, navy:0x304679}

export type Slot = 'pip' | 'nori'
export type Model = NonNullable<Stage['pipModel']>
export const slots = ['pip', 'nori'] as const

// The original lighthouse scenes used the action itself to hide an actor.
// Keep those saved scenes intact until the creator selects another model.
export function cast(stage: Stage, slot: Slot): Model {
  return stage[slot] === 'hide' ? 'hidden' : stage[`${slot}Model`] ?? 'robot'
}
export function visibleCast(stage: Stage) {
  return stage.setting === 'coast' ? [] : slots.filter(id => cast(stage, id) !== 'hidden')
}

export function cameraAvailable(stage: Stage, camera: NonNullable<Stage['camera']>) {
  if (camera === 'pip' || camera === 'nori') return visibleCast(stage).includes(camera)
  if (stage.setting==='illustrated') return camera==='wide'||camera==='pair'
  if (camera === 'gears') return stage.setting !== 'studio' && stage.setting !== 'coast'
  if (camera === 'lantern') return stage.setting !== 'studio'
  return true
}

// Keep full resolution and look-ahead during playback. Only an explicit
// edit to speech or a change to a legacy renderer needs local samples.
export function localVoice(stage:Stage,duration=86400):Stage{
  const {voiceStart,...next}=stage
  if(voiceStart===undefined)return next
  const start=stage.talkFrom??0,end=stage.talkUntil??duration
  const local=(value:number)=>Math.min(duration,Math.max(0,value-voiceStart))
  next.talkFrom=local(start)
  next.talkUntil=local(end)
  if(stage.speechCurve){
    const last=stage.speechCurve.length-1
    const sample=(value:number)=>Math.min(last,Math.max(0,Math.round(last*(value-start)/Math.max(.001,end-start))))
    const a=sample(voiceStart),b=sample(voiceStart+duration)
    for(const key of ['speechCurve','speechShape','speechArticulation'] as const){
      if(stage[key])next[key]=stage[key].slice(a,b+1)
    }
  }
  return next
}

type VoiceCue=Pick<Stage,'talkFrom'|'talkUntil'|'speechCurve'|'speechShape'|'speechArticulation'>
export function matchVoice(stage:Stage,cue:VoiceCue):Stage{
  const {voiceStart,talkFrom,talkUntil,speechCurve,speechShape,speechArticulation,...body}=stage
  return {...body,...cue}
}

function restart(stage:Stage):Stage{
  const {takeStart,takeDuration,...next}=stage
  return next
}
export function setPresenterAction(stage:Stage,pip:NonNullable<Stage['pip']>):Stage{
  const next=restart(stage)
  next.pip=pip
  if(pip==='walk'||pip==='turn')next.camera='wide'
  if(isDepthWalk(pip)){
    next.camera='wide'
    next.move='still'
  }
  return next
}

export function setCast(stage: Stage, slot: Slot, model: Model): Stage {
  const source=slot==='pip'&&stage.castStyle==='body'?localVoice(restart(stage)):stage
  const next: Stage = { ...source, [`${slot}Model`]: model }
  delete next[`${slot}Look`]
  if(slot==='pip'){
    delete next.castStyle
    delete next.backdrop
    if(next.pip==='turn'||isDepthWalk(next.pip))next.pip='idle'
  }
  if (next[slot] === 'hide') next[slot] = 'idle'
  if (model === 'hidden') {
    if (stage.camera === slot) next.camera = 'pair'
    if (stage.speaker === slot) next.speaker = 'none'
    if (stage.speaker === 'both') next.speaker = visibleCast(next)[0] ?? 'none'
  }
  return next
}

// Keep the voice timing, camera and wardrobe. Replace only actions the
// destination cannot play, framing both feet for a new walk.
export function setPresenterStyle(stage:Stage,castStyle:CastStyle):Stage {
  if(!solo(stage.pipLook)||(stage.pipLook?.finish&&castStyle!=='body'))return stage
  const source=castStyle!=='body'&&stage.castStyle==='body'?localVoice(restart(stage)):stage
  const next={...source,castStyle}
  if(castStyle!=='body')delete next.backdrop
  if(!actionsForPresenter(castStyle).includes(stage.pip??'idle')){
    next.pip=castStyle==='body'?'walk':'point'
    if(next.pip==='walk')next.camera='wide'
  }
  return next
}

export const performances = ['greet', 'present', 'walk', 'celebrate'] as const
export type Performance = typeof performances[number]

// Return one complete update so a single Undo restores the previous direction.
// Keep wardrobe, recorded speech envelopes, timing and the selected set.
export function direct(stage: Stage, performance: Performance): Stage {
  const [lead, partner] = visibleCast(stage)
  if (!lead) return stage
  const next = { ...stage }
  if (partner) next[partner] = 'look'
  next[`${lead}Mood`] = 'happy'
  switch (performance) {
    case 'greet':
      next[lead] = 'wave'
      next.camera = lead
      next.move = 'dolly'
      break
    case 'present':
      next[lead] = 'point'
      next[`${lead}Mood`] = 'calm'
      next.camera = 'pair'
      next.move = 'still'
      next.speaker = lead
      break
    case 'walk':
      next[lead] = 'walk'
      next.camera = 'wide'
      next.move = 'track'
      break
    case 'celebrate':
      next[lead] = 'cheer'
      if (partner) {
        next[partner] = 'cheer'
        next[`${partner}Mood`] = 'happy'
      }
      next.camera = 'wide'
      next.move = 'pull'
      break
  }
  return next
}

// A fallback label for untitled scenes. It follows cast edits without
// inserting a title or any other visible layer into the project.
export function stageLabel(stage:Stage,fr:boolean){
  const names=visibleCast(stage).map(slot=>{
    const model=cast(stage,slot)
    const saved=stage[`${slot}Look`]?.name
    if(saved)return saved
    const name=model==='robot'?slot:model
    return name[0].toUpperCase()+name.slice(1)
  })
  return names.join(' & ') || (fr?'Scène 3D':'3D stage')
}
