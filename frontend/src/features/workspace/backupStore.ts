import { checkRecoverySelection, sameBackupEntry } from './backupInventory.ts'
import { validBackupCalendar, type Schedule } from './backupCalendar.ts'
export type {Schedule} from './backupCalendar.ts'

// Only sealed .verso documents belong here. Separate the manifest from
// binaries so opening Settings never reads all recorded media into memory.
export type Entry={
  key:string; project:string; kind:'visual'|'article'|'book'; revision:number; name:string
  time:number; automatic:boolean; size:number; count:number; media:number
}
const stores=['entries','files']
export const changed='studio:backup-history'
export const scheduleKey=(workspace:string)=>workspace+'.backupSchedule'
export function readSchedule(workspace:string):Schedule{
  const initial={enabled:false,hours:24,days:30,next:0}
  const value=localStorage.getItem(scheduleKey(workspace))
  if(!value)return initial
  const s=JSON.parse(value)
  if((s?.content!==undefined&&s.content!=='projects'&&s.content!=='workspace')||typeof s?.enabled!=='boolean'||![1,24,168].includes(s.hours)||![7,30,90].includes(s.days)||
    !Number.isSafeInteger(s.next)||s.next<0||(s.calendar!==undefined&&!validBackupCalendar(s.calendar))||
    (s.missed!==undefined&&(!Number.isSafeInteger(s.missed)||s.missed<0)))throw Error('Invalid schedule')
  return s
}
export function setSchedule(workspace:string,value:Schedule){
  localStorage.setItem(scheduleKey(workspace),JSON.stringify(value))
  window.dispatchEvent(new Event(changed))
}
function transaction<T>(scope:string,write:boolean,operation:(meta:IDBObjectStore,files:IDBObjectStore)=>IDBRequest<T>){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open(scope+'.project-backups',1)
    open.onupgradeneeded=()=>stores.forEach(name=>open.result.createObjectStore(name))
    open.onerror=open.onblocked=()=>reject(Error('Backup storage unavailable'))
    open.onsuccess=()=>{
      const db=open.result
      try{
        const tx=db.transaction(stores,write?'readwrite':'readonly')
        tx.onabort=()=>reject(tx.error)
        try{
          const request=operation(tx.objectStore('entries'),tx.objectStore('files'))
          tx.oncomplete=()=>resolve(request.result)
        }catch(error){tx.abort();reject(error)}
      }catch(error){reject(error)}
      finally{db.close()}
    }
  })
}
export async function historyEntries(scope:string){
  const list:Entry[]=await transaction(scope,false,meta=>meta.getAll())
  return list.sort((a,b)=>b.time-a.time)
}
export async function savedFile(scope:string,entry:Entry){
  const file:Blob=await transaction(scope,false,(_,files)=>files.get(entry.key))
  if(!(file instanceof Blob)||file.size!==entry.size)throw Error('Invalid backup')
  return file
}
export async function storeFile(scope:string,entry:Entry,file:Blob,days:number){
  await transaction(scope,true,(meta,files)=>{
    files.add(file,entry.key)
    if(entry.automatic){
      // Prune only expired automatic copies of this document, atomically
      // with a successful new save. User-created backups are never pruned.
      const search=meta.openCursor()
      search.onsuccess=()=>{
        const cursor=search.result
        if(!cursor)return
        const old:Entry=cursor.value
        if(old.automatic&&old.project===entry.project&&old.kind===entry.kind&&old.time<entry.time-days*86400000){
          cursor.delete()
          files.delete(cursor.key)
        }
        cursor.continue()
      }
    }
    return meta.add(entry,entry.key)
  })
}

// Capture metadata and immutable sealed blobs in ONE existing-database
// readonly transaction. A missing/pruned row aborts the whole selected export.
// Do not create a database when an unavailable scope was supplied.
export async function readSelectedBackups(scope:string,rows:readonly Entry[],guard:()=>void){
  guard()
  checkRecoverySelection(rows)
  const expected=rows.map(row=>({...row}))
  return new Promise<Map<string,Blob>>((resolve,reject)=>{
    const open=indexedDB.open(scope+'.project-backups',1)
    open.onupgradeneeded=()=>{open.transaction?.abort();reject(Error('Backup history unavailable'))}
    open.onerror=open.onblocked=()=>reject(Error('Backup history unavailable'))
    open.onsuccess=()=>{
      const db=open.result
      try{
        guard()
        const tx=db.transaction(stores,'readonly')
        const meta=tx.objectStore('entries'),files=tx.objectStore('files')
        const requests=expected.map(row=>({row,entry:meta.get(row.key),file:files.get(row.key)}))
        tx.onabort=()=>reject(Error('Backup history unavailable'))
        tx.oncomplete=()=>{
          try{
            guard()
            const snapshot=new Map<string,Blob>()
            for(const {row,entry,file} of requests){
              if(!entry.result||!sameBackupEntry(row,entry.result)||!(file.result instanceof Blob)||file.result.size!==row.size)
                throw Error('Backup history changed')
              snapshot.set(row.key,file.result)
            }
            resolve(snapshot)
          }catch(error){reject(error)}
        }
      }catch(error){reject(error)}
      finally{db.close()}
    }
  })
}
