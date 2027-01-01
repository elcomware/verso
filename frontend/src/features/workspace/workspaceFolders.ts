export type Folder = { id: string; name: string; items: string[]; colour?: string; parent?: string }
const maxDepth = 8

// Existing flat folder records remain roots. IDs are local to the existing
// workspace storage key and do not grant access to any project.
function validFolders(raw:unknown):raw is Folder[]{
  if(!Array.isArray(raw)||!raw.every(f=>typeof f?.id==='string'&&!!f.id&&typeof f.name==='string'
    &&Array.isArray(f.items)&&f.items.every((v:unknown)=>typeof v==='string')
    &&(f.parent===undefined||typeof f.parent==='string')))return false
  const index=new Map<string,Folder>(raw.map(f=>[f.id,f]))
  if(index.size!==raw.length)return false
  return raw.every(f=>{
    const seen=new Set<string>()
    let current:Folder|undefined=f
    while(current){
      if(seen.has(current.id)||seen.size>=maxDepth)return false
      seen.add(current.id)
      if(!current.parent)return true
      current=index.get(current.parent)
      if(!current)return false
    }
    return false
  })
}
export function foldersOf(workspace: string) {
  const raw:unknown=JSON.parse(localStorage.getItem(workspace+'.folders')??'[]')
  if(!validFolders(raw))throw Error('Invalid folders / Dossiers invalides')
  return raw
}
export function storeFolders(workspace:string,current:Folder[],next:Folder[]){
  // Do not silently overwrite metadata changed in another window or damaged on disk.
  if(JSON.stringify(foldersOf(workspace))!==JSON.stringify(current))return false
  if(!validFolders(next))throw Error('Invalid folders / Dossiers invalides')
  localStorage.setItem(workspace+'.folders',JSON.stringify(next))
  return true
}
export function folderPath(folders:Folder[],id:string):Folder[]{
  const path:Folder[]=[]
  let f=folders.find(item=>item.id===id)
  while(f&&path.length<maxDepth&&!path.some(item=>item.id===f!.id)){
    path.unshift(f)
    f=folders.find(item=>item.id===f?.parent)
  }
  return path
}
export const folderLabel=(folders:Folder[],id:string)=>folderPath(folders,id).map(f=>f.name).join(' / ')
export function canPlaceFolder(folders:Folder[],id:string,parent:string){
  const f=folders.find(f=>f.id===id)
  if(parent&&!folders.some(f=>f.id===parent))return false
  if(!f&&id)return false
  const next=f?folders.map(item=>item===f?{...item,parent:parent||undefined}:item):
    [...folders,{id:'__new_folder__',name:'',items:[],parent:parent||undefined}]
  return validFolders(next)
}
// Preserve all descendants and their membership. Only the removed folder's
// direct project assignments are released back to My projects, as before.
export function removeFolder(folders:Folder[],id:string){
  const parent=folders.find(f=>f.id===id)?.parent
  return folders.filter(f=>f.id!==id).map(f=>f.parent===id?{...f,parent}:f)
}
