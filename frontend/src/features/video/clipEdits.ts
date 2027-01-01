import { defaults, splitTiming, cutLayers, tenths, trim, validTiming, frameCount, type Timing } from '../animation/timing.ts'
import type { Page } from '../projects/model.ts'

// A slip moves only the authored source interval, not the scene itself.
// Duration, playback rate, source identity, timed layers, picture overlays,
// captions and independent audio maintain the same project-time boundaries.
export function slipLimit(t:Timing,duration:number) {
  if(!t.source||!Number.isFinite(duration)||duration<1||duration>15||!validTiming(t,duration))return 0
  return Math.max(0,t.source.seconds-duration*t.speed)
}
export function slipTiming(t:Timing,duration:number,start:number):Timing {
  if(!t.source||!Number.isFinite(duration)||duration<1||duration>15||!validTiming(t,duration)||
    !Number.isFinite(start)||start<0||start>slipLimit(t,duration))throw Error('Slip would exceed the original source.')
  if(start===t.start)return t
  const next={...t,start}
  if(!validTiming(next,duration))throw Error('Slip would exceed the original source.')
  return next
}
// One *output* frame of source time; this does not assert the file's native
// frame rate. The exact source interval is valid even for variable-rate input.
export function stepSlip(t:Timing,duration:number,start:number,by:number) {
  if(!Number.isFinite(start)||!Number.isInteger(by))throw Error('Invalid source frame step.')
  const max=slipLimit(t,duration)
  return Math.max(0,Math.min(max,Number((start+by*t.speed/(t.fps??30)).toFixed(9))))
}

// Cuts share their source. Equal-ish spans avoid a sub-second tail which the
// file format cannot represent as a stand-alone scene.
export function sourceSpans(seconds:number) {
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 86400) throw Error('Choose a video between one second and 24 hours.')
  const ticks = Math.round(tenths(seconds)*10)
  const count = Math.ceil(ticks/150)
  return Array.from({length:count},(_,n)=>{
    const start=Math.floor(ticks*n/count)
    return {start:start/10, duration:(Math.floor(ticks*(n+1)/count)-start)/10}
  })
}

function portion(page:Page, from:number, to:number) {
  const t=page.timing??defaults
  const length=page.duration
  const segment = from ? splitTiming(t,from,length)[1] : splitTiming(t,to,length)[0]
  return {...page,...segment,layers:cutLayers(page.layers,from/length,to/length,Math.round(from*1000))}
}
export function snap(page:Page, seconds:number) {
  const factor=page.timing?.source?10:1
  return Math.round(seconds*factor)/factor
}
export function resizeClip(page:Page, edge:'start'|'end', delta:number) {
  const t=page.timing??defaults, length=page.duration
  const d=snap(page,delta)
  const wanted=Math.min(15,Math.max(1,snap(page,length+(edge==='start'?-d:d))))
  if (wanted===length) return page
  if (wanted<length) return edge==='start'?portion(page,snap(page,length-wanted),length):portion(page,0,wanted)
  if (!t.source) return {...page,duration:wanted}
  if (edge==='end') return {...page,...trim(t,length,{duration:wanted})}
  const extra=Math.min(tenths(t.start/t.speed),snap(page,wanted-length))
  if(!extra)return page
  const duration=snap(page,length+extra)
  const timing={...t,start:Math.max(0,t.start-extra*t.speed),keys:t.keys.map(k=>({...k,time:k.time+extra}))}
  if(t.overlay)timing.overlay={start:t.overlay.start+extra,end:Math.min(duration,t.overlay.end+extra)}
  return {...page,timing,duration}
}

// Remove only the requested interval on the picture track. Global audio
// tracks stay at their own timecodes, independent of clip boundaries.
export function cutScenes(pages:Page[], from:number, to:number, newId:()=>string, fr:boolean) {
  const next:Page[]=[]
  let start=0,changed=false
  for (const page of pages) {
    const length=page.duration
    const a=snap(page,Math.min(length,Math.max(0,from-start)))
    const b=snap(page,Math.min(length,Math.max(0,to-start)))
    start+=length
    if(b<=a){next.push(page);continue}
    if((a>0&&a<1)||(b<length&&b>length-1))
      throw Error(fr?'Conservez au moins une seconde par clip.':'Leave at least one second on each remaining clip.')
    changed=true
    if(a>0)next.push(portion(page,0,a))
    if(b<length)next.push({...portion(page,b,length),id:a>0?newId():page.id})
  }
  if(!changed||!next.length)throw Error(fr?'Choisissez une partie de la vidéo.':'Choose a section and keep some video on the timeline.')
  return next
}

// A rolling edit moves only the cut shared by two contiguous source clips.
// Until timed overlay/animation retiming is supported, reject those scenes
// rather than stretching or losing authored material. Captions and audio lanes
// are globally timed and must not be modified by this picture-only operation.
function plainSource(page:Page):page is Page & {timing:Timing & {source:NonNullable<Timing['source']>}} {
  const t=page.timing
  return !!t?.source?.sha256 && /^[a-f0-9]{64}$/.test(t.source.sha256) && validTiming(t,page.duration) &&
    page.duration>=1 && page.duration<=15 && Math.abs(page.duration*10-Math.round(page.duration*10))<1e-6 &&
    !page.layers?.length && !page.containers?.length && !page.outlineGroups?.length && !page.artwork && !page.background &&
    !page.edition && !page.copyOverrides && page.logo==='none' &&
    ![page.en,page.fr].some(copy=>[copy.title,copy.label,copy.body,copy.footer].some(Boolean)) &&
    !t.model && !t.stage && !t.lesson && !t.wheel && !t.roll && !t.overlay && !t.keys.length && !t.dissolve &&
    (t.effect==='None'||t.effect==='Still')
}
export function rollCut(left:Page,right:Page,delta:number):[Page,Page] {
  if(left.id===right.id||!plainSource(left)||!plainSource(right)||(left.timing.fps??30)!==(right.timing.fps??30)||
    !Number.isFinite(delta)||Math.abs(delta*10-Math.round(delta*10))>1e-6)throw Error('This cut cannot be rolled safely.')
  const tick=(n:number)=>Math.round(n*10)/10
  const a=tick(left.duration+delta), b=tick(right.duration-delta), fps=left.timing.fps??30
  // In particular for fractional frame counts at 24/25 fps, never change
  // the total frame count of the pair or subsequent scene timecodes.
  const start=Number((right.timing.start+delta*right.timing.speed).toFixed(9))
  if(a<1||a>15||b<1||b>15||start<0||frameCount(a,fps)+frameCount(b,fps)!==frameCount(left.duration,fps)+frameCount(right.duration,fps))
    throw Error('Choose a cut inside both sources and keep at least one second per clip.')
  const timing={...right.timing,start}
  if(!validTiming(left.timing,a)||!validTiming(timing,b))throw Error('The cut exceeds the original source.')
  if(!delta)return [left,right]
  return [{...left,duration:a},{...right,duration:b,timing}]
}
export function rollChoices(left:Page,right:Page):number[] {
  if(!plainSource(left)||!plainSource(right)||(left.timing.fps??30)!==(right.timing.fps??30))return []
  const options:number[]=[]
  // Canonical scene lengths are tenths, limited to 1–15 seconds.
  for(let n=Math.ceil((1-left.duration)*10-1e-6);n<=Math.floor((right.duration-1)*10+1e-6);n++) {
    if(!n)continue
    try{rollCut(left,right,n/10);options.push(n/10)}catch{/* outside source / incompatible scenes */}
  }
  return options
}
