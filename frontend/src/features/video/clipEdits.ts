import { defaults, splitTiming, cutLayers, tenths, trim } from '../animation/timing.ts'
import type { Page } from '../projects/model.ts'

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
