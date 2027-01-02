import {localNamespace} from '../../adapters/platform'
import {localSnapshotScope,type SnapshotIndex} from './workspaceSnapshot'

export const archiveLimit=12
export type WorkspaceArchive={id:string;time:number;size:number;projects:number;media:number;omitted:number;sha256:string}
type Guard=()=>void
function check(scope:string,guard:Guard){
  guard()
  if(scope!==localNamespace()||!localSnapshotScope(scope))throw Error('Workspace unavailable')
}
async function digest(blob:Blob){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')
}
function transaction<T>(scope:string,write:boolean,guard:Guard,operation:(meta:IDBObjectStore,files:IDBObjectStore,tx:IDBTransaction)=>IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    check(scope,guard)
    const request=indexedDB.open(scope+'.workspace-archives',1)
    request.onupgradeneeded=()=>{request.result.createObjectStore('entries');request.result.createObjectStore('files')}
    request.onerror=request.onblocked=()=>reject(Error('Workspace archive storage unavailable'))
    request.onsuccess=()=>{
      const db=request.result
      try{
        check(scope,guard)
        const tx=db.transaction(['entries','files'],write?'readwrite':'readonly')
        tx.onabort=()=>reject(tx.error??Error('Archive operation cancelled'))
        try{
          const result=operation(tx.objectStore('entries'),tx.objectStore('files'),tx)
          tx.oncomplete=()=>{try{check(scope,guard);resolve(result.result)}catch(e){reject(e)}}
        }catch(e){tx.abort();reject(e)}
      }catch(e){reject(e)}finally{db.close()}
    }
  })
}
export async function workspaceArchives(scope:string,guard:Guard){
  const rows:WorkspaceArchive[]=await transaction(scope,false,guard,meta=>meta.getAll())
  return rows.sort((a,b)=>b.time-a.time)
}
export async function saveWorkspaceArchive(scope:string,file:Blob,index:SnapshotIndex,days:number,guard:Guard){
  check(scope,guard)
  if(![7,30,90].includes(days)||!file.size)throw Error('Invalid retention or archive')
  const sha256=await digest(file);check(scope,guard)
  const row:WorkspaceArchive={id:crypto.randomUUID(),time:index.created,size:file.size,
    projects:index.projects.length,media:index.media.length,omitted:Object.values(index.omitted).reduce((n,i)=>n+i,0),sha256}
  await transaction(scope,true,guard,(meta,files,tx)=>{
    files.add(file,row.id)
    const existing=meta.getAll()
    existing.onsuccess=()=>{
      try{
        check(scope,guard)
        const previous=(existing.result as WorkspaceArchive[]).sort((a,b)=>b.time-a.time)
        for(const [i,old] of previous.entries())if(i>=archiveLimit-1||old.time<row.time-days*86400000){
          meta.delete(old.id);files.delete(old.id)
        }
      }catch{tx.abort()}
    }
    return meta.add(row,row.id)
  })
  return row
}
export async function readWorkspaceArchive(scope:string,row:WorkspaceArchive,guard:Guard){
  const current=await workspaceArchives(scope,guard)
  if(!current.some(r=>r.id===row.id&&r.sha256===row.sha256&&r.size===row.size&&r.time===row.time))throw Error('Archive no longer available')
  const file:Blob=await transaction(scope,false,guard,(_,files)=>files.get(row.id))
  if(!(file instanceof Blob)||file.size!==row.size||await digest(file)!==row.sha256)throw Error('Archive integrity failure')
  check(scope,guard)
  return file
}
