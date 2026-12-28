import test from 'node:test'
import assert from 'node:assert/strict'
import {versoAgent as agent} from '../../src/verso-agent/index.ts'

const pairs={
  en:[
    ['When does the workshops start?', 'When do the workshops start?'],
    ['Where are the nearest office?', 'Where is the nearest office?'],
    ['Why do the editor keeps this version?', 'Why does the editor keep this version?'],
    ['What time does the session begins?', 'What time does the session begin?'],
    ['How often do our new students meets?', 'How often do our new students meet?'],
    ['How long has the tickets been available?', 'How long have the tickets been available?'],
    ['Can the school send us a updated registration form?', 'Can the school send us an updated registration form?'],
    ['Did the presenter went home?', 'Did the presenter go home?'],
    ['Have the writer chosen a title?', 'Has the writer chosen a title?'],
    ['Does the customer support team needs a reply?', 'Does the customer support team need a reply?'],
    ['The support team should always replies to the customer.', 'The support team should always reply to the customer.'],
    ['Isn’t the workshops free?', 'Aren’t the workshops free?'],
    ['Aren’t she the editor?', 'Isn’t she the editor?'],
    ['There are a new subscription.', 'There is a new subscription.'],
    ['There is three seats left.', 'There are three seats left.'],
    ['Are there an opening?', 'Is there an opening?'],
    ['Is there any updates?', 'Are there any updates?'],
    ['There was several issues.', 'There were several issues.'],
    ['The number of registrations have increased.', 'The number of registrations has increased.'],
    ['A number of customers has already replied.', 'A number of customers have already replied.'],
    ['The list of new participants are attached.', 'The list of new participants is attached.'],
    ['Each of us have a copy.', 'Each of us has a copy.'],
    ['One of the new coordinators are here.', 'One of the new coordinators is here.'],
    ['Both of us needs the receipt.', 'Both of us need the receipt.'],
    ['Everyone on the list is here. Nobody have the file.', 'Everyone on the list is here. Nobody has the file.'],
    ['Someone still need to sign.', 'Someone still needs to sign.'],
    ['The author and I was at the workshop.', 'The author and I were at the workshop.'],
    ['The updated application forms is available.', 'The updated application forms are available.'],
    ['Our support tickets usually arrives by email.', 'Our support tickets usually arrive by email.'],
    ['However, the delivery dates has changed.', 'However, the delivery dates have changed.'],
    ['Today, the editor will probably sends the summary.', 'Today, the editor will probably send the summary.'],
    ['We have the receipts; the clients needs a copy.', 'We have the receipts; the clients need a copy.'],
    ['Our monthly newsletter normally include a reminder.', 'Our monthly newsletter normally includes a reminder.'],
    ['Each partner should already have wrote a proposal.', 'Each partner should already have written a proposal.'],
  ],
  fr:[
    ['Les places serait disponible.', 'Les places seraient disponibles.'],
    ['La date devrait être confirmé.', 'La date devrait être confirmée.'],
    ['Les demandes ne pourrait pas encore être validé.', 'Les demandes ne pourraient pas encore être validées.'],
    ['Les factures ne seraient pas encore arrivé.', 'Les factures ne seraient pas encore arrivées.'],
    ['La pièce jointe sera également transmis.', 'La pièce jointe sera également transmise.'],
    ['Les participantes se sont inscrit à la formation.', 'Les participantes se sont inscrites à la formation.'],
    ['Elle s’est connecté ce matin.', 'Elle s’est connectée ce matin.'],
    ['Elle se est installé ici.', 'Elle s’est installée ici.'],
    ['Les candidates s’est présentées.', 'Les candidates se sont présentées.'],
    ['Je me inscris à la conférence.', 'Je m’inscris à la conférence.'],
    ['Elle ne le a pas reçu.', 'Elle ne l’a pas reçu.'],
    ['Nous l’avons reçu. Elles l’a envoyé.', 'Nous l’avons reçu. Elles l’ont envoyé.'],
    ['Les clients nous aurait répondu.', 'Les clients nous auraient répondu.'],
    ['Les demandes n’aurait jamais été reçu.', 'Les demandes n’auraient jamais été reçues.'],
    ['Vous devriez le téléchargé.', 'Vous devriez le télécharger.'],
    ['Elles n’ont pas pu réservé la salle.', 'Elles n’ont pas pu réserver la salle.'],
    ['Ils ont dû reporté la réunion.', 'Ils ont dû reporter la réunion.'],
    ['Pourriez-tu confirmer la date ?', 'Pourrais-tu confirmer la date ?'],
    ['Pourquoi ne peut-ils pas participé ?', 'Pourquoi ne peuvent-ils pas participer ?'],
    ['Où est-elles inscrit ?', 'Où sont-elles inscrites ?'],
    ['Avez-ils déjà réservé ?', 'Ont-ils déjà réservé ?'],
    ['A-t-elles fini ?', 'Ont-elles fini ?'],
    ['À quelle heure commence-il ?', 'À quelle heure commence-t-il ?'],
    ['Ne avez-vous pas reçu le billet ?', 'N’avez-vous pas reçu le billet ?'],
    ['N’est-elles pas encore connecté ?', 'Ne sont-elles pas encore connectées ?'],
    ['Quand est-ce que les inscriptions sera ouverte ?', 'Quand est-ce que les inscriptions seront ouvertes ?'],
    ['Pourquoi est-ce qu’elle ne peut pas envoyé le formulaire ?', 'Pourquoi est-ce qu’elle ne peut pas envoyer le formulaire ?'],
    ['Aujourd’hui, les dates restent ouvertes. En revanche, les places est limitées.', 'Aujourd’hui, les dates restent ouvertes. En revanche, les places sont limitées.'],
    ['La atelier est gratuit ; les inscriptions est ouverte.', 'L’atelier est gratuit ; les inscriptions sont ouvertes.'],
    ['Consultez le horaire de la école.', 'Consultez l’horaire de l’école.'],
    ['Nous répondons à les clients de le centre.', 'Nous répondons aux clients du centre.'],
    ['Cette belle histoire est vrai.', 'Cette belle histoire est vraie.'],
    ['Le beau hôtel est fermé.', 'Le bel hôtel est fermé.'],
    ['Un vieux établissement est ouvert.', 'Un vieil établissement est ouvert.'],
  ],
}
const controls={
  en:[
    'The author and illustrator is here.', 'The author and illustrator are here.',
    'The number of forms is correct.', 'A number of teachers have replied.',
    'The service desk is open.', 'Our support team can help.', 'The project review process is simple.',
    'The guide book is on the desk.', 'Do it now.', 'Do you do checks here?', 'We do checks here.',
    'The support team is ready.', 'The support team are ready.', 'Were I to sign, would it help?',
    'Aren’t I early?', 'I am not late.', 'Is the school open?', 'How often does it rain?',
    'Did the editor ask who had sent the draft?', 'Why have the editors chosen the first cover?',
    'There is a book and two pens.', 'Are there any questions?', 'There are no seats left.',
    'They may have work to do.', 'A school trip starts early.', 'The payment details are correct.',
    'The project deadline, which we discussed yesterday, has changed.', 'The authors whose work we publish are here.',
    'On Monday, please send the latest draft.', 'If I were you, I would keep this example.',
  ],
  fr:[
    'La date aurait été confirmée hier.', 'Les pages sont encore en cours de relecture.',
    'Nous nous sommes parlé.', 'Elles se sont écrit.', 'Elles se sont donné la main.',
    'Elles se sont fixé des objectifs.', 'Elles se sont rendu compte du problème.',
    'Les lettres qu’elles ont reçues sont importantes.', 'Elles ne les ont pas envoyées.',
    'Elle l’a reçue.', 'Je vous les ai envoyées.', 'Elles s’en sont souvenues.',
    'N’ont-ils pas déjà répondu ?', 'Que fait-il ?', 'Sont-elles toutes disponibles ?',
    'Comment puis-je vous aider ?', 'A-t-on la liste ?', 'À qui appartiennent-ils ?',
    'Ont-elles pu la transmettre ?', 'Puis-je vous demander de le lire ?',
    'Nous avons choisi de les aider.', 'Elle a pris le temps de le faire.',
    'Le titre du livre est clair.', 'La responsable est disponible.', 'Nous devrions être prêts.',
    'Il est possible de les télécharger.', 'Elle est en train de le relire.',
  ],
}

function verify(lang,source,target,keep=[]){
  const plan=agent.context(agent.start(lang).brief,'article','paragraph')
  const review=text=>agent.reviewSentence(text,plan,keep)
  let end=0,corrected=''
  for(const f of review(source)){
    assert.equal(f.original,source.slice(f.from,f.to))
    assert.ok(f.from>=end&&f.to>f.from&&f.suggestion&&f.explanation&&f.rule.startsWith(lang+'.'))
    corrected+=source.slice(end,f.from)+f.suggestion
    end=f.to
  }
  return {source,target,actual:corrected+source.slice(end),again:review(target).map(f=>[f.original,f.suggestion])}
}

for(const lang of ['en','fr']){
  test(lang+' questions, modifiers, negation and agreement in editorial copy',()=>{
    const failures=[]
    for(const [source,target] of [...pairs[lang],...controls[lang].map(s=>[s,s])]){
      const row=verify(lang,source,target)
      if(row.actual!==target||row.again.length)failures.push(row)
    }
    assert.deepEqual(failures,[])
  })
}

test('public-domain dialogue is read as ordinary prose, including less common word order',()=>{
  // Jane Austen, Pride and Prejudice, chapter I, 1894 edition.
  // https://www.gutenberg.org/files/1342/1342-h/1342-h.htm
  const en=['Do not you want to know who has taken it?', 'You want to tell me, and I have no objection to hearing it.']
  // Guy de Maupassant, La Parure, Flammarion, 1885.
  // https://fr.wikisource.org/wiki/Contes_du_jour_et_de_la_nuit/La_Parure
  const fr=['Allait-elle lui parler ?', 'Tu te rappelles bien cette rivière de diamants que tu m’as prêtée pour aller à la fête du Ministère.']
  for(const [lang,samples] of Object.entries({en,fr})){
    for(const sentence of samples)assert.deepEqual(verify(lang,sentence,sentence).again,[])
  }
})

test('bilingual labels, protected phrases and punctuation keep exact UTF-16 spans',()=>{
  for(const [lang,source,target,keep] of [
    ['en','FR: Comment ça va ? They has a draft.\nThey has the book.','FR: Comment ça va ? They has a draft.\nThey have the book.'],
    ['en','FR — They has a draft. EN — They has a draft.','FR — They has a draft. EN — They have a draft.'],
    ['fr','EN: Il a écrit. FR: Où sont-elles inscrit ?','EN: Il a écrit. FR: Où sont-elles inscrites ?'],
    ['en','The project have an error. A hour later.','The project have an error. An hour later.',['Project have']],
    ['fr','Les écoles est ouvert. Les écoles sont fermé.','Les écoles est ouvert. Les écoles sont fermées.',['écoles est']],
    ['fr','Avez-elles reçu le dossier ?','Avez-elles reçu le dossier ?',['avez']],
    ['fr','« Et si elle était là ? » N’a-t-il pas reçu l’invitation ?','« Et si elle était là ? » N’a-t-il pas reçu l’invitation ?'],
    ['en','📚. However, the articles is ready.','📚. However, the articles are ready.'],
    ['en','See https://example.org/a/hour and @publish. Where is the files?', 'See https://example.org/a/hour and @publish. Where are the files?'],
  ]){
    const row=verify(lang,source,target,keep)
    assert.equal(row.actual,target,source)
    assert.deepEqual(row.again,[],target)
  }
})
