import { practice } from './practice.ts'
// Handwritten editorial suggestions, never client claims. Both sentences on a
// card can stand alone so shorter revisions do not fragment a sentence.
import type { Angle, Goal, Kind, Language } from './types.ts'

export type Card = [heading: string, suggestion: string, example: string]
export type Voice = {
  subject: string
  audience: string
  titles: Record<Angle, string>
  cards: Card[]
  closing: [question: string, invitation: string]
}
export type Topic = {
  domain: 'admissions' | 'website' | 'workflow' | 'brand' | 'teaching' | 'workshop' | 'support' | 'funding' | 'handover'
  cues: string[]
  kinds: Kind[]
  goal: Goal
} & Record<Language, Voice>

export const topics: Topic[] = [
  {
    domain: 'admissions',
    cues: ['school admissions', 'admissions', 'school enrolment', 'school enrollment', 'admission scolaire',
      'inscription scolaire', 'inscriptions scolaires', 'inscription école', 'dossier scolaire', 'réinscription',
      'admission', 'school registration', 'enrolment', 'enrollment', 'rentrée scolaire'],
    kinds: ['post','carousel','infographic'], goal: 'guide',
    en: {
      subject: 'School admissions', audience: 'School leaders and admissions teams',
      titles: {
        question: 'Why are parents sending the same document twice?',
        problem: 'One application, two requests for the same document',
        benefit: 'How to stop asking parents for the same document twice',
        steps: 'A document checklist for school admissions',
        contrast: 'From repeated requests to one admissions record',
        advice: 'Check the file before asking parents to send it again',
      },
      cards: [
        ['List the documents once', 'Give families one checklist before they start.', 'Mark which items apply only to transfers.'],
        ['Confirm receipt', 'Show families what arrived and when.', 'Send a receipt naming each file you received.'],
        ['Check before asking', 'Check the record before sending a reminder.', 'Ask only for documents still missing.'],
        ['Explain any rejection', 'Tell parents why a document needs replacing.', 'If a scan is blurred, name the page to rescan.'],
        ['Give families a contact', 'Name the person who can resolve a missing file.', 'Include a contact in every reminder.'],
        ['Close the file', 'Tell parents when the file is complete.', 'Explain when families can expect the next update.'],
        ['Test the process', 'Follow one application from start to finish.', 'Count how often each document is requested.'],
      ],
      closing: ['Where would a parent have to repeat a step?', 'Walk through one application with your team.'],
    },
    fr: {
      subject: 'Inscriptions scolaires', audience: 'Directions et équipes des admissions',
      titles: {
        question: 'Pourquoi les parents doivent-ils envoyer deux fois le même document ?',
        problem: 'Un seul dossier, deux demandes pour la même pièce',
        benefit: 'Comment éviter aux parents de renvoyer les mêmes pièces',
        steps: 'Les pièces à vérifier lors des inscriptions scolaires',
        contrast: 'Des relances répétées au suivi d’un dossier unique',
        advice: 'Vérifiez le dossier avant de relancer les parents',
      },
      cards: [
        ['Une seule liste', 'Donnez aux familles une liste des pièces à fournir.', 'Précisez les pièces à fournir en cas de transfert.'],
        ['Confirmez la réception', 'Indiquez les pièces reçues et la date.', 'Envoyez aux parents un accusé de réception détaillé.'],
        ['Avant la relance', 'Vérifiez le dossier avant de relancer les parents.', 'Demandez uniquement les pièces manquantes.'],
        ['Expliquez les refus', 'Dites pourquoi il faut remplacer une pièce.', 'Si un scan est flou, indiquez la page à reprendre.'],
        ['Un interlocuteur', 'Nommez la personne qui peut retrouver une pièce.', 'Ajoutez ses coordonnées à chaque relance.'],
        ['Dossier complet', 'Confirmez aux parents que le dossier est complet.', 'Précisez la date de la prochaine réponse.'],
        ['Testez le parcours', 'Suivez une inscription de bout en bout.', 'Comptez les demandes pour chaque pièce.'],
      ],
      closing: ['À quelle étape les parents doivent-ils se répéter ?', 'Examinez un dossier avec votre équipe.'],
    },
  },
  {
    domain: 'website',
    cues: ['website', 'websites', 'web design', 'web development', 'site web', 'site internet', 'page web',
      'sites web', 'sites internet', 'homepage', 'landing page', 'wordpress', 'refonte du site', 'web accessibility'],
    kinds: ['carousel','post','article'], goal: 'explain',
    en: {
      subject: 'Website design', audience: 'Website owners and editorial teams',
      titles: {
        question: 'What happens after a visitor lands on your website?',
        problem: 'When the contact page is harder to find than the homepage',
        benefit: 'Help visitors find what they came for',
        steps: 'A practical test for your website on a phone',
        contrast: 'From the first visit to a completed enquiry',
        advice: 'Test your website with one real task',
      },
      cards: [
        ['Choose one task', 'Ask someone to find a service on your website.', 'Try booking a visit from the homepage.'],
        ['Watch the first click', 'Notice which label the visitor tries first.', 'Ask what they expect the link to open.'],
        ['Try a phone', 'Complete the same task on a small screen.', 'Check that the keyboard leaves the submit button visible.'],
        ['Read the instructions', 'Check that the form explains what to enter.', 'Try correcting a mistake without losing the other fields.'],
        ['Check the reply', 'Explain what will happen after submission.', 'Include a way to follow up.'],
        ['Test a small edit', 'Ask a colleague to update the contact details.', 'Check the change on every translated page.'],
        ['Repeat the visit', 'Ask a new visitor to complete the same task.', 'Compare the points where each person paused.'],
      ],
      closing: ['What would you try to find first on your website?', 'Try the task on your phone today.'],
    },
    fr: {
      subject: 'Conception de sites web', audience: 'Responsables de sites et équipes éditoriales',
      titles: {
        question: 'Que fait un visiteur après son arrivée sur votre site ?',
        problem: 'Quand la page de contact reste introuvable',
        benefit: 'Aidez les visiteurs à trouver ce qu’ils cherchent',
        steps: 'Un test simple pour votre site sur mobile',
        contrast: 'De la première visite à la demande de renseignements',
        advice: 'Testez votre site avec une tâche concrète',
      },
      cards: [
        ['Une tâche précise', 'Demandez à quelqu’un de trouver un service sur le site.', 'Essayez de réserver une visite depuis la page d’accueil.'],
        ['Le premier clic', 'Observez le premier lien choisi.', 'Demandez au visiteur ce qu’il pense trouver en cliquant.'],
        ['Sur mobile', 'Refaites le parcours sur un petit écran.', 'Vérifiez que le clavier ne masque pas le bouton d’envoi.'],
        ['Les consignes', 'Vérifiez les instructions du formulaire.', 'Corrigez une erreur sans perdre les autres réponses.'],
        ['Après l’envoi', 'Expliquez la suite après l’envoi du formulaire.', 'Précisez comment suivre la demande.'],
        ['Une mise à jour', 'Proposez à un collègue de modifier les coordonnées.', 'Vérifiez les changements dans chaque langue.'],
        ['Un second essai', 'Demandez à une autre personne de faire le test.', 'Comparez les moments où les visiteurs hésitent.'],
      ],
      closing: ['Que cherchez-vous en premier sur un site web ?', 'Essayez le parcours sur votre téléphone.'],
    },
  },
  {
    domain: 'workflow',
    cues: ['workflow', 'workflows', 'business process', 'automation', 'automatisation', 'paperwork', 'business software',
      'digital transformation', 'transformation numérique', 'flux de travail', 'processus', 'gestion des tâches', 'logiciel',
      'custom software', 'process improvement', 'approvals', 'digitalisation'],
    kinds: ['diagram','carousel','video'], goal: 'guide',
    en: {
      subject: 'Workflows', audience: 'Team leads and operations staff',
      titles: {
        question: 'Where does the work wait between teams?',
        problem: 'When everyone is waiting for the same approval',
        benefit: 'Make the next step clear to every team',
        steps: 'How to map a request from start to finish',
        contrast: 'From a crowded inbox to a visible queue',
        advice: 'Trace one request before you automate it',
      },
      cards: [
        ['Follow a request', 'Choose a routine request and trace its route.', 'Start where someone first asks for help.'],
        ['Name the owner', 'Show who handles each step.', 'Mark where responsibility passes to another team.'],
        ['Find the wait', 'Compare time spent working with time spent waiting.', 'Look for approvals that hold up the next task.'],
        ['Check for repeats', 'Mark where people enter the same details twice.', 'Ask which team needs the original entry.'],
        ['Handle exceptions', 'Agree how to return an incomplete request.', 'Show who can resolve a missing approval.'],
        ['Try a change', 'Test one simpler route with the people doing the work.', 'Keep a way back to the original process.'],
        ['Review the result', 'Compare turnaround times before and after the change.', 'Ask the team what still slows them down.'],
      ],
      closing: ['Which handover would you simplify first?', 'Map one request with your team.'],
    },
    fr: {
      subject: 'Organisation du travail', audience: 'Responsables d’équipe et des opérations',
      titles: {
        question: 'Où le travail reste-t-il en attente ?',
        problem: 'Quand toute l’équipe attend la même validation',
        benefit: 'Rendre la prochaine étape claire pour chacun',
        steps: 'Comment suivre une demande de bout en bout',
        contrast: 'Des courriels dispersés à une file de demandes partagée',
        advice: 'Suivez une demande avant d’automatiser son traitement',
      },
      cards: [
        ['Suivre une demande', 'Choisissez une demande courante et retracez son parcours.', 'Partez du premier contact.'],
        ['Un responsable', 'Indiquez qui intervient à chaque étape.', 'Repérez les changements de responsable.'],
        ['Mesurer l’attente', 'Distinguez le temps de travail du temps d’attente.', 'Relevez les validations qui retardent la suite.'],
        ['Éviter les doublons', 'Repérez les informations saisies plusieurs fois.', 'Demandez qui a besoin des données d’origine.'],
        ['Prévoir les exceptions', 'Décidez comment retourner une demande incomplète.', 'Précisez qui peut obtenir la validation manquante.'],
        ['Tester une idée', 'Testez un parcours plus simple avec l’équipe.', 'Gardez la possibilité de revenir au processus initial.'],
        ['Faire le bilan', 'Comparez les délais avant et après le changement.', 'Demandez à l’équipe ce qui la ralentit encore.'],
      ],
      closing: ['Quelle transition simplifieriez-vous en premier ?', 'Retracez une demande avec votre équipe.'],
    },
  },
  {
    domain: 'brand',
    cues: ['brand', 'branding', 'rebrand', 'rebranding', 'brand identity', 'logo', 'visual identity', 'brand kit',
      'identité visuelle', 'identité de marque', 'image de marque', 'charte graphique', 'marque'],
    kinds: ['carousel','book','post'], goal: 'guide',
    en: {
      subject: 'Brand identity', audience: 'Design and communications teams',
      titles: {
        question: 'Would someone recognise your brand without its logo?',
        problem: 'When every department uses a different logo',
        benefit: 'A brand guide your team can use every day',
        steps: 'What to check before sharing a new brand kit',
        contrast: 'From a logo file to a working brand guide',
        advice: 'Test your brand kit on an everyday document',
      },
      cards: [
        ['Collect examples', 'Compare a letter, a slide and a social post.', 'Look for details that connect the three.'],
        ['Choose a mark', 'Show the logo on light and dark backgrounds.', 'Include a small version for profile images.'],
        ['Test the colours', 'Check that body text is easy to read.', 'Print a sample in black and white.'],
        ['Set the type', 'Show the heading and paragraph styles together.', 'Test names with accents and long place names.'],
        ['Set the voice', 'Write an example of a typical announcement.', 'Compare a formal letter with a short social post.'],
        ['Share templates', 'Give each team an editable starting document.', 'Keep approved files in one shared location.'],
        ['Review a sample', 'Ask a colleague to make a page using the guide.', 'Record what they had to ask about.'],
      ],
      closing: ['Which brand rule does your team ask about most?', 'Try the guide on your next announcement.'],
    },
    fr: {
      subject: 'Identité visuelle', audience: 'Équipes de création et de communication',
      titles: {
        question: 'Reconnaîtrait-on votre marque sans son logo ?',
        problem: 'Quand chaque service utilise un logo différent',
        benefit: 'Une charte graphique utile au quotidien',
        steps: 'Les vérifications avant de diffuser une nouvelle charte',
        contrast: 'Du logo à la charte graphique',
        advice: 'Testez votre charte sur un document courant',
      },
      cards: [
        ['Recueillir des exemples', 'Comparez un courrier, une diapositive et une publication.', 'Repérez les détails communs aux trois supports.'],
        ['Choisir le logo', 'Montrez le logo sur fond clair et sombre.', 'Ajoutez une version pour les photos de profil.'],
        ['Tester les couleurs', 'Vérifiez la lisibilité des textes.', 'Imprimez un exemple en noir et blanc.'],
        ['Régler la typographie', 'Présentez les styles de titres et de paragraphes.', 'Testez les accents et les noms longs.'],
        ['Définir le ton', 'Rédigez un exemple d’annonce.', 'Comparez un courrier officiel et une publication courte.'],
        ['Partager les modèles', 'Proposez un modèle modifiable à chaque équipe.', 'Regroupez les fichiers validés au même endroit.'],
        ['Faire un essai', 'Invitez un collègue à utiliser la charte.', 'Notez les questions posées pendant cet essai.'],
      ],
      closing: ['Quelle règle de la charte revient dans vos échanges ?', 'Essayez la charte sur votre prochaine annonce.'],
    },
  },
  {
    domain: 'teaching',
    cues: ['teacher', 'teachers', 'teaching', 'student learning', 'lesson', 'classroom', 'learning outcomes', 'pedagogy',
      'lecture en classe', 'enseignants', 'enseignant', 'enseignement', 'pédagogie', 'évaluation en classe', 'apprentissage'],
    kinds: ['article','carousel','video'], goal: 'explain',
    en: {
      subject: 'Classroom learning', audience: 'Teachers and school leaders',
      titles: {
        question: 'What can learners explain in their own words?',
        problem: 'When a correct answer leaves us guessing',
        benefit: 'Help learners show how they reached an answer',
        steps: 'How to check understanding during a lesson',
        contrast: 'From a correct answer to a clear explanation',
        advice: 'Ask for the reasoning behind the answer',
      },
      cards: [
        ['Set one goal', 'Choose one idea learners should be able to explain.', 'Write the goal in words the class can use.'],
        ['Pose a question', 'Choose a question with more than one possible approach.', 'Allow quiet thinking time before asking for answers.'],
        ['Listen for reasoning', 'Ask a learner to explain the first step.', 'Invite a partner to restate the idea.'],
        ['Compare approaches', 'Put two different methods side by side.', 'Ask where the methods start to differ.'],
        ['Change the example', 'Try the same idea in a different setting.', 'Ask what the new example has in common with the first.'],
        ['Collect evidence', 'Invite each learner to write one explanation.', 'Use an anonymous example to discuss a common difficulty.'],
        ['Plan the next lesson', 'Choose one point to revisit with the class.', 'Begin the next lesson with a short example.'],
      ],
      closing: ['What question helps your class explain its thinking?', 'Try one question in your next lesson.'],
    },
    fr: {
      subject: 'Apprentissage en classe', audience: 'Enseignants et directions d’école',
      titles: {
        question: 'Que peuvent expliquer les élèves avec leurs propres mots ?',
        problem: 'Quand une réponse juste laisse un doute',
        benefit: 'Aider les élèves à expliquer leur raisonnement',
        steps: 'Comment vérifier la compréhension en classe',
        contrast: 'De la bonne réponse au raisonnement expliqué',
        advice: 'Demandez aux élèves comment ils ont trouvé la réponse',
      },
      cards: [
        ['Un objectif précis', 'Choisissez une idée que les élèves devront expliquer.', 'Formulez l’objectif avec les mots de la classe.'],
        ['Une question ouverte', 'Choisissez une question qui admet plusieurs démarches.', 'Laissez un temps de réflexion avant les réponses.'],
        ['Écouter le raisonnement', 'Demandez à un élève d’expliquer la première étape.', 'Invitez un camarade à reformuler son idée.'],
        ['Comparer les démarches', 'Présentez deux méthodes côte à côte.', 'Demandez où les deux méthodes commencent à différer.'],
        ['Changer d’exemple', 'Reprenez la même idée dans un autre contexte.', 'Demandez ce que les deux exemples ont en commun.'],
        ['Garder une trace', 'Invitez chaque élève à écrire une explication.', 'Discutez d’une difficulté à partir d’un exemple anonyme.'],
        ['Préparer la suite', 'Choisissez un point à revoir avec la classe.', 'Commencez le prochain cours par un exemple court.'],
      ],
      closing: ['Quelle question aide vos élèves à expliquer leur démarche ?', 'Essayez cette question lors du prochain cours.'],
    },
  },
  {
    domain: 'workshop',
    cues: ['workshop', 'workshops', 'formation professionnelle', 'training course', 'webinar', 'webinaire', 'atelier',
      'ateliers', 'seminar', 'séminaire', 'masterclass', 'training session'],
    kinds: ['post','video','carousel'], goal: 'invite',
    en: {
      subject: 'Workshops', audience: 'Prospective participants',
      titles: {
        question: 'What would you like to practise in a workshop?',
        problem: 'When a workshop ends before you get to practise',
        benefit: 'Take a real working question into your next workshop',
        steps: 'How to prepare for a hands-on workshop',
        contrast: 'From workshop notes to a first attempt',
        advice: 'Bring one question you want to solve',
      },
      cards: [
        ['Pick a challenge', 'Choose a task you want to practise.', 'Write down where you usually get stuck.'],
        ['Bring an example', 'Prepare a short example without private details.', 'Use a fictional case if the work is confidential.'],
        ['Try it out', 'Make a first attempt during the session.', 'Ask a partner to try the same task.'],
        ['Ask for feedback', 'Choose one part you would like someone to review.', 'Ask what was clear and what needed another example.'],
        ['Revise the work', 'Apply one suggestion to your example.', 'Compare your first and second attempts.'],
        ['Plan a trial', 'Choose a time to try the idea at work.', 'Write down what you hope to learn.'],
        ['Share the result', 'Compare notes with another participant.', 'Decide what you would do differently next time.'],
      ],
      closing: ['What would you like to work on together?', 'Bring your question to the session.'],
    },
    fr: {
      subject: 'Ateliers pratiques', audience: 'Futurs participants',
      titles: {
        question: 'Que souhaitez-vous essayer pendant un atelier ?',
        problem: 'Quand l’atelier se termine avant la mise en pratique',
        benefit: 'Un atelier pour travailler sur une question concrète',
        steps: 'Comment préparer un atelier pratique',
        contrast: 'Des notes d’atelier au premier essai',
        advice: 'Venez avec une question à résoudre',
      },
      cards: [
        ['Un défi', 'Choisissez une tâche à travailler.', 'Notez ce qui vous bloque habituellement.'],
        ['Un exemple', 'Préparez un exemple sans données privées.', 'Utilisez un cas fictif si le sujet est confidentiel.'],
        ['Un essai', 'Faites un premier essai pendant la séance.', 'Proposez la même tâche à un autre participant.'],
        ['Un retour', 'Choisissez un point à soumettre au groupe.', 'Demandez ce qui mérite un autre exemple.'],
        ['Une révision', 'Appliquez une suggestion à votre exemple.', 'Comparez vos deux essais.'],
        ['Un projet', 'Prévoyez un moment pour tester l’idée au travail.', 'Précisez ce que vous souhaitez apprendre.'],
        ['Un bilan', 'Échangez avec un autre participant.', 'Décidez de ce que vous changerez la prochaine fois.'],
      ],
      closing: ['Sur quoi souhaitez-vous travailler ensemble ?', 'Apportez votre question à la séance.'],
    },
  },
  ...practice,
]

// Two common crossover briefs need different advice. For instance, a parent
// can keep a receipt but cannot update the school's admissions register.
export const familyView: Record<Language, Voice> = {
  en: {
    subject: 'School admissions', audience: 'Parents and guardians',
    titles: {
      question: 'Has the school received every document?',
      problem: 'When a school asks for a document you already sent',
      benefit: 'How parents can keep track of school applications',
      steps: 'A school application checklist for parents',
      contrast: 'From your first upload to a complete application',
      advice: 'Keep your receipt after sending school documents',
    },
    cards: [
      ['Check the list', 'Ask which documents apply to your child.', 'Start with the current checklist from the school.'],
      ['Keep a record', 'Record when you sent each document.', 'Keep a copy of the confirmation.'],
      ['Before sending it again', 'Ask which document the school still needs.', 'Refer to the date on your receipt.'],
      ['Check the reason', 'Ask whether the file was missing or hard to read.', 'Check which page needs replacing.'],
      ['Find the right contact', 'Ask who can check your file.', 'Use the contact details published by the school.'],
      ['Confirm completion', 'Ask for confirmation that the file is complete.', 'Check whether any other steps remain.'],
      ['Note the next date', 'Ask when to expect a reply.', 'Set a reminder to check for updates.'],
    ],
    closing: ['Which step would you like the school to clarify?', 'Review your checklist before your next submission.'],
  },
  fr: {
    subject: 'Inscriptions scolaires', audience: 'Parents et responsables légaux',
    titles: {
      question: 'L’école a-t-elle reçu toutes les pièces ?',
      problem: 'Quand l’école redemande une pièce déjà envoyée',
      benefit: 'Comment les parents peuvent suivre une inscription scolaire',
      steps: 'Le guide des inscriptions pour les parents',
      contrast: 'Du premier envoi au dossier complet',
      advice: 'Gardez vos accusés de réception',
    },
    cards: [
      ['Vérifiez la liste', 'Demandez quelles pièces concernent votre enfant.', 'Utilisez la liste à jour fournie par l’école.'],
      ['Gardez une trace', 'Notez la date d’envoi de chaque pièce.', 'Conservez une copie de la confirmation.'],
      ['Avant un nouvel envoi', 'Demandez à l’école quelle pièce manque encore.', 'Rappelez la date de votre accusé de réception.'],
      ['Vérifiez le motif', 'Demandez si le fichier est absent ou illisible.', 'Vérifiez quelle page remplacer.'],
      ['Le bon contact', 'Demandez qui peut vérifier votre dossier.', 'Utilisez les coordonnées publiées par l’école.'],
      ['Confirmez la réception', 'Demandez une confirmation du dossier complet.', 'Vérifiez les démarches qui restent à faire.'],
      ['La prochaine date', 'Demandez quand vous aurez une réponse.', 'Notez la date de suivi dans votre agenda.'],
    ],
    closing: ['Quelle étape aimeriez-vous voir préciser par l’école ?', 'Vérifiez votre liste avant le prochain envoi.'],
  },
}

export const schoolWeb: Record<Language, Voice> = {
  en: {
    subject: 'School websites', audience: 'School leaders and communications teams',
    titles: {
      question: 'Can parents find the admissions page on a phone?',
      problem: 'When the school calendar is buried in an old newsletter',
      benefit: 'Help families find the right school information',
      steps: 'How to test a school website with a parent',
      contrast: 'From a school homepage to a booked visit',
      advice: 'Read your school website through a parent’s eyes',
    },
    cards: [
      ['Find the next date', 'Ask a parent to find the next school event.', 'Start on the homepage and follow their first click.'],
      ['Check admissions', 'Look for the steps to apply on a phone.', 'Check whether families can read the document list without zooming.'],
      ['Try the contact page', 'Find the right person for an admissions question.', 'Try contacting the school from a phone.'],
      ['Test the language switch', 'Check the same instructions in each language.', 'Look for old dates in translated pages.'],
      ['Check the journey', 'Ask a new visitor to find the school entrance.', 'Compare the address on the map and the contact page.'],
      ['Try an update', 'Ask a colleague to change a calendar date.', 'Check whether the update reaches every relevant page.'],
      ['Repeat the test', 'Ask another parent to repeat the same task.', 'Compare the links each parent chose.'],
    ],
    closing: ['What would a new family look for first?', 'Test one task with a parent this week.'],
  },
  fr: {
    subject: 'Site web de l’école', audience: 'Directions et équipes de communication',
    titles: {
      question: 'Les parents trouvent-ils la page des inscriptions sur mobile ?',
      problem: 'Quand le calendrier scolaire se cache dans une ancienne lettre',
      benefit: 'Aider les familles à trouver les informations de l’école',
      steps: 'Comment tester le site de l’école avec un parent',
      contrast: 'De la page d’accueil à la visite de l’école',
      advice: 'Parcourez le site de votre école avec le regard d’un parent',
    },
    cards: [
      ['Trouver la prochaine date', 'Demandez à un parent de trouver la prochaine activité.', 'Observez son premier clic depuis la page d’accueil.'],
      ['Vérifier les inscriptions', 'Cherchez les étapes d’inscription sur mobile.', 'Vérifiez la lisibilité de la liste des pièces sans zoom.'],
      ['Trouver un contact', 'Cherchez qui contacter pour une inscription.', 'Essayez de joindre l’école depuis un téléphone.'],
      ['Changer de langue', 'Vérifiez les consignes dans chaque langue.', 'Repérez les anciennes dates dans les pages traduites.'],
      ['Préparer le trajet', 'Demandez à une famille de trouver l’entrée de l’école.', 'Comparez les adresses du plan et de la page de contact.'],
      ['Essayer une modification', 'Proposez à un collègue de changer une date.', 'Vérifiez la modification sur chaque page concernée.'],
      ['Refaire le test', 'Invitez un autre parent à essayer le même parcours.', 'Comparez les liens choisis par chaque parent.'],
    ],
    closing: ['Que chercherait une nouvelle famille en premier ?', 'Testez le site avec un parent cette semaine.'],
  },
}
