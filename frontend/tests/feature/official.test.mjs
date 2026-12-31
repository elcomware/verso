import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,globSync} from 'node:fs'
import {readStarter} from '../../src/features/creative/official.ts'
import {importProject} from '../../src/features/projects/model.ts'
import {articleFile,readArticleFile} from '../../src/features/articles/articlePlan.ts'
import {fitPageTemplate} from '../../src/features/catalog/pageTemplate.ts'
const root='../assets/builtin/'
const resources=JSON.parse(readFileSync(root+'manifest.json')).resources
const files=globSync(root+'starters/*/*/manifest.json')
test('ten native starter formats',()=>assert.equal(new Set(files.map(f=>f.split('/').at(-3))).size,10))
for(const file of files) test(file,()=>{
 const m=JSON.parse(readFileSync(file))
 const folder=file.slice(0,-13)
 assert.ok(folder.endsWith('/'+m.format+'/'+m.id+'/'))
 for(const lang of ['en','fr']){
  const raw=readFileSync(folder+m.documents[lang],'utf8')
  const use=()=>readStarter(m,raw,lang,resources)
  const a=use(),b=use(),before=JSON.stringify(b)
  assert.notEqual(a.id,b.id)
  assert.equal(a.locale,lang)
  if('pages' in a){
   assert.equal(a.id===JSON.parse(raw).id,false)
   if(!a.videoProject)for(const ratio of ['square','story','landscape','cover']){
    const pages=a.pages.map(p=>fitPageTemplate(p,a.format,ratio,p.duration))
    importProject(JSON.stringify({...a,format:ratio,pages}))
   }
   a.pages[0].layers?.pop()
   a.pages.pop()
   assert.deepEqual(importProject(JSON.stringify(b)).pages,b.pages)
  }else{
   a.blocks.pop()
   assert.equal(readArticleFile(articleFile(b)).title,b.title)
  }
  assert.equal(JSON.stringify(b),before)
  assert.equal(readFileSync(folder+m.documents[lang],'utf8'),raw)
  assert.throws(()=>readStarter(m,'{}',lang,resources))
  assert.throws(()=>readStarter({...m,schema:2},raw,lang,resources))
  assert.throws(()=>readStarter({...m,dependencies:[{id:'missing',revision:'bad'}]},raw,lang,resources))
 }
})
