import { readTrash, updateTrash } from '../projects/projectTrash.ts'
import { foldersOf, storeFolders, type Folder } from './workspaceFolders.ts'

export type RestoreDestination = { expected: Folder[]; folder: string }
type Result = { status:'restored'; ids:string[] } | { status:'changed'|'storage'|'rollback' }

// Folder membership and the local Trash list have existing separate storage
// keys. Do not touch the project file, revision, media, jobs or other clients.
// Write folder membership first, then release the Trash marker. If that last
// write fails, restore the previous membership only if it is still current.
// This is a guarded local operation, not a cross-window/database transaction.
export function restoreToFolder(workspace:string,id:string,choice:RestoreDestination):Result {
  if(!readTrash(workspace)?.includes(id))return {status:'changed'}
  let current:Folder[]
  try {current=foldersOf(workspace)}catch{return {status:'storage'}}
  if(JSON.stringify(current)!==JSON.stringify(choice.expected)||
    (choice.folder&&!current.some(f=>f.id===choice.folder)))return {status:'changed'}
  const source=current.find(f=>f.items.includes(id))?.id??''
  const next=source===choice.folder?current:current.map(f=>({...f,items:[
    ...f.items.filter(key=>key!==id),...(f.id===choice.folder?[id]:[])
  ]}))
  const moved=next!==current
  if(moved){
    try {if(!storeFolders(workspace,current,next))return {status:'changed'}}
    catch{return {status:'storage'}}
  }
  if(readTrash(workspace)?.includes(id)){
    const ids=updateTrash(workspace,id,true)
    if(ids)return {status:'restored',ids}
  }
  if(moved){
    try {if(!storeFolders(workspace,next,current))return {status:'rollback'}}
    catch{return {status:'rollback'}}
  }
  return {status:'storage'}
}
