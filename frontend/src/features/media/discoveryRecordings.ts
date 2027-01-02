import { localNamespace } from '../../adapters/platform'
import { recordingRow, type DiscoveryRow } from './discoveryIndex'

// Current private workspace only. A missing history stays missing: do not
// create an empty database by browsing. A racing deletion aborts upgrade.
export async function discoveryRecordings(scope:string,fr:boolean,video:boolean,audio:boolean):Promise<{rows:DiscoveryRow[];samples:Map<string,Blob>}>{
  const guard=()=>{if(!scope||scope.includes('.pending.')||scope!==localNamespace())throw Error('workspace changed')}
  guard()
  if(!video&&!audio)return {rows:[],samples:new Map()}
  const name='studio-generation-v1-'+scope
  if(typeof indexedDB.databases==='function'){
    const dbs=await indexedDB.databases()
    guard()
    if(!dbs.some(db=>db.name===name))return {rows:[],samples:new Map()}
  }
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(name)
    let absent=false
    request.onupgradeneeded=()=>{
      absent=true
      request.transaction?.abort()
    }
    request.onerror=()=>{if(absent){try{guard();resolve({rows:[],samples:new Map()})}catch(e){reject(e)}}else reject(Error('history unavailable'))}
    request.onblocked=()=>reject(Error('history unavailable'))
    request.onsuccess=()=>{
      const db=request.result
      try{
        guard()
        const tx=db.transaction('outputs','readonly')
        const cursor=tx.objectStore('outputs').openCursor()
        const rows:DiscoveryRow[]=[]
        // This ephemeral map is private to the mounted workspace view, not the
        // discovery metadata projection. Do not persist blobs or expose originals.
        const samples=new Map<string,Blob>()
        let count=0,bytes=0
        cursor.onsuccess=()=>{
          const entry=cursor.result
          if(!entry)return
          try{
            guard()
            if(++count>40)throw Error('history exceeds its bound')
            const row=recordingRow(entry.value,fr,video,audio)
            if(row){
              rows.push(row)
              const file=entry.value.file as Blob
              if(bytes+file.size<=128*1024*1024){samples.set(row.key,file);bytes+=file.size}
            }
            entry.continue()
          }catch{tx.abort()}
        }
        tx.onabort=()=>{db.close();reject(Error('history unavailable'))}
        tx.oncomplete=()=>{
          db.close()
          try{guard();resolve({rows,samples})}catch(e){reject(e)}
        }
      }catch(e){db.close();reject(e)}
    }
  })
}
