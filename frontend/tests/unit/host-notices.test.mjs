import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {collectHostNotices} from '../../../packaging/build/host-notices.mjs'

test('linked module notices preserve root and package-specific text without machine paths',()=>{
 const root=mkdtempSync(join(tmpdir(),'verso-notice-fixture-'))
 try{
  const go=join(root,'go'),module=join(root,'module'),pkg=join(module,'nested')
  mkdirSync(go);mkdirSync(pkg,{recursive:true})
  writeFileSync(join(go,'LICENSE'),'Go standard notice\n')
  writeFileSync(join(module,'LICENSE'),'Root module notice\n')
  writeFileSync(join(module,'NOTICE'),'Root attribution\n')
  writeFileSync(join(pkg,'COPYING'),'Nested linked package notice\n')
  writeFileSync(join(module,'unrelated.txt'),'not a notice')
  const identity={Path:'example.test/linked',Version:'v1.0.0',Sum:'h1:fake-test-sum',Dir:module}
  const result=collectHostNotices([{Dir:pkg,ImportPath:'example.test/linked/nested',Module:identity},{Dir:pkg,ImportPath:'example.test/linked/nested',Module:identity}],
    {GOROOT:go,GOVERSION:'go1.26.0',GOOS:'linux',GOARCH:'amd64'})
  assert.deepEqual(result.modules,[{path:identity.Path,version:identity.Version,sum:identity.Sum}])
  for(const text of ['Root module notice','Root attribution','Nested linked package notice','Go standard notice'])assert.ok(result.text.includes(text))
  assert.ok(!JSON.stringify(result).includes(root))
  assert.equal((result.text.match(/Nested linked package notice/g)||[]).length,1)
 }finally{rmSync(root,{recursive:true,force:true})}
})
test('missing root license, unverified or replaced dependency fails rather than silently claiming completeness',()=>{
 const root=mkdtempSync(join(tmpdir(),'verso-notice-missing-'))
 try{
  const go=join(root,'go'),module=join(root,'module')
  mkdirSync(go);mkdirSync(module);writeFileSync(join(go,'LICENSE'),'Go standard notice')
  const env={GOROOT:go,GOVERSION:'go1.26.0',GOOS:'linux',GOARCH:'amd64'}
  const identity={Path:'example.test/unreviewed',Version:'v1.0.0',Sum:'h1:fixture',Dir:module}
  assert.throws(()=>collectHostNotices([{Dir:module,Module:identity}],env),/notice/i)
  writeFileSync(join(module,'LICENSE'),'Fixture license')
  assert.throws(()=>collectHostNotices([{Dir:module,Module:{...identity,Replace:{Dir:module}}}],env),/replacement/i)
  assert.throws(()=>collectHostNotices([{Dir:module,Module:{...identity,Sum:''}}],env),/verified|checksum/i)
 }finally{rmSync(root,{recursive:true,force:true})}
})

test('packaged disclosure must match actual linked executable including target and tags',async()=>{
 const {verifyHostNotices}=await import('../../../packaging/build/host-notices.mjs')
 const m={path:'example.test/lib',version:'v1.0.0',sum:'h1:fixture'}
 const notice={goVersion:'go1.26.0',os:'linux',arch:'amd64',cgo:'0',tags:'production,purego',modules:[m]}
 const binary={GoVersion:'go1.26.0',Deps:[{Path:m.path,Version:m.version,Sum:m.sum}],Settings:[
  {Key:'GOOS',Value:'linux'},{Key:'GOARCH',Value:'amd64'},{Key:'CGO_ENABLED',Value:'0'},{Key:'-tags',Value:'production,purego'}
 ]}
 assert.doesNotThrow(()=>verifyHostNotices(notice,binary))
 for(const changed of [{...notice,arch:'arm64'},{...notice,cgo:'1'},{...notice,tags:'production'},{...notice,modules:[]},{...notice,modules:[{...m,sum:'h1:wrong'}]}]){
  assert.throws(()=>verifyHostNotices(changed,binary),/does not match/i)
 }
})
