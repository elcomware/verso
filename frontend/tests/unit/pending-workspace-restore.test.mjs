import test from 'node:test'
import assert from 'node:assert/strict'
import {beginPendingRestore,checkPendingTarget,recordPendingAllocation} from '../../src/features/workspace/pendingRestore.ts'
const id='a'.repeat(32), project='b'.repeat(32), token='c'.repeat(64), manifest='d'.repeat(64)
const base='social-studio.device.google.'+'e'.repeat(32)
const input={name:'Independent copy',locale:'en',zone:'UTC',manifest,projects:[{id:project,kind:'visual'}],brand:false}
function fixture(){
 let source=base+'.organisation.'+'f'.repeat(32), status='pending', calls=[]
 let mode=''
 const request=async(path,init={})=>{
   calls.push({path,init})
   if(path==='/api/billing')return new Response('{}',{headers:{'X-Studio-Local-Restore':'available'}})
   if(path.endsWith('/begin'))return Response.json({id,token})
   if(path.endsWith('/commit')){if(mode==='lost') {status='published';throw Error('lost response')} if(mode==='unknown')throw Error('offline');status='published';return Response.json({id})}
   if(path==='/api/account/local-spaces'){if(mode==='unknown')throw Error('offline');return Response.json({organisations:status==='published'?[{id}]:[]})}
   if(path.endsWith('/abort')){status='aborted';return Response.json({ok:true})}
   return Response.json({})
 }
 return {request,scope:()=>source,guard:()=>{},calls,move:()=>{source=base},mode:m=>{mode=m}}
}
test('pending target is issued by server, scope derived from active local profile, and checked',async()=>{
 const f=fixture(), p=await beginPendingRestore(f,input)
 assert.equal(p.target.scope,base+'.organisation.'+id)
 assert.equal(checkPendingTarget(p.target),p.target.scope)
 assert.throws(()=>checkPendingTarget({scope:p.target.scope}))
 await p.put('project',project,{id:project})
 assert.equal(new Headers(f.calls.at(-1).init.headers).get('X-Studio-Restore'),token)
 await assert.rejects(p.put('project','0'.repeat(32),{}))
 f.move();assert.throws(()=>checkPendingTarget(p.target))
})
test('commit lost response is reconciled against directory, then capability revoked',async()=>{
 const f=fixture(),p=await beginPendingRestore(f,input)
 f.mode('lost')
 assert.equal(await p.commit(),'committed')
 assert.throws(()=>checkPendingTarget(p.target))
})
test('unknown commit never authorizes cleanup or abort',async()=>{
 const f=fixture(),p=await beginPendingRestore(f,input)
 let cleaned=false;recordPendingAllocation(p.target,async()=>{cleaned=true})
 f.mode('unknown')
 assert.equal(await p.commit(),'unknown')
 assert.throws(()=>checkPendingTarget(p.target))
 await assert.rejects(p.abort())
 assert.equal(f.calls.some(c=>c.path.endsWith('/abort')),false)
 assert.equal(cleaned,false)
})
test('abort confirms deletion before cleanup callback and revokes writes',async()=>{
 const f=fixture(),p=await beginPendingRestore(f,input)
 let cleaned=false;recordPendingAllocation(p.target,async()=>{cleaned=true})
 assert.equal(await p.abort(),true)
 assert.equal(cleaned,true)
 assert.throws(()=>checkPendingTarget(p.target))
})
test('remote, malformed or forged workspace scopes are rejected before transport',async()=>{
 const f=fixture()
 await assert.rejects(beginPendingRestore({...f,scope:()=> 'social-studio.account.'+id},input))
 assert.equal(f.calls.length,0)
})
