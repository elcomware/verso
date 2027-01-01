import assert from 'node:assert/strict'
import test from 'node:test'
import {compose,formats,start,build,source,validState,editorialPlan,selectPoint,replacePoints} from '../../src/verso-agent/index.ts'
const cases=[
 {lang:'en',topic:'Town pottery circle',audience:'Families',goal:'invite',action:'Reserve a place.',facts:['Registration is free.','Saturday at 10 am.','Bring a towel.','Venue details by email.']},
 {lang:'fr',topic:'Atelier de céramique',audience:'Parents',goal:'explain',action:'Posez votre question.',facts:['Le tarif est de 5 000 XOF.','Samedi à 10 h.','Apportez une serviette.','Renseignements par courriel.']}
]
for(const brief of cases)test(`Grounded ${brief.lang}: seven editorial structures, all exact facts, no invented detail`,()=>{
 const b={...start(brief.lang).brief,...brief,literal:true};const outputs=[];const decisions=[]
 for(const kind of formats){
   const opts={brief:b,kind,count:kind==='post'?1:3,maxWords:120,title:brief.topic,seed:0};const plan=editorialPlan(b,kind,opts.count)
   assert.deepEqual(plan.evidence.map(e=>e.text),brief.facts);assert.deepEqual(plan.evidence.map(e=>e.role),['cost','time','requirement','contact'])
   assert.equal(plan.form,kind==='video'?'spoken':['infographic','diagram'].includes(kind)?'label':'prose')
   assert.equal(plan.reader,'family');assert.equal(plan.goal,brief.goal)
   decisions.push(plan.intent)
   const res=compose(opts);assert.deepEqual(res.issues,[],kind+':'+res.issues);assert.ok(res.words<=120)
   assert.ok(res.copy.sections.at(-1).body.includes(brief.action));assert.equal(res.copy.sections.length,opts.count)
   for(const fact of brief.facts){assert.equal(res.copy.caption.split(fact).length,2);assert.equal(res.copy.sections.map(s=>s.body).join('\n').split(fact).length,2,kind+' should use all complete evidence when space permits')}
   outputs.push(res.copy.sections.map(s=>s.title+'\n'+s.body).join('\n'))
   assert.deepEqual(compose(opts),res)
   const tight=compose({...opts,maxWords:res.words-2});if(!tight.issues.length){assert.ok(tight.words<=res.words-2);for(const f of brief.facts)assert.ok(tight.copy.caption.includes(f))}
 }
 assert.equal(new Set(decisions).size,7);assert.equal(new Set(outputs).size,7,'Formats should not merely repeat the same section texts')
})
test('Current exact approvals and existing protected copy stay untouched across format-specific regeneration',()=>{
 let s=start('en');s.brief={...s.brief,topic:'Orchard map',literal:true,goal:'guide'};s.title='Orchard map';s.chosen=['diagram','article'];s.active='diagram';s.stage=3
 s=replacePoints(s,[{lang:'en',text:'Plot A costs 500 XOF.',category:'fact',status:'approved',source:'PRIVATE source note'}]);s=selectPoint(s,'Plot A costs 500 XOF.')
 const built=build(s,'diagram',3,92,10,false);assert.ok(built.ok,built.error);s.variants.diagram=built.draft
 assert.doesNotMatch(JSON.stringify(built.draft.copy),/PRIVATE source note/)
 built.draft.copy.sections[0].locked=true;const saved=structuredClone(s)
 const rerun=build(s,'diagram',3,92,10,false,{renew:true});assert.ok(rerun.ok,rerun.error);assert.deepEqual(rerun.draft.copy.sections[0],saved.variants.diagram.copy.sections[0]);assert.deepEqual(s,saved);assert.equal(rerun.draft.source,source(s));assert.ok(validState({...s,variants:{diagram:rerun.draft}}))
 const revoked=replacePoints(s,[{lang:'en',text:'Plot A costs 500 XOF.',category:'fact',status:'revoked'}]);assert.equal(build(revoked,'diagram',3,92,10,false).ok,false)
})
test('Goal influences actual non-factual guidance, not a claim of research; authored literal topic never invokes a matched domain',()=>{
 const b={...start('en').brief,topic:'School admissions',audience:'Parents'}
 const req={brief:b,kind:'video',count:3,maxWords:120,title:'Admissions',seed:0}
 const guide=compose(req),explain=compose({...req,brief:{...b,goal:'explain'}});assert.deepEqual(guide.issues,[]);assert.deepEqual(explain.issues,[])
 assert.notEqual(guide.copy.sections[0].body,explain.copy.sections[0].body)
 assert.match(guide.copy.sections[0].body,/your child/)
 const literal=compose({...req,brief:{...b,literal:true,facts:['Applications are accepted at the library.']}})
 assert.deepEqual(literal.issues,[]);assert.ok(literal.copy.sections[0].body.includes('Applications are accepted at the library.'));assert.doesNotMatch(literal.copy.sections.slice(1).map(s=>s.body).join(' '),/your child|admissions officer/)
})

test('Sparse niche input gets reader- and goal-aware unanswered questions rather than generic claims',()=>{
  const b={...start('en').brief,topic:'A new pottery group',literal:true,facts:['Registration is free.'],audience:'Families',goal:'guide'}
  const r={brief:b,kind:'article',count:4,title:b.topic,maxWords:140,seed:0}
  const family=compose(r),staff=compose({...r,brief:{...b,audience:'Teachers'}}),invite=compose({...r,brief:{...b,goal:'invite'}})
  assert.deepEqual(family.issues,[]);assert.deepEqual(staff.issues,[]);assert.deepEqual(invite.issues,[])
  assert.match(family.copy.sections[1].body,/families/);assert.match(staff.copy.sections[1].body,/team/)
  assert.match(invite.copy.sections[1].body,/next step/)
  assert.ok(family.copy.sections.slice(1,-1).every(s=>s.title.startsWith('To verify · ')&&s.body.includes('?')))
  assert.ok(!family.copy.sections.slice(1,-1).some(s=>s.title.includes('Resources')),'Known cost should not be the next missing detail')
})
