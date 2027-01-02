import test from 'node:test'
import assert from 'node:assert/strict'
import {localSnapshotScope} from '../../src/features/workspace/workspaceSnapshot.ts'
import {eligibleSnapshotImage,localSnapshotCreation} from '../../src/features/workspace/workspaceSnapshotEligibility.ts'
test('only local workspace namespaces can use bulk snapshot, not account membership or pending scope',()=>{
 assert.ok(localSnapshotScope('social-studio.device'))
 assert.ok(localSnapshotScope('social-studio.device.organisation.'+'a'.repeat(32)))
 assert.ok(localSnapshotScope('social-studio.device.google.'+'b'.repeat(32)))
 for(const s of ['social-studio.account.'+'a'.repeat(32),'social-studio.device.pending.a','social-studio.pending.123','social-studio.device.organisation.abc'])assert.equal(localSnapshotScope(s),false)
})
test('eligible private image copies keep own source notes, never promote external source by editing origin',()=>{
 const own={source:'My uploads',rights:'Own work'}
 assert.ok(eligibleSnapshotImage(own,new Set()))
 assert.equal(eligibleSnapshotImage({...own,rights:''},new Set()),false)
 assert.equal(eligibleSnapshotImage({...own,provider:{}},new Set()),false)
 assert.equal(eligibleSnapshotImage({...own,packRef:{}},new Set()),false)
 assert.ok(eligibleSnapshotImage({source:'Generated',origin:'Verso'},new Set()))
 assert.ok(eligibleSnapshotImage({source:'Generated',generatedFrom:'local-output'},new Set(['local-output'])))
 assert.equal(eligibleSnapshotImage({source:'Generated',generatedFrom:'external-output',origin:'Verso'},new Set()),false)
})
test('local generation origins do not grant permission to provider-search or external voice',()=>{
 const engine={id:'local.texture',provider:'Verso',kind:'image',licence:'Procedural local'}
 assert.ok(localSnapshotCreation({engine}))
 assert.equal(localSnapshotCreation({engine,providerRights:{}}),false)
 assert.equal(localSnapshotCreation({engine:{...engine,id:'eleven.xyz',kind:'voice',provider:'ElevenLabs'}}),false)
 assert.ok(localSnapshotCreation({engine:{...engine,id:'localvoice',kind:'voice',provider:'Piper'}}))
})
