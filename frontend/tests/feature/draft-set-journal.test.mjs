import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyJournal,prepareJournal,attemptJournal,commitJournal,discoverJournal,restoreCandidate} from '../../src/features/wizard/draftSetJournal.ts'
const key='a'.repeat(64)
const source={id:'brief-1',revision:1,language:'en',requestedKinds:['post']}
const candidate={id:'set-1',version:1,source,outputs:[{slotId:'post',kind:'post',id:'project-1',project:{}}],issues:[],batchReady:true}
const receipt={id:'set-1',sourceId:source.id,sourceRevision:1,sourceDigest:'a'.repeat(64),requestDigest:'b'.repeat(64),outputs:[{slotId:'post',kind:'post',id:'project-1',revision:1}]}
test('journal preserves exact prepared bytes and source identity across persisted reload and retry',()=>{
 const first=prepareJournal(emptyJournal(source.id),candidate,key)
 const restored=JSON.parse(JSON.stringify(first))
 assert.deepEqual(restoreCandidate(restored),candidate)
 assert.equal(restored.pending.body,JSON.stringify(candidate))
 const attempted=attemptJournal(restored,restored.pending.body)
 assert.equal(attempted.pending.attempted,true)
 assert.throws(()=>prepareJournal(attempted,{...candidate,id:'set-2',source:{...source,revision:2}},key),/resolve/i)
 assert.deepEqual(attemptJournal(attempted,restored.pending.body),attempted)
 assert.throws(()=>attemptJournal(attempted,'{}'),/changed/i)
 const saved=commitJournal(attempted,receipt)
 assert.equal(saved.pending.committed,true)
 assert.deepEqual(saved.history,[{id:receipt.id,revision:1}])
 const second=prepareJournal(saved,{...candidate,id:'set-2',source:{...source,revision:2}},key)
 assert.equal(second.sequence,2)
 assert.deepEqual(second.history,saved.history)
 assert.throws(()=>prepareJournal(second,candidate,key),/revision/i)
})
test('discovery reconciles exact lost response without replacing candidate or inferring a different source',()=>{
 const attempted=attemptJournal(prepareJournal(emptyJournal(source.id),candidate,key),JSON.stringify(candidate))
 const recovered=discoverJournal(attempted,receipt)
 assert.equal(recovered.pending.committed,true)
 assert.equal(recovered.pending.body,JSON.stringify(candidate))
 assert.throws(()=>discoverJournal(attempted,{...receipt,sourceId:'other-source'}),/source/i)
 assert.throws(()=>discoverJournal(attempted,{...receipt,id:'different-set'}),/conflict/i)
 const noLocalRecord=discoverJournal(emptyJournal(source.id),{...receipt,sourceRevision:8})
 assert.equal(noLocalRecord.sequence,8)
 assert.deepEqual(noLocalRecord.history,[{id:receipt.id,revision:8}])
})

test('manifest recovery is scoped and status-aware; missing revision is not a create operation',async()=>{
 const {readDraftSetSource,manifestValue,DraftSetError}=await import('../../src/features/wizard/draftSetApi.ts')
 const manifest={receipt,source,outputs:[{...receipt.outputs[0],state:'current',currentRevision:1}]}
 const calls=[]
 const request=async(path,init)=>{calls.push({path,init});return new Response(JSON.stringify(manifest))}
 assert.deepEqual(await readDraftSetSource(source.id,request,1),manifest)
 assert.equal(calls[0].path,'/api/draft-sets/source/brief-1/revision/1')
 assert.equal(calls[0].init.method,undefined)
 assert.equal(await readDraftSetSource(source.id,async()=>new Response(null,{status:204})),undefined)
 for(const [status,revision] of [[404,undefined],[404,1],[403,undefined],[204,1]]){
  await assert.rejects(()=>readDraftSetSource(source.id,async()=>new Response(null,{status}),revision),e=>e instanceof DraftSetError&&e.status===status)
 }
 assert.throws(()=>manifestValue(source.id,1,{...manifest,outputs:[{...manifest.outputs[0],state:'deleted'}]}),/manifest/i)
 assert.deepEqual(manifestValue(source.id,1,{...manifest,outputs:[{...receipt.outputs[0],state:'deleted'}]}).outputs[0].state,'deleted')
 assert.throws(()=>manifestValue(source.id,1,{...manifest,outputs:[{...manifest.outputs[0],id:'reused'}]}),/manifest/i)
})
