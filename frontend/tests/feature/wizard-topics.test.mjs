import assert from 'node:assert/strict'
import test from 'node:test'
import { versoAgent as api, formats, compose } from '../../src/verso-agent/index.ts'
import { topics } from '../../src/verso-agent/lexicon.ts'

const setup=(topic,extra={})=>({...api.start('en').brief,topic,...extra})
test('A tie needs a subject choice or supplied evidence',()=>{
  const limits={language:'en',available:formats,pages:10}
  for(const [lang,topic] of [['fr','Passation de projet et demande de financement'],['en','Project handover and grant proposal']]){
    const brief=setup(topic,{lang})
    const match=api.explain(brief)
    assert.equal(match.domain,null)
    assert.deepEqual(match.alternatives.map(m=>m.domain).sort(),['funding','handover'])
    assert.equal(api.advance({...api.start(lang),brief},limits).code,'fact-required')
    for(const {domain,subject} of match.alternatives){
      const selected={...brief,focus:domain}
      assert.equal(api.explain(selected).domain,domain)
      assert.equal(api.analyse(selected).subject,subject)
      assert.equal(api.advance({...api.start(lang),brief:selected},limits).ok,true)
      assert.equal(api.explain({...selected,literal:true}).domain,null)
      assert.equal(api.explain({...selected,topic:'Rivers'}).domain,null)
    }
    assert.equal(api.validState({...api.start(lang),brief:{...brief,focus:[0]}}),false)
  }
})
test('Private facts and word fragments cannot select a topic',()=>{
  for(const topic of ['a wish to grant','les dossiers','projet','customer','help deskless','repassation de projets'])
    assert.equal(api.explain(setup(topic,{facts:['Customer support','Project handover']})).domain,null)
  const prefs={...api.start('fr').prefs,facts:[{lang:'fr',text:'Événement',source:'Service client'}]}
  assert.equal(api.validState(api.start('fr',prefs)),true)
  assert.equal(api.validState(api.start('fr',{...prefs,facts:[{...prefs.facts[0],source:5}]})),false)
  assert.equal(api.explain(setup('DEMANDE D’ASSISTANCE')).domain,'support')
  assert.equal(api.explain(setup('logo logo logo for grant writing')).domain,'funding')
})
test('The requester and service team read opposite instructions',()=>{
  for(const [lang,topic,audience,staff,client] of [
    ['fr','service client','Nos clients','Reformulez','Expliquez'],
    ['en','customer support','Our customers','Restate','Explain'],
  ]){
    const b=setup(topic,{lang,audience})
    const write=audience=>compose({brief:{...b,audience},kind:'article',title:'Test',count:8,maxWords:500,seed:0}).copy
    assert.ok(write(audience).sections[0].body.startsWith(client))
    for(const reader of ['customer support team',''])
      assert.ok(write(reader).sections[0].body.startsWith(staff))
    for(const reader of ['clients et enseignants','customers and teachers'])
      assert.equal(api.context({...b,audience:reader},'article','paragraph').reader,'unspecified')
  }
})
test('Tone changes the ranking and preferences override it, without altering other contexts',()=>{
  const brief=setup('grant proposal',{goal:'guide'})
  const warm={...brief,tone:'warm'}
  const original=api.headings(warm)
  assert.equal(original[0].angle,'question')
  assert.equal(api.headings(brief)[0].angle,'steps')
  const weights={contrast:1}
  assert.equal(api.headings(warm,{weights})[0].angle,'contrast')
  assert.deepEqual(api.explain(warm,weights).ranking.map(a=>a.angle),api.headings(warm,{weights}).map(a=>a.angle))
  assert.deepEqual(api.headings(warm),original)
  const exclude=original.map(p=>p.title)
  assert.ok(api.headings(warm,{exclude,seed:1}).every(p=>!exclude.includes(p.title)))
})
test('Every subject has a complete bilingual sequence and a usable seven-format draft',()=>{
  for(const {cues,domain} of topics) for(const lang of ['fr','en']){
    const brief=setup(cues[0],{lang})
    assert.equal(api.explain(brief).domain,domain)
    const title=api.headings(brief)[0].title
    for(const kind of formats){
      const preset=api.defaults(kind,10)
      const draft=api.build({...api.start(lang),brief,title},kind,preset.count,preset.budget,10,false)
      assert.ok(draft.ok,lang+' '+domain+' '+kind+' '+draft.error)
    }
    const {copy,issues}=compose({brief,kind:'article',count:8,seed:0,maxWords:500,title})
    assert.deepEqual(issues,[])
    assert.equal(new Set(copy.sections.map(p=>p.title)).size,8)
  }
})
