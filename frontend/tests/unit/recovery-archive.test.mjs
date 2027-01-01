import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { makeRecoveryArchive } from '../../src/features/workspace/recoveryArchive.ts'
import { seal, unpack } from '../../src/ports/archiveCodec.ts'
const stamp=1760000000000
const digest=b=>createHash('sha256').update(b).digest('hex')
async function fixture(key,project,kind='visual'){
  const blob=await seal('project',{documentKind:kind,projectId:project},{'project.json':new TextEncoder().encode(JSON.stringify({id:project}))})
  return {row:{key:key.repeat(32),project,kind,revision:7,name:'Safe project',time:stamp,automatic:false,size:blob.size,count:2,media:1},blob}
}
test('archive preserves the exact independently sealed selected bytes; not a project or restore package',async()=>{
  const a=await fixture('a','project-a'),b=await fixture('b','project-b','article')
  const files=new Map([[a.row.key,a.blob],[b.row.key,b.blob]])
  const actual=await makeRecoveryArchive([{...a.row,providerToken:'never-export',workspace:'private-scope'},b.row],async row=>{await unpack(files.get(row.key),'project');return files.get(row.key)},()=>{},stamp)
  assert.equal(actual.type,'application/zip')
  const zip=unzipSync(new Uint8Array(await actual.arrayBuffer()))
  const manifest=JSON.parse(new TextDecoder().decode(zip['manifest.json']))
  assert.equal(manifest.format,'verso.recovery-archive')
  assert.equal(manifest.version,1)
  assert.equal(manifest.scope,'selected-local-project-backups')
  assert.equal(manifest.restoreSupported,false)
  assert.equal(manifest.entries.length,2)
  assert.equal(new TextDecoder().decode(zip['manifest.sha256']),digest(zip['manifest.json']))
  assert.deepEqual(Object.keys(zip).sort(),['manifest.json','manifest.sha256',...manifest.entries.map(e=>e.path)].sort())
  for (const e of manifest.entries){
    assert.equal(e.path,'copies/'+e.backupId+'.verso')
    assert.equal(e.sha256,digest(zip[e.path]))
    assert.deepEqual(zip[e.path],new Uint8Array(await files.get(e.backupId).arrayBuffer()))
  }
  assert.ok(!JSON.stringify(manifest).includes('never-export')&&!JSON.stringify(manifest).includes('private-scope'))
  await assert.rejects(unpack(actual,'project'))
})
test('failed validation, duplicate, stale scope and wrong bytes produce no archive',async()=>{
  const {row,blob}=await fixture('a','project-a')
  let reads=0
  await assert.rejects(makeRecoveryArchive([row,row],async()=>{reads++;return blob},()=>{},stamp))
  assert.equal(reads,0)
  await assert.rejects(makeRecoveryArchive([row],async()=>{throw Error('Damaged')},()=>{},stamp),/Damaged/)
  await assert.rejects(makeRecoveryArchive([row],async()=>new Blob(['wrong bytes']),()=>{},stamp))
  let allowed=true
  await assert.rejects(makeRecoveryArchive([row],async()=>{allowed=false;return blob},()=>{if(!allowed)throw Error('Revoked')},stamp),/Revoked/)
})
