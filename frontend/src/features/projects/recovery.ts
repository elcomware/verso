import {id,importProject,type Project} from './model.ts'
import {privateDesign} from './verso.ts'
import {ownerScope} from '../../adapters/ownerScope.ts'

// A successful save in a different tab must not erase this tab's changes.
const session=id()
const table='pending'
type RecordRow={key:string;workspace:string;project:string;body:string;time:number;attempt:string}
export type Snapshot=Omit<RecordRow,'body'>&{draft:Project}

function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore,end:(value:T)=>void)=>void){
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open('verso-editor-recovery',1)
    open.onupgradeneeded=()=>{
      const store=open.result.createObjectStore(table,{keyPath:'key'})
      store.createIndex('byProject',['workspace','project'])
    }
    open.onerror=()=>reject(open.error)
    open.onblocked=()=>reject(Error('Recovery storage busy'))
    open.onsuccess=()=>{
      const db=open.result
      try{
        const tx=db.transaction(table,mode)
        let result:T
        tx.oncomplete=()=>resolve(result)
        tx.onabort=()=>reject(tx.error)
        run(tx.objectStore(table),v=>{result=v})
      }catch(error){reject(error)}
      finally{db.close()}
    }
  })
}

export function forgetSnapshot(row:Pick<RecordRow,'key'|'attempt'>){
  return transaction<void>('readwrite',store=>{
    const found=store.get(row.key)
    found.onsuccess=()=>{
      if(found.result?.attempt===row.attempt)store.delete(row.key)
    }
  })
}

export function stageSnapshot(workspace:string,project:string,body:string){
  const key=JSON.stringify([workspace,project,session])
  const row={workspace,key,project,body,attempt:id(),time:Date.now()}
  return transaction<RecordRow>('readwrite',(store,end)=>{store.put(row);end(row)}).catch(()=>undefined)
}
export async function savedSnapshot(workspace:string,source:Project):Promise<Snapshot|undefined>{
  const rows=await transaction<RecordRow[]>('readonly',(store,end)=>{
    const query=store.index('byProject').getAll([workspace,source.id])
    query.onsuccess=()=>end(query.result)
  })
  for(const {body,...row} of rows.sort((a,b)=>b.time-a.time)){
    try{
      if(row.workspace!==workspace||row.project!==source.id)continue
      const original=JSON.parse(body)
      if(original.id!==source.id||!Number.isInteger(original.revision)||original.revision>source.revision)continue
      const draft={...importProject(body),name:original.name,id:source.id,revision:original.revision}
      if((privateDesign(draft)||privateDesign(source))&&!ownerScope(workspace))continue
      if(privateDesign(source))draft.ownerRestricted=true
      const compare=(p:Project)=>JSON.stringify({...p,updated:undefined,revision:0})
      if(compare(draft)===compare(source))continue
      return {...row,draft}
    }catch{continue}
  }
}
