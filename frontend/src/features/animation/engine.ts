// The same object clock drives scrubbing, playback and every export path.
// Frame data is never part of a document. Seeking backwards is a fresh sample.
import type { Layer } from '../layers/layers.ts'
import type { Page, Project } from '../projects/model.ts'
import type { ObjectMotion } from './objectMotion.ts'

export const objectFrame = Symbol('Verso animation frame')
export type Clip = {
  id:string; start:number; end:number; filled:number; next:number; exit:number; stop:number
  kind:NonNullable<ObjectMotion['interactionType']>; missingCue:boolean
}
export type Sample = Clip & { time:number; draw:number; fill:number; out:number; visible:boolean }
export type FrameLayer = Layer & { [objectFrame]?:Sample }
export const clamp01=(v:number)=>Math.max(0,Math.min(1,v))
export function smooth(t:number) {
  const v=clamp01(t)
  return v<.5 ? 2*v*v : 1-2*(1-v)**2
}
export function motionKind(l:Layer) {
  const raster=l.kind==='image'||l.kind==='brand'||l.decoration||l.photoShade
  const kind=l.motion?.interactionType??'draw_trace'
  return kind==='draw_trace'&&raster&&!l.motion?.paths ? 'scribble_reveal' : kind
}
export function timeline(page:Page,project?:Project) {
  const clips=new Map<string,Clip>()
  const track=project?.locale==='fr'?project.captionsFr:project?.captions
  const index=project?.pages.findIndex(p=>p.id===page.id)??0
  const base=project?.pages.slice(0,Math.max(index,0)).reduce((n,p)=>n+Math.round(p.duration*1000),0)??0
  let previous=0
  for(const layer of page.layers??[]) {
    const s=layer.motion
    if(!s||layer.hidden)continue
    const kind=motionKind(layer)
    const cue=s.voiceoverAnchorId?track?.cues[s.voiceoverAnchorId-1]:undefined
    const origin=s.clipOffset??0
    const manual=s.startTime===undefined&&layer.window?.start ? layer.window.start*page.duration*1000 : (s.startTime??0)-origin
    const start=cue?cue.start-base:s.afterPrevious&&clips.size?previous:manual
    const end=start+(kind==='show'?0:s.drawDuration??1200)
    const trace=kind==='draw_trace'&&(layer.kind!=='text'||s.glyphPaths||s.paths)
    const colour=trace&&s.fillMode!=='none'
    const fill=colour&&(s.fillMode==='hand_scribble'||s.fillMode==='fade_in')?s.fillDuration??400:0
    const filled=end+(colour?s.fillDelay??0:0)+fill
    const next=filled+(s.pauseAfter??0)
    const exit=s.exitEffect&&s.exitEffect!=='none'?(s.exitStart===undefined?next:Math.max(filled,s.exitStart-origin)):Infinity
    const stop=exit+(s.exitDuration??400)
    clips.set(layer.id,{id:layer.id,kind,start,end,filled,next,exit,stop,missingCue:!!s.voiceoverAnchorId&&!cue})
    previous=next
  }
  return clips
}
export function sample(clip:Clip,s:ObjectMotion,time:number):Sample {
  const ease=s.easingCurve==='easeInOutQuad'?smooth:clamp01
  const phase=(a:number,b:number)=>time<a?0:b<=a?1:ease((time-a)/(b-a))
  const draw=phase(clip.start,clip.end)
  const fill=s.fillMode==='none'?0:phase(clip.end+(s.fillDelay??0),clip.filled)
  return {...clip,draw,fill,out:phase(clip.exit,clip.stop),time,visible:time>=clip.start&&time<clip.stop}
}

// A camera command starts from the exact position the previous command had
// reached at that instant, including when two transitions overlap.
type Framed = {l:FrameLayer;x:number;y:number;w:number;h:number}
type View = { x:number; y:number; zoom:number }
const mix=(a:View,b:View,t:number):View=>({
  x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,zoom:a.zoom+(b.zoom-a.zoom)*t,
})
export function cameraView(items:Framed[],w:number,h:number) {
  const home={x:w/2,y:h/2,zoom:1}
  let from=home,to=home,at=0,span=0,time=0
  const view=(t:number)=>mix(from,to,span?smooth((t-at)/span):1)
  const commands=items.flatMap(item=>{
    const s=item.l.motion,f=item.l[objectFrame]
    return s&&s.cameraAction&&s.cameraAction!=='hold'&&f&&f.start<=f.time?
      [{item,s,f}]:[]
  }).sort((a,b)=>a.f.start-b.f.start)
  for(const {item,s,f} of commands){
    from=view(f.start)
    at=f.start;span=s.cameraTransitionDuration??500;time=f.time
    if(s.cameraAction==='zoom_out_scene'){to=home;continue}
    const r=(item.l.angle??0)*Math.PI/180
    const cos=Math.cos(r),sin=Math.sin(r)
    const sx=s.scaleX??1,sy=s.scaleY??1
    const width=Math.abs(item.w*sx*cos)+Math.abs(item.h*sy*sin)
    const height=Math.abs(item.w*sx*sin)+Math.abs(item.h*sy*cos)
    const padding=(s.cameraPadding??80)*2
    // A pan from the full board needs a small push in to avoid exposing
    // the outside of the page. Subsequent pans preserve the chosen zoom.
    const zoom=s.cameraAction==='pan_to_object'?Math.max(1.3,from.zoom):
      Math.max(1,Math.min(8,w/(width+padding),h/(height+padding)))
    const ax=item.w*(.5-(s.anchorX??.5)),ay=item.h*(.5-(s.anchorY??.5))
    const dx=ax*sx,dy=ay*sy
    const inside=(p:number,size:number)=>Math.min(size-size/zoom/2,Math.max(size/zoom/2,p))
    to={x:inside(item.x+item.w/2-ax+dx*cos-dy*sin,w),y:inside(item.y+item.h/2-ay+dy*cos+dx*sin,h),zoom}
  }
  return view(time)
}
export function applyCamera(c:CanvasRenderingContext2D,items:Framed[],w:number,h:number) {
  if(!items.some(({l})=>l[objectFrame]&&l.motion?.cameraAction))return
  const view=cameraView(items,w,h)
  c.translate(w/2,h/2)
  c.scale(view.zoom,view.zoom)
  c.translate(-view.x,-view.y)
}

// A scene has one presenter. Show collisions to the author without silently
// moving an explicit narration cue or changing the artwork stack.
export function presenterConflict(page:Page,clips:Map<string,Clip>,id:string) {
  function spans(layer:Layer) {
    const s=layer.motion,clip=clips.get(layer.id)
    if(!s?.presenterEnabled||!clip)return []
    const intervals:number[][]=[]
    if(['hand_slide_in','hand_place','draw_trace','scribble_reveal'].includes(clip.kind)){
      intervals.push([clip.start,clip.end])
      if(s.fillMode==='hand_scribble'&&clip.filled>clip.end)intervals.push([clip.end+(s.fillDelay??0),clip.filled])
    }
    if(s.exitEffect==='hand_erase')intervals.push([clip.exit,clip.stop])
    const duration=page.duration*1000
    return intervals.map(([a,b])=>[Math.max(a,(layer.window?.start??0)*duration),Math.min(b,(layer.window?.end??1)*duration)])
  }
  const active=page.layers?.find(l=>l.id===id)
  if(!active)return
  const own=spans(active)
  if(!own.length)return
  return page.layers?.find(l=>l.id!==id&&spans(l).some(([a,b])=>own.some(([x,y])=>Math.max(x,a)<Math.min(y,b))))
}
