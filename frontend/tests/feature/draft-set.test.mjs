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
function campaign(lang='en',videoMode){
  const s=versoAgent.start(lang)
  if(videoMode)s.brief.videoMode=videoMode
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

test('reviewed poster and carousel use deterministic native composition recipes, not the old uniform card layout',()=>{
  for(const lang of ['en','fr']){
    const s=campaign(lang)
    const kit={...neutral,name:'Actual approved kit',font:'DM',heading:'Fraunces',extraSwatches:['#B22C31','#007060']}
    const a=prepareDraftSet(s,{...options,brand:kit}),b=prepareDraftSet(s,{...options,brand:kit})
    assert.ok(a.batchReady,JSON.stringify(a.issues));assert.ok(b.batchReady,JSON.stringify(b.issues))
    for(const kind of ['post','carousel']){
      const [visual,again]=[a,b].map(set=>set.outputs.find(v=>v.kind===kind).project)
      assert.ok(visual.pages.every(p=>p.layers.some(l=>l.decoration)),'Use the actual native recipe geometry')
      assert.deepEqual(visual.pages.map(({id,...p})=>p),again.pages.map(({id,...p})=>p),'Reviewed seed makes deterministic visual choices, independent file IDs')
      assert.notEqual(visual.id,again.id)
      for(const [i,p] of visual.pages.entries()){
        assert.deepEqual(p.brand,kit)
        assert.equal(p.layers.find(l=>l.field==='title').face,kit.heading)
        if(p[lang].body)assert.equal(p.layers.find(l=>l.field==='body').face,kit.font)
        assert.ok(p.layers.every(l=>['text','box','brand'].includes(l.kind)&&!l.libraryPack&&!l.elementId&&!l.photo))
        for(const l of p.layers.filter(l=>l.kind==='text'&&!l.field)){
          assert.equal(l[lang==='en'?'fr':'en'],undefined)
          assert.ok(l[lang]===kit.name||/^\d{2}(?: \/ \d{2})?$/.test(l[lang]),'Only actual imprint and page/step numbers, no template claims')
        }
        assert.deepEqual(p[lang==='en'?'fr':'en'],{label:'',title:'',body:'',footer:'',caption:'',alt:''},'No invented translation')
        const v=s.variants[kind].copy
        assert.equal(p[lang].title,i?v.sections[i-1].title:v.title)
        if(kind==='post'){assert.equal(p[lang].label,v.sections[0].title);assert.equal(p[lang].body,v.sections[0].body)}
        else assert.equal(p[lang].body,i?v.sections[i-1].body:'')
      }
      const copied=importProject(JSON.stringify(visual))
      assert.deepEqual(copied.pages,visual.pages)
    }
  }
})

test('reviewed seeds vary real layout geometry, and carousel follows the selected number of sections',()=>{
  const s=campaign()
  s.chosen=['post','carousel'];s.active='post'
  const signatures=[]
  for(let seed=0;seed<4;seed++){
    for(const kind of s.chosen)s.variants[kind].seed=seed
    const candidate=prepareDraftSet(s,options)
    assert.ok(candidate.batchReady,JSON.stringify(candidate.issues))
    signatures.push(JSON.stringify(candidate.outputs.map(o=>o.project.pages[0].layers.map(l=>[l.kind,l.decoration,l.x,l.y,l.w,l.h,l.size,l.ink]))))
  }
  assert.equal(new Set(signatures).size,4,'Different seeds produce genuinely different mathematical layouts')
  const v=s.variants.carousel
  v.copy.sections=v.copy.sections.slice(0,2);v.count=2
  const shorter=prepareDraftSet(s,options)
  assert.ok(shorter.batchReady,JSON.stringify(shorter.issues))
  assert.equal(shorter.outputs.find(o=>o.kind==='carousel').project.pages.length,3)
})

test('missing selected brand fonts block reviewed visual materialization instead of silently measuring a substitute',()=>{
  const s=campaign()
  s.chosen=['post','carousel','infographic'];s.active='post'
  const brand={...neutral,heading:'StudioFont_11111111111111111111111111111111'}
  const set=prepareDraftSet(s,{...options,brand})
  assert.equal(set.batchReady,false)
  assert.deepEqual(set.outputs,[])
  assert.ok(set.issues.every(x=>x.reason==='layout'&&/Restore the selected brand fonts/.test(x.message)))
})

test('Explicit whiteboard video intent creates real editable sequential drawing layers under exact source and access',()=>{
  for(const lang of ['en','fr']){
    const s=campaign(lang,'whiteboard'),before=structuredClone(s)
    const refused=prepareDraftSet(s,options)
    assert.equal(refused.batchReady,false);assert.deepEqual(refused.issues.map(x=>[x.kind,x.reason]),[['video','unavailable']])
    const approved=prepareDraftSet(s,{...options,whiteboardAllowed:true})
    assert.ok(approved.batchReady,JSON.stringify(approved.issues));assert.deepEqual(s,before)
    const out=approved.outputs.find(x=>x.kind==='video'),p=importProject(JSON.stringify(out.project))
    assert.equal(approved.source.brief.videoMode,'whiteboard');assert.equal(p.creativeMode,'whiteboard')
    assert.equal(p.pages.length,s.variants.video.count+1)
    const v=s.variants.video.copy
    p.pages.forEach((pg,i)=>{
      assert.equal(pg.timing.effect,'None');assert.ok(pg.light);assert.equal(pg.timing.source,undefined)
      const headline=pg.layers.find(l=>l.id==='headline'),detail=pg.layers.find(l=>l.id==='detail')
      assert.equal(content(pg,headline,lang),i?v.sections[i-1].title:v.title)
      if(i)assert.equal(content(pg,detail,lang),v.sections[i-1].body)
      assert.equal(headline.motion.interactionType,'draw_trace');assert.equal(headline.motion.writeMode,'word_by_word');assert.equal(headline.motion.presenterEnabled,true)
      if(detail)assert.ok(detail.motion.startTime>headline.motion.startTime+headline.motion.drawDuration)
      for(const layer of pg.layers.filter(l=>l.motion))assert.ok(layer.motion.startTime+layer.motion.drawDuration+180<pg.duration*1000)
      assert.equal(pg[lang==='en'?'fr':'en'].caption,'')
    })
    assert.equal(p.narrationScript,undefined)
    assert.equal(p.pages[0][lang].caption,v.caption)
    if(process.env.VERSO_DRAFT_SET_WHITEBOARD_FIXTURE&&lang==='en')writeFileSync(process.env.VERSO_DRAFT_SET_WHITEBOARD_FIXTURE,JSON.stringify(approved))
    const stale=prepareDraftSet({...s,brief:{...s.brief,videoMode:undefined}},{...options,whiteboardAllowed:true})
    assert.ok(stale.issues.some(x=>x.kind==='video'&&x.reason==='stale'))
  }
})

test('reviewed infographic materializes the native print staircase with exact independent grouped content',()=>{
  for(const lang of ['en','fr']){
    const s=campaign(lang)
    s.chosen=['infographic'];s.active='infographic'
    const kit={...neutral,name:'Reviewed identity',font:'DM',heading:'Fraunces',extraSwatches:['#B22C31','#007060']}
    const original=JSON.stringify(s),signatures=[]
    const v=s.variants.infographic
    for(const seed of [0,1,2,3]){
      v.seed=seed
      const result=prepareDraftSet(s,{...options,brand:kit})
      assert.ok(result.batchReady,JSON.stringify(result.issues))
      const file=result.outputs[0].project,pg=file.pages[0]
      assert.equal(file.contentType,'infographic')
      assert.deepEqual(pg.brand,kit)
      assert.equal(pg[lang].title,v.copy.title)
      assert.equal(pg[lang].caption,v.copy.caption)
      assert.deepEqual(pg[lang==='en'?'fr':'en'],{label:'',title:'',body:'',footer:'',caption:'',alt:''})
      for(const [i,section] of v.copy.sections.entries()){
        const title=pg.layers.find(l=>l.id==='step-'+(i+1))
        const detail=pg.layers.find(l=>l.id==='note-'+(i+1))
        assert.equal(title[lang],section.title)
        assert.equal(detail[lang],section.body)
        assert.equal(title.face,kit.heading)
        assert.equal(detail.face,kit.font)
        assert.ok(title.folderId&&title.folderId===detail.folderId,'Editable section carries panel, heading and detail as one native group')
        assert.ok(pg.layers.some(l=>l.folderId===title.folderId&&l.kind==='box'))
      }
      assert.ok(pg.layers.every(l=>['text','box','brand'].includes(l.kind)&&!l.visual&&!l.elementId&&!l.libraryPack&&!l.photo))
      assert.ok(pg.layers.some(l=>l.kind==='box'&&kit.extraSwatches.includes(l.ink)),'Real approved extra palette is used as decorative ink')
      assert.deepEqual(importProject(JSON.stringify(file)).pages,file.pages)
      signatures.push(JSON.stringify(pg.layers.map(l=>[l.kind,l.x,l.y,l.w,l.h,l.ink])))
    }
    assert.equal(new Set(signatures).size,4)
    v.seed=0;assert.equal(JSON.stringify(s),original)
    v.copy.sections=v.copy.sections.slice(0,2);v.count=2
    const shorter=prepareDraftSet(s,{...options,brand:kit})
    assert.ok(shorter.batchReady,JSON.stringify(shorter.issues))
    assert.equal(shorter.outputs[0].project.pages[0].layers.filter(l=>l.id.startsWith('step-')).length,2)
    // Eight actual reviewed input sections fit when the wording is short;
    // impossible long passages stay in the source instead of disappearing.
    v.count=8
    v.copy.sections=Array.from({length:8},(_,i)=>({title:(lang==='fr'?'Rubrique ':'Topic ')+(i+1),body:(lang==='fr'?'Texte vérifié ':'Reviewed note ')+(i+1)}))
    const eight=prepareDraftSet(s,{...options,brand:kit})
    assert.ok(eight.batchReady,JSON.stringify(eight.issues))
    assert.equal(eight.outputs[0].project.pages[0].layers.filter(l=>l.id.startsWith('step-')).length,8)
    v.budget=5000;v.copy.sections[0].body='A lengthy reviewed passage. '.repeat(130)
    const blocked=prepareDraftSet(s,{...options,brand:kit})
    assert.equal(blocked.batchReady,false)
    assert.deepEqual(blocked.outputs,[])
    assert.ok(blocked.issues.some(i=>i.kind==='infographic'&&i.reason==='layout'))
    assert.equal(blocked.source.variants[0].copy.sections[0].body,v.copy.sections[0].body)
  }
})
