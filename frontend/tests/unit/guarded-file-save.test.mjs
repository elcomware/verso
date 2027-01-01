import test from 'node:test'
import assert from 'node:assert/strict'
import { saveNativeFile } from '../../src/ports/guardedFileSave.ts'
const encode=async part=>Buffer.from(await part.arrayBuffer()).toString('base64')
const blob=new Blob([new Uint8Array(400*1024).fill(7)])
test('guarded native save rechecks after picker, chunks and immediately before finish',async()=>{
 const calls=[]
 let allowed=true
 const bridge=async(method,...args)=>{
  calls.push(method)
  if(method==='Begin')return true
  if(method==='Finish')return 'saved'
 }
 assert.equal(await saveNativeFile(blob,'selected-recovery-points.zip',bridge,()=>{if(!allowed)throw Error('Revoked')},encode),'saved')
 assert.deepEqual(calls,['Begin','Append','Append','Finish'])
 for(const revoke of ['Begin','Append']){
  calls.length=0; allowed=true
  await assert.rejects(saveNativeFile(blob,'selected-recovery-points.zip',async(method,...args)=>{
    if(method===revoke)allowed=false
    return bridge(method,...args)
  },()=>{if(!allowed)throw Error('Revoked')},encode),/Revoked/)
  assert.equal(calls.at(-1),'Abort')
  assert.ok(!calls.includes('Finish'))
 }
})
test('picker cancellation makes no transaction or success claim; failed finish is aborted',async()=>{
 const calls=[]
 assert.equal(await saveNativeFile(blob,'recovery.zip',async method=>{calls.push(method);return false},()=>{},encode),'cancelled')
 assert.deepEqual(calls,['Begin'])
 calls.length=0
 await assert.rejects(saveNativeFile(blob,'recovery.zip',async method=>{calls.push(method);if(method==='Begin')return true;if(method==='Finish')throw Error('Disk full')},()=>{},encode),/Disk full/)
 assert.equal(calls.at(-1),'Abort')
})
