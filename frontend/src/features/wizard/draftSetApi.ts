import type { DraftSetCandidate } from './draftSet.ts'
import type { Kind } from '../../verso-agent/index.ts'

export type SavedDraft = {slotId:Kind;kind:Kind;id:string;revision:1}
export type DraftSetReceipt = {id:string;sourceId:string;sourceRevision:number;sourceDigest:string;requestDigest:string;outputs:SavedDraft[]}
type Request = (path:string,init?:RequestInit)=>Promise<Response>
const digest=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)
export function draftSetEndpoint(set:DraftSetCandidate) {
  return '/api/draft-sets'+(set.outputs.some(o=>'document' in o)?'/mixed':'')
}
export function draftSetReceipt(set:DraftSetCandidate,value:unknown):DraftSetReceipt {
  const r=value as DraftSetReceipt
  if(!r||r.id!==set.id||r.sourceId!==set.source.id||r.sourceRevision!==set.source.revision||
    !digest(r.sourceDigest)||!digest(r.requestDigest)||!Array.isArray(r.outputs)||r.outputs.length!==set.outputs.length||
    new Set(r.outputs.map(out=>out?.slotId)).size!==r.outputs.length||
    r.outputs.some(out=>!out||!set.outputs.some(expected=>expected.slotId===out.slotId&&expected.kind===out.kind&&expected.id===out.id)||out.revision!==1))throw Error('Draft set receipt does not match the prepared drafts.')
  return r
}
export class DraftSetError extends Error {
  readonly status:number
  constructor(status:number){super('Draft set request failed.');this.status=status}
}
export async function submitDraftSet(set:DraftSetCandidate,request:Request,body=JSON.stringify(set)):Promise<DraftSetReceipt> {
  if(!set.batchReady||set.issues.length||!set.outputs.length||body!==JSON.stringify(set))throw Error('Review every selected draft before saving.')
  const result=await request(draftSetEndpoint(set),{method:'POST',headers:{'Content-Type':'application/json'},body})
  if(result.status!==201)throw new DraftSetError(result.status)
  return draftSetReceipt(set,await result.json())
}

export type ManifestOutput=SavedDraft&{
  state:'current'|'stale'|'deleted'|'unavailable';currentRevision?:number
  reason?:'module-unavailable'|'legacy-unverified'|'kind-changed'|'revision-invalid'
  documentStatus?:'draft'|'awaiting'|'queued'|'cancelled'|'confirmed'
}
export type DraftSetManifest={receipt:DraftSetReceipt;source:DraftSetCandidate['source'];outputs:ManifestOutput[]}
export function manifestValue(sourceId:string,revision:number|undefined,value:unknown):DraftSetManifest{
  const m=value as DraftSetManifest
  const r=m?.receipt
  const identifier=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v)
  if(!r||!identifier(r.id)||r.sourceId!==sourceId||!Number.isSafeInteger(r.sourceRevision)||r.sourceRevision<1||
    (revision!==undefined&&r.sourceRevision!==revision)||!digest(r.sourceDigest)||!digest(r.requestDigest)||
    m.source?.id!==sourceId||m.source.revision!==r.sourceRevision||!Array.isArray(r.outputs)||!r.outputs.length||
    !Array.isArray(m.outputs)||m.outputs.length!==r.outputs.length||
    !Array.isArray(m.source.requestedKinds)||m.source.requestedKinds.length!==r.outputs.length||
    new Set(r.outputs.map(o=>o.slotId)).size!==r.outputs.length||
    new Set(m.outputs.map(o=>o.slotId)).size!==m.outputs.length||
    r.outputs.some(o=>!o||o.revision!==1||!identifier(o.id)||o.slotId!==o.kind||!m.source.requestedKinds.includes(o.kind))||
    m.outputs.some(o=>!o||!r.outputs.some(v=>v.slotId===o.slotId&&v.kind===o.kind&&v.id===o.id&&v.revision===o.revision)||
      !['current','stale','deleted','unavailable'].includes(o.state)||
      (o.state==='current'?o.currentRevision!==o.revision:o.state==='stale'?
        !Number.isSafeInteger(o.currentRevision)||(o.currentRevision??0)<=o.revision:o.currentRevision!==undefined)))
    throw Error('Saved draft manifest does not match its source.')
  return m
}
export async function readDraftSetSource(sourceId:string,request:Request,revision?:number):Promise<DraftSetManifest|undefined>{
  if(!/^[a-zA-Z0-9_-]{1,64}$/.test(sourceId)||(revision!==undefined&&(!Number.isSafeInteger(revision)||revision<1)))
    throw Error('Invalid draft source.')
  const result=await request('/api/draft-sets/source/'+encodeURIComponent(sourceId)+(revision===undefined?'':'/revision/'+revision),{cache:'no-store'})
  if(result.status===204&&revision===undefined)return
  if(result.status===204)throw new DraftSetError(result.status)
  if(!result.ok)throw new DraftSetError(result.status)
  return manifestValue(sourceId,revision,await result.json())
}
