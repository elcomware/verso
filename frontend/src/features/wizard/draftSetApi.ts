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
export async function submitDraftSet(set:DraftSetCandidate,request:Request):Promise<DraftSetReceipt> {
  if(!set.batchReady||set.issues.length||!set.outputs.length)throw Error('Review every selected draft before saving.')
  const result=await request(draftSetEndpoint(set),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(set)})
  if(result.status!==201)throw new DraftSetError(result.status)
  return draftSetReceipt(set,await result.json())
}
