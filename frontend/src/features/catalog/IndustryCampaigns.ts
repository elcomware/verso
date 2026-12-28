import type { Campaign } from './Campaigns'
import type { Layer } from '../layers/layers'
import { mix } from '../brand/brand'
import { packs, packProject } from './guidedProjects'

export const industry: Record<string, Campaign> = {
  'Hotel essentials': {
    colors: ['#0B3530', '#FFF4DA', '#C59B56'],
    styles: [16, 9],
    layout: 'itinerary',
    label: ['COURTYARD WEEKENDS', 'WEEK-END DANS LA COUR'],
    title: ['A slower Sunday.', 'Un dimanche au calme.'],
    lead: [
      'Leave your bags with us and linger over breakfast.',
      'Confiez-nous vos bagages et prenez le temps de déjeuner.',
    ],
    subject: ['Your morning', 'Votre matinée'],
    steps: [
      ['Coffee by the pool', 'Café au bord de la piscine'],
      ['Brunch in the courtyard', 'Brunch dans la cour'],
      ['Late checkout', 'Départ tardif'],
    ],
    markers: ['08:00', '10:30', '14:00'],
    close: ['Stay a little longer.', 'Prolongez le plaisir.'],
    body: [
      'Ask reception about late checkout when you reserve your room.',
      'Demandez un départ tardif au moment de réserver votre chambre.',
    ],
    action: ['Check dates', 'Voir les dates'],
  },
  'Studio collection': {
    colors: ['#502415', '#FFF4E6', '#CF5C37'],
    styles: [13, 6],
    layout: 'swatches',
    label: ['MATERIAL LIBRARY', 'MATÉRIAUTHÈQUE'],
    title: ['One chair. Three finishes.', 'Une chaise, trois finitions.'],
    lead: [
      'See how the same frame changes with the grain.',
      'Un même cadre change de caractère selon le veinage.',
    ],
    subject: ['The wood palette', 'La palette des bois'],
    steps: [
      ['Natural ash', 'Frêne naturel'],
      ['Honey oak', 'Chêne miel'],
      ['Smoked walnut', 'Noyer fumé'],
    ],
    markers: ['#EDD6B2', '#C69052', '#603A26'],
    close: ['Try it in your light.', 'À voir chez vous.'],
    body: [
      'Order a sample and compare it beside your table.',
      'Commandez un échantillon pour le comparer à votre table.',
    ],
    action: ['Order samples', 'Commander'],
  },
  'Field to table': {
    colors: ['#2D3413', '#FBF3DC', '#CE7635'],
    styles: [17, 14],
    layout: 'menu',
    label: ['THE MARKET TABLE', 'LA TABLE DU MARCHÉ'],
    title: ['Lunch by the sea.', 'Déjeuner en bord de mer.'],
    lead: [
      'Three courses inspired by this morning’s catch.',
      'Trois services inspirés de la pêche du matin.',
    ],
    subject: ['Today’s menu', 'Menu du jour'],
    steps: [
      ['Cucumber, mint and lime', 'Concombre, menthe et citron vert'],
      ['Grilled fish and plantain', 'Poisson grillé et plantain'],
      ['Pineapple sorbet', 'Sorbet à l’ananas'],
    ],
    close: ['Pull up a chair.', 'À table !'],
    body: [
      'Tell us your preferred time and the size of your party.',
      'Indiquez votre horaire et le nombre de convives.',
    ],
    action: ['Book a table', 'Réserver'],
  },
  'The ritual': {
    colors: ['#492C29', '#FFF0E9', '#B1755B'],
    styles: [15, 8],
    layout: 'notes',
    label: ['FRAGRANCE STUDY', 'CARNET OLFACTIF'],
    title: ['A garden at dusk.', 'Un jardin au crépuscule.'],
    lead: [
      'From the first spray to the last trace of cedar.',
      'Des premières notes au dernier sillage de cèdre.',
    ],
    subject: ['Scent in layers', 'La pyramide olfactive'],
    steps: [
      ['Top · bergamot', 'Tête · bergamote'],
      ['Heart · jasmine', 'Cœur · jasmin'],
      ['Base · cedar', 'Fond · cèdre'],
    ],
    close: ['Find your note.', 'Trouvez votre note.'],
    body: [
      'Explore the collection at our fragrance counter this weekend.',
      'Découvrez la collection en parfumerie ce week-end.',
    ],
    action: ['Plan a visit', 'Préparer ma visite'],
  },
  'Inside the studio': {
    colors: ['#452024', '#F7E9D4', '#D6774C'],
    styles: [10, 21],
    layout: 'clay',
    label: ['POTTERY WORKSHOP', 'ATELIER DE POTERIE'],
    title: ['Your first bowl.', 'Votre premier bol.'],
    lead: [
      'Learn how to turn a ball of clay into a bowl you can use.',
      'Transformez une boule d’argile en un bol du quotidien.',
    ],
    subject: ['At the wheel', 'Au tour de potier'],
    steps: [
      ['Centre the clay', 'Centrer la terre'],
      ['Open the centre', 'Creuser le centre'],
      ['Lift the walls', 'Monter les parois'],
    ],
    close: ['Join the next class.', 'À vous le tour !'],
    body: [
      'We provide the clay, tools and firing. Bring an apron.',
      'Terre, outils et cuisson sont inclus. Apportez un tablier.',
    ],
    action: ['Save my place', 'Réserver ma place'],
  },
  'Learning together': {
    colors: ['#1D3642', '#FAF8ED', '#3A918D'],
    styles: [21, 18],
    layout: 'reflection',
    label: ['TEACHER EXCHANGE', 'ENTRE ENSEIGNANTS'],
    title: ['Who did the talking?', 'Qui a pris la parole ?'],
    lead: [
      'Invite a colleague to listen to one classroom discussion.',
      'Invitez un collègue à observer une discussion en classe.',
    ],
    subject: ['Observation notes', 'Notes d’observation'],
    steps: [
      ['Who spoke first?', 'Qui a parlé en premier ?'],
      ['Who built on an idea?', 'Qui a repris une idée ?'],
      ['Who needs more time?', 'Qui a besoin de temps ?'],
    ],
    close: ['Try one change.', 'Essayez un changement.'],
    body: [
      'Repeat the discussion next week and compare what you notice.',
      'Reprenez la discussion dans une semaine et comparez vos observations.',
    ],
    action: ['Invite a peer', 'Inviter un collègue'],
  },
  'Open house': {
    colors: ['#352A21', '#FFF7E9', '#BC8153'],
    styles: [9, 16],
    layout: 'rooms',
    label: ['OPEN HOUSE', 'VISITE LIBRE'],
    title: ['A home around a garden.', 'Une maison sur jardin.'],
    lead: [
      'Follow the light from the kitchen to the terrace.',
      'Suivez la lumière de la cuisine à la terrasse.',
    ],
    subject: ['On the tour', 'La visite'],
    steps: [
      ['Living room', 'Séjour'],
      ['Kitchen', 'Cuisine'],
      ['Terrace', 'Terrasse'],
    ],
    markers: ['32 m²', '14 m²', '18 m²'],
    close: ['See it in person.', 'Venez découvrir les lieux.'],
    body: [
      'Request a time slot and a copy of the floor plan.',
      'Demandez un créneau de visite et le plan de la maison.',
    ],
    action: ['Arrange a visit', 'Prendre rendez-vous'],
  },
  'Summit series': {
    colors: ['#191B4D', '#F6F4FF', '#8179D7'],
    styles: [20, 7],
    layout: 'agenda',
    label: ['DESIGN FORUM', 'FORUM DU DESIGN'],
    title: ['Who gets heard?', 'Qui écoute-t-on ?'],
    lead: [
      'A day with the people who design public services and those who use them.',
      'Une journée avec les concepteurs et les usagers des services publics.',
    ],
    subject: ['Main stage', 'Scène principale'],
    steps: [
      ['Opening address', 'Conférence d’ouverture'],
      ['Community panel', 'Table ronde citoyenne'],
      ['Questions from the floor', 'Questions du public'],
    ],
    markers: ['09:00', '11:15', '14:30'],
    close: ['Bring a question.', 'Posez votre question.'],
    body: [
      'Send it to the moderator when you register.',
      'Transmettez-la à la personne qui anime le débat lors de votre inscription.',
    ],
    action: ['Register', 'S’inscrire'],
  },
  'Trail journal': {
    colors: ['#213421', '#F5F2DA', '#BB6A30'],
    styles: [18, 23],
    layout: 'route',
    label: ['RIDGE WALK', 'SUR LA CRÊTE'],
    title: ['Before the valley wakes.', 'Avant le réveil de la vallée.'],
    lead: [
      'Walk with a local guide from the village square to the lookout.',
      'Suivez un guide local de la place du village au belvédère.',
    ],
    subject: ['Along the path', 'Sur le sentier'],
    steps: [
      ['Village square', 'Place du village'],
      ['Forest spring', 'Source en forêt'],
      ['Valley lookout', 'Belvédère'],
    ],
    markers: ['0 km', '2 km', '5 km'],
    close: ['Meet your guide.', 'Rencontrez votre guide.'],
    body: [
      'Ask about the route and current conditions before joining.',
      'Renseignez-vous sur le parcours et les conditions avant le départ.',
    ],
    action: ['Ask the guide', 'Contacter le guide'],
  },
  'Design practice': {
    colors: ['#102E3C', '#E9F4F4', '#408EA7'],
    styles: [6, 13],
    layout: 'plan',
    label: ['PROJECT DIARY', 'CARNET DE PROJET'],
    title: ['A library for everyone.', 'Une bibliothèque pour tous.'],
    lead: [
      'How a reading room takes shape with its future users.',
      'Une salle de lecture imaginée avec ses futurs usagers.',
    ],
    subject: ['From brief to plan', 'Du besoin au plan'],
    steps: [
      ['Map daily uses', 'Relever les usages'],
      ['Test a model', 'Tester une maquette'],
      ['Review the plans', 'Valider les plans'],
    ],
    close: ['Walk us through it.', 'Montrez-nous les lieux.'],
    body: [
      'Bring a sketch or a photo to the first design session.',
      'Apportez un croquis ou une photo au premier atelier.',
    ],
    action: ['Start a brief', 'Décrire le projet'],
  },
  'Sunday fellowship': {
    colors: ['#392542', '#FFF4DE', '#D39F59'],
    styles: [16, 9],
    layout: 'itinerary',
    label: ['GRACE CHAPEL', 'CHAPELLE DE LA GRÂCE'],
    title: ['Sunday together.', 'Dimanche ensemble.'],
    lead: ['Join us for worship and a shared meal.', 'Retrouvons-nous pour le culte et un repas.'],
    subject: ['Our gathering', 'Notre rencontre'],
    steps: [
      ['Welcome tea', 'Thé de bienvenue'],
      ['Sunday service', 'Culte du dimanche'],
      ['Community lunch', 'Repas partagé'],
    ],
    markers: ['09:30', '10:00', '12:00'],
    close: ['New here?', 'Première visite ?'],
    body: ['Meet our hosts by the front door before the service.', 'Nos bénévoles vous accueillent à la porte avant le culte.'],
    action: ['Plan a visit', 'Préparer sa visite'],
  },
  'Business briefing': {
    colors: ['#0C3443', '#F8FBED', '#71B8AB'],
    styles: [16, 9],
    layout: 'plan',
    label: ['TEAM BRIEFING', 'RÉUNION D’ÉQUIPE'],
    title: ['A fresh quarter.', 'Nouveau trimestre.'],
    lead: ['Bring one result and one idea to the team meeting.', 'Venez à la réunion avec un résultat et une idée.'],
    subject: ['Our agenda', 'Ordre du jour'],
    steps: [
      ['Review results', 'Faire le bilan'],
      ['Choose a goal', 'Fixer un objectif'],
      ['Assign tasks', 'Répartir les tâches'],
    ],
    close: ['Take the lead.', 'À vous de jouer.'],
    body: ['Share your proposal before the next team meeting.', 'Partagez votre idée avant la prochaine réunion.'],
    action: ['Send a proposal', 'Proposer une idée'],
  },
}

type Text = (
  id: string,
  words: [string, string],
  x: number,
  y: number,
  w: number,
  size: number,
  limit: number,
  opts?: Partial<Layer>,
) => void
type Box = (id: string, x: number, y: number, w: number, h: number, colour: string) => void

export function illustration(
  name: string,
  layers: Layer[],
  wide: boolean,
  story: boolean,
  fg: string,
  bg: string,
) {
  const p = packs.find((a) => a.name === name)!
  const source = packProject(p, 'Pattern background').pages[0]
  const width = wide ? 0.38 : story ? 0.87 : 0.6
  const height = wide ? 0.42 : story ? 0.31 : 0.295
  const top = wide ? 0.33 : 0.672
  const left = wide ? 0.567 : (1 - width) / 2
  for (const l of source.layers!) {
    const u = l.ink!
    const t = Math.max(
      0,
      Math.min(
        1,
        (parseInt(u.slice(1, 3), 16) - parseInt(p.color.slice(1, 3), 16)) /
          (249 - parseInt(p.color.slice(1, 3), 16)),
      ),
    )
    layers.push({
      ...l,
      x: left + l.x! * width,
      y: top + (l.y! - 0.5) * height * 2,
      w: Math.max(0.01, l.w! * width),
      h: Math.max(0.001, l.h! * height * 2),
      ink: mix(bg, fg, t),
    })
  }
}

export function diagram(
  c: Campaign,
  text: Text,
  box: Box,
  layers: Layer[],
  fg: string,
  bg: string,
  story: boolean,
  wide: boolean,
) {
  const type = c.layout
  const tint = (n: number) => mix(bg, fg, n)
  const accent = c.colors[2]
  const serif = { face: 'LiberationSerif', bold: false } as const
  const ellipse = (id: string, x: number, y: number, w: number, h: number, color: string) =>
    layers.push({ id, kind: 'ellipse', x, y, w, h, ink: color })
  const centred = { align: 'center' as const }
  if (type === 'route') box('Path', 0.113, 0.39, 0.012, 0.39, fg)
  if (type === 'plan') box('Joint', 0.16, 0.485, 0.67, 0.006, fg)
  for (const [k, pair] of c.steps.entries()) {
    const key = c.markers?.[k] ?? '0' + (k + 1)
    const y = 0.38 + 0.179 * k,
      x = 0.065 + 0.298 * k
    const number = [key, key] as [string, string]
    const size = story ? 52 : wide ? 42 : 39
    switch (type) {
      case 'itinerary':
        box('Rail' + k, 0.067, y - 0.025, 0.85, 0.002, fg)
        text('Time' + k, number, 0.068, y, 0.245, size * 1.55, 0.1, serif)
        text('Service' + k, pair, 0.34, y + 0.013, 0.565, size, 0.12, { ...serif, leading: 1.1 })
        break
      case 'swatches':
        box('Timber' + k, x, 0.375, 0.267, 0.278, key)
        for (let j = 0; j < 5; j++)
          box(
            'Grain' + k + '-' + j,
            x + 0.03 + 0.041 * j,
            0.375,
            0.012,
            0.278,
            mix(key, fg, 0.12 + j * 0.028),
          )
        text('Wood' + k, pair, x, 0.695, 0.265, size, 0.115, { ...serif })
        text('Reference' + k, number, x, 0.835, 0.265, size * 0.67, 0.06, { tracking: 1 })
        break
      case 'menu':
        text('Course' + k, pair, 0.08, y, 0.84, size * 1.36, 0.113, {
          ...serif,
          ...centred,
          italic: true,
        })
        if (k < 2) box('Divider' + k, 0.424, y + 0.132, 0.152, 0.003, fg)
        break
      case 'notes': {
        const w = 0.165 + k * 0.127
        ellipse('Note' + k, 0.29 - w / 2, y - 0.006, w, 0.106, mix(accent, fg, 0.17 * k))
        text('Scent' + k, pair, 0.536, y + 0.008, 0.397, size * 1.12, 0.11, serif)
        break
      }
      case 'clay':
        for (let j = 0; j < 5; j++) {
          const width =
            k === 0 ? 0.197 - Math.abs(2 - j) * 0.025 : k === 1 ? 0.25 - 0.014 * j : 0.25 - 0.035 * j
          ellipse(
            'Coil' + k + '-' + j,
            x + 0.134 - width / 2,
            0.426 + j * 0.031,
            width,
            0.057,
            mix(accent, fg, 0.08 * j),
          )
        }
        if (k) ellipse('Mouth' + k, x + 0.045, 0.435, 0.177, 0.028, bg)
        text('Technique' + k, pair, x, 0.66, 0.261, size, 0.16, { ...centred, face: 'DM' })
        break
      case 'reflection':
        box('Margin' + k, 0.074, y, 0.012, 0.116, accent)
        text('Question' + k, pair, 0.112, y, 0.788, size, 0.094, { face: 'DM' })
        box('Line' + k, 0.11, y + 0.124, 0.79, 0.002, tint(0.42))
        break
      case 'rooms':
        box('Area' + k, 0.068, y + 0.086, [0.774, 0.339, 0.435][k], 0.035, mix(accent, fg, k * 0.15))
        text('Room' + k, pair, 0.068, y, 0.547, size, 0.075, serif)
        text('Surface' + k, number, 0.65, y, 0.261, size, 0.075, { align: 'right' })
        break
      case 'agenda': {
        const panel = k === 0 ? fg : tint(0.107)
        const ink = k === 0 ? bg : fg
        box('Session' + k, 0.062, y - 0.028, 0.87, 0.156, panel)
        text('Start' + k, number, 0.09, y + 0.012, 0.219, size, 0.074, { ink, textBackground: panel })
        text('Topic' + k, pair, 0.333, y + 0.012, 0.571, size, 0.098, {
          ink,
          textBackground: panel,
          face: 'DM',
        })
        break
      }
      case 'route':
        ellipse('Stop' + k, 0.092, y, 0.054, wide ? 0.095 : story ? 0.03 : 0.048, fg)
        text('Distance' + k, number, 0.182, y, 0.19, size, 0.085)
        text('Place' + k, pair, 0.39, y, 0.52, size, 0.108, { ...serif })
        break
      case 'plan':
        box('Node' + k, x + 0.068, 0.412, 0.134, 0.147, fg)
        text('Phase' + k, number, x + 0.078, 0.45, 0.114, size, 0.082, {
          ...centred,
          ink: bg,
          textBackground: fg,
        })
        text('Deliverable' + k, pair, x, 0.63, 0.266, size, 0.18, { ...centred, face: 'DM' })
        break
    }
  }
}
