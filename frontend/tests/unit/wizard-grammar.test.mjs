import { test } from 'node:test'
import assert from 'node:assert/strict'
import { versoAgent as agent } from '../../src/verso-agent/index.ts'

const review=(lang,text,options={},format='article',scope='paragraph',keep=[])=>{
  const brief={...agent.start(lang).brief,...options}
  const findings=agent.reviewSentence(text,agent.context(brief,format,scope),keep)
  let end=0
  for(const m of findings){
    assert.equal(text.slice(m.from,m.to),m.original)
    assert.ok(m.from>=end && m.to>m.from && m.explanation && m.rule.startsWith(lang+'.'))
    assert.ok(['grammar','inflection','style'].includes(m.category))
    end=m.to
  }
  return findings.reverse().reduce((s,m)=>s.slice(0,m.from)+m.suggestion+s.slice(m.to),text)
}

const pairs={
  en:[
    ['The school send the form.','The school sends the form.'],
    ['These child are ready.','These children are ready.'],
    ['Each family need an example.','Each family needs an example.'],
    ['They can checks the list.','They can check the list.'],
    ['A parent have a application.','A parent has an application.'],
    ['The new articles was useful.','The new articles were useful.'],
    ['Your account usually require approval.','Your account usually requires approval.'],
    ['We has the file.','We have the file.'],
    ['She don’t need another form.','She doesn’t need another form.'],
    ['He does not works here.','He does not work here.'],
    ['The first student receive a letter.','The first student receives a letter.'],
    ['I is here. You has a message.','I am here. You have a message.'],
    ['Read the the short report.','Read the short report.'],
    ['This is an new project.','This is a new project.'],
    ['We need a example.','We need an example.'],
    ['A new visitor often go there.','A new visitor often goes there.'],
    ['The teachers does not know.','The teachers do not know.'],
    ['The children is here.','The children are here.'],
    ['Your page will opens tomorrow.','Your page will open tomorrow.'],
    ['They isn’t here.','They aren’t here.'],
    ['I were ready.','I was ready.'],
    ['They was ready.','They were ready.'],
  ],
  fr:[
    ['Les nouvelles demandes est prêt.','Les nouvelles demandes sont prêtes.'],
    ['Les familles était informées.','Les familles étaient informées.'],
    ['Les élèves recevra une lettre.','Les élèves recevront une lettre.'],
    ['Les écoles n’est pas ouvertes.','Les écoles ne sont pas ouvertes.'],
    ['Le dossier étaient prêt.','Le dossier était prêt.'],
    ['Ma école sera prête.','Mon école sera prête.'],
    ['Nos équipes terminera le dossier.','Nos équipes termineront le dossier.'],
    ['Les école sont ouvertes.','Les écoles sont ouvertes.'],
    ['La dossier est complet.','Le dossier est complet.'],
    ['Cette projet est utile.','Ce projet est utile.'],
    ['Un école est ouvert.','Une école est ouverte.'],
    ['Le ancienne école est fermée.','L’ancienne école est fermée.'],
    ['L’école reçoivent les pièces.','L’école reçoit les pièces.'],
    ['Ces petits filles sont prêtes.','Ces petites filles sont prêtes.'],
    ['Une nouvelle demande est accepté.','Une nouvelle demande est acceptée.'],
    ['Les documents sont complet.','Les documents sont complets.'],
    ['Les parents n’a pas le formulaire.','Les parents n’ont pas le formulaire.'],
    ['Les familles ne reçoit rien.','Les familles ne reçoivent rien.'],
    ['Nous vérifie les dossiers.','Nous vérifions les dossiers.'],
    ['Vous prépare les demandes.','Vous préparez les demandes.'],
    ['Les enfants fait un exercice.','Les enfants font un exercice.'],
    ['Elles est prêt.','Elles sont prêtes.'],
    ['Les résultats ne est pas prêt.','Les résultats ne sont pas prêts.'],
    ['Je ai une réponse.','J’ai une réponse.'],
    ['Le premier page est prêt.','La première page est prête.'],
    ['Les les parents participent.','Les parents participent.'],
    ['Édition. Les e\u0301coles a un site.','Édition. Les e\u0301coles ont un site.'],
    ['Les nouveaux dossiers est incomplets.','Les nouveaux dossiers sont incomplets.'],
    ['Le projet est terminée.','Le projet est terminé.'],
    ['Le nouveau outil est prêt.','Le nouvel outil est prêt.'],
    ['Les enseignants prépares les cours.','Les enseignants préparent les cours.'],
  ]
}
const controls={
  en:['James and Alex work here.', 'The school check-in starts now.', 'They do checks.', 'The school review process starts today.',
    'The families have a meeting.', 'A useful service.', 'An honest person.', 'My child and I have a question.',
    'The children who teach are here.', 'A UNICEF initiative.', '“She is here. They is here.”', 'The school and the family agree.',
    'A user has an example.', 'https://site.test/they/is #the @the', 'The brand Is Open.', 'We had had a meeting.',
    'We were here.', 'The teachers have a document.', 'The new school opens today.', 'These school forms are short.'],
  fr:['Les responsables sont disponibles.', 'Les élèves sont prêtes.', 'Nous nous préparons.', 'Vous vous préparez.',
    'Le personnel est prêt.', 'Les parents et la directrice sont là.', 'Le livre a été envoyé.', 'La famille est prête.',
    'Les écoles qui souhaitent participer sont ouvertes.', 'Ce sont des familles.', '« Bienvenue. Les écoles est là. »',
    'Je suis prête.', 'Je suis le guide.', 'Les codes sont corrects.', 'L’élève est prête.', 'La famille prépare le dossier.',
    'Un ancien élève répond.', 'C’est un formulaire.', 'Un nouvel outil est disponible.', 'École ouverte le samedi.']
}
for (const lang of ['en','fr']){
  test(lang+' exact corrections, already-correct text, ambiguity and exceptions',()=>{
    const failures=[]
    for (const [input,output] of [...pairs[lang],...controls[lang].map(t=>[t,t])]){
      const actual=review(lang,input)
      if(actual!==output) failures.push({input,actual,output})
      const again=review(lang,output)
      if(again!==output) failures.push({output,again})
    }
    assert.deepEqual(failures,[])
  })
}
test('register, speech and audience are scoped to their editorial role',()=>{
  const formal={tone:'formal'}
  assert.equal(review('en','We’re ready.',formal),'We are ready.')
  assert.equal(review('en','We’re ready.',formal,'video'),'We’re ready.')
  assert.equal(review('fr','Les infos sont ici.',formal),'Les informations sont ici.')
  assert.equal(review('en','Forms etc.',{},'video'),'Forms and so on.')
  assert.equal(review('fr','Des demandes etc.',{},'video'),'Des demandes et ainsi de suite.')
  assert.equal(review('fr','Transmettez le formulaire.',{audience:'Parents',goal:'guide'}),'Envoyez le formulaire.')
  assert.equal(review('en','Utilise the form.',{audience:'Parents and staff'}),'Utilise the form.')
  assert.equal(review('en','Utilise the form.',{audience:'Families',goal:'guide'}),'Use the form.')
  assert.equal(review('en','Utilise the form.',{audience:'Families',goal:'invite'}),'Utilise the form.')
  assert.equal(review('en','The school check.',{},'video','caption',['check']),'The school check.')
  assert.equal(review('fr','Les demandes est ici.',{},'infographic'),'Les demandes est ici.')
  assert.equal(review('en','The school check.'+'x'.repeat(16000)),'The school check.'+'x'.repeat(16000))
})
test('context changes the proposed copy but never the locked user text',()=>{
  for(const lang of ['fr','en']){
    const parent={...agent.start(lang).brief,topic:'Website design',audience:'Parents',action:'Approved'}
    const generate=opts=>agent.sentences({...parent,...opts},{has:()=>true})[0].text
    assert.notEqual(generate({}),generate({audience:'staff'}))
    assert.notEqual(generate({tone:'formal'}),generate({tone:'warm'}))
    assert.equal(generate({audience:'parents and staff'}),generate({audience:''}))
    assert.equal(parent.action,'Approved')
  }
})
test('a carousel direction changes only for the corresponding caption and destination',()=>{
  for(const [lang,text,suggestion] of [
    ['en','Swipe left for the next step.','Go to the next page'],
    ['fr','Faites glisser vers la gauche pour continuer.','Passez à la page suivante'],
  ]){
    const brief=agent.start(lang).brief
    for(const [format,scope,network] of [
      ['post','caption','LinkedIn'],['carousel','paragraph','LinkedIn'],['carousel','caption','Instagram']
    ])assert.deepEqual(agent.reviewSentence(text,agent.context(brief,format,scope,network)),[])
    const plan=agent.context(brief,'carousel','caption','LinkedIn')
    const [change]=agent.reviewSentence(text,plan)
    assert.equal(change.category,'style')
    assert.equal(change.suggestion,suggestion)
    assert.deepEqual(agent.reviewSentence('“'+text+'”',plan),[])
  }
})
test('article clarity proposes a shorter purpose phrase without changing protected or non-prose text',()=>{
  const context=agent.context(agent.start('en').brief,'article','paragraph')
  const text='The guide marks the path in order to help visitors.'
  const findings=agent.reviewSentence(text,context)
  const suggestion=findings.find(item=>item.rule==='en.concise-purpose')
  assert.ok(suggestion,'A real optional clarity suggestion is available')
  assert.equal(suggestion.category,'style')
  assert.equal(text.slice(suggestion.from,suggestion.to),'in order to')
  assert.equal(suggestion.suggestion,'to')
  assert.equal(review('en',text),'The guide marks the path to help visitors.')
  assert.equal(review('en','In order to help visitors, the guide marks the path.'),'To help visitors, the guide marks the path.')
  for(const protectedText of ['“In order to help visitors.”','The phrase in order to.','The guide is in order.']){
    assert.equal(review('en',protectedText),protectedText)
  }
  assert.equal(review('en',text,{},'article','paragraph',['in order to']),text)
  assert.equal(review('en',text,{},'video'),text)
  assert.equal(review('fr','Les visiteurs sont ici.'),'Les visiteurs sont ici.')
})
