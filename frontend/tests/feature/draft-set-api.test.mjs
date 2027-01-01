import test from 'node:test'
import assert from 'node:assert/strict'
import {draftSetEndpoint,draftSetReceipt,submitDraftSet} from '../../src/features/wizard/draftSetApi.ts'
const outputs=[{slotId:'post',kind:'post',id:'project-1',project:{}},{slotId:'book',kind:'book',id:'v-book-1',document:{}}]
const candidate={id:'set-1',version:1,source:{id:'brief-1',revision:1},outputs,issues:[],batchReady:true}
const receipt={id:'set-1',sourceId:'brief-1',sourceRevision:1,sourceDigest:'a'.repeat(64),requestDigest:'b'.repeat(64),
 outputs:outputs.map(({slotId,kind,id})=>({slotId,kind,id,revision:1}))}
test('receipt must correspond to every actual candidate native ID, source and saved revision',()=>{
 assert.deepEqual(draftSetReceipt(candidate,receipt),receipt)
 for(const value of [{...receipt,sourceRevision:2},{...receipt,outputs:[receipt.outputs[0]]},{...receipt,outputs:[receipt.outputs[0],{...receipt.outputs[1],id:'changed'}]},{...receipt,requestDigest:'fake'},{...receipt,outputs:[{...receipt.outputs[0],revision:0},receipt.outputs[1]]}])
  assert.throws(()=>draftSetReceipt(candidate,value),/receipt/i)
})
test('mixed and visual routes, explicit retry sends same exact bytes and never submits a blocked candidate',async()=>{
 assert.equal(draftSetEndpoint(candidate),'/api/draft-sets/mixed')
 assert.equal(draftSetEndpoint({...candidate,outputs:[outputs[0]]}),'/api/draft-sets')
 const calls=[]
 const request=async(path,init)=>{calls.push({path,...init});if(calls.length===1)throw Error('network');return new Response(JSON.stringify(receipt),{status:201})}
 await assert.rejects(submitDraftSet(candidate,request))
 assert.deepEqual(await submitDraftSet(candidate,request),receipt)
 assert.equal(calls[0].body,calls[1].body)
 await assert.rejects(submitDraftSet({...candidate,batchReady:false,issues:[{reason:'stale'}]},request),/review/i)
 assert.equal(calls.length,2)
})
