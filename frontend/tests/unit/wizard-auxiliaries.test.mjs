import test from 'node:test'
import assert from 'node:assert/strict'
import { versoAgent as agent } from '../../src/verso-agent/index.ts'

const pairs = {
  en: [
    ['Does they wants the book?', 'Do they want the book?'],
    ['Did you wrote the letter?', 'Did you write the letter?'],
    ['Have she already sent it?', 'Has she already sent it?'],
    ['Has he went home?', 'Has he gone home?'],
    ['Is they ready?', 'Are they ready?'],
    ['Can she gives an example?', 'Can she give an example?'],
    ['We offer a hour-long course.', 'We offer an hour-long course.'],
    ['The newsletter include an useful link.', 'The newsletter includes a useful link.'],
    ['We need a hour and a honest answer.', 'We need an hour and an honest answer.'],
    ['An university is nearby.', 'A university is nearby.'],
    ['An unique opportunity.', 'A unique opportunity.'],
    ['What a unusual story!', 'What an unusual story!'],
    ['Please send a updated draft.', 'Please send an updated draft.'],
    ['An user needs a urgent reply.', 'A user needs an urgent reply.'],
    ['Each of the subscribers have a link.', 'Each of the subscribers has a link.'],
    ['Both of the designers writes here.', 'Both of the designers write here.'],
    ['One of these slides contain a graph.', 'One of these slides contains a graph.'],
    ['The title of the chapters are wrong.', 'The title of the chapters is wrong.'],
    ['The author and the illustrator is here.', 'The author and the illustrator are here.'],
    ['The criteria is clear.', 'The criteria are clear.'],
    ['These analysis are ready.', 'These analyses are ready.'],
    ['The photographer usually upload the images.', 'The photographer usually uploads the images.'],
    ['The editor have already wrote the article.', 'The editor has already written the article.'],
    ['They have went home.', 'They have gone home.'],
    ['I’ve just began.', 'I’ve just begun.'],
    ["We haven't yet chose the cover.", "We haven't yet chosen the cover."],
    ['She has took the file.', 'She has taken the file.'],
    ['They had gave us time.', 'They had given us time.'],
    ['They should have did the work.', 'They should have done the work.'],
    ['She has saw the letter.', 'She has seen the letter.'],
    ['The writer can’t submits the draft.', 'The writer can’t submit the draft.'],
    ['The editor did not wrote the headline.', 'The editor did not write the headline.'],
    ['He didn’t sent the link.', 'He didn’t send the link.'],
    ['She won’t be late. We could never went there.', 'She won’t be late. We could never go there.'],
    ['We should always gives an example.', 'We should always give an example.'],
    ['The classes usually begins early.', 'The classes usually begin early.'],
    ['The stories was online.', 'The stories were online.'],
    ['Our coordinator notify the guests.', 'Our coordinator notifies the guests.'],
  ],
  fr: [
    ['Est-ce que les invitations sont déjà envoyé ?', 'Est-ce que les invitations sont déjà envoyées ?'],
    ['Est-ce qu’elles a terminé ?', 'Est-ce qu’elles ont terminé ?'],
    ["Est-ce qu'il peut envoyé le titre ?", "Est-ce qu'il peut envoyer le titre ?"],
    ['Les publications est terminé.', 'Les publications sont terminées.'],
    ['Les abonnés ne reçoit plus rien.', 'Les abonnés ne reçoivent plus rien.'],
    ['Les rédactrices n’est toujours pas prêt.', 'Les rédactrices ne sont toujours pas prêtes.'],
    ['La couverture ne sont pas encore validé.', 'La couverture n’est pas encore validée.'],
    ['La calendrier est disponible.', 'Le calendrier est disponible.'],
    ['Ma histoire est court.', 'Mon histoire est courte.'],
    ['La heure est fixé.', 'L’heure est fixée.'],
    ['L’ancienne publication sont accessible.', 'L’ancienne publication est accessible.'],
    ['La liste des documents sont prêt.', 'La liste des documents est prête.'],
    ['Les pages du livre est numérotées.', 'Les pages du livre sont numérotées.'],
    ['La couverture de l’article restent simple.', 'La couverture de l’article reste simple.'],
    ['Les étapes de la publication est clair.', 'Les étapes de la publication sont claires.'],
    ['La rédactrice et la formatrice est arrivé.', 'La rédactrice et la formatrice sont arrivées.'],
    ['Les graphiques sera utile.', 'Les graphiques seront utiles.'],
    ['Les réseaux propose des solutions.', 'Les réseaux proposent des solutions.'],
    ['Les élèves vous remercie.', 'Les élèves vous remercient.'],
    ['Vous nous indique la date.', 'Vous nous indiquez la date.'],
    ['Nous télécharge le guide.', 'Nous téléchargeons le guide.'],
    ['Les éditeurs relisent le document. Nous corrige le titre.', 'Les éditeurs relisent le document. Nous corrigeons le titre.'],
    ['Je écris une lettre.', 'J’écris une lettre.'],
    ["J'avons déjà vérifier le titre.", "J'ai déjà vérifié le titre."],
    ['J’ont reçu la lettre.', 'J’ai reçu la lettre.'],
    ['Nous avons accepter le devis.', 'Nous avons accepté le devis.'],
    ['Les rédactrices ont envoyées les lettres.', 'Les rédactrices ont envoyé les lettres.'],
    ['Elles ont reçues les photos.', 'Elles ont reçu les photos.'],
    ['Les vidéos ont été publié.', 'Les vidéos ont été publiées.'],
    ['Les factures n’ont pas encore été envoyé.', 'Les factures n’ont pas encore été envoyées.'],
    ['Les lettres ont déjà été relues. La demande a été refuser.', 'Les lettres ont déjà été relues. La demande a été refusée.'],
    ['Il faut répondre à les clients.', 'Il faut répondre aux clients.'],
    ['La fin de le livre.', 'La fin du livre.'],
    ['À le directeur.', 'Au directeur.'],
    ['À les familles de les élèves.', 'Aux familles des élèves.'],
    ['Elle peut envoyé la demande.', 'Elle peut envoyer la demande.'],
    ['Ils doivent déjà préparé la séance.', 'Ils doivent déjà préparer la séance.'],
    ['Je vais téléchargé le document.', 'Je vais télécharger le document.'],
    ['Elles doivent déjà préparées les invitations.', 'Elles doivent déjà préparer les invitations.'],
    ['Les éditeurs partageait le lien.', 'Les éditeurs partageaient le lien.'],
    ['Nous annonçait le résultat.', 'Nous annoncions le résultat.'],
    ['Les équipes corrigera les tests.', 'Les équipes corrigeront les tests.'],
    ['Les équipes ne peuvent pas encore participé.', 'Les équipes ne peuvent pas encore participer.'],
    ['Les abonnés recevaient des nouvelles. Les éditeurs publiait des annonces.', 'Les abonnés recevaient des nouvelles. Les éditeurs publiaient des annonces.'],
  ],
}

const controls = {
  en: [
    'Do it now.', 'Does she have a book?', 'Did you do checks?', 'Are we ready?', 'We have complete information.', 'We have work to do.', 'I have share capital.', 'They do checks every day.',
    'The library schedule is available.', 'The project update looks good.', 'These school reports are important.',
    'The class schedule for the course is ready.', 'The class schedule.', 'We have saw blades.',
    'The class register contains every name.', 'The school open day begins tomorrow.', 'The school design competition is open.',
    'Many of these forms have been signed.', 'The caption and the title are short.', 'The school and I agree.',
    'They can found a company.', 'They can saw wood.', 'She has a book.', 'They have seen the link.',
    'An honest reply.', 'A user on a European platform.', 'It takes an hour.', 'A one-time offer.', 'An MBA programme.',
    'A UNICEF project.', 'An herb garden.', 'A historic event.', 'I read ‘We’ve went home. They has wrote.’',
    "I read 'We've went home. They has wrote.'", 'We use `we have went` as an example.', 'https://example.org/a/hour #a @user',
    'The stories that she writes are online.', 'A caption for the cover photo.', 'The document review process starts tomorrow.',
  ],
  fr: [
    'Est-ce que les courriels sont envoyés ?', 'Est-ce qu’elle a terminé ?', 'Elles les ont envoyées.', 'Elles ne les ont pas reçues.', 'Les lettres que nous avons envoyées sont ici.',
    'Nous nous sommes parlé.', 'Elle a fait corriger le document.', 'Elles ont eu une réponse.', 'Je suis le guide.',
    'Les élèves sont prêtes.', 'Nous étions bien à la réunion.', 'L’élève qui écrit a raison.', 'Il est venu hier.',
    "J'ai ouvert le document.", 'J’ai déjà signé.', 'Elle n’a jamais été invitée.', 'Le groupe et moi sommes ici.',
    'Ils vont aller à la réunion.', 'Il veut les aider.', 'Les documents ont été vérifiés.', 'Aidez-les à le faire.',
    'Je dois décider de les envoyer.', 'Elle pense à le lire.', 'Le titre de la lettre est précis.', 'Les lettres de la famille sont signées.',
    'Elle dit « Les pages est prête. »', 'Elle dit ‘J’ai écrit. Les pages est prête.’', "Il dit 'J'ai écrit. Les pages est prête.'",
    'Le projet dont les pages sont illustrées.', 'L’heure est fixée.', 'Les photos sont bien reçues.',
    'Les nouvelles offres seront publiées.', 'La personne qui nous écrit est ici.', 'Ce sont les factures.',
  ],
}

function check(lang, text, expected, keep=[]) {
  const plan=agent.context(agent.start(lang).brief,'article','paragraph')
  const review=t=>agent.reviewSentence(t,plan,keep)
  let end=0, corrected=''
  for (const item of review(text)) {
    assert.equal(item.original,text.slice(item.from,item.to),text)
    assert.ok(item.from>=end && item.to>item.from && item.explanation && item.rule.startsWith(lang+'.'),text)
    corrected+=text.slice(end,item.from)+item.suggestion
    end=item.to
  }
  assert.equal(corrected+text.slice(end),expected,text)
  assert.deepEqual(review(expected),[],expected)
}

for (const lang of ['en','fr']) {
  test(lang+' compound verbs, agreement, vocabulary and function words',()=>{
    for (const [source,result] of pairs[lang]) check(lang,source,result)
  })
  test(lang+' valid phrases, homographs, protected spans and embedded apostrophes',()=>{
    for (const phrase of controls[lang]) check(lang,phrase,phrase)
  })
}

test('protected words and elided forms are boundaries and UTF-16 spans survive combining marks',()=>{
  check('fr','🔖. Les e\u0301ditrices ont été consulte\u0301.','🔖. Les e\u0301ditrices ont été consultées.')
  check('fr','J’avons choisi. Les écoles n’est pas prêt.','J’avons choisi. Les écoles n’est pas prêt.',['avons','est'])
  check('fr','Les titres ont été corrigé.','Les titres ont été corrigé.',['corrigé'])
  check('en','🗞️. I have wrote a article.','🗞️. I have wrote an article.',['wrote'])
  check('en','We have went home. A hour.','We have went home. A hour.',['went','hour'])
})
