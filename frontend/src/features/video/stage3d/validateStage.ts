import { solo, presenterModels, validLook, type Look } from '../characters/parts.ts'

const models=['robot','maya','leo','hidden'] as const
const moods=['auto','happy','calm','concerned'] as const
const skin=['deep','warm','light'] as const
const outfits=['teal','coral','gold','navy'] as const

export const stageOptions={
  frame:['left','right'],
  setting:['workshop','deck','lantern','coast','studio'],
  camera:['wide','pair','pip','nori','lantern','gears','aerial'],
  move:['still','dolly','orbit','track','pull'],
  palette:['day','sunset','dusk','night'],
  light:['off','flicker','ignite','on'],
  gear:['stuck','turning','fall','lift','fallen'],
  speaker:['none','pip','nori','both'],
  // Cast slots keep the original IDs so cameras, gestures and recorded
  // speech still follow the same performer when their appearance changes.
  pipModel:models,noriModel:models,
  pipMood:moods,noriMood:moods,
  pipSkin:skin,noriSkin:skin,
  pipOutfit:outfits,noriOutfit:outfits,
  action:['idle','walk','point','reach','fix','wave','worry','cheer','look','hide'],
} as const
type Options=typeof stageOptions
const depthWalks=['approach','depart','roundTrip'] as const
export type Action=Options['action'][number]|'turn'|typeof depthWalks[number]
export function isDepthWalk(action?:Action):action is typeof depthWalks[number]{
  return depthWalks.some(value=>value===action)
}
export const presenterStyles=['body','illustration'] as const
export type CastStyle=typeof presenterStyles[number]
export const presenterActions=['point','reach','idle','look','wave'] as const satisfies readonly Action[]
export const bodyActions=['walk','turn','idle','wave','point','look',...depthWalks] as const satisfies readonly Action[]
// Saved solo scenes from before the full-body rig have no style marker.
export function actionsForPresenter(style?:CastStyle):readonly Action[]{
  return style==='body'?bodyActions:presenterActions
}
export const presenterCameras=['wide','pair','pip'] as const
export const presenterMoves=['still','dolly','pull'] as const
export const backdrops=['plain','loft','office'] as const
export type Stage={
  [K in Exclude<keyof Options,'action'|'setting'>]?: Options[K][number]
} & {
  setting?:Options['setting'][number]|'illustrated'
  backdrop?:typeof backdrops[number]
  speechArticulation?:string
  // A body cut keeps the take and voice curves intact. A later audio
  // match can replace the voice without moving the actor or the camera.
  takeStart?:number;takeDuration?:number;voiceStart?:number
  castStyle?:CastStyle;pip?:Action;nori?:Action;pipLook?:Look;noriLook?:Look
  pipX?:number;pipZ?:number;noriX?:number;noriZ?:number
  seed?:number;wind?:number;speechIntensity?:number;pipActionSpeed?:number;noriActionSpeed?:number;talkFrom?:number;talkUntil?:number;speechCurve?:string;speechShape?:string
}

// Optional visual amplitude, independent of actual speech audio and the scene clock.
export const speechStrength=(stage:Stage)=>stage.speechIntensity??1
export const actorActionSpeed=(stage:Stage,id:'pip'|'nori')=>stage[`${id}ActionSpeed`]??1
// An authored action is sampled at its own bounded time. Scene, speech,
// camera, blink and idle clocks are deliberately not retimed.
export const actorActionTime=(stage:Stage,id:'pip'|'nori',time:number,duration:number)=>
  Math.max(0,Math.min(duration,time*actorActionSpeed(stage,id)))

export const placementLimit=1.25
// Only classic physical rigs share this ground plane; keep saved marks
// dormant when selecting illustrated, solo edition or scenery-only modes.
export function stagePlacementAvailable(stage:Stage){
 return stage.setting!=='illustrated'&&stage.setting!=='coast'&&!solo(stage.pipLook)&&stage.castStyle!=='body'
}
export function actorPlacement(stage:Stage,id:'pip'|'nori'){
 return stagePlacementAvailable(stage)?{x:stage[`${id}X`]??0,z:stage[`${id}Z`]??0}:{x:0,z:0}
}
export function validStage(input:unknown):input is Stage {
  if(!input||typeof input!=='object'||Array.isArray(input))return false
  const s=input as Stage
  for(const [key,value] of Object.entries(input)){
    // Illustrated scenes share performance data but are never a 3D set.
    if(key==='setting'&&value==='illustrated')continue
    if(key==='backdrop'){
      if(s.castStyle!=='body'||!backdrops.some(v=>v===value))return false
      continue
    }
    if(key==='castStyle'){
      if(!solo(s.pipLook)||!presenterStyles.some(style=>style===value))return false
      continue
    }
    // The full-body presenter has its own actions. Keep the Classic and
    // second-character lists unchanged for existing scenes.
    if(key==='pip'&&s.castStyle==='body'&&bodyActions.some(action=>action===value))continue
    if(key==='pipLook'||key==='noriLook'){
      if(!validLook(value))return false
    }else if(key==='speechCurve'||key==='speechShape'||key==='speechArticulation'){
      const alphabet=key==='speechArticulation'?/^[0-6]+$/:/^[0-9a-f]+$/
      if(typeof value!=='string'||value.length>1024||!alphabet.test(value))return false
    }else if(key==='takeStart'||key==='takeDuration'||key==='voiceStart'){
      if(s.castStyle!=='body'||typeof value!=='number'||!Number.isFinite(value)||value<0||value>86400)return false
    }else if(['pipX','pipZ','noriX','noriZ'].includes(key)){
      if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>placementLimit)return false
    }else if(key==='pipActionSpeed'||key==='noriActionSpeed'){
      if(typeof value!=='number'||!Number.isFinite(value)||value<.75||value>1.5)return false
    }else if(key==='wind'||key==='speechIntensity'||key==='seed'||key==='talkFrom'||key==='talkUntil'){
      const max=key==='wind'||key==='speechIntensity'?1:key==='seed'?65535:86400
      if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max||
        (key==='seed'&&!Number.isInteger(value)))return false
    }else{
      if(key==='action')return false
      const field=key==='pip'||key==='nori'?'action':key
      if(!Object.hasOwn(stageOptions,field)||typeof value!=='string')return false
      const options:readonly string[]=stageOptions[field as keyof Options]
      if(!options.includes(value))return false
    }
  }
  if(s.speechShape&&s.speechShape.length!==s.speechCurve?.length)return false
  if(s.speechArticulation&&s.speechArticulation.length!==s.speechCurve?.length)return false
  if(s.takeStart!==undefined&&s.takeDuration===undefined)return false
  if(s.takeDuration!==undefined&&s.takeDuration<=0)return false
  if(s.voiceStart!==undefined&&s.talkUntil===undefined)return false
  if(solo(s.noriLook))return false
  if(s.pipLook?.finish&&s.castStyle!=='body')return false
  if(solo(s.pipLook)){
    if((s.pipLook?.edition?s.pipModel!==presenterModels[s.pipLook.edition]:s.pipModel!=='maya'&&s.pipModel!=='leo')||s.noriModel!=='hidden'||
      (s.setting!=='studio'&&s.setting!=='illustrated')||s.speaker==='both'||s.speaker==='nori'||
      !actionsForPresenter(s.castStyle).includes(s.pip??'idle')||
      !presenterCameras.some(v=>v===(s.camera??'pair'))||
      !presenterMoves.some(v=>v===(s.move??'still')))return false
  }
  if(s.setting==='illustrated'){
    const human=(model:Stage['pipModel'])=>model==='maya'||model==='leo'
    const visible=(id:'pip'|'nori')=>s[id]!=='hide'&&human(s[id==='pip'?'pipModel':'noriModel'])
    if(!visible('pip')&&!visible('nori'))return false
    if(s.pipModel==='robot'||s.noriModel==='robot')return false
    if(s.camera&&s.camera!=='pair'&&s.camera!=='wide'&&!((s.camera==='pip'||s.camera==='nori')&&visible(s.camera)))return false
  }
  return (s.talkUntil??86400)>=(s.talkFrom??0)
}
