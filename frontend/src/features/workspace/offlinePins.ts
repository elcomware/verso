import {localNamespace,native,browserDrafts} from '../../adapters/platform'
import {profileKeys} from '../../adapters/profileKeys'
import {browserDraftAllowed,readBrowserDraft} from '../../adapters/offline/storage'
import {readTrash} from '../projects/projectTrash'
import {request} from '../projects/project'
import type {Project,Summary} from '../projects/model'

export type PinMode='off'|'favourites'|'recent'
type PinRecord={source:string;revision:number;copy?:string;state:'pending'|'saved'|'failed'}
type Pins={mode:PinMode;rows:PinRecord[]}
export const offlinePinEvent='studio:offline-pin-change'
export const offlinePinLimit=12
const key=(scope:string)=>scope+'.offline-pins.v1'
export function offlinePins(scope:string):Pins{
  try{
    const raw=localStorage.getItem(key(scope))
    if(!raw)return {mode:'off',rows:[]}
    const r=JSON.parse(raw)
    if(['off','favourites','recent'].includes(r.mode)&&Array.isArray(r.rows)&&r.rows.length<=offlinePinLimit&&
      r.rows.every((x:PinRecord)=>typeof x.source==='string'&&Number.isSafeInteger(x.revision)&&['pending','saved','failed'].includes(x.state)))return r
  }catch{}
  return {mode:'off',rows:[]}
}
function write(scope:string,pins:Pins){
  if(scope!==profileKeys.device||scope!==localNamespace()||native||browserDrafts)throw Error('Guest browser required')
  localStorage.setItem(key(scope),JSON.stringify(pins))
  window.dispatchEvent(new Event(offlinePinEvent))
}
export function changeOfflinePins(scope:string,mode:PinMode){
  if(!['off','favourites','recent'].includes(mode))throw Error('Invalid offline selection')
  write(scope,{...offlinePins(scope),mode})
}
// A source gets one independent initial copy. Never replace, merge or delete
// a potentially edited offline document. New source revisions remain manual.
export async function prepareOfflinePins(scope:string,guard:()=>void){
  const mode=offlinePins(scope).mode
  if(mode==='off'||!navigator.onLine||document.hidden||!navigator.locks)return
  await navigator.locks.request(key(scope),{ifAvailable:true},async lock=>{
    if(!lock)return
    const check=()=>{guard();if(mode!==offlinePins(scope).mode||scope!==localNamespace()||!navigator.onLine||document.hidden)throw Error('Cancelled')}
    check()
    const trash=readTrash(scope)
    if(!trash)throw Error('Cannot read local project selection')
    const stars=JSON.parse(localStorage.getItem(scope+'.stars')??'[]')
    if(!Array.isArray(stars))throw Error('Cannot read favourites')
    const projects=(await request<Summary[]>('')).filter(p=>!trash.includes(p.id)&&(mode==='recent'||stars.includes(p.id)))
      .sort((a,b)=>b.updated.localeCompare(a.updated)).slice(0,5)
    check()
    for(const item of projects){
      check()
      const current=offlinePins(scope)
      if(current.rows.length>=offlinePinLimit)break
      if(current.rows.some(r=>r.source===item.id))continue
      const doc=await request<Project>('/'+encodeURIComponent(item.id));check()
      if(doc.id!==item.id||!browserDraftAllowed(doc)||readTrash(scope)?.includes(item.id))continue
      const row:PinRecord={source:item.id,revision:doc.revision,state:'pending'}
      // Persist reservation before copying. If a browser tab closes during save,
      // never automatically duplicate an unconfirmed prior copy.
      write(scope,{...current,rows:[...current.rows,row]})
      try{
        const {prepareDraft}=await import('../../adapters/offline/install')
        const copy=await prepareDraft(doc,check)
        const persisted=await readBrowserDraft(copy.id)
        if(persisted.id!==copy.id)throw Error('Offline copy unavailable')
        const latest=offlinePins(scope)
        write(scope,{...latest,rows:latest.rows.map(r=>r.source===item.id?{...row,state:'saved',copy:copy.id}:r)})
      }catch{
        const latest=offlinePins(scope)
        write(scope,{...latest,rows:latest.rows.map(r=>r.source===item.id?{...row,state:'failed'}:r)})
      }
    }
  })
}
