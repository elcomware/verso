import { newArticle, type Article, type ArticleKind, type ArticleLocale } from './articlePlan.ts'
import { makeBlock, type Block } from './articleText.ts'
import { makeBookCover, type BookCover, type CoverElement } from './bookCover.ts'
import { defaultLayout } from './bookDesign.ts'
import { bookStarters } from './bookStarters.ts'

type Pair = [string, string]
type Starter = {
  category: string
  name: Pair
  make: (draft: Article, fr: boolean) => Article
}
type Body = [Block['kind'], ...Pair][]

// A miniature, the expanded reader and the editable copy all use this same text.
// Allocate new block IDs on every use, even when one template is reused.
function sample(category: string, name: Pair, title: Pair, excerpt: Pair, body: Body,
  cover?: BookCover): Starter {
  return { category, name, make(draft, fr) {
    const i = fr ? 1 : 0
    const blocks = body.map(([kind, en, french]) => ({ ...makeBlock(kind), text: fr ? french : en }))
    const doc = { ...draft, title: title[i], excerpt: excerpt[i], blocks }
    if (cover) doc.layout = {
      ...defaultLayout, paper: 'A5', accent: cover.elements ? cover.back : cover.ink,
      cover: { ...cover, subtitle: name[i], blurb: excerpt[i], elements: cover.elements?.map(el => ({...el})) },
    }
    return doc
  }}
}

const articles: Starter[] = [
  sample('stories', ['Feature story', 'Reportage'], ['The last ferry', 'Le dernier bac'],
    ['An evening crossing with the crew who bring the market home.', 'La traversée du soir avec ceux qui ramènent le marché à bon port.'], [
      ['paragraph', 'At six, the deck smells of mint. The last stallholders have stacked their empty crates along the rail.',
        'À dix-huit heures, le pont sent la menthe. Les derniers marchands ont empilé leurs caisses vides contre le bastingage.'],
      ['quote', 'I know who is still on the quay by the baskets that are missing.', 'Je sais qui est encore sur le quai aux paniers qui manquent.'],
      ['h2', 'A closer look', 'De plus près'],
      ['paragraph', 'The captain counts the baskets once more. A hand waves from the steps and the engine drops back to a murmur.',
        'Le capitaine recompte les paniers. Une main se lève sur les marches et le moteur revient au ralenti.'],
    ]),
  sample('guides', ['How-to article', 'Tutoriel'], ['A pocket notebook', 'Un carnet de poche'],
    ['Fold and bind a notebook with one sheet of card and a little thread.', 'Pliez et reliez un carnet avec du papier cartonné et un peu de fil.'], [
      ['paragraph', 'Choose paper that takes ink well. Test the back of a sheet with your favourite pen.', 'Choisissez un papier qui absorbe bien l’encre. Faites un essai au verso avec votre stylo préféré.'],
      ['h2', 'What you need', 'Matériel'],
      ['list', 'Six sheets of paper\nOne card cover\nA needle and strong thread', 'Six feuilles de papier\nUne couverture cartonnée\nUne aiguille et du fil solide'],
      ['h2', 'Method', 'Méthode'],
      ['ordered', 'Fold the sheets and cover in half.\nPierce three holes along the fold.\nStitch through all three and tie the ends inside.',
        'Pliez les feuilles et la couverture en deux.\nPercez trois trous sur le pli.\nCousez les trois points et nouez les extrémités à l’intérieur.'],
    ]),
  sample('stories', ['Interview', 'Entretien'], ['Listening to clay', 'À l’écoute de la terre'],
    ['A potter talks about the first bowls she made and the marks she keeps.', 'Une potière raconte ses premiers bols et les traces qu’elle conserve.'], [
      ['h2', 'What first drew you to this work?', 'Qu’est-ce qui vous a attirée dans ce métier ?'],
      ['paragraph', 'The sound of the wheel. I could hear it through the kitchen wall every morning.', 'Le bruit du tour. Je l’entendais tous les matins à travers le mur de la cuisine.'],
      ['h2', 'What changed your approach?', 'Qu’est-ce qui a changé votre façon de faire ?'],
      ['paragraph', 'A friend chose a bowl I meant to throw away. Her thumb fitted the dent in the rim.', 'Une amie a choisi un bol que je voulais jeter. Son pouce épousait le creux du rebord.'],
      ['quote', 'Now I pick up every bowl before I smooth the edges.', 'Depuis, je prends chaque bol en main avant d’en lisser les bords.'],
      ['h2', 'What comes next?', 'Et maintenant ?'],
      ['paragraph', 'A set of cups for the café next door.', 'Une série de tasses pour le café voisin.'],
    ]),
  sample('updates', ['Project update', 'Point sur le projet'], ['The first harvest', 'Première récolte'],
    ['A month in the courtyard garden.', 'Un mois au jardin de la cour.'], [
      ['h2', 'Progress this month', 'Progrès du mois'],
      ['list', 'Opened the herb beds to neighbours.\nShared the first bunches of basil.', 'Ouverture des carrés aromatiques au quartier.\nDistribution des premiers bouquets de basilic.'],
      ['h2', 'Lessons from the field', 'Leçons du terrain'],
      ['paragraph', 'The shaded bed stayed damp through the afternoon. We moved the next row of seedlings there.', 'Le carré ombragé est resté humide tout l’après-midi. Nous y avons installé la rangée de jeunes plants suivante.'],
      ['callout', 'Leave the watering can by the side gate for the next shift.', 'Laissez l’arrosoir près du portillon pour l’équipe suivante.'],
      ['h2', 'Next milestones', 'Prochaines étapes'],
      ['ordered', 'Label the new plants.\nSet a date for the seed exchange.', 'Étiqueter les nouveaux plants.\nFixer la date du troc de graines.'],
    ]),
  sample('stories', ['Opinion', 'Tribune'], ['Leave a chair', 'Une chaise libre'],
    ['A small change at the next public meeting.', 'Une idée pour la prochaine réunion publique.'], [
      ['paragraph', 'By the time I found the hall, the only empty chairs were stacked against the back wall.', 'Quand j’ai trouvé la salle, les seules chaises libres étaient empilées contre le mur du fond.'],
      ['paragraph', 'To take one I would have had to cross the room, interrupt the speaker and drag a metal chair past forty pairs of feet. I went home.', 'Pour en prendre une, il aurait fallu traverser la salle, interrompre le discours et traîner une chaise en métal devant quarante paires de pieds. Je suis rentrée chez moi.'],
      ['h2', 'An invitation you can see', 'Une invitation qui se voit'],
      ['paragraph', 'At the following meeting, someone had left a chair at the end of each row. I sat beside a woman who showed me which page we were on.', 'À la réunion suivante, quelqu’un avait laissé une chaise libre au bout de chaque rangée. Ma voisine m’a montré à quelle page nous en étions.'],
      ['quote', 'A welcome can be as simple as a clear path to a seat.', 'Pour souhaiter la bienvenue, il suffit parfois de laisser le passage libre jusqu’à une chaise.'],
    ]),
  sample('updates', ['Release notes', 'Notes de version'], ['Offline routes', 'Cartes hors ligne'],
    ['Keep the trail map with you when the signal fades.', 'Gardez la carte du sentier à portée de main, même sans réseau.'], [
      ['h2', 'Save a walk', 'Enregistrer un parcours'],
      ['paragraph', 'Open a route and choose Download. A tick beside the map means the route and its written directions are on your phone.', 'Ouvrez un parcours et choisissez Télécharger. Une coche près de la carte indique que le tracé et les indications sont sur votre téléphone.'],
      ['h2', 'Find it again', 'Retrouver le parcours'],
      ['ordered', 'Open Saved walks.\nChoose the route by name.\nTap a marker to read the directions for that turn.', 'Ouvrez Parcours enregistrés.\nChoisissez un itinéraire par son nom.\nTouchez un repère pour lire les indications à cet endroit.'],
      ['callout', 'Downloaded maps carry a date. Connect again to check for a newer edition.', 'Chaque carte porte une date. Reconnectez-vous pour vérifier si une nouvelle édition est disponible.'],
    ]),
  sample('guides', ['Field notes', 'Sur le terrain'], ['Blue hour', 'L’heure bleue'],
    ['One window, three photographs and the last light of the day.', 'Une fenêtre, trois photos et les dernières lueurs du jour.'], [
      ['paragraph', 'Find a window that reflects the sky. Stand where you can just make out the room on the other side.', 'Cherchez une fenêtre où se reflète le ciel. Placez-vous là où vous devinez à peine la pièce derrière la vitre.'],
      ['h2', 'Keep the frame still', 'Gardez le même cadre'],
      ['ordered', 'Make the first exposure while the street is still bright.\nTake the second when the lights come on inside.\nWait for the reflection of the sky to disappear before the last.', 'Prenez la première photo quand la rue est encore claire.\nPrenez la deuxième quand la lumière s’allume à l’intérieur.\nAttendez que le reflet du ciel disparaisse pour la dernière.'],
      ['paragraph', 'Lay the three pictures side by side. In which one does the street seem to continue into the room?', 'Alignez les trois photos. Sur laquelle la rue semble-t-elle se prolonger dans la pièce ?'],
    ]),
  sample('stories', ['Case study', 'Étude de cas'], ['The ticket desk', 'Au guichet'],
    ['How a theatre moved its longest queue.', 'Comment un théâtre a déplacé sa plus longue file d’attente.'], [
      ['h2', 'The line outside', 'La file sur le trottoir'],
      ['paragraph', 'Every Friday the queue reached the corner before the doors opened. From the street, it looked as if the show had sold out.', 'Chaque vendredi, la file atteignait le coin de la rue avant l’ouverture des portes. De loin, on aurait cru que le spectacle affichait complet.'],
      ['h2', 'A question at the door', 'Une question à l’entrée'],
      ['paragraph', 'An usher asked people what they were waiting for. Most already had tickets. They wanted to know which entrance to use.', 'Une ouvreuse a demandé aux spectateurs ce qu’ils attendaient. La plupart avaient déjà leur billet. Ils cherchaient la bonne entrée.'],
      ['h2', 'What changed', 'Le résultat'],
      ['paragraph', 'At the next performance a large seating plan stood on the pavement. Friends gathered around it in little groups, leaving the ticket window free for sales.', 'À la représentation suivante, un grand plan de salle attendait les passants sur le trottoir. Les amis s’y retrouvaient en petits groupes et le guichet restait libre pour les ventes.'],
    ]),
  sample('updates', ['Event invitation', 'Invitation'], ['Sunday prints', 'Graver dimanche'],
    ['An open afternoon at the print workshop.', 'Un après-midi portes ouvertes à l’atelier de gravure.'], [
      ['paragraph', 'On Sunday we are clearing a table for anyone who wants to try the press. Bring a friend or come on your own.', 'Dimanche, nous réservons une table aux personnes qui veulent essayer la presse. Venez en solo ou entre amis.'],
      ['h2', 'From sketch to print', 'Du croquis à l’estampe'],
      ['paragraph', 'Draw a simple shape, roll a thin film of ink over the plate and turn the wheel. Lift one corner of the paper to see your drawing in reverse.', 'Dessinez une forme simple, étalez une fine couche d’encre au rouleau sur la plaque et tournez la roue. Soulevez un coin du papier pour découvrir votre dessin inversé.'],
      ['list', 'Drop in between two and five.\nPaper, ink and aprons are provided.\nBring a folder for the trip home.', 'Passez entre 14 h et 17 h.\nNous fournissons papier, encre et tabliers.\nApportez une chemise pour le retour.'],
      ['callout', 'Look for the blue door facing the square.', 'Cherchez la porte bleue qui donne sur la place.'],
    ]),
]

// These covers use the same movable shapes as the cover editor. Keep the
// central 30–69% free for the bilingual title and subtitle.
function binding(style: 'patchwork' | 'studio' | 'sound'): BookCover {
  const elements: CoverElement[] = []
  function add(kind: 'box' | 'ellipse', x: number, y: number, w: number, h: number, ink: string) {
    elements.push({ panel:'front', kind, x, y, w, h, ink, text:'', size:12 })
  }
  const base: BookCover = { ...makeBookCover('atlas'), graphic:'none', elements, align:'center' }
  if (style === 'sound') {
    const amber = '#f2b04c'
    for (const [i, size] of [8,12,19,10,15,24,20,15,9,17,12,6].entries()) {
      add('box', 4 + i*8, 0, 4, size, i % 3 ? amber : '#ed7453')
      add('box', 4 + i*8, 100-size, 4, size, i % 3 ? '#eb6748' : amber)
    }
    return { ...base, font:'serif', front:'#13283c', back:'#13283c', spine:amber, spineInk:'#13283c',
      ink:'#fff1cd', accent:amber }
  }
  if (style === 'studio') {
    for (let i=0; i<5; i++) {
      const shade = ['#eba05a','#6377d5','#332369','#df6559','#6d86dd'][i]
      add('ellipse', i*20, 8, 20, 14, shade)
      add('box', i*20, 0, 20, 15, shade)
      add('ellipse', (4-i)*20, 78, 20, 14, shade)
      add('box', (4-i)*20, 85, 20, 15, shade)
    }
    return { ...base, front:'#faf0dc', ink:'#272051', back:'#272051', spine:'#efac64', accent:'#626dd1' }
  }
  for (const row of [0,1]) {
    for (let col=0; col<6; col++) {
      const shade = ['#1e594c','#ba482b','#df995a','#7da593'][(col+row*2)%4]
      add('box', 5 + col*15, 4 + row*77, 15, 15, shade)
      add('ellipse', 5 + col*15, 6 + row*77, 15, 11, col%2 ? '#f6edcf' : '#192e34')
    }
  }
  return { ...base, font:'serif', front:'#f6edcf', ink:'#143e37', accent:'#bb4834' }
}

const books: Starter[] = [
  sample('guides', ['Field guide', 'Guide pratique'], ['Reading a trail', 'Au fil du sentier'],
    ['A pocket guide to sketching a route on foot.', 'Un carnet pour dessiner un itinéraire à pied.'], [
      ['h2', 'Getting started', 'Pour commencer'],
      ['paragraph', 'Stand at the trailhead. Mark the direction of the morning light and sketch the first bend in the path.', 'Au départ du sentier, indiquez la direction de la lumière du matin et dessinez le premier virage.'],
      ['callout', 'Give each landmark a symbol that you can draw in a few strokes.', 'Donnez à chaque repère un symbole facile à tracer.'],
      ['pagebreak', '', ''], ['h2', 'In practice', 'En pratique'],
      ['ordered', 'Mark the first fork.\nDraw a landmark beside it.\nTurn around and sketch the return view.', 'Marquez la première bifurcation.\nDessinez un repère à côté.\nRetournez-vous et croquez la vue du retour.'],
    ], { ...makeBookCover('atlas'), front:'#e6eee1', ink:'#153f3c', accent:'#79a878' }),
  sample('editions', ['Collected essays', 'Recueil d’essais'], ['Open windows', 'Fenêtres ouvertes'],
    ['Two reflections on the sounds of a neighbourhood.', 'Deux regards sur les bruits d’un quartier.'], [
      ['h2', 'Before the street wakes', 'Avant le réveil de la rue'],
      ['paragraph', 'The bakery shutter rattles once at dawn. For a moment the whole street seems to turn in its sleep.', 'À l’aube, le rideau de la boulangerie claque une fois. Un instant, toute la rue semble se retourner dans son sommeil.'],
      ['pagebreak', '', ''], ['h2', 'An evening rehearsal', 'Une répétition du soir'],
      ['quote', 'The same five notes arrive at my window every Thursday.', 'Les cinq mêmes notes arrivent à ma fenêtre chaque jeudi.'],
      ['paragraph', 'Some weeks the trumpet gets a little further. Tonight it reaches the end of the phrase and someone downstairs applauds.', 'Certaines semaines, la trompette va un peu plus loin. Ce soir, elle finit la phrase et quelqu’un applaudit en bas.'],
    ], { ...makeBookCover('folio'), front:'#f3dfc5', ink:'#572734', accent:'#be5743', back:'#572734', spine:'#be5743' }),
  ...bookStarters,
  sample('guides', ['Repair handbook', 'Manuel de réparation'], ['Second lives', 'Seconde vie'],
    ['A small workshop for well-loved clothes.', 'Un petit atelier pour les vêtements qu’on aime.'], [
      ['h2', 'The worn cuff', 'Le poignet usé'],
      ['paragraph', 'Turn the sleeve inside out. At the edge of the cuff you can see the colour the shirt was when it was new. Take that colour as a starting point for your thread.', 'Retournez la manche. Au bord du poignet, on retrouve la couleur de la chemise neuve. Servez-vous de cette teinte pour choisir votre fil.'],
      ['h3', 'Gather your materials', 'Préparez votre matériel'],
      ['list', 'A scrap of fabric of a similar weight\nMatching thread and a second, contrasting colour\nA needle and a pair of scissors', 'Une chute de tissu de la même épaisseur\nUn fil assorti et un autre de couleur contrastée\nUne aiguille et des ciseaux'],
      ['pagebreak', '', ''],
      ['h2', 'The patch', 'La pièce'],
      ['ordered', 'Cut a patch wider than the worn area.\nFold the edges under and pin the patch in place.\nSew around the edge with small, even stitches.', 'Découpez une pièce plus grande que la zone usée.\nRepliez les bords et épinglez la pièce.\nCousez le pourtour à petits points réguliers.'],
      ['callout', 'Use the contrasting thread for one last row. This is the line you will recognise as your own.', 'Terminez par une rangée de points contrastés. Ce sera votre signature.'],
      ['pagebreak', '', ''],
      ['h2', 'A record of repairs', 'Le carnet de reprises'],
      ['paragraph', 'Keep a strip of each fabric in a notebook. Write the date and the name of the garment underneath. In a few years you will have a wardrobe you can carry in one hand.', 'Gardez un échantillon de chaque tissu dans un carnet. Inscrivez la date et le nom du vêtement en dessous. Dans quelques années, toute votre garde-robe tiendra dans une main.'],
    ], binding('patchwork')),
  sample('policies', ['Studio charter', 'Charte de l’atelier'], ['Shared space', 'Lieu commun'],
    ['An agreement for artists who share a building.', 'Un accord entre artistes qui partagent un même bâtiment.'], [
      ['h2', 'A working welcome', 'L’accueil à l’atelier'],
      ['paragraph', 'Each resident takes a turn welcoming a new member. Start the tour at the shared table, where every project has a place to be seen.', 'Chaque résident accueille à son tour une nouvelle personne. Commencez la visite par la table commune, où chaque projet trouve sa place.'],
      ['h3', 'At the entrance', 'À l’entrée'],
      ['list', 'Introduce the studio hosts.\nShow where to find the room calendar.\nPoint out the shelves for work in progress.', 'Présenter les responsables de l’accueil.\nMontrer où consulter le calendrier des salles.\nIndiquer les étagères réservées aux travaux en cours.'],
      ['pagebreak', '', ''],
      ['h2', 'Booking a room', 'Réserver une salle'],
      ['paragraph', 'Add your name, start time and finish time to the room calendar. Include the time you need to clean up. Release the slot if your plans change.', 'Notez votre nom ainsi que les heures de début et de fin sur le calendrier. Prévoyez le temps de rangement. Libérez le créneau en cas de changement.'],
      ['callout', 'The last hour on Friday stays free for open visits.', 'La dernière heure du vendredi reste libre pour les visites.'],
      ['pagebreak', '', ''],
      ['h2', 'Changing this charter', 'Faire évoluer la charte'],
      ['paragraph', 'Bring proposed changes to the monthly meeting. We try each change for a month, then decide together whether to keep it.', 'Présentez vos propositions à la réunion mensuelle. Nous testons chaque changement pendant un mois avant de décider ensemble de le conserver ou non.'],
    ], binding('studio')),
  sample('editions', ['Listening journal', 'Carnet d’écoute'], ['Between bells', 'Entre deux sons'],
    ['Three short pieces on a town heard from a balcony.', 'Trois courts récits d’une ville entendue depuis un balcon.'], [
      ['h2', 'The morning shift', 'La relève du matin'],
      ['paragraph', 'At five the small sounds travel farthest. A key turns in a shop door. A metal shutter catches halfway up. Then the first bus takes the corner and returns the street to its usual size.', 'À cinq heures, les bruits les plus ténus portent le plus loin. Une clé tourne dans la serrure d’une boutique. Un rideau de fer se bloque à mi-hauteur. Puis le premier bus prend le virage et la rue retrouve sa taille habituelle.'],
      ['quote', 'I draw a dot for every sound I can place on the map.', 'Je dessine un point pour chaque son que je peux situer sur la carte.'],
      ['pagebreak', '', ''],
      ['h2', 'Rain in the square', 'La pluie sur la place'],
      ['paragraph', 'The café closes its canvas awning. The rain changes pitch. A moment ago it was a drum above the tables. Now it is a handful of coins scattered across the paving stones.', 'Le café replie son store de toile. La pluie change de ton. Il y a un instant, c’était un tambour au-dessus des tables. À présent, c’est une poignée de pièces jetées sur les pavés.'],
      ['pagebreak', '', ''],
      ['h2', 'The last bicycle', 'Le dernier vélo'],
      ['paragraph', 'At night the baker rides home over a loose drain cover. Two notes, always the same distance apart. On Sundays I stay outside a little longer before I remember the bakery is closed.', 'Le soir, le boulanger rentre à vélo et passe sur une plaque qui bouge. Deux notes, toujours au même intervalle. Le dimanche, je reste dehors un peu plus longtemps avant de me rappeler que la boulangerie est fermée.'],
    ], binding('sound')),
]

export const writingStarters = { article: articles, book: books }

export function writingDraft(kind: ArticleKind, zone: string, locale: ArticleLocale, template = 0): Article {
  const draft = newArticle(zone, locale, kind)
  return writingStarters[kind][template - 1]?.make(draft, locale === 'fr') ?? draft
}
