import test from 'node:test'
import assert from 'node:assert/strict'
import {seal,unpack,hash,jsonBytes,workspaceMime,workspaceExtension,projectMime} from '../../src/ports/archiveCodec.ts'
import {zipSync,unzipSync,strToU8} from 'fflate'
const index=jsonBytes({schema:1})
test('workspace archive is independent from project/pack, preserves exact members, and uses same nested budget',async()=>{
 const project=await seal('project',{documentKind:'visual'},{'project.json':jsonBytes({id:'p1'})})
 const payload={'workspace.json':index,'projects/p1.verso':new Uint8Array(await project.arrayBuffer())}
 await assert.rejects(seal('workspace',{scope:'local-workspace-copy',token:'secret'},payload))
 const bundle=await seal('workspace',{scope:'local-workspace-copy'},payload)
 assert.equal(bundle.type,workspaceMime);assert.equal(workspaceExtension,'.verso-workspace.zip')
 // Native save pickers let owners rename ZIP files; only the explicit
 // workspace preflight may accept the verified workspace manifest.
 await unpack(new File([bundle],'my-backup.zip'),'workspace')
 await assert.rejects(unpack(bundle,'project'));await assert.rejects(unpack(bundle,'pack'))
 const budget={bytes:1024*1024,entries:10}
 const {info,files}=await unpack(bundle,'workspace',budget)
 assert.equal(info.format,'verso.workspace');assert.equal(info.files.find(f=>f.path==='projects/p1.verso').type,projectMime)
 assert.deepEqual({...files},payload)
 const before=budget.bytes;await unpack(new Blob([files['projects/p1.verso']]),'project',budget)
 assert.ok(budget.bytes<before)
})
test('workspace codec refuses unknown paths, undeclared or wrong media types, and missing index',async()=>{
 const cases=[{'arbitrary/database.sqlite':index,'workspace.json':index},{'workspace.json':index,'api-token.json':index},{'brands/default.json':index},{'workspace.json':index,'projects/../p1.verso':index}]
 for(const payload of cases)await assert.rejects(seal('workspace',{scope:'local-workspace-copy'},payload))
 const media='media/'+await hash(index)
 const files={'workspace.json':index,[media]:index}
 await assert.rejects(seal('workspace',{scope:'local-workspace-copy'},files))
 const rows=await Promise.all(Object.entries(files).map(async([path,value])=>({path,size:value.length,sha256:await hash(value),type:path==='workspace.json'?'application/json':'application/x-executable'})))
 await assert.rejects(seal('workspace',{scope:'local-workspace-copy'},files,rows))
})
test('workspace codec rejects tampered hash, malicious directory and forged member type before restore',async()=>{
 const original=await seal('workspace',{scope:'local-workspace-copy'}, {'workspace.json':index})
 const files=unzipSync(new Uint8Array(await original.arrayBuffer()))
 const forged=JSON.parse(new TextDecoder().decode(files['manifest.json']))
 forged.files[0].type='text/plain'
 files['manifest.json']=jsonBytes(forged);files['manifest.sha256']=strToU8(await hash(files['manifest.json']))
 await assert.rejects(unpack(new Blob([zipSync(files,{level:0})]),'workspace'))
 const raw=unzipSync(new Uint8Array(await original.arrayBuffer()))
 raw['workspace.json']=jsonBytes({schema:2});await assert.rejects(unpack(new Blob([zipSync(raw,{level:0})]),'workspace'))
 const withOther=unzipSync(new Uint8Array(await original.arrayBuffer()))
 withOther['../secrets.json']=index
 await assert.rejects(unpack(new Blob([zipSync(withOther,{level:0})]),'workspace'))
})
