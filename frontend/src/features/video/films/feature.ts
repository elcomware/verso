import { beam } from './beam'
import { restoreTrack } from '../motionAudio'
import type { Slot } from '../audioMix'
import type { Locale, Project } from '../../projects/model'
import { renderStage } from '../stage3d'

export type FeatureFilm='beam'
type LayerAudio=[Slot,string,string,number,number]
export const soundtrack:LayerAudio[]=[
  ['soundtrack','Clockwork',new URL('../../../../../assets/builtin/audio/films/clockwork.mp3',import.meta.url).href,0,.16],
  ['soundtrack-2','Beacon',new URL('../../../../../assets/builtin/audio/films/beacon.mp3',import.meta.url).href,150,.17],
  ['voice','Pip',new URL('../../../../../assets/builtin/audio/films/pip.mp3',import.meta.url).href,10,.93],
  ['voice-2','Nori',new URL('../../../../../assets/builtin/audio/films/nori.mp3',import.meta.url).href,21,.93],
  ['effects','Workshop',new URL('../../../../../assets/builtin/audio/films/workshop.mp3',import.meta.url).href,0,.27],
]
export function featureProject(_key:FeatureFilm,locale:Locale,poster=false){
  const doc=beam(locale)
  posters(doc,poster)
  return doc
}
function posters(doc:Project,poster:boolean){
  const con=document.createElement('canvas')
  con.width=poster?896:256
  con.height=poster?504:144
  const ctx=con.getContext('2d')!
  for(const scene of poster?doc.pages.slice(0,1):doc.pages){
    const stage=scene.timing!.stage!
    renderStage(ctx,con.width,con.height,stage,2,scene.duration)
    scene.picture=con.toDataURL('image/jpeg',.83)
  }
  con.width=0
}
export async function startFeature(key:FeatureFilm,locale:Locale,open:(p:Project)=>Promise<void>,signal:AbortSignal) {
  const p=featureProject(key,locale,true)
  const rollback=await attachFeature(p,true,signal)
  try{signal.throwIfAborted();await open(p)}catch(e){await rollback();throw e}
}
export async function attachFeature(p:Project,withAudio:boolean,signal=new AbortController().signal){
  const undo:Array<()=>Promise<unknown>>=[]
  try{
    posters(p,false)
    if(withAudio)for(const [slot,name,url,start,gain] of soundtrack){
      signal.throwIfAborted()
      const response=await fetch(url,{signal})
      if(!response.ok)throw Error('Unable to open '+name)
      const file=new File([await response.blob()],name+'.mp3',{type:'audio/mpeg'})
      undo.push(await restoreTrack(p.id,file,{start,gain,approved:true,muted:false},slot))
    }
    signal.throwIfAborted()
    return ()=>Promise.allSettled(undo.reverse().map(fn=>fn()))
  }catch(e){
    await Promise.allSettled(undo.reverse().map(fn=>fn()))
    throw e
  }
}
