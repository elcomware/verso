import type { Layer } from '../layers/layers.ts'
import type { Page, Project } from '../projects/model.ts'
import { motionKind, timeline, type Clip } from './engine.ts'
import { handTransitMs } from './handMotion.ts'
import type { ObjectMotion } from './objectMotion.ts'
import { available, motionWindow, trim } from './timing.ts'
import { drawGroup, drawingMembers, drawingRange, orderedGroup } from './groupDrawing.ts'
import { pathOf } from '../layers/folderTree.ts'
export { motionWindow } from './timing.ts'

export type MotionIssue = {
  pageId: string; layerId: string; scene: number; name: string
  reason: 'overrun' | 'early' | 'cue'
}

export function startDrawing(layer: Layer, page: Page, showHand = true): ObjectMotion {
  const {from,last} = motionWindow(page,layer)
  const budget = last - from - (showHand ? handTransitMs : 0)
  const length = Math.min(1200,Math.max(50,Math.floor(budget / 10) * 10))
  return {
    interactionType: motionKind({...layer,motion:undefined}),
    ...(showHand && {presenterEnabled:true}),
    ...(length < 1200 && {drawDuration:length}),
    ...(from > 0 && {startTime:from}),
  }
}

function usesHand(clip: Clip, m: ObjectMotion) {
  return m.presenterEnabled && ['draw_trace','scribble_reveal','hand_slide_in','hand_place'].includes(clip.kind)
}
function finish(clip: Clip, m: ObjectMotion) {
  const hand = usesHand(clip,m) ? (m.fillMode==='hand_scribble'?clip.filled:clip.end)+handTransitMs : 0
  const exit = Number.isFinite(clip.stop) ? clip.stop +
    (m.exitEffect==='hand_erase' && m.presenterEnabled ? handTransitMs : 0) : 0
  return Math.max(clip.filled, hand, exit)
}

export function motionProblem(page:Page, layer:Layer, clip:Clip, project:Project):MotionIssue['reason']|undefined {
  const m = layer.motion
  if (!m || layer.hidden || (layer.kind==='brand' && page.logo==='none')) return
  if (clip.missingCue) return 'cue'
  const {from,last} = motionWindow(page,layer)
  const scene = project.pages.findIndex(p=>p.id===page.id)
  // Splitting a shot deliberately carries the same animation through the
  // edit. Check its last visible frame on the final fragment only.
  const prev = project.pages[scene-1], next = project.pages[scene+1]
  const prior = prev?.layers?.find(l=>l.id===layer.id)?.motion
  const following = next?.layers?.find(l=>l.id===layer.id)?.motion
  const continued = prior && (prior.clipOffset??0)+Math.round(prev.duration*1000)===m.clipOffset
  const continues = following && (m.clipOffset??0)+Math.round(page.duration*1000)===following.clipOffset
  if (clip.start < from - 1e-6 && !(continued && !from)) return 'early'
  if (finish(clip,m)>last+1e-6 && !(continues && (layer.window?.end??1)===1 &&
      (page.timing?.overlay?.end??page.duration)===page.duration)) return 'overrun'
}

export function motionIssues(project:Project):MotionIssue[] {
  return project.pages.flatMap((page,i)=>{
    const clips = timeline(page,project)
    const issues:MotionIssue[]=[]
    for (const l of page.layers??[]) {
      const clip=clips.get(l.id)
      const reason=clip && motionProblem(page,l,clip,project)
      if (reason) issues.push({pageId:page.id,layerId:l.id,scene:i+1,name:l.name||l.id,reason})
    }
    return issues
  })
}

// Preserve narration anchors, linked starts, explicit windows and locks.
// Scale the phases together, reserving the fixed trip off the board.
// Recheck with the real timeline so rounding cannot lose a final frame.
export function fittedMotion(page:Page, layer:Layer, project:Project):ObjectMotion|undefined {
  const clip=timeline(page,project).get(layer.id), m=layer.motion
  if (!clip || !m || layer.locked || clip.missingCue || m.clipOffset) return
  const {from,last}=motionWindow(page,layer)
  const fixed=m.voiceoverAnchorId || m.afterPrevious
  const start=fixed?clip.start:Math.max(from,clip.start)
  if(start<from || start>last)return
  const erase = m.exitEffect==='hand_erase' && m.presenterEnabled
  const reserve=erase || usesHand(clip,m) ? handTransitMs : 0
  const span=last-start-reserve
  const hasExit=Number.isFinite(clip.exit)
  const original=(hasExit?clip.stop:clip.filled)-clip.start
  if(span<0)return
  const scale=Math.min(1,span/Math.max(1,original))
  const shorten=(value:number,min=0)=>Math.max(min,Math.floor(value*scale))
  const result={...m}
  if(start!==clip.start)result.startTime=start
  if(clip.end>clip.start)result.drawDuration=shorten(clip.end-clip.start,50)
  if(clip.filled>clip.end){
    if(m.fillDelay)result.fillDelay=shorten(m.fillDelay)
    if(m.fillMode==='fade_in'||m.fillMode==='hand_scribble')result.fillDuration=shorten(m.fillDuration??400)
  }
  if(hasExit){
    if(m.exitStart!==undefined)result.exitStart=start+shorten(clip.exit-clip.start)
    else if(m.pauseAfter)result.pauseAfter=shorten(m.pauseAfter)
    result.exitDuration=shorten(m.exitDuration??400,50)
  }
  const candidate={...layer,motion:result}
  const changed={...page,layers:page.layers?.map(l=>l.id===layer.id?candidate:l)}
  const next=timeline(changed,project).get(layer.id)
  if(next&&!motionProblem(changed,candidate,next,project))return result
}

// When a complete portrait has been shortened by a scene edit, shrink its
// sequence together. Fitting one child at a time can leave later parts
// entirely beyond the cut. Keep custom art, presenter settings and order.
function fitGroupDrawings(source:Page,project:Project) {
  let page=source
  const clips=timeline(source,project)
  const checked=new Set<string>()
  for(const layer of source.layers??[]){
    const clip=clips.get(layer.id)
    if(!clip || !motionProblem(source,layer,clip,project))continue
    for(const {id} of pathOf(layer)){
      if(checked.has(id))break
      const members=drawingMembers(page,id,project.locale)
      if(members.length<2 || !orderedGroup(members))continue
      const range=drawingRange(page,members)
      const layers=drawGroup(page,id,project.locale,range.max)
      if(!layers)continue
      checked.add(id)
      page={...page,layers}
      break
    }
  }
  return page
}

// A chain of uncomplicated "After previous" drawings shares one budget.
// Reserve the minimum duration for every child before shortening the rest
// proportionately. Fitting the first item alone could consume the whole shot.
function fitLinkedDrawings(page:Page,project:Project) {
  const clips=timeline(page,project)
  const runs:Layer[][]=[]
  for(const l of page.layers??[]){
    if(!clips.has(l.id))continue
    if(l.motion?.afterPrevious && runs.length)runs.at(-1)!.push(l)
    else runs.push([l])
  }
  const motions=new Map<string,ObjectMotion>()
  for(const run of runs){
    if(run.length<2)continue
    const first=run[0], last=run.at(-1)!
    const start=clips.get(first.id)!.start
    const window=motionWindow(page,first)
    if(start<window.from || run.some(l=>{
      const m=l.motion!, clip=clips.get(l.id)!
      const own=motionWindow(page,l)
      return l.locked || m.clipOffset || m.voiceoverAnchorId || clip.filled!==clip.end ||
        Number.isFinite(clip.stop) || clip.kind==='show' || own.from!==window.from || own.last!==window.last
    }))continue
    if(!run.some(l=>motionProblem(page,l,clips.get(l.id)!,project)==='overrun'))continue
    const reserve=run.some(l=>usesHand(clips.get(l.id)!,l.motion!))?handTransitMs:0
    const budget=window.last-start-reserve-50*run.length
    const excess=clips.get(last.id)!.end-start-50*run.length
    if(budget<0 || excess<=budget)continue
    const scale=budget/excess
    for(const l of run){
      const m=l.motion!
      const motion={...m,drawDuration:50+Math.floor(((m.drawDuration??1200)-50)*scale)}
      if(l!==last && m.pauseAfter)motion.pauseAfter=Math.floor(m.pauseAfter*scale)
      motions.set(l.id,motion)
    }
  }
  return motions.size?{...page,layers:page.layers!.map(l=>motions.has(l.id)?{...l,motion:motions.get(l.id)}:l)}:page
}

export function fitAnimations(project:Project):Project {
  const pages=project.pages.map(source=>{
    let page=fitLinkedDrawings(fitGroupDrawings(source,project),project)
    let clips=timeline(page,project)
    for (const layer of page.layers??[]) {
      const clip=clips.get(layer.id)
      if(!clip||!motionProblem(page,layer,clip,project))continue
      const motion=fittedMotion(page,layer,project)
      if(!motion)continue
      page={...page,layers:page.layers!.map(l=>l.id===layer.id?{...l,motion}:l)}
      clips=timeline(page,project)
    }
    return page
  })
  return pages.some((page,i)=>page!==project.pages[i])?{...project,pages}:project
}

// Stills use whole-second cuts. Source video allows tenths, up to the
// actual available footage. trim also updates an overlay ending at the cut.
export function longerScene(page:Page, accepts:(test:Page)=>boolean):Partial<Page>|undefined {
  const k=page.timing?.source?10:1
  const max=page.timing?available(page.timing):15
  for(let n=Math.round(page.duration*k)+1;n<=Math.round(max*k);n++){
    const duration=n/k
    const patch=page.timing?trim(page.timing,page.duration,{duration}):{duration}
    if(accepts({...page,...patch}))return patch
  }
}

export function extendedScene(page:Page,project:Project,id?:string) {
  const before=timeline(page,project)
  const targets=new Set<string>()
  const others=new Set<string>()
  for(const l of page.layers??[]){
    const clip=before.get(l.id)
    if(!clip)continue
    const issue=motionProblem(page,l,clip,project)
    if(!issue)others.add(l.id)
    else if(issue==='overrun'&&(!id||id===l.id))targets.add(l.id)
  }
  if(!targets.size)return
  return longerScene(page,candidate=>{
    const clips=timeline(candidate,project)
    return candidate.layers!.every(l=>{
      const clip=clips.get(l.id)
      return !clip || (!others.has(l.id)&&!targets.has(l.id)) || !motionProblem(candidate,l,clip,project)
    })
  })
}

export function extendAnimations(project:Project):Project {
  let result=project
  for(const page of project.pages){
    const patch=extendedScene(page,result)
    if(patch) result={...result,pages:result.pages.map(p=>p.id===page.id?{...p,...patch}:p)}
  }
  return result
}
