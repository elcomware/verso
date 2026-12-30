import type { ObjectMotion } from './objectMotion'
import type { InkTip } from './strokePaths'
import { smooth, type Sample } from './engine'
import { armAngle, handOffset, handTransitMs } from './handMotion'
import { fitTool, type WritingTool } from './writingTools'
type Pose='write'|'touch'|'erase'
type Ctx=CanvasRenderingContext2D
export type Presenter = {tip:InkTip; frame:Sample; settings:ObjectMotion; erase?:boolean; activeUntil:number; group?:string}

// Preview, the hand picker and export all use the same two local photos.
const sheets={
  marker:()=>new URL('../../../../assets/builtin/animations/whiteboard/marker.webp',import.meta.url).href,
  point:()=>new URL('../../../../assets/builtin/animations/whiteboard/point.webp',import.meta.url).href,
}
type Sheet=keyof typeof sheets
type Variant=WritingTool|'point'
const photos:Partial<Record<Sheet,HTMLImageElement>>={}
const pending:Partial<Record<Sheet,Promise<void>>>={}
const images:Partial<Record<Variant,HTMLCanvasElement>>={}
const cuffs:Partial<Record<Variant,HTMLCanvasElement>>={}
function loadHand(key:Sheet) {
  return pending[key]??=(async()=>{
    const image=new Image()
    image.src=sheets[key]()
    try {
      await image.decode()
      photos[key]=image
    } catch {
      // Leave the stroke visible without a hand and allow a subsequent retry.
      delete pending[key]
    }
  })()
}
export async function preloadHands() {
  await Promise.all([loadHand('marker'),loadHand('point')])
}
function sheetFor(s:ObjectMotion,pose:Pose):Sheet {
  return pose==='write'&&s.handAssetId!=='hand'?'marker':'point'
}
function presenterPose(a:Presenter):Pose {
  if(a.erase)return 'erase'
  return a.frame.kind==='hand_slide_in'||a.frame.kind==='hand_place'||a.settings.handAssetId==='hand'?'touch':'write'
}
export function preparePresenter(a:Presenter) {
  const key=sheetFor(a.settings,presenterPose(a))
  if(!photos[key])return loadHand(key)
}

// Source coordinates measured at the nib / fingertip. Rows differ slightly
// in height, so keep the transparent gutters out of the selected frame.
const atlas={
  marker:{top:[6,422,838], x:11,y:328,h:390,angle:.47,k:.303},
  point:{top:[56,449,842], x:34,y:204,h:365,angle:.49,k:.33},
}
// Make only the requested tool and sleeve combinations, once per session.
function prepareSheet(image:HTMLImageElement,variant:Variant,short=false) {
  const sheet=document.createElement('canvas')
  const end=short?.57:.72
  sheet.width=Math.ceil(image.naturalWidth*end)
  sheet.height=image.naturalHeight
  const ctx=sheet.getContext('2d')!
  ctx.drawImage(image,0,0)
  if(variant!=='marker'&&variant!=='point'){
    const {top,x,y}=atlas.marker
    for(const row of top){
      ctx.save()
      ctx.translate(x,row+y)
      fitTool(ctx,variant)
      ctx.restore()
    }
  }
  const fade=ctx.createLinearGradient(image.naturalWidth*(short?.43:.50),0,sheet.width,0)
  fade.addColorStop(0,'#000')
  fade.addColorStop(1,'#0000')
  ctx.globalCompositeOperation='destination-in'
  ctx.fillStyle=fade
  ctx.fillRect(0,0,sheet.width,sheet.height)
  return sheet
}
function drawPhoto(c:Ctx,s:ObjectMotion,pose:Pose,key:Sheet,image:HTMLCanvasElement) {
  const row=s.skinTone==='light'?0:s.skinTone==='dark'?2:1
  const {top,x,y,h,angle,k}=atlas[key]
  if(pose==='erase'){
    c.save()
    c.rotate(-.23)
    c.fillStyle='#202c3a'
    c.beginPath();c.roundRect(-46,-24,105,58,8);c.fill()
    c.shadowColor='transparent'
    const foam=c.createLinearGradient(0,-30,0,29)
    foam.addColorStop(0,'#c3efea');foam.addColorStop(.12,'#639d99');foam.addColorStop(.91,'#285951');foam.addColorStop(1,'#183e39')
    c.fillStyle=foam
    c.beginPath();c.roundRect(-46,-30,105,58,8);c.fill()
    c.restore()
    c.translate(-16,-6)
  }
  c.rotate(angle)
  c.scale(k,k)
  c.translate(-x,-y)
  c.imageSmoothingEnabled=true
  c.drawImage(image,0,top[row],image.width,h,0,0,image.width,h)
}

function drawRig(c:Ctx,s:ObjectMotion,pose:Pose,scale:number,lift:number,angle?:number) {
  const k=scale*(s.handSize??100)/100
  c.scale(s.handSide==='left'?-k:k,k)
  const unit=Math.hypot(c.getTransform().a,c.getTransform().b)
  c.lineJoin=c.lineCap='round'
  c.shadowBlur=unit*(7+lift*8)
  c.shadowOffsetY=unit*(4+lift*6)
  c.shadowColor='#0b192535'
  const key=sheetFor(s,pose)
  const photo=photos[key]
  if(!photo)return
  const tool=s.handAssetId??'marker'
  const variant=key==='point'||tool==='hand'?'point':tool
  const cache=s.shortCuff?cuffs:images
  const image=cache[variant]??=prepareSheet(photo,variant,s.shortCuff)
  if(angle!==undefined)c.rotate(angle-atlas[key].angle)
  drawPhoto(c,s,pose,key,image)
}

export function drawHandSample(c:Ctx,s:ObjectMotion,pose:Pose='write') {
  const {width:w,height:h}=c.canvas
  const point=pose==='touch'||s.handAssetId==='hand',erase=pose==='erase'
  const edge=erase ? .25 : .085
  c.save()
  // Keep the wrist inside the picker even at the largest hand size.
  const baseline=point||erase ? .27 : .47-Math.max(0,(s.handSize??100)-100)*.0025
  c.translate(w*(s.handSide==='left'?1-edge:edge),h*baseline)
  drawRig(c,s,pose,Math.min(w/260,h/211),0)
  c.restore()
}

// Draw a screen-facing rig. Local (0,0) is the nib, even when the object is
// mirrored or the camera moves. Jitter rotates the wrist around that pivot.
export function preferPresenter(next:Presenter,prior?:Presenter) {
  if(!prior)return true
  const start=(a:Presenter)=>a.erase?a.frame.exit:a.frame.start
  const running=(a:Presenter)=>a.frame.time>=start(a)&&a.frame.time<a.activeUntil
  return running(next)!==running(prior)?running(next):start(next)>=start(prior)
}
// Short gaps within the same group are pen lifts. Interpolate the
// screen-space nib between both measured tips, including camera transforms.
// Do not send the hand off the board between eyes, hair and other parts.
export function choosePresenter(next:Presenter,prior?:Presenter): Presenter {
  if(!prior)return next
  const now=next.frame.time
  if(next.group && next.group===prior.group && !prior.erase && !next.erase &&
    prior.settings.handSide===next.settings.handSide &&
    prior.settings.handAssetId===next.settings.handAssetId &&
    ['draw_trace','scribble_reveal'].includes(prior.frame.kind)&&
    ['draw_trace','scribble_reveal'].includes(next.frame.kind)){
    const gap=next.frame.start-prior.activeUntil
    if(gap>0 && gap<=handTransitMs && now>=prior.activeUntil && now<next.frame.start){
      const t=smooth((now-prior.activeUntil)/gap)
      return {...prior,activeUntil:next.frame.start,tip:{
        x:prior.tip.x+(next.tip.x-prior.tip.x)*t, y:prior.tip.y+(next.tip.y-prior.tip.y)*t,
        lift:Math.sin(t*Math.PI),
      }}
    }
    if(now<next.frame.start && now<prior.frame.start && next.frame.start>=prior.frame.start)return prior
  }
  return preferPresenter(next,prior)?next:prior
}

export function drawPresenter(c:Ctx,a:Presenter,boardWidth:number) {
  const {frame:f,settings:s,tip}=a
  const since=f.time-(a.erase?f.exit:f.start)
  const leave=smooth((f.time-a.activeUntil)/handTransitMs)
  if(leave>=1||since<= -handTransitMs)return
  // A carried layer already supplies the approach. Applying it a second
  // time would let the hand slide independently of the contact point.
  const carrying=!a.erase&&(f.kind==='hand_slide_in'||f.kind==='hand_place')
  if(carrying&&since<0)return
  const come=smooth(-since/handTransitMs)
  const {width:w,height:h}=c.canvas
  const scale=w/boardWidth
  const amount=Math.max(come,leave)
  const delta=amount?handOffset(tip,w,h,s.handSide,come?s.entryDirection:s.exitDirection):{x:0,y:0}
  const lift=tip.lift??0
  c.save()
  c.setTransform(scale,0,0,scale,tip.x+amount*delta.x,tip.y+amount*delta.y)
  c.globalAlpha*=smooth((1-amount)*3)
  if(carrying)c.globalAlpha*=smooth(f.draw*8)
  c.translate(-(s.toolTipX??0),-(s.toolTipY??0)-9*lift)
  c.rotate((s.handJitter??0)*.009*Math.sin(f.time*.002*Math.PI*(s.jitterHz??3)))
  drawRig(c,s,presenterPose(a),Math.min(1,h/scale/660),lift,armAngle(tip.y,h))
  c.restore()
}
