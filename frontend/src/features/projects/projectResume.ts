import type {Summary} from './model.ts'

type StoragePort=Pick<Storage,'getItem'|'setItem'>
const key=(workspace:string)=>workspace+'.open-project'
export function tabStorage():StoragePort|undefined{
 try{return window.sessionStorage}catch{return undefined}
}
// Preference is only a candidate: the current authorized list and trash
// remain authoritative, including revoked, deleted or moved projects.
export function selectOpenProject(list:readonly Summary[],trash:readonly string[],preferred?:string){
 return list.find(doc=>doc.id===preferred&&!trash.includes(doc.id))??list.find(doc=>!trash.includes(doc.id))
}
export function readOpenProject(storage:StoragePort|undefined,workspace:string){
 try{return storage?.getItem(key(workspace))??undefined}catch{return undefined}
}
export function rememberOpenProject(storage:StoragePort|undefined,workspace:string,id:string){
 try{storage?.setItem(key(workspace),id)}catch{/* optional per-tab preference */}
}
