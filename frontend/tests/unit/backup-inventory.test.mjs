import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { makeRecoveryInventory, inventoryLimit, inventoryBytes } from '../../src/features/workspace/backupInventory.ts'
const stamp=1760000000000
const data=new Blob(['exact saved project bytes'])
const row={key:'a'.repeat(32),project:'project-a',kind:'visual',revision:7,name:'Safe project',time:stamp,automatic:false,size:data.size,count:2,media:1}
const digest=createHash('sha256').update('exact saved project bytes').digest('hex')
test('selected recovery receipt records exact bytes and only allowed local-backup metadata',async()=>{
  const actual=await makeRecoveryInventory([{...row,providerToken:'never-export',workspace:'private-scope'}],async()=>data,()=>{},stamp)
  assert.equal(actual.format,'verso.recovery-inventory')
  assert.equal(actual.version,1)
  assert.equal(actual.scope,'selected-local-project-backups')
  assert.equal(actual.entries[0].sha256,digest)
  assert.equal(actual.entries[0].bytes,data.size)
  assert.equal(actual.entries[0].recordedRevision,7)
  assert.equal(actual.entries[0].filename,'Safe-project-v7.verso')
  assert.equal(actual.totalBytes,data.size)
  const serialized=JSON.stringify(actual)
  assert.ok(!serialized.includes('never-export')&&!serialized.includes('private-scope'))
})
test('duplicates, invalid metadata, excessive selection and mismatched bytes fail before a receipt',async()=>{
  let reads=0
  const load=async()=>{reads++;return data}
  for(const rows of [[],[row,row],[{...row,key:'../secret'}],[{...row,size:inventoryBytes+1}],Array.from({length:inventoryLimit+1},(_,i)=>({...row,key:i.toString(16).padStart(32,'0')}))]){
    await assert.rejects(makeRecoveryInventory(rows,load,()=>{},stamp))
  }
  assert.equal(reads,0)
  await assert.rejects(makeRecoveryInventory([row],async()=>new Blob(['wrong size']),()=>{},stamp))
})
test('scope or permission revocation and a failed validation cannot emit a receipt',async()=>{
  let permitted=true
  await assert.rejects(makeRecoveryInventory([row],async()=>{permitted=false;return data},()=>{if(!permitted)throw Error('Revoked')},stamp),/Revoked/)
  await assert.rejects(makeRecoveryInventory([row],async()=>{throw Error('Damaged')},()=>{},stamp),/Damaged/)
})
