import { inFolder } from '../layers/folderTree.ts'
import type { Layer } from '../layers/layers.ts'
import type { Locale, Page } from '../projects/model.ts'
import { handTransitMs } from './handMotion.ts'
import { motionWindow } from './timing.ts'
import { motionKind } from './engine.ts'
import type { ObjectMotion } from './objectMotion.ts'

export function drawingMembers(page:Page,key:string,lang:Locale) {
  return page.layers?.filter(l=>inFolder(l,key) && !l.hidden &&
    !(l.kind==='brand'&&page.logo==='none') && (l.kind!=='text' ||
     !!(l.field?page[lang][l.field]:l[lang])?.trim()))??[]
}

export function drawingRange(page:Page,items:Layer[]){
  const ranges=items.map(l=>motionWindow(page,l))
  const from=Math.max(0,...ranges.map(r=>r.from))
  const end=Math.min(page.duration*1000,...ranges.map(r=>r.last))-handTransitMs
  const min=items.length*50+Math.max(0,items.length-1)*20
  const max=end-from
  return {from,end,min,max,recommended:Math.min(max,Math.max(1200,items.length*700))}
}

export function orderedGroup(items:Layer[]){
  return !!items.length&&items.every((l,i)=>{
    const m=l.motion
    if(!m||m.afterPrevious||m.voiceoverAnchorId||m.clipOffset||m.exitEffect&&m.exitEffect!=='none'||
      !['draw_trace','scribble_reveal'].includes(motionKind(l)) || m.fillDelay ||
      m.fillMode && m.fillMode!=='instant_pop' || m.startTime===undefined)return false
    const prior=items[i-1]?.motion
    return !prior || m.startTime >= (prior.startTime??0)+(prior.drawDuration??1200)
  })
}

// Edit existing children in paint order, including descendants. Explicit
// times keep the group independent of other layers and the global sequence.
export function drawGroup(page:Page,key:string,lang:Locale,requested?:number):Layer[]|undefined {
  const items=drawingMembers(page,key,lang)
  if(!items.length || page.layers?.some(l=>inFolder(l,key)&&l.locked))return
  const range=drawingRange(page,items)
  const duration=Math.round(requested??range.recommended)
  if(!Number.isFinite(duration)||duration<range.min||duration>range.max)return
  const n=items.length
  const gap=n===1?0:Math.min(110,Math.max(20,Math.floor(duration/n*.22)),Math.floor((duration-50*n)/(n-1)))
  const total=duration-(n-1)*gap
  const motions=new Map<string,ObjectMotion>()
  const retime=orderedGroup(items)
  const hand=items.find(l=>l.motion?.presenterEnabled)?.motion
  for(const [i,l] of items.entries()){
    const at=Math.floor(total*i/n)
    const times={startTime:range.from+at+i*gap,drawDuration:Math.floor(total*(i+1)/n)-at}
    if(retime){
      motions.set(l.id,{...l.motion,...times})
      continue
    }
    const motion:ObjectMotion={...l.motion,...times,
      interactionType:motionKind({...l,motion:{paths:l.motion?.paths}}),
      presenterEnabled:true,handAssetId:hand?.handAssetId,handSize:hand?.handSize,
      handSide:hand?.handSide,skinTone:hand?.skinTone,shortCuff:hand?.shortCuff,
    }
    for (const k of ['afterPrevious','voiceoverAnchorId','clipOffset','pauseAfter','exitEffect',
      'exitStart','exitDuration','fillMode','fillDelay','fillDuration'] as const)delete motion[k]
    motions.set(l.id,motion)
  }
  return page.layers!.map(l=>motions.has(l.id)?
    {...l,motion:motions.get(l.id),entrance:undefined,entranceDuration:undefined,entranceDelay:undefined}:l)
}
