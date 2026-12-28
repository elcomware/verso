import { blankPage, type Project } from '../projects/model.ts'
import { defaults, trim } from '../animation/timing.ts'
import { slots, type Slot, type Mix } from './audioMix.ts'

type Track = Pick<Mix,'muted'|'start'|'trimStart'|'trimEnd'|'gain'> & {duration:number}
export function audioIssues(tracks:Partial<Record<Slot,Track>>,duration:number){
  return slots.flatMap(slot=>{
    const track=tracks[slot]
    if(!track||track.muted||!track.gain)return []
    const span=track.duration-track.trimStart-track.trimEnd
    const end=track.start+span
    // Ignore sub-frame differences from decoding or sample-rate conversion.
    return end>duration+.02?[{slot,loss:Math.min(end-duration,span),end}]:[]
  })
}

// Preserve the start of every existing scene and never stretch a source clip.
export function extendVideo(p:Project,target:number,limit:number):Project|null{
  const pages=p.pages.slice()
  const last=pages.at(-1)
  if(!last||!Number.isFinite(target)||target>300)return null
  let extra=Math.ceil(target-pages.reduce((s,page)=>s+page.duration,0)-1e-6)
  if(extra<=0)return null
  if(!last.timing?.source){
    const add=Math.min(15-last.duration,extra)
    if(add>0){
      const duration=last.duration+add
      pages[pages.length-1]={...last,...(last.timing?trim(last.timing,last.duration,{duration}):{duration})}
      extra-=add
    }
  }
  while(extra>0){
    if(pages.length>=Math.min(20,limit))return null
    const duration=Math.min(15,extra)
    pages.push({...blankPage(),duration,fill:last.fill,timing:{...defaults,fps:last.timing?.fps??30,keys:[]}})
    extra-=duration
  }
  return {...p,pages}
}
