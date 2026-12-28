// Closed paradigms. Do not infer gender or number from a name.
type Person = 0 | 1 | 2 | 3 | 4 | 5 // I, you, she, we, you (pl.), they
type Verb = { forms: string[]; base: string; tense: 'present' | 'past' | 'future' | 'imperfect' }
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
  ['application document form letter request message file page book article image photograph video account example payment result report question answer decision change lesson session workshop event meeting project service product website organisation organization company/companies day week year'],
])
export const frenchNouns = nouns([
  ['parent enseignant directeur lecteur auteur client candidat participant utilisateur document dossier formulaire fichier message livre article projet site compte résultat service produit guide rapport atelier exemple paiement travail/travaux jour an objectif délai outil événement programme',false],
  ['école fille enseignante directrice lectrice auteure cliente candidate participante utilisatrice famille demande inscription candidature admission page image vidéo photo application réponse question décision modification leçon formation séance réunion activité équipe organisation entreprise semaine année date procédure pièce information',true],
  ['élève enfant responsable collègue artiste'],
])
function paradigms() {
  const index = new Map<string, Verb>()
  return { index, add(base: string, forms: string[], tense: Verb['tense'] = 'present') {
    const entry = {base, forms, tense}
    for (const form of forms) index.set(form, entry)
  } }
}
const en = paradigms()
for (const item of ('have/has do/does go/goes check receive need send review apply/applies study/studies try/tries work write read attend learn teach/teaches create open close start end finish/finishes share offer provide prepare use require include contain help support want understand publish/publishes accept confirm submit complete contact organise organize manage improve meet follow visit see know make take choose give ask show approve return prefer look seem become say').split(' ')) {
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

const fr = paradigms()
for (const root of ('vérifi demand prépar consult présent confirm accept visit examin travaill rest termin donn aid expliqu publi invit propos cherch cré particip contact enseign étudi organis amélior utilis souhait décid valid compar indiqu dépos sign trouv arriv retourn ferm pass').split(' ')) {
  fr.add(root + 'er',['e','es','e','ons','ez','ent'].map(s => root+s))
}
for (const row of [
  'être suis es est sommes êtes sont', 'avoir ai as a avons avez ont',
  'aller vais vas va allons allez vont', 'faire fais fais fait faisons faites font',
  'recevoir reçois reçois reçoit recevons recevez reçoivent', 'lire lis lis lit lisons lisez lisent',
  'écrire écris écris écrit écrivons écrivez écrivent', 'devoir dois dois doit devons devez doivent',
  'pouvoir peux peux peut pouvons pouvez peuvent', 'vouloir veux veux veut voulons voulez veulent',
  'prendre prends prends prend prenons prenez prennent', 'venir viens viens vient venons venez viennent',
  'suivre suis suis suit suivons suivez suivent', 'répondre réponds réponds répond répondons répondez répondent',
  'envoyer envoie envoies envoie envoyons envoyez envoient', 'choisir choisis choisis choisit choisissons choisissez choisissent',
  'finir finis finis finit finissons finissez finissent', 'ouvrir ouvre ouvres ouvre ouvrons ouvrez ouvrent',
  'partager partage partages partage partageons partagez partagent',
  'commencer commence commences commence commençons commencez commencent',
]) {
  const [base, ...forms] = row.split(' ')
  fr.add(base,forms)
}
// Derive only the forms whose stems are known. Preserve tense.
for (const [verb, imperfect, future] of [
  ['être','ét','ser'],['avoir','av','aur'],['aller','all','ir'],['faire','fais','fer'],
  ['recevoir','recev','recevr'],['devoir','dev','devr'],['pouvoir','pouv','pourr'],
  ['vouloir','voul','voudr'],['venir','ven','viendr'],['voir','voy','verr'],
  ['répondre','répond','répondr'],['finir','finiss','finir'],['envoyer','envoy','enverr'],
  ['choisir','choisiss','choisir'],['écrire','écriv','écrir'],['lire','lis','lir'],['ouvrir','ouvr','ouvrir'],
  ...['prépar','demand','accept','présent','vérifi','confirm','termin','publi','travaill','particip','aid','utilis','rest','visit','consult','examin','enseign','sign','étudi'].map(root=>
    [root+'er',root,root+'er']),
]) {
  fr.add(verb,['ais','ais','ait','ions','iez','aient'].map(s=>imperfect+s),'imperfect')
  fr.add(verb,['ai','as','a','ons','ez','ont'].map(s=>future+s),'future')
}
// « suis » may be être or suivre. Never infer one of the two.
fr.index.delete('suis')
export const frenchVerbs = fr.index
export const adjectives = new Map<string,string[]>()
for (const pair of ('prêt complet/complète ouvert fermé disponible nécessaire utile important nouveau/nouvelle petit grand premier/première dernier/dernière bon/bonne clair court simple gratuit obligatoire correct actif/active satisfait présent absent inscrit envoyé reçu accepté validé publié confirmé terminé signé accessible prévu concerné adapté pratique précis/précise intéressant prochain ancien/ancienne').split(' ')) {
  const [m, f = m.endsWith('e') ? m : m+'e'] = pair.split('/')
  const forms = [m,f,m==='nouveau'?'nouveaux':m.endsWith('s')?m:m+'s',f+'s']
  for (const form of forms) adjectives.set(form, forms)
}
adjectives.set('nouvel', adjectives.get('nouveau')!)
export const beginsVowel = (word:string) => /^[aeiouéèêàîôûœ]/.test(word)
export function adjective(form:string, noun:Subject, before='') {
  const forms=adjectives.get(form)
  if (!forms || noun.feminine === undefined) return
  if (forms[0]==='nouveau' && noun.person===2 && !noun.feminine && beginsVowel(before)) return 'nouvel'
  return forms[(noun.person===5?2:0) + Number(noun.feminine)]
}
