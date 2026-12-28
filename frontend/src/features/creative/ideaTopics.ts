import { approach, type Step } from './flow.ts'
import type { Brand } from '../brand/brand.ts'
import { neutral } from '../brand/brand.ts'
import type { packNames } from '../plans/buildAccess.ts'
import type { Locale } from '../projects/model.ts'

export type Pair = [string,string]
type Shelf = typeof packNames[number]
export type Topic = {
  label: Pair
  title: Pair
  intro: Pair
  closing?: Step
  terms: string
  artwork: number
  steps: Step[]
}
const step=(symbol:number,en:string,fr:string,note:string,description:string):Step=>({symbol,label:[en,fr],note:[note,description]})
// The only connection to an industry pack is the lookup key for a photo
// when the user requests one. Text, layout and assets are independent.
export const topics:Record<'studio'|'english'|Shelf,Topic> = {
  studio:{
    label:['Teamwork','Travail en équipe'],title:['How we work','Notre méthode'],
    intro:['Three steps to make everyday work easier.','Trois étapes pour simplifier le travail quotidien.'],
    terms:'team teams work teamwork elcomware discover develop deploy travail équipe méthode découvrir développer déployer',artwork:198,steps:approach,
  },
  'Campus life':{
    label:['Education','Éducation'],title:['Your first day on campus','Votre rentrée sur le campus'],
    intro:['A short guide for new students.','Quelques repères pour les nouveaux élèves.'],
    terms:'school schools university campus université école admission inscriptions rentrée students élèves',artwork:206,
    steps:[
      step(65,'Find your room','Trouver sa salle','Locate your first class on the campus map.','Repérez votre première salle sur le plan.'),
      step(66,'Pack your bag','Faire son sac','Bring your timetable, a notebook and a pen.','Prenez votre emploi du temps, un cahier et un stylo.'),
      step(77,'Meet a classmate','Faire connaissance','Introduce yourself to someone sitting near you.','Présentez-vous à votre voisin de classe.'),
    ],
  },
  english:{
    label:['Spoken English','Anglais oral'],title:['At the café','Au café'],
    intro:['How would you order a drink in English?','Comment commander une boisson en anglais ?'],
    terms:'language languages langue langues vocabulary vocabulaire pronunciation prononciation',artwork:213,
    steps:[
      step(113,'Ask for tea','Demander un thé','“Can I have a tea, please?”','« Can I have a tea, please? »'),
      step(92,'Say it aloud','À voix haute','Say it slowly. Stress the word “tea”.','Répétez lentement en insistant sur « tea ».'),
      step(116,'Swap one word','Changer un mot','Now try “Can I have a coffee, please?”','Essayez « Can I have a coffee, please? »'),
    ],
    closing:step(98,'One last try','Dernier essai','Order your favourite drink from memory.','Commandez votre boisson préférée de mémoire.'),
  },
  'Field report':{
    label:['Community','Vie associative'],title:['Start a shared garden','Créer un jardin partagé'],
    intro:['Turn an empty space into a neighbourhood garden.','Transformez un terrain libre en jardin de quartier.'],
    terms:'ngo ong volunteer bénévolat garden gardening jardin potager association charity community humanitarian solidarité nonprofit',artwork:208,
    steps:[
      step(77,'Gather a team','Réunir une équipe','Invite neighbours to share tools and seeds.','Invitez vos voisins à partager outils et graines.'),
      step(230,'Prepare the soil','Préparer le sol','Pick a sunny spot near a water source.','Choisissez un coin au soleil près d’un point d’eau.'),
      step(229,'Share the harvest','Partager la récolte','Set a date to pick the first vegetables together.','Fixez une date pour cueillir les premiers légumes.'),
    ],
  },
  'Business briefing':{
    label:['Business','Entreprise'],title:['A clearer business pitch','Présenter son projet'],
    intro:['Help a client decide what to do next.','Aidez votre client à choisir la prochaine étape.'],
    terms:'business consulting finance conseil vente sales pitch client entreprise',artwork:211,
    steps:[
      step(113,'Listen','Écouter','Ask which task costs the team the most time.','Quelle tâche prend le plus de temps à l’équipe ?'),
      step(87,'Show the change','Montrer le gain','Compare the same task before and after your proposal.','Comparez la tâche avant et après votre intervention.'),
      step(88,'Agree on a test','Prévoir un essai','Choose one result to measure during a short trial.','Choisissez un résultat à mesurer durant l’essai.'),
    ],
  },
  'The ritual':{
    label:['Beauty','Beauté'],title:['Find your fragrance','Choisir son parfum'],
    intro:['A simple way to compare scents in store.','Une méthode simple pour comparer les parfums.'],
    terms:'perfume scent parfum fragrance wellness beauty cosmetics skincare peau soin',artwork:215,
    steps:[
      step(69,'Choose a note','Choisir une note','Think of a scent you love, like citrus or cedar.','Quel parfum aimez-vous, les agrumes ou le cèdre ?'),
      step(71,'Try a strip','Faire un essai','Label one paper strip for each fragrance.','Notez le nom du parfum sur chaque bandelette.'),
      step(72,'Take your time','Prendre le temps','Compare the strips again later in the day.','Comparez les bandelettes plus tard dans la journée.'),
    ],
  },
  'Studio collection':{
    label:['Retail','Commerce'],title:['Plan a shop window','Composer sa vitrine'],
    intro:['Give one product room to stand out.','Placez un produit au centre du regard.'],
    terms:'shop commerce retail sale soldes boutique magasin furniture mobilier',artwork:219,
    steps:[
      step(74,'Pick one item','Choisir un objet','Start with the piece you want people to notice.','Choisissez la pièce à mettre en valeur.'),
      step(73,'Set the scene','Créer le décor','Add a second item that suggests how to use it.','Ajoutez un objet qui illustre son usage.'),
      step(76,'Step outside','Sortir du magasin','Check the display from across the street.','Regardez la vitrine depuis le trottoir en face.'),
    ],
  },
  'Product pulse':{
    label:['Technology','Technologie'],title:['Launch a new feature','Lancer une nouveauté'],
    intro:['Test a small release with real users.','Testez une version avec de vrais utilisateurs.'],
    terms:'technology tech software saas product produit logiciel data launch développement',artwork:201,
    steps:[
      step(110,'Build a demo','Faire une démo','Show the shortest path through the new feature.','Montrez le chemin le plus court vers le résultat.'),
      step(113,'Watch a test','Observer un essai','Ask a user to try it without instructions.','Laissez une personne essayer sans consignes.'),
      step(123,'Ship the fix','Publier la mise à jour','Fix the first point of confusion and test again.','Corrigez le premier obstacle puis refaites le test.'),
    ],
  },
  'Learning together':{
    label:['Teaching','Enseignement'],title:['A lesson that sticks','Une leçon mémorable'],
    intro:['From one good question to a new skill.','D’une bonne question à un nouveau savoir.'],
    terms:'teacher teaching classroom learning cours classe lesson leçon enseignant pédagogie apprentissage',artwork:207,
    steps:[
      step(113,'Ask','Interroger','Start with a question the class can investigate.','Posez une question à explorer en classe.'),
      step(114,'Demonstrate','Montrer','Work through one example aloud.','Traitez un exemple à voix haute.'),
      step(116,'Practise','S’exercer','Ask each learner to try a different example.','Proposez un autre exemple à chaque élève.'),
    ],
  },
  'Hotel essentials':{
    label:['Hospitality','Hôtellerie'],title:['A warmer welcome','Un accueil chaleureux'],
    intro:['Make the first hour of a stay feel effortless.','Simplifiez la première heure du séjour.'],
    terms:'hotel hotels resort voyageur accueil lobby hospitality',artwork:193,
    steps:[
      step(103,'Before arrival','Avant l’arrivée','Send clear directions and the check-in time.','Envoyez l’itinéraire et l’heure d’arrivée.'),
      step(102,'At the desk','À la réception','Explain how the key works and where to find the lift.','Montrez la clé et indiquez où est l’ascenseur.'),
      step(101,'In the room','Dans la chambre','Leave the breakfast hours beside the welcome note.','Indiquez les horaires du petit déjeuner sur une carte.'),
    ],
  },
  'Field to table':{
    label:['Food','Restauration'],title:['A seasonal menu','Un menu de saison'],
    intro:['Bring the market to your table.','Du marché à votre table.'],
    terms:'restaurant cuisine food repas diner café menu farmer farm alimentation',artwork:213,
    steps:[
      step(100,'Choose a crop','Choisir un produit','Ask a grower what is ready this week.','Demandez au producteur ce qui est mûr.'),
      step(99,'Build a plate','Dresser le plat','Pair the main ingredient with a contrasting texture.','Jouez sur les textures autour du produit.'),
      step(98,'Tell its story','Raconter son histoire','Credit the grower on your menu.','Citez le producteur sur le menu.'),
    ],
  },
  'Inside the studio':{
    label:['Crafts','Artisanat'],title:['Inside the workshop','Dans les coulisses'],
    intro:['Show how a handmade piece comes to life.','Montrez les étapes d’une création artisanale.'],
    terms:'crafts artisanat atelier pottery poterie ceramics handmade création',artwork:216,
    steps:[
      step(81,'Sketch','Dessiner','Put a first sketch next to the finished piece.','Placez le croquis près de la pièce finale.'),
      step(83,'Make','Fabriquer','Photograph a tool at the moment it touches the material.','Photographiez un outil au contact de la matière.'),
      step(82,'Finish','Finir','Highlight one detail that took patience to perfect.','Montrez un détail qui a demandé de la patience.'),
    ],
  },
  'Open house':{
    label:['Property','Immobilier'],title:['Viewing a new home','Visiter un logement'],
    intro:['Three things to check on your next visit.','Trois points à vérifier lors de la visite.'],
    terms:'home homes house property immobilier maison logement appartement realty housing',artwork:221,
    steps:[
      step(105,'Neighbourhood','Quartier','Walk the route to the nearest shops.','Faites le trajet vers les commerces à pied.'),
      step(107,'Layout','Agencement','Measure the space for your largest furniture.','Mesurez la place pour vos plus gros meubles.'),
      step(106,'Light','Lumière','Check which rooms get the afternoon sun.','Repérez les pièces ensoleillées l’après-midi.'),
    ],
  },
  'Summit series':{
    label:['Events','Événements'],title:['Plan your conference','Préparer sa conférence'],
    intro:['From the first invitation to the closing talk.','De la première invitation au dernier discours.'],
    terms:'conference event sommet conférence événement summit talk',artwork:218,
    steps:[
      step(89,'Invite','Inviter','Tell guests what they will learn.','Annoncez ce que les invités apprendront.'),
      step(91,'Schedule','Programmer','Leave time for questions after each talk.','Prévoyez un échange après chaque intervention.'),
      step(92,'Follow up','Garder le lien','Send the highlights to everyone who attended.','Envoyez les moments forts aux participants.'),
    ],
  },
  'Trail journal':{
    label:['Travel','Voyage'],title:['Plan a day on the trail','Une journée en randonnée'],
    intro:['Map your route before setting out.','Préparez votre parcours avant le départ.'],
    terms:'tourism travel voyage tourisme randonnée hiking trail mountain montagne',artwork:210,
    steps:[
      step(118,'Pick a trail','Choisir le sentier','Compare the distance and elevation of two routes.','Comparez la distance et le dénivelé de deux sentiers.'),
      step(117,'Mark a stop','Prévoir une pause','Choose a place to rest near the halfway point.','Choisissez une halte à mi-parcours.'),
      step(119,'Plan the return','Préparer le retour','Check the last bus time before you leave.','Vérifiez l’heure du dernier bus avant de partir.'),
    ],
  },
  'Design practice':{
    label:['Architecture','Architecture'],title:['Rethink a room','Repenser une pièce'],
    intro:['Start with the way people move.','Observez les déplacements dans la pièce.'],
    terms:'architecture architect urbanisme bâtiment interior architecte',artwork:194,
    steps:[
      step(64,'Measure','Mesurer','Mark the doors and windows on a floor plan.','Placez portes et fenêtres sur le plan.'),
      step(61,'Sketch','Tracer','Draw the paths people take through the room.','Tracez les trajets dans la pièce.'),
      step(62,'Test','Tester','Try the new arrangement with paper cutouts.','Testez le nouvel agencement avec des découpes.'),
    ],
  },
  'Sunday fellowship':{
    label:['Faith','Vie paroissiale'],title:['Read together','Lire ensemble'],
    intro:['A simple rhythm for a small reading group.','Un rythme simple pour un groupe de lecture.'],
    terms:'faith church christian christianity église culte paroisse chrétien bible',artwork:220,
    steps:[
      step(93,'Read','Lire','Invite someone to read a short passage aloud.','Invitez un membre à lire un court extrait.'),
      step(94,'Reflect','Réfléchir','Give everyone a moment to write down a question.','Laissez chacun noter une question.'),
      step(77,'Share','Partager','Take turns sharing one idea with the group.','Chacun partage une idée avec le groupe.'),
    ],
  },
}
export type TopicKey=keyof typeof topics
export const formats={
  carousel:['Carousel','Carrousel'],poster:['Poster','Affiche'],infographic:['Infographic','Infographie'],
  diagram:['Diagram','Diagramme'],video:['Video','Vidéo'],article:['Article','Article'],book:['Book','Livre'],
}
export const styles={editorial:['Editorial','Éditorial'],modern:['Modern','Moderne'],vintage:['Vintage','Rétro'],bold:['High contrast','Contraste fort']}
export type Kind=keyof typeof formats
export type Brief={topic:TopicKey;kind:Kind;style:keyof typeof styles;locale:Locale;artwork:'shapes'|'people'|'photo'}
// Rotate the second proposal with Violet Grid for teaching briefs. All four
// slots remain available and the shapes keep their original access rules.
export function usesIndigoWave(brief:Brief,slot:number,edition:number) {
  return slot===1&&edition%2===0&&['carousel','poster','video'].includes(brief.kind)&&
    ['english','Campus life','Learning together'].includes(brief.topic)
}
const words=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g)??[]
export function interpret(query:string):Partial<Brief> {
  const input=new Set(words(query))
  const has=(terms:string)=>words(terms).some(word=>input.has(word))
  const match:Partial<Brief>={}
  let score=0
  for(const [key,topic] of Object.entries(topics)){
    const n=words(topic.terms+' '+topic.label.join(' ')).filter(word=>input.has(word)).length
    if(n>score){score=n;match.topic=key as TopicKey}
  }
  if(has('video vidéo reel film'))match.kind='video'
  else if(has('article articles'))match.kind='article'
  else if(has('book books livre livres'))match.kind='book'
  else if(has('infogram infographic infographics infographie infographies timeline roadmap chronologie'))match.kind='infographic'
  else if(has('diagram diagrams diagramme diagrammes organigramme flowchart flux process processus'))match.kind='diagram'
  else if(has('carousel carousels carrousel carrousels slides diapositives'))match.kind='carousel'
  else if(has('poster posters affiche affiches post flyer publication photo photos photography photographie portrait portraits people personnage personnages'))match.kind='poster'
  if(has('vintage rétro heritage'))match.style='vintage'
  else if(has('modern moderne minimal minimaliste'))match.style='modern'
  else if(has('editorial magazine journal'))match.style='editorial'
  else if(has('bold expressive contraste contrast vif'))match.style='bold'
  if(has('photo photos photography photographie'))match.artwork='photo'
  else if(has('portrait portraits people personnage personnages'))match.artwork='people'
  else if(match.kind==='poster')match.artwork='shapes'
  return match
}

// Rotate combinations without replacing a saved brand kit or changing
// its logo. The same pigments feed cards, previews and editable copies.
const pigments=[
  ['#122f32','#f7f5ed','#008668'],['#190f42','#faf8ff','#5b3ce0'],['#090727','#fff9f2','#fe4258'],
  ['#17264a','#fff6e7','#e35818'],['#422134','#fff6e4','#bd3455'],['#072d44','#edf9fd','#008796'],
  ['#2d261e','#fbefe1','#a04628'],['#192659','#f7f4fb','#3e58ce'],
]
export function ideaPalette(brief:Brief,slot:number,edition:number,brand?:Brand|null):Brand {
  if(brand)return {...brand,logo:''}
  if(edition===0&&brief.style==='editorial'&&usesIndigoWave(brief,slot,edition))
    return {...neutral,name:'Verso',ink:'#393984',paper:'#ffffff',accent:'#ffbb14'}
  const start={editorial:0,modern:5,bold:2,vintage:6}[brief.style]
  const [ink,paper,accent]=pigments[(start+edition*3+slot)%pigments.length]
  return {...neutral,name:'Verso',ink,paper,accent}
}
