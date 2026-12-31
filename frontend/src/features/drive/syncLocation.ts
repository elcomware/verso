import { localNamespace, studioFetch } from '../../adapters/platform'
import { mediaFolder } from './driveParts'
import { syncFolder } from './driveVersions'
import { type DriveEntry, type Listing, validEntry } from './driveDraft'

const preference=()=>localNamespace()+'.drive-sync-parent.v1'
const selectable=(folder:DriveEntry)=>validEntry(folder)&&folder.folder&&
  folder.name!==syncFolder&&folder.name!==mediaFolder&&!folder.name.startsWith('Backups · ')

export function currentParent(): DriveEntry|undefined {
  const encoded=localStorage.getItem(preference())
  if(!encoded)return
  const entry=JSON.parse(encoded)
  if(!selectable(entry))throw Error()
  return entry
}

// Comparisons and automatic metadata checks belong to a single destination.
// Keep the original checkpoint key for the default workspace folder.
export function syncScope(){
  try{
    const folder=currentParent()
    return localNamespace()+(folder?'.folder.'+folder.id:'')
  }catch{return ''}
}

export async function syncParents(workspace:string){
  const allowed=()=>workspace===localNamespace()&&navigator.onLine
  if(!allowed())throw Error()
  const response=await studioFetch('/api/drive',{cache:'no-store'})
  if(!response.ok)throw Error()
  const {folder,entries}:Listing=await response.json()
  if(!allowed()||!validEntry(folder)||!folder.folder||!Array.isArray(entries)||
    entries.some(row=>!validEntry(row)||row.parentId!==folder.id||row.id===folder.id)||
    new Set(entries.map(r=>r.id)).size!==entries.length)throw Error()
  return entries.filter(selectable)
}

export function sameFolder(a:DriveEntry,b:DriveEntry) {
  return a.id===b.id&&a.parentId===b.parentId&&a.name===b.name&&a.folder&&b.folder
}

export async function chooseParent(workspace:string,folder?:DriveEntry){
  // Never silently fall back to the default after a rename, move or access loss.
  if(folder&&!(await syncParents(workspace)).some(row=>sameFolder(row,folder)))throw Error()
  if(!workspace||workspace!==localNamespace())throw Error()
  if(folder)localStorage.setItem(preference(),JSON.stringify(folder))
  else localStorage.removeItem(preference())
  window.dispatchEvent(new Event('studio:drive-folder'))
}
