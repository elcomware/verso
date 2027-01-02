import test from 'node:test'
import assert from 'node:assert/strict'
import {seal,hash,jsonBytes,projectMime,unpack} from '../../src/ports/archiveCodec.ts'
import {sealWorkspaceSnapshot,readWorkspaceSnapshot,validSnapshotIndex} from '../../src/features/workspace/workspaceSnapshot.ts'
const stamp=1760000000000
async function fixture(){
 const project=await seal('project',{documentKind:'visual',projectId:'p1',name:'Draft'},{'project.json':jsonBytes({id:'p1',revision:2})})
 const media=new Uint8Array([137,80,78,71,13,10,26,10,0,1,2]),sha=await hash(media)
 const index={schema:1,created:stamp,projects:[{id:'p1',kind:'visual',name:'Draft',revision:2,path:'projects/p1.verso'}],
   brands:[{id:'default',kind:'default',name:'Brand',revision:0,path:'brands/default.json'}],
   media:[{id:'photo1',source:'upload',kind:'photo',name:'Photo',category:'Other',collection:'My uploads',tags:'',credit:'',rights:'Owned',
     original:{sha256:sha,type:'image/png'}}],folders:[{id:'f1',name:'Folder',items:['p1']}],pins:['p1'],
   collections:[{id:'c1',name:'Photos',items:['photo1']}],builtins:[],mediaPins:['photo1'],omitted:{excludedPacks:0,restrictedProjects:0,unverifiedMedia:0,deletedProjects:0,unavailableReferences:0}}
 const members={'projects/p1.verso':{bytes:new Uint8Array(await project.arrayBuffer()),type:projectMime},
   'brands/default.json':{bytes:jsonBytes({brand:null,packs:[]}),type:'application/json'},
   ['media/'+sha]:{bytes:media,type:'image/png'}}
 return {index,members}
}
test('typed workspace index preserves exact included tracks and references with one bounded envelope',async()=>{
 const {index,members}=await fixture()
 assert.ok(validSnapshotIndex(index))
 const bundle=await sealWorkspaceSnapshot(index,members,()=>{})
 const result=await readWorkspaceSnapshot(bundle,()=>{})
 assert.deepEqual(result.index,index)
 assert.deepEqual(result.files['projects/p1.verso'],members['projects/p1.verso'].bytes)
 assert.deepEqual(result.files['media/'+index.media[0].original.sha256],members['media/'+index.media[0].original.sha256].bytes)
 assert.equal(Object.keys(result.files).length,4)
 assert.ok(result.budget.bytes<256*1024*1024)
})
test('malformed relationships, duplicate IDs, unknown fields and arbitrary account settings are refused',async()=>{
 const {index}=await fixture()
 const bad=[
   {...index,sessionToken:'secret'},
   {...index,projects:[...index.projects,index.projects[0]]},
   {...index,pins:['different-workspace']},
   {...index,folders:[{id:'f1',name:'Loop',items:[],parent:'f1'}]},
   {...index,folders:[{id:'f1',name:'Folder',items:['missing']}]},
   {...index,collections:[{id:'c1',name:'Missing',items:['other']}]},
   {...index,media:[{...index.media[0],providerToken:'secret'}]},
   {...index,brands:[{...index.brands[0],path:'brands/other.json'}]},
   {...index,omitted:{...index.omitted,excludedPacks:-1}}
 ]
 for(const record of bad)assert.equal(validSnapshotIndex(record),false)
})
test('snapshot refuses extra or missing resources, actual digest/type mismatch, and stale authority',async()=>{
 const {index,members}=await fixture()
 await assert.rejects(sealWorkspaceSnapshot(index,{...members,'brands/other.json':members['brands/default.json']},()=>{}))
 const short={...members};delete short['projects/p1.verso'];await assert.rejects(sealWorkspaceSnapshot(index,short,()=>{}))
 const path='media/'+index.media[0].original.sha256
 await assert.rejects(sealWorkspaceSnapshot(index,{...members,[path]:{...members[path],bytes:new Uint8Array([1])}},()=>{}))
 let count=0;await assert.rejects(sealWorkspaceSnapshot(index,members,()=>{if(++count>1)throw Error('Scope changed')}),/Scope changed/)
 const real=await sealWorkspaceSnapshot(index,members,()=>{})
 await assert.rejects(readWorkspaceSnapshot(real,()=>{throw Error('Revoked')}),/Revoked/)
 // A valid outer signature is not sufficient: its index must reference
 // every member exactly. Build a malicious envelope with a stray project.
 const {files}=await unpack(real,'workspace')
 const payload={...files,'projects/other.verso':files['projects/p1.verso']}
 const rows=await Promise.all(Object.entries(payload).map(async([path,bytes])=>({path,size:bytes.length,sha256:await hash(bytes),type:path.startsWith('projects/')?projectMime:path.startsWith('media/')?'image/png':'application/json'})))
 const forged=await seal('workspace',{scope:'local-workspace-copy'},payload,rows)
 await assert.rejects(readWorkspaceSnapshot(forged,()=>{}))
})

test('a checksum-valid member must also match its content-addressed filename',async()=>{
 const {index,members}=await fixture()
 const real=await sealWorkspaceSnapshot(index,members,()=>{})
 const {files}=await unpack(real,'workspace')
 const path='media/'+index.media[0].original.sha256
 const payload={...files,[path]:new Uint8Array([1,2,3,4])}
 const rows=await Promise.all(Object.entries(payload).map(async([path,bytes])=>({path,size:bytes.length,sha256:await hash(bytes),type:path.startsWith('projects/')?projectMime:path.startsWith('media/')?'image/png':'application/json'})))
 await assert.rejects(seal('workspace',{scope:'local-workspace-copy'},payload,rows))
})
