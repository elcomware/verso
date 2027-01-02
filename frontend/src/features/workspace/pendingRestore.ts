// A pending restore can only address a newly reserved local client, never an
// archive-supplied namespace, active client, remote membership or account.
type Request=(path:string,init?:RequestInit)=>Promise<Response>
type Guard=()=>void
type Resource={id:string;kind:'visual'|'article'|'book'}
export type RestoreInput={name:string;locale:'en'|'fr';zone:string;manifest:string;projects:Resource[];brand:boolean}
type Context={request:Request;scope:()=>string;guard:Guard}
export type PendingTarget=Readonly<{scope:string}>
type Reservation={check:Guard;cleanup:Array<()=>Promise<unknown>>}
const receivers=new WeakMap<PendingTarget,Reservation>()
const local=/^social-studio\.device(?:\.google\.[a-f0-9]{32})?(?:\.organisation\.[a-f0-9]{32})?$/
const idPattern=/^[a-f0-9]{32}$/
const digest=/^[a-f0-9]{64}$/
const directory='/api/account/local-spaces'
const route=directory+'/restore/'
export function checkPendingTarget(target:PendingTarget){
  const entry=receivers.get(target)
  if(!entry)throw Error('No active restore reservation.')
  entry.check()
  return target.scope
}
// Record only confirmed allocations, keeping rollback authority inside the
// reservation. A lost commit acknowledgement cannot trigger these callbacks.
export function recordPendingAllocation(target:PendingTarget,undo:()=>Promise<unknown>){
  const entry=receivers.get(target)
  if(!entry)throw Error('No active restore reservation.')
  entry.cleanup.push(undo)
}
function json(method:string,body:unknown,token?:string):RequestInit{
  return {method,cache:'no-store',headers:{'Content-Type':'application/json',...(token?{'X-Studio-Restore':token}:{})},body:JSON.stringify(body)}
}
export async function beginPendingRestore(context:Context,input:RestoreInput){
  const source=context.scope(), check=()=>{
    context.guard()
    if(!local.test(source)||source!==context.scope())throw Error('Workspace changed. Reopen recovery.')
  }
  check()
  // Clone the reviewed resource set. Subsequent UI edits cannot redirect PUTs.
  const reviewed=structuredClone(input)
  const expected=new Map(reviewed.projects.map(p=>[p.id,p.kind]))
  if(expected.size!==reviewed.projects.length||!digest.test(reviewed.manifest)||
    reviewed.projects.some(p=>!['visual','article','book'].includes(p.kind)||!(p.kind==='visual'?idPattern.test(p.id):/^(?:v-)?[a-f0-9]{32}$/.test(p.id))))
    throw Error('Invalid reviewed restore resources.')
  const billing=await context.request('/api/billing',{cache:'no-store'})
  check()
  if(!billing.ok||billing.headers.get('X-Studio-Local-Restore')!=='available')
    throw Error('Independent workspace restoration is not available on this host.')
  const response=await context.request(route+'begin',json('POST',reviewed))
  check()
  if(!response.ok)throw Error('Could not reserve a new local workspace.')
  const data=await response.json(), id=data?.id, token=data?.token
  if(typeof id!=='string'||!idPattern.test(id)||typeof token!=='string'||!digest.test(token))
    throw Error('Invalid restore reservation.')
  const scope=source.replace(/\.organisation\.[a-f0-9]{32}$/,'')+'.organisation.'+id
  if(scope===source)throw Error('Restore target cannot be the active workspace.')
  const target=Object.freeze({scope})
  let phase:'pending'|'settling'|'closed'='pending'
  const active=()=>{
    check()
    if(phase!=='pending')throw Error('Restore reservation is closed.')
  }
  const cleanup:Array<()=>Promise<unknown>>=[]
  receivers.set(target,{check:active,cleanup})
  async function rollback(){
    // Attempt all allocations, even when one browser store is blocked.
    let failed=false
    for(const fn of cleanup.reverse())try{await fn()}catch{failed=true}
    if(failed)throw Error('Restore cancelled; some hidden local data could not be removed.')
  }
  const close=()=>{phase='closed';receivers.delete(target)}
  async function request(path:string,method:string,body:unknown){
    check()
    return context.request(route+path,json(method,body,token))
  }
  async function abortRequest(){
    const r=await request('abort','POST',{})
    if(!r.ok)return false
    const out=await r.json()
    return out?.ok===true
  }
  async function put(kind:'project'|'article'|'brand',resource:string,body:unknown){
    active()
    if(kind==='brand'?(!reviewed.brand||resource!=='default'):
      (!expected.has(resource)||(kind==='project')!==(expected.get(resource)==='visual')))
      throw Error('Undeclared restore resource.')
    const r=await request(kind==='brand'?'brand':kind+'/'+resource,'PUT',body)
    active()
    if(!r.ok)throw Error('Could not stage '+kind+'.')
    // Drain the bounded response, but the server receipt remains authoritative.
    await r.json()
    active()
  }
  async function abort(){
    active()
    phase='settling'
    try{const confirmed=await abortRequest();if(confirmed)await rollback();return confirmed}finally{close()}
  }
  async function commit():Promise<'committed'|'aborted'|'unknown'>{
    active();phase='settling'
    try{
      try{
        const r=await request('commit','POST',{manifest:reviewed.manifest,confirm:true})
        if(r.ok&&(await r.json())?.id===id)return 'committed'
      }catch{/* A lost acknowledgement is not evidence of rollback. */}
      try{
        check()
        const r=await context.request(directory,{cache:'no-store'})
        if(!r.ok)return 'unknown'
        const out=await r.json()
        check()
        if(!Array.isArray(out?.organisations))return 'unknown'
        if(out.organisations.some((o:unknown)=>!!o&&typeof o==='object'&&'id' in o&&o.id===id))return 'committed'
        // Not listed alone is insufficient: only acknowledged abort permits
        // deleting the newly staged browser media.
        if(await abortRequest()){await rollback();return 'aborted'}
      }catch{/* Preserve potentially committed media on uncertainty. */}
      return 'unknown'
    }finally{close()}
  }
  return {id,target,put,abort,commit}
}
