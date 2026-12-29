// Closed paradigms. Do not infer gender or number from a name.
type Person = 0 | 1 | 2 | 3 | 4 | 5 // I, you, she, we, you (pl.), they
type Verb = { forms: string[]; base: string; tense: 'present' | 'past' | 'future' | 'imperfect' | 'conditional' }
type Noun = { one: string; many: string; feminine?: boolean; plural: boolean }
export type Subject = { person: Person; feminine?: boolean }

function nouns(groups: [string, boolean?][]) {
  const index = new Map<string, Noun>()
  for (const [list, feminine] of groups) {
    for (const pair of list.split(' ')) {
      const [one, many = one + 's'] = pair.split('/')
      index.set(one, { one, many, feminine, plural:false })
      index.set(many, { one, many, feminine, plural:true })
    }
  }
  return index
}
export const englishNouns = nouns([
  ['school parent teacher student pupil child/children family/families guardian person/people visitor client colleague applicant employee manager member reader customer editor author designer partner user participant'],
  ['writer photographer subscriber contributor illustrator publisher sponsor director mentor speaker assistant coordinator researcher developer journalist neighbour neighbor friend owner buyer seller supplier guest tutor coach/coaches lawyer advocate official'],
  ['list presenter ticket attachment receipt notice subscription shipment delivery/deliveries reservation booking cancellation contact volunteer supervisor recipient attendee resident donor grant budget fund expense donation partnership programme program proposal trainer newcomer enquiry/enquiries inquiry/inquiries issue solution incident item task response seat place opening interview month date hour minute location room office centre center copy/copies password archive brochure classroom learner recommendation suggestion correction translation outline summary/summaries departure arrival edition explanation announcement entry/entries'],
  ['app site campaign brand community/communities post caption headline draft newsletter channel platform link guide layout chapter cover paragraph heading section sentence dictionary/dictionaries word template diagram carousel infographic slide illustration chart table graph map label title publication podcast recording clip episode story/stories gallery/galleries library/libraries resource source reference note revision version schedule deadline appointment invitation registration admission course class/classes tutorial exercise activity/activities certificate requirement instruction detail step checklist option choice opportunity/opportunities update notification reminder order invoice address/addresses branch/branches city/cities country/countries policy/policies process/processes analysis/analyses criterion/criteria'],
  ['application document form letter request message file page book article image photograph video account example payment result report question answer decision change lesson session workshop event meeting project service product website organisation organization company/companies day week year'],
])
export const frenchNouns = nouns([
  ['parent enseignant directeur lecteur auteur client candidat participant utilisateur document dossier formulaire fichier message livre article projet site compte résultat service produit guide rapport atelier exemple paiement travail/travaux jour an objectif délai outil événement programme',false],
  ['école fille enseignante directrice lectrice auteure cliente candidate participante utilisatrice famille demande inscription candidature admission page image vidéo photo application réponse question décision modification leçon formation séance réunion activité équipe organisation entreprise semaine année date procédure pièce information',true],
  ['abonné rédacteur éditeur illustrateur formateur chercheur fournisseur intervenant invité acheteur étudiant animateur administrateur correspondant',false],
  ['abonnée rédactrice éditrice illustratrice formatrice chercheuse intervenante invitée acheteuse étudiante animatrice administratrice correspondante',true],
  ['justificatif reçu renseignement financement don montant budget soutien ticket incident échange entretien logement abonnement départ besoin contact passage virement établissement siège courrier changement contrôle lieu/lieux niveau/niveaux bureau/bureaux centre transport trajet voyage retour hiver hôtel homme',false],
  ['personne somme aide subvention bourse démarche participation impression arrivée échéance promesse dépense réservation livraison recommandation correction minute journée contribution rédaction édition salle donnée sortie entrée copie période collection préparation réduction annulation confirmation autorisation convention connexion explication action intervention expédition expérience visite habitude',true],
  ['titre brouillon chapitre paragraphe modèle schéma carrousel graphique tableau/tableaux plan contenu texte canal/canaux lien calendrier rappel enregistrement épisode certificat exercice détail critère contrat conseil point élément test ajout numéro courriel horaire code bouton support membre billet aperçu mot dictionnaire réseau/réseaux',false],
  ['publication campagne lettre légende couverture section diapositive illustration carte rubrique liste bibliothèque ressource référence plateforme version révision invitation notification étape commande facture condition adresse ville politique analyse option indication annonce tâche consigne règle exception possibilité occasion offre place classe session description introduction conclusion traduction marque phrase série histoire suggestion erreur heure revue catégorie présentation conférence association solution signature validation absence',true],
  ['élève enfant responsable collègue artiste bénévole journaliste photographe partenaire spécialiste stagiaire bénéficiaire destinataire'],
])
function paradigms() {
  const index = new Map<string, Verb>()
  return { index, add(base: string, forms: string[], tense: Verb['tense'] = 'present') {
    const entry = {base, forms, tense}
    for (const form of forms) index.set(form, entry)
  } }
}
const en = paradigms()
for (const item of ('have/has do/does go/goes check receive need send review apply/applies study/studies try/tries work write read attend learn teach/teaches create open close start end finish/finishes share offer provide prepare use require include contain help support want understand publish/publishes accept confirm submit complete contact organise organize manage improve meet follow visit see know make take choose give ask show approve return prefer look seem become say explain deliver request connect add edit select update save invite plan join agree describe build announce upload download design develop enter sign attach/attaches register schedule present recommend remind introduce view list compare order pay reply/replies arrive reach/reaches allow access/accesses fix/fixes carry/carries display indicate notify/notifies lead begin forget run come find bring keep leave tell believe speak think put buy sell spend hold draw drive qualify/qualifies represent repay identify/identifies contribute assist respond decide cover process/processes book resolve collect specify/specifies depend change remain wait expire participate owe cancel live fill appear disappear belong matter happen remember get/gets expect intend place search/searches consider reserve discuss/discusses transfer forward translate enrol mention wish/wishes').split(' ')) {
  const [base, third = base + 's'] = item.split('/')
  en.add(base,[base,base,third,base,base,base])
}
en.add('be',['am','are','is','are','are','are'])
en.add('be',['was','were','was','were','were','were'],'past')
en.add("don't",["don't","don't","doesn't","don't","don't","don't"])
en.add("haven't",["haven't","haven't","hasn't","haven't","haven't","haven't"])
en.add("aren't",["am not","aren't","isn't","aren't","aren't","aren't"])
en.add("weren't",["wasn't","weren't","wasn't","weren't","weren't","weren't"],'past')
export const englishVerbs = en.index

// Restrict compound tense repairs to forms with a known reading. For example,
// “have time”, “have work” and “have checks” are ordinary noun objects.
export const englishPast = new Map<string,string>()
export const englishPerfect = new Map<string,string>()
for (const row of [
  'be was been','be were been','go went gone','write wrote written','do did done',
  'see saw seen','take took taken','give gave given','know knew known','make made made',
  'leave left left','come came come','become became become','choose chose chosen','begin began begun',
  'forget forgot forgotten','speak spoke spoken','draw drew drawn','drive drove driven',
  'send sent sent','meet met met','teach taught taught','think thought thought',
  'bring brought brought','build built built','tell told told','hold held held',
  'buy bought bought','sell sold sold','find found found','spend spent spent',
  'run ran run','keep kept kept','pay paid paid','understand understood understood',
]) {
  const [base,past,participle]=row.split(' ')
  // “found a company” and “saw the wood” are valid present forms.
  if (past!=='found' && past!=='saw') englishPast.set(past,base)
  if (past!==participle) englishPerfect.set(past,participle)
}
for (const item of 'write/written choose/chosen do/done go/gone give/given receive/received submit/submitted forget/forgotten begin/begun send/sent take/taken speak/spoken publish/published confirm/confirmed prepare/prepared approve/approved share/shared understand/understood complete/completed register/registered explain/explained'.split(' ')) {
  const [base,participle]=item.split('/')
  englishPerfect.set(base,participle)
}

const fr = paradigms()
const regularRoots = ('vérifi demand prépar consult présent confirm accept visit examin travaill rest termin donn aid expliqu publi invit propos cherch cré particip contact enseign étudi organis amélior utilis souhait décid valid compar indiqu dépos sign trouv arriv retourn ferm pass ajout dessin enregistr sauvegard sélectionn montr signal planifi continu refus accompagn not class réserv appliqu augment diminu respect illustr écout recherch adapt apport command cit racont diffus décal modifi précis calcul compt livr collabor réalis notifi adress associ oubli fix remerci numérot cliqu connect inform accord destin détaill annul imprim gard report rembours install abord coût estim recommand regroup favoris intéress résum trait collect réclam comport discut').split(' ')
export const frenchParticiples = new Map<string,string>()
for (const root of regularRoots) {
  frenchParticiples.set(root+'er',root+'é')
  fr.add(root + 'er',['e','es','e','ons','ez','ent'].map(s => root+s))
}
for (const row of [
  'inscrire inscris inscris inscrit inscrivons inscrivez inscrivent',
  'transmettre transmets transmets transmet transmettons transmettez transmettent',
  'fournir fournis fournis fournit fournissons fournissez fournissent',
  'réunir réunis réunis réunit réunissons réunissez réunissent',
  'partir pars pars part partons partez partent','sortir sors sors sort sortons sortez sortent',
  'relire relis relis relit relisons relisez relisent',
  'revenir reviens reviens revient revenons revenez reviennent',
  'contenir contiens contiens contient contenons contenez contiennent',
  'appartenir appartiens appartiens appartient appartenons appartenez appartiennent',
  'être suis es est sommes êtes sont', 'avoir ai as a avons avez ont',
  'aller vais vas va allons allez vont', 'faire fais fais fait faisons faites font',
  'recevoir reçois reçois reçoit recevons recevez reçoivent', 'lire lis lis lit lisons lisez lisent',
  'écrire écris écris écrit écrivons écrivez écrivent', 'devoir dois dois doit devons devez doivent',
  'pouvoir peux peux peut pouvons pouvez peuvent', 'vouloir veux veux veut voulons voulez veulent',
  'prendre prends prends prend prenons prenez prennent', 'venir viens viens vient venons venez viennent',
  'suivre suis suis suit suivons suivez suivent', 'répondre réponds réponds répond répondons répondez répondent',
  'envoyer envoie envoies envoie envoyons envoyez envoient', 'choisir choisis choisis choisit choisissons choisissez choisissent',
  'finir finis finis finit finissons finissez finissent', 'ouvrir ouvre ouvres ouvre ouvrons ouvrez ouvrent',
  'voir vois vois voit voyons voyez voient','comprendre comprends comprends comprend comprenons comprenez comprennent',
  'mettre mets mets met mettons mettez mettent','permettre permets permets permet permettons permettez permettent',
  'attendre attends attends attend attendons attendez attendent','rendre rends rends rend rendons rendez rendent',
  'connaître connais connais connaît connaissons connaissez connaissent','savoir sais sais sait savons savez savent',
  'construire construis construis construit construisons construisez construisent','obtenir obtiens obtiens obtient obtenons obtenez obtiennent',
  'apprendre apprends apprends apprend apprenons apprenez apprennent','décrire décris décris décrit décrivons décrivez décrivent',
  'tenir tiens tiens tient tenons tenez tiennent','remplir remplis remplis remplit remplissons remplissez remplissent',
  'offrir offre offres offre offrons offrez offrent','réussir réussis réussis réussit réussissons réussissez réussissent',
  'télécharger télécharge télécharges télécharge téléchargeons téléchargez téléchargent',
  'rédiger rédige rédiges rédige rédigeons rédigez rédigent','corriger corrige corriges corrige corrigeons corrigez corrigent',
  'annoncer annonce annonces annonce annonçons annoncez annoncent',
  'partager partage partages partage partageons partagez partagent',
  'commencer commence commences commence commençons commencez commencent',
]) {
  const [base, ...forms] = row.split(' ')
  fr.add(base,forms)
}
// Derive only the forms whose stems are known. Preserve tense.
for (const [verb, imperfect, future] of [
  ['inscrire','inscriv','inscrir'],['transmettre','transmett','transmettr'],['fournir','fourniss','fournir'],
  ['réunir','réuniss','réunir'],['partir','part','partir'],['sortir','sort','sortir'],['relire','relis','relir'],
  ['revenir','reven','reviendr'],['contenir','conten','contiendr'],['appartenir','apparten','appartiendr'],
  ['être','ét','ser'],['avoir','av','aur'],['aller','all','ir'],['faire','fais','fer'],
  ['recevoir','recev','recevr'],['devoir','dev','devr'],['pouvoir','pouv','pourr'],
  ['vouloir','voul','voudr'],['venir','ven','viendr'],['voir','voy','verr'],
  ['répondre','répond','répondr'],['finir','finiss','finir'],['envoyer','envoy','enverr'],
  ['choisir','choisiss','choisir'],['écrire','écriv','écrir'],['lire','lis','lir'],['ouvrir','ouvr','ouvrir'],
  ['comprendre','compren','comprendr'],['mettre','mett','mettr'],['permettre','permett','permettr'],
  ['attendre','attend','attendr'],['savoir','sav','saur'],['obtenir','obten','obtiendr'],
  ['remplir','rempliss','remplir'],['apprendre','appren','apprendr'],['offrir','offr','offrir'],
  ['connaître','connaiss','connaîtr'],['construire','construis','construir'],['rendre','rend','rendr'],
  ['tenir','ten','tiendr'],['décrire','décriv','décrir'],
  ['prendre','pren','prendr'],['suivre','suiv','suivr'],['réussir','réussiss','réussir'],
  ...regularRoots.map(root=>
    [root+'er',root,root+'er']),
]) {
  fr.add(verb,['ais','ais','ait','ions','iez','aient'].map(s=>imperfect+s),'imperfect')
  fr.add(verb,['ai','as','a','ons','ez','ont'].map(s=>future+s),'future')
  fr.add(verb,['ais','ais','ait','ions','iez','aient'].map(s=>future+s),'conditional')
}
// Soft g and c need an extra e or a cedilla before a, but never before i.
for (const root of ['télécharg','partag','rédig','corrig','annonc','commenc']) {
  const verb=root+'er'
  const soft=root.endsWith('g')?root+'e':root.slice(0,-1)+'ç'
  fr.add(verb,['ais','ais','ait','ions','iez','aient'].map(s=>(s[0]==='a'?soft:root)+s),'imperfect')
  fr.add(verb,['ai','as','a','ons','ez','ont'].map(s=>verb+s),'future')
  fr.add(verb,['ais','ais','ait','ions','iez','aient'].map(s=>verb+s),'conditional')
}
// « suis » may be être or suivre. Never infer one of the two.
fr.index.delete('suis')
export const frenchVerbs = fr.index
for (const pair of 'inscrire/inscrit transmettre/transmis fournir/fourni réunir/réuni partir/parti sortir/sorti relire/relu revenir/revenu contenir/contenu appartenir/appartenu avoir/eu être/été aller/allé faire/fait recevoir/reçu lire/lu écrire/écrit devoir/dû pouvoir/pu vouloir/voulu prendre/pris venir/venu suivre/suivi répondre/répondu envoyer/envoyé choisir/choisi finir/fini ouvrir/ouvert partager/partagé commencer/commencé voir/vu comprendre/compris mettre/mis permettre/permis attendre/attendu rendre/rendu connaître/connu savoir/su obtenir/obtenu apprendre/appris décrire/décrit tenir/tenu remplir/rempli offrir/offert réussir/réussi télécharger/téléchargé rédiger/rédigé corriger/corrigé annoncer/annoncé construire/construit'.split(' ')) {
  const [base,participle]=pair.split('/')
  frenchParticiples.set(base,participle)
}
export const frenchInfinitives=new Map<string,string>()
for (const [base,form] of frenchParticiples) {
  // The é/er confusion has a predictable spelling. Other forms can be nouns.
  if (base.endsWith('er')) frenchInfinitives.set(form,base)
}
export const participleStem = new Set(frenchParticiples.values())
// Intransitive participles such as « participé » are needed for avoir,
// but must never generate feminine or plural passive adjectives.
export const adjectives = new Map<string,string[]>()
for (const pair of ('prêt complet/complète ouvert fermé disponible nécessaire utile important nouveau/nouvelle petit grand premier/première dernier/dernière bon/bonne clair court simple gratuit obligatoire correct actif/active satisfait présent absent inscrit accessible prévu concerné adapté pratique précis/précise intéressant prochain ancien/ancienne exact lent rapide lisible payant public/publique différent récent heureux/heureuse attentif/attentive concret/concrète régulier/régulière efficace fixe essentiel/essentielle professionnel/professionnelle inclus/incluse urgent joint immédiat valide commun/commune possible facile difficile certain sûr vrai seul beau/belle vieux/vieille faux/fausse').split(' ').concat([...participleStem].filter(s=>!['été','dû','pu','su','eu','participé','cliqué','appartenu'].includes(s)))) {
  const [m, f = m.endsWith('e') ? m : m+'e'] = pair.split('/')
  const forms = [m,f,m.endsWith('eau')?m+'x':m.endsWith('s')||m.endsWith('x')?m:m+'s',f+'s']
  for (const form of forms) adjectives.set(form, forms)
}
const beforeVowel=new Map([['nouveau','nouvel'],['beau','bel'],['vieux','vieil']])
for(const [base,special] of beforeVowel)adjectives.set(special,adjectives.get(base)!)
export const beginsVowel = (word:string) => /^(?:[aeiouéèêàîôûœ]|heure|histoire|horaire|hôtel|hiver|homme|habitud|hérit)/.test(word)
export function adjective(form:string, noun:Subject, before='') {
  const forms=adjectives.get(form)
  if (!forms || noun.feminine === undefined) return
  if (noun.person===2 && !noun.feminine && beginsVowel(before)) return beforeVowel.get(forms[0])??forms[0]
  return forms[(noun.person===5?2:0) + Number(noun.feminine)]
}
