import test from 'node:test'
import assert from 'node:assert/strict'
import { versoAgent as agent } from '../../src/verso-agent/index.ts'

test('agreement suggestions preserve exact offsets and never touch approved input', () => {
  for (const [lang, input, output] of [
    ['en','The school check the application.','The school checks the application.'],
    ['en','They is ready. The parents has the file.','They are ready. The parents have the file.'],
    ['fr','Les écoles vérifie les nouvelles demandes.','Les écoles vérifient les nouvelles demandes.'],
    ['fr','L’école reçoivent le dossier.','L’école reçoit le dossier.'],
    ['fr',"Bonjour.\nLes e\u0301le\u0300ves est prêts.","Bonjour.\nLes e\u0301le\u0300ves sont prêts."],
  ]) {
    const brief=agent.start(lang).brief
    const plan=agent.context(brief,'article','paragraph')
    const fixed=agent.reviewSentence(input,plan).reverse().reduce((text,item)=>{
      assert.equal(text.slice(item.from,item.to),item.original)
      assert.ok(item.explanation.length)
      return text.slice(0,item.from)+item.suggestion+text.slice(item.to)
    },input)
    assert.equal(fixed,output)
    assert.deepEqual(agent.reviewSentence(fixed,plan),[])
  }
})

test('scope and language limit rules to the relevant text', () => {
  const b=agent.start('en').brief
  for(const [format,scope] of [['diagram','paragraph'],['infographic','paragraph'],['book','headline']])
    assert.deepEqual(agent.reviewSentence('The school check',agent.context(b,format,scope)),[])
  const plan=agent.context(b,'post','paragraph')
  for(const original of ['“The school check”','The teacher and the student are here.','The school check-in begins.','Les parents est ici.','They are present.','It is done.'])
    assert.deepEqual(agent.reviewSentence(original,plan),[])
  assert.equal(agent.context(b,'video','paragraph').form,'spoken')
  assert.equal(agent.context(b,'video','caption').form,'prose')
})

test('an admissions closing line reflects the reader without changing the facts or topic', () => {
  for (const [lang, family, staff, a, b] of [
    ['en','Parents','School leaders','your application','contacting the family'],
    ['fr','Familles','Équipes des admissions','votre dossier','contacter la famille'],
  ]) {
    const brief=Object.freeze({...agent.start(lang).brief,topic:'School admissions',audience:family,action:'Approved'})
    const bank={has:()=>true}
    const other={...brief,audience:staff}
    assert.equal(agent.context(brief,'post','closing').reader,'family')
    assert.equal(agent.context(other,'post','closing').reader,'staff')
    assert.ok(agent.sentences(brief,bank)[0].text.includes(a))
    assert.ok(agent.sentences(other,bank)[0].text.includes(b))
    assert.equal(brief.action,'Approved')
    assert.ok(!agent.sentences({...brief,literal:true},bank)[0].text.includes(a))
  }
})
