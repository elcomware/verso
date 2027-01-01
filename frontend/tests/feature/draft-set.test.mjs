import test, {after} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
import {versoAgent,formats} from '../../src/verso-agent/index.ts'
import {importProject} from '../../src/features/projects/model.ts'
import {articleFile,readArticleFile} from '../../src/features/articles/articlePlan.ts'
import {content,stack} from '../../src/features/layers/layers.ts'
import {neutral} from '../../src/features/brand/brand.ts'

const ruler={measureText(s){return {width:Array.from(s).length*Number(this.font.match(/([\d.]+)px/)[1])*.56}}}
globalThis.document={createElement:()=>({getContext:()=>ruler})}
after(()=>{delete globalThis.document})
const bundle=await build({entryPoints:[fileURLToPath(new URL('../../src/features/wizard/draftSet.ts',import.meta.url))],bundle:true,format:'esm',write:false})
const {prepareDraftSet}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const options={id:'proposal-1',sourceId:'brief-1',sourceRevision:1,available:formats,pages:20,zone:'UTC',brand:neutral}
function campaign(lang='en'){
  const s=versoAgent.start(lang)
  s.brief.topic=lang==='en'?'School admissions':'Inscriptions scolaires'
  s.title=versoAgent.headings(s.brief)[0].title
  s.chosen=[...formats];s.active='post';s.stage=2
  const drafted=versoAgent.advance(s,{available:formats,pages:20,language:lang})
  assert.ok(drafted.ok,JSON.stringify(drafted))
  assert.deepEqual(drafted.warnings,{})
  const ready=versoAgent.advance(drafted.state,{available:formats,pages:20,language:lang})
  assert.ok(ready.ok)
  return ready.state
}
test('one actual reviewed AgentV1 brief materializes seven independent native editable outputs without mutating source',()=>{
  for(const lang of ['en','fr']){
    const s=campaign(lang)
    s.prefs.facts.push({lang,text:'A private library point',source:'PRIVATE SOURCE NOTE',category:'fact',status:'pending'})
    s.variants.post.copy.sections[0].body='Reviewed local override.'
    s.variants.post.copy.sections[0].locked=true
    s.variants.post.copy.caption='Reviewed private caption.'
    s.variants.post.captionLocked=true
    const before=JSON.stringify(s)
    const set=prepareDraftSet(s,options)
    assert.equal(JSON.stringify(s),before)
    assert.ok(set.batchReady,JSON.stringify(set.issues))
    assert.deepEqual(set.issues,[])
    assert.deepEqual(set.outputs.map(x=>x.slotId),formats)
    assert.equal(new Set(set.outputs.map(x=>x.id)).size,7)
    assert.equal(set.source.language,lang)
    assert.equal(set.source.revision,1)
    assert.equal(set.source.variants.length,7)
    assert.ok(!JSON.stringify(set).includes('PRIVATE SOURCE NOTE'))
    assert.deepEqual(set.source.variants[0].copy,s.variants.post.copy)
    for(const out of set.outputs){
      const v=s.variants[out.kind].copy
      if(out.project){
        const p=importProject(JSON.stringify(out.project))
        assert.equal(out.project.id,out.id);assert.equal(out.project.revision,0);assert.equal(p.revision,0);assert.equal(p.locale,lang)
        assert.notEqual(p.id,out.id,'A separate portable import creates a new native ID')
        assert.equal(p.contentType,out.kind==='post'?'poster':out.kind)
        const values=p.pages.flatMap(page=>stack(page).filter(l=>l.kind==='text').map(l=>content(page,l,lang)))
        for(const line of [v.title,...v.sections.flatMap(x=>[x.title,x.body])])assert.equal(values.filter(x=>x===line).length,1)
        assert.equal(p.pages[0][lang].caption,v.caption)
        assert.equal(p.pages[0][lang==='en'?'fr':'en'].caption,'')
      }else{
        const native=out.document
        assert.equal(native.id,out.id);assert.equal(native.revision,0);assert.equal(native.status,'draft')
        assert.equal(native.cms,'manual');assert.equal(native.site,'');assert.equal(native.scheduledAt,'')
        const doc=readArticleFile(articleFile(native))
        assert.equal(doc.locale,lang);assert.equal(doc.kind,out.kind);assert.equal(doc.title,v.title)
        assert.deepEqual(doc.blocks.filter(b=>b.rich).map(b=>b.text),v.sections.flatMap(x=>[x.title,x.body]))
        if(out.kind==='article')assert.equal(doc.editorial.socialCaptions.linkedin,v.caption)
        else assert.equal(doc.editorial,undefined,'Book source copy retains caption without unsupported book editorial metadata')
      }
    }
    const parsed=JSON.parse(JSON.stringify(set));assert.deepEqual(parsed,set)
    if(process.env.VERSO_DRAFT_SET_FIXTURE&&lang==='en')writeFileSync(process.env.VERSO_DRAFT_SET_FIXTURE,JSON.stringify(set))
    set.source.brief.facts.push('isolated snapshot')
    set.source.variants[0].copy.sections[0].body='isolated snapshot'
    assert.equal(JSON.stringify(s),before)
  }
})
test('per-kind stale/missing/malformed/unavailable variant failures never regenerate or overwrite another draft',()=>{
  const s=campaign()
  s.variants.carousel.source='stale'
  delete s.variants.diagram
  s.variants.infographic.count=99
  const before=JSON.stringify(s)
  const set=prepareDraftSet(s,{...options,available:formats.filter(k=>k!=='video')})
  assert.equal(set.batchReady,false)
  assert.deepEqual(set.issues.map(x=>[x.kind,x.reason]),[['carousel','stale'],['infographic','invalid'],['diagram','missing'],['video','unavailable']])
  assert.deepEqual(set.outputs.map(x=>x.kind),['post','article','book'])
  assert.equal(JSON.stringify(s),before)
})
test('revoked fact approval and an unresolved attached image block draft set preparation; stage gate is explicit',()=>{
  const s=campaign()
  s.cover={id:'picture',alt:'Existing selected source'}
  const image=prepareDraftSet(s,options)
  assert.equal(image.batchReady,false);assert.equal(image.outputs.length,0)
  assert.ok(image.issues.every(x=>x.reason==='approval'))
  delete s.cover
  s.brief.facts=['Withdrawn source'];s.prefs.facts=[{lang:'en',text:'Withdrawn source',category:'fact',status:'revoked'}]
  const revoked=prepareDraftSet(s,options)
  assert.equal(revoked.outputs.length,0);assert.ok(revoked.issues.every(x=>x.reason==='approval'))
  s.stage=3
  assert.throws(()=>prepareDraftSet(s,options),/review/i)
})

test('one layout failure leaves other valid native candidates available for review, but not batch-ready',()=>{
  const s=campaign()
  s.variants.post.copy.sections[0].body='A lengthy passage. '.repeat(700)
  s.variants.post.budget=5000
  const set=prepareDraftSet(s,options)
  assert.equal(set.batchReady,false)
  assert.deepEqual(set.issues.map(x=>[x.kind,x.reason]),[['post','layout']])
  assert.deepEqual(set.outputs.map(x=>x.kind),formats.filter(k=>k!=='post'))
})
