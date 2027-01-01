// Workspace-scoped local journal. Candidate bytes are kept exactly; only
// explicit review may prepare a new sequence, and an attempted request must
// be resolved before replacement. No point-library source notes are stored.
import type {DraftSetCandidate} from './draftSet.ts'
import {draftSetReceipt,type DraftSetReceipt} from './draftSetApi.ts'
export type DraftSetJournal={version:1;sourceId:string;sequence:number;
  pending?:{fingerprint:string;body:string;attempted:boolean;committed:boolean};
  history:{id:string;revision:number}[]}
const validId=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v)
const digest=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)
export const emptyJournal=(sourceId:string):DraftSetJournal=>({version:1,sourceId,sequence:0,history:[]})
export function restoreCandidate(j:DraftSetJournal):DraftSetCandidate|undefined{
  if(!j.pending)return
  const set=JSON.parse(j.pending.body) as DraftSetCandidate
  if(!set||set.version!==1||!validId(set.id)||set.source?.id!==j.sourceId||set.source.revision!==j.sequence||
    !Array.isArray(set.outputs)||!Array.isArray(set.issues)||typeof set.batchReady!=='boolean'||JSON.stringify(set)!==j.pending.body)
    throw Error('Prepared draft set is invalid.')
  return set
}
export function prepareJournal(j:DraftSetJournal,set:DraftSetCandidate,fingerprint:string):DraftSetJournal{
  if(j.pending?.attempted&&!j.pending.committed)throw Error('Resolve the attempted set before replacing it.')
  if(!digest(fingerprint)||set.source.id!==j.sourceId||set.source.revision!==j.sequence+1||!validId(set.id))
    throw Error('Source revision changed.')
  const body=JSON.stringify(set)
  // The native request bound is 4 MiB; keep a little room for all local
  // metadata in the separate journal record.
  if(new TextEncoder().encode(body).length>4*1024*1024)throw Error('Prepared set is too large.')
  return {...j,sequence:set.source.revision,pending:{fingerprint,body,attempted:false,committed:false}}
}
export function attemptJournal(j:DraftSetJournal,body:string):DraftSetJournal{
  const set=restoreCandidate(j)
  if(!j.pending||j.pending.body!==body||j.pending.committed||!set?.batchReady||set.issues.length)
    throw Error('Prepared draft set changed.')
  return {...j,pending:{...j.pending,attempted:true}}
}
export function discoverJournal(j:DraftSetJournal,receipt:DraftSetReceipt):DraftSetJournal{
  if(receipt.sourceId!==j.sourceId||!validId(receipt.id)||!Number.isSafeInteger(receipt.sourceRevision)||receipt.sourceRevision<1)
    throw Error('Receipt source differs.')
  const prior=j.history.find(o=>o.revision===receipt.sourceRevision)
  if(prior&&prior.id!==receipt.id)throw Error('Saved source revision conflict.')
  const candidate=restoreCandidate(j)
  let pending=j.pending
  if(candidate&&receipt.sourceRevision===candidate.source.revision){
    if(receipt.id!==candidate.id)throw Error('Saved source revision conflict.')
    draftSetReceipt(candidate,receipt)
    pending={...j.pending!,attempted:true,committed:true}
  }else if(receipt.sourceRevision>j.sequence&&pending){
    if(pending.attempted&&!pending.committed)throw Error('Resolve the attempted set before replacing it.')
    // An unsent local candidate has been superseded by a real newer revision.
    pending=undefined
  }
  return {...j,sequence:Math.max(j.sequence,receipt.sourceRevision),
    ...(pending?{pending}:{pending:undefined}),
    history:[...j.history.filter(o=>o.revision!==receipt.sourceRevision),{id:receipt.id,revision:receipt.sourceRevision}]
      .sort((a,b)=>b.revision-a.revision).slice(0,128)}
}
export function commitJournal(j:DraftSetJournal,receipt:DraftSetReceipt):DraftSetJournal{
  const candidate=restoreCandidate(j)
  if(!j.pending?.attempted||!candidate||candidate.id!==receipt.id)throw Error('Prepared receipt changed.')
  return discoverJournal(j,receipt)
}
function validJournal(value:unknown,sourceId:string):DraftSetJournal{
  const j=value as DraftSetJournal
  if(!j||j.version!==1||j.sourceId!==sourceId||!Number.isSafeInteger(j.sequence)||j.sequence<0||
    !Array.isArray(j.history)||j.history.length>128||j.history.some(h=>!validId(h.id)||!Number.isSafeInteger(h.revision)||h.revision<1||h.revision>j.sequence)||
    new Set(j.history.map(h=>h.revision)).size!==j.history.length||
    (j.pending&&(!digest(j.pending.fingerprint)||typeof j.pending.body!=='string'||typeof j.pending.attempted!=='boolean'||typeof j.pending.committed!=='boolean')))
    throw Error('Invalid saved draft journal.')
  restoreCandidate(j)
  return j
}

// A single IndexedDB read/write transaction compares and changes a journal;
// separate tabs cannot reserve the same source revision or swap its payload.
export function updateJournal(workspace:string,sourceId:string,change?:(previous:DraftSetJournal)=>DraftSetJournal):Promise<DraftSetJournal>{
  if(!workspace||!validId(sourceId))return Promise.reject(Error('Invalid draft source.'))
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('verso-draft-set-v1',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('sources')
    request.onerror=request.onblocked=()=>reject(Error('Draft storage unavailable.'))
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('sources',change?'readwrite':'readonly'),store=tx.objectStore('sources')
      const key=[workspace,sourceId],read=store.get(key)
      let next:DraftSetJournal,failure:unknown
      read.onsuccess=()=>{
        try{
          const prior=read.result===undefined?emptyJournal(sourceId):validJournal(read.result,sourceId)
          next=change?validJournal(change(prior),sourceId):prior
          if(change)store.put(next,key)
        }catch(error){failure=error;tx.abort()}
      }
      tx.oncomplete=()=>{db.close();resolve(next)}
      tx.onabort=tx.onerror=()=>{db.close();reject(failure??Error('Draft storage unavailable.'))}
    }
  })
}
export async function draftFingerprint(key:string){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
}
