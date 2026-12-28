import { formatInfo } from '../projects/formats'
import { copy, type Campaign, type EditorialTools } from './EditorialTypes'

export const fieldCampaigns: Campaign[] = [
  {
    id: 'bath-label',
    category: 4,
    face: 'CormorantGaramond',
    palette: ['#422E31', '#F8EEE4', '#AD7054'],
    photo: 3,
    en: copy(
      'DESIGN STUDY   /   PACKAGING',
      'At arm’s length',
      'Two similar bottles. What if the label put the product name above the scent?',
      'Try the shelf test',
      'A shampoo and a conditioner can look identical across the room. In this packaging study, we put the product name first. Which bottle would you reach for?',
      'Skincare packaging beside a label design exercise. Give the product name more space than the scent.',
    ),
    fr: copy(
      'ÉTUDE   /   EMBALLAGE',
      'À portée de main',
      'Deux flacons se ressemblent. Et si le nom du produit passait avant le parfum ?',
      'Testez à distance',
      'Comment distinguer un shampoing d’un après-shampoing de loin ? Dans cette étude, le nom du produit prend le dessus sur le parfum. Quel flacon choisiriez-vous ?',
      'Des soins illustrent un exercice de mise en page. Donner plus de place au nom du produit qu’au parfum.',
    ),
  },
  {
    id: 'repair-desk',
    category: 4,
    face: 'DM',
    palette: ['#122941', '#EFF4F5', '#148989'],
    en: copy(
      'SERVICE DESIGN   /   CONCEPT',
      'Where’s my bike?',
      'A repair ticket could show the next step so riders know when to come back.',
      'Sketch your own service',
      'Imagine a bike repair shop. A ticket could show each stage from drop-off to collection. What would your team put on it?',
      'A sample bicycle repair ticket tracks three steps. Bike received, repair in progress and ready to collect.',
    ),
    fr: copy(
      'ÉTUDE   /   PARCOURS CLIENT',
      'Où est mon vélo ?',
      'Une fiche de suivi indiquerait la prochaine étape et le moment de revenir.',
      'Dessinez votre parcours',
      'Imaginons un atelier de réparation de vélos. Une fiche de suivi permettrait aux cyclistes de savoir quand revenir. Quelles étapes votre équipe afficherait-elle ?',
      'Une fiche de suivi fictive présente trois étapes. Vélo reçu, réparation en cours et vélo prêt à retirer.',
    ),
  },
  {
    id: 'first-visit',
    category: 5,
    face: 'Montserrat',
    palette: ['#1C243F', '#F1F1F9', '#7C68DC'],
    review: 'figures',
    en: copy(
      'SAMPLE DATA   /   READERS',
      'First visits',
      'How did 100 new readers discover the journal?',
      'Compare your own sources',
      'In this example, a friend introduced 60 readers to the journal, search brought in 25 and events brought in 15. Ask new readers how they found your work.',
      'Sample bar chart of 100 first visits. Friends account for 60, search for 25 and events for 15.',
    ),
    fr: copy(
      'EXEMPLE   /   LECTORAT',
      'Première visite',
      'D’où viennent ces 100 lecteurs ?',
      'Comparez vos sources',
      'Dans cet exemple, 60 lecteurs ont connu la revue grâce à un proche, 25 par une recherche et 15 lors de rencontres. Interrogez vos nouveaux lecteurs.',
      'Graphique fictif sur 100 visites. Les proches en ont suscité 60, les recherches 25 et les rencontres 15.',
    ),
  },
  {
    id: 'seed-library',
    category: 5,
    face: 'Display',
    palette: ['#183B32', '#F3F2DB', '#BD6937'],
    review: 'figures',
    en: copy(
      'SEED LIBRARY   /   EXAMPLE',
      'A season in seed',
      'Nine of twelve bean varieties came back as fresh seed.',
      'Plan the next planting',
      'Sample harvest record. Growers returned seed from nine of the twelve bean varieties they borrowed. Which varieties would you like to grow next season?',
      'Nine orange dots and three pale dots represent nine of twelve bean varieties returned in a sample seed library.',
    ),
    fr: copy(
      'GRAINOTHÈQUE   /   EXEMPLE',
      'Après la récolte',
      'Des graines de neuf variétés de haricots sur douze ont été rapportées.',
      'Préparez les semis',
      'Exemple de bilan. Sur douze variétés de haricots empruntées, neuf ont donné des graines rapportées à la grainothèque. Lesquelles aimeriez-vous semer ?',
      'Neuf points orange et trois points pâles illustrent le retour de neuf variétés de haricots sur douze dans une grainothèque fictive.',
    ),
  },
  {
    id: 'sound-check',
    category: 6,
    face: 'Narrow',
    palette: ['#292330', '#FFF2E7', '#CF5344'],
    photo: 4,
    en: copy(
      'INTERVIEW   /   AUDIO',
      'SOUND CHECK',
      'Before you record',
      'Keep this list by the mic',
      'Ask your guest for permission to record. Check the microphone level together, then listen to a short test through headphones.',
      'A smiling guest in glasses beside an interview checklist. Ask permission, set levels and play back a test.',
    ),
    fr: copy(
      'ENTRETIEN   /   AUDIO',
      'ESSAI SON',
      'Avant d’enregistrer',
      'Gardez la liste près du micro',
      'Demandez à votre invité son accord pour enregistrer. Réglez le niveau du micro ensemble, puis écoutez un bref essai au casque.',
      'Le portrait d’un invité illustre trois préparatifs. Demander la permission, régler le niveau et écouter un essai.',
    ),
  },
  {
    id: 'press-proof',
    category: 6,
    face: 'LiberationSerif',
    palette: ['#28272D', '#FCF7ED', '#A34359'],
    en: copy(
      'PRINT ROOM   /   CHECKLIST',
      'Before the press',
      'Check a proof at its final size.',
      'Keep a signed copy',
      'Read every name aloud. Confirm the trim with your printer and compare the proof with the approved artwork before signing off.',
      'Printer’s colour swatches frame a proofing checklist for names, page trim and colours.',
    ),
    fr: copy(
      'IMPRIMERIE   /   MÉMO',
      'Bon à tirer',
      'Relisez une épreuve à taille réelle.',
      'Gardez un exemplaire signé',
      'Lisez chaque nom à voix haute. Confirmez la coupe avec votre imprimeur et comparez les couleurs au modèle approuvé avant de signer.',
      'Des échantillons de couleurs accompagnent trois vérifications avant impression. Les noms, la coupe et les couleurs.',
    ),
  },
  {
    id: 'garden-reading',
    category: 7,
    face: 'CormorantGaramond',
    palette: ['#303C2A', '#FFF6DD', '#B07936'],
    photo: 1,
    review: 'date',
    en: copy(
      'POETRY   /   18 MAY',
      'Courtyard verses',
      'At 5 pm, read a poem or listen to a few favourites.',
      'Ask for the meeting point',
      'Join us in the courtyard on 18 May at 5 pm. Choose one poem to share or come to listen. Send us a message for the meeting point.',
      'An open courtyard illustrates an invitation to a poetry reading on 18 May at 5 pm.',
    ),
    fr: copy(
      'POÉSIE   /   18 MAI',
      'Poèmes dans la cour',
      'Rendez-vous à 17 h pour lire un poème ou écouter les autres.',
      'Demandez le lieu de rencontre',
      'Le 18 mai à 17 h, retrouvons-nous dans la cour. Choisissez un poème à lire ou venez écouter. Écrivez-nous pour connaître le lieu de rencontre.',
      'Une cour ouverte illustre une invitation à une lecture de poésie le 18 mai à 17 h.',
    ),
  },
  {
    id: 'night-press',
    category: 7,
    face: 'Narrow',
    palette: ['#241437', '#FCEBE1', '#F3573B'],
    review: 'date',
    en: copy(
      'PRINT WORKSHOP   /   22 AUG',
      'INK AFTER DARK',
      'Print a two-colour poster by hand, 7 to 9 pm.',
      'Request a place',
      'What colour appears when two inks overlap? On 22 August from 7 to 9 pm, print your own poster and see. Message us for the workshop address.',
      'Overlapping circles of ink announce a poster printing workshop on 22 August from 7 to 9 pm.',
    ),
    fr: copy(
      'ATELIER   /   22 AOÛT',
      'NUIT D’ENCRE',
      'De 19 h à 21 h, superposez deux encres pour imprimer une affiche à la main.',
      'Demandez une place',
      'Quelle couleur apparaît quand deux encres se superposent ? Le 22 août, de 19 h à 21 h, imprimez votre affiche pour le découvrir. Écrivez-nous pour obtenir l’adresse.',
      'Des cercles d’encre superposés annoncent un atelier d’impression d’affiches le 22 août de 19 h à 21 h.',
    ),
  },
]

export function fieldLayout({
  c,
  row,
  format,
  text,
  rule,
  word,
  image,
  layers,
  accent,
}: EditorialTools) {
  const banner = format === 'cover'
  const unit = banner ? 1.32 : 1
  const label = row ? 29 * unit : 27
  const body = row ? 36 * unit : 39
  const footer = row ? 30 * unit : 31
  const [width, height] = formatInfo(format)
  const ratio = width / height
  function disc(id: string, name: string, x: number, y: number, d: number, opacity = 1, ink = accent) {
    layers.push({ kind: 'ellipse', id, name, x, y, w: d, h: d * ratio, opacity, ink })
  }
  function mark(
    id: string,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    ink = accent,
    opacity = 1,
  ) {
    layers.push({ kind: 'box', id, name, x, y, w, h, ink, opacity })
  }
  function note(
    id: string,
    x: number,
    y: number,
    w: number,
    size: number,
    en: string,
    fr: string,
    align: 'left' | 'right' | 'center' = 'left',
  ) {
    word(x, y, w, size, en, fr, id)
    Object.assign(layers.at(-1)!, { name: en, align, face: 'DM', tracking: 0 })
  }
  switch (c.id) {
    case 'bath-label': {
      const x = row ? 0.52 : 0.055
      const width = row ? 0.437 : 0.89
      image(row ? 0.04 : 0.065, row ? 0.08 : 0.064, row ? 0.42 : 0.67, row ? 0.84 : 0.405)
      // A second swatch and fine crop line echo the label on the bottle.
      mark(
        'label-strip',
        'Swatch',
        row ? 0.46 : 0.735,
        row ? 0.08 : 0.064,
        row ? 0.021 : 0.056,
        row ? 0.84 : 0.405,
      )
      mark(
        'label-tint',
        'Tint',
        row ? 0.481 : 0.791,
        row ? 0.08 : 0.064,
        row ? 0.012 : 0.135,
        row ? 0.84 : 0.405,
        accent,
        0.36,
      )
      text('label', x, row ? 0.108 : 0.517, width, label)
      text('title', x, row ? 0.236 : 0.587, width, row ? 86 * unit : 106, 'left', { italic: true })
      text('body', x, row ? 0.52 : 0.733, width, body)
      rule(x, row ? 0.776 : 0.86, row ? 0.124 : 0.21, 0.004)
      text('footer', x, row ? 0.838 : 0.906, width, footer)
      break
    }
    case 'repair-desk': {
      text('label', 0.06, 0.068, row ? 0.44 : 0.89, label)
      text('title', 0.055, row ? 0.245 : 0.142, row ? 0.435 : 0.89, row ? 91 * unit : 100)
      text('body', 0.06, row ? 0.555 : 0.279, row ? 0.41 : 0.85, body)
      const x = row ? 0.574 : 0.095
      const y = row ? 0.205 : 0.47
      const step = row ? 0.238 : 0.124
      const size = row ? 40 * unit : 48
      const diameter = banner ? 0.018 : row ? 0.032 : 0.048
      const cy = y + (row ? size / 2000 : 0.018)
      mark('route', 'Repair timeline', x + diameter / 2 - 0.005, cy, 0.01, step * 2, accent, 0.36)
      const stages = [
        ['Received', 'Vélo reçu'],
        ['In the workshop', 'En réparation'],
        ['Ready to collect', 'Prêt à retirer'],
      ]
      stages.forEach(([en, fr], i) => {
        const top = y + step * i
        disc(
          'stage-' + i,
          'Repair stage',
          x,
          cy + step * i - (diameter * ratio) / 2,
          diameter,
          i === 2 ? 0.35 : 1,
        )
        note('stage-name-' + i, x + (row ? 0.058 : 0.097), top, row ? 0.315 : 0.72, size, en, fr)
      })
      text('footer', 0.06, row ? 0.879 : 0.896, row ? 0.46 : 0.89, footer)
      break
    }
    case 'first-visit': {
      text('label', 0.055, 0.065, row ? 0.42 : 0.9, label)
      text('title', 0.05, row ? 0.21 : 0.138, row ? 0.433 : 0.916, row ? 90 * unit : 100)
      text('body', 0.056, row ? 0.56 : 0.26, row ? 0.372 : 0.82, body)
      const x = row ? 0.5 : 0.06
      const width = row ? 0.432 : 0.875
      const top = row ? 0.155 : 0.395
      const step = row ? 0.254 : 0.151
      const categories = [
        ['Friends', 'Proches'],
        ['Search', 'Recherche'],
        ['Events', 'Rencontres'],
      ]
      const counts = [60, 25, 15]
      categories.forEach(([en, fr], i) => {
        const y = top + i * step
        note('source-' + i, x, y, width * 0.7, row ? 35 * unit : 39, en, fr)
        const n = String(counts[i])
        note('readers-' + i, x + width * 0.775, y, width * 0.225, row ? 41 * unit : 46, n, n, 'right')
        const barY = y + (row ? 0.093 : 0.048)
        mark('track-' + i, 'Scale', x, barY, width, row ? 0.08 : 0.05, accent, 0.15)
        mark('count-' + i, en + ' · ' + n, x, barY, (width * counts[i]) / 60, row ? 0.08 : 0.05)
      })
      text('footer', 0.055, row ? 0.875 : 0.907, row ? 0.423 : 0.88, footer)
      break
    }
    case 'seed-library': {
      text('label', 0.065, 0.064, row ? 0.435 : 0.88, label)
      word(
        0.052,
        row ? 0.19 : 0.14,
        row ? 0.396 : 0.884,
        row ? 214 * unit : format === 'story' ? 330 : 248,
        '9 / 12',
        '9 / 12',
        'returned',
      )
      const dx = banner ? 0.051 : row ? 0.089 : Math.min(0.2, 0.131 / ratio)
      const dy = dx * ratio
      const diameter = dx * 0.77
      const x = row ? (banner ? 0.65 : 0.556) : (1 - dx * 3.77) / 2
      const y = row ? 0.49 - dy * 1.39 : 0.527 - dy * 1.39
      for (let i = 0; i < 12; i++) {
        disc(
          'seed-' + i,
          'Seed variety ' + (i + 1),
          x + (i % 4) * dx,
          y + Math.floor(i / 4) * dy,
          diameter,
          i < 9 ? 1 : 0.21,
        )
      }
      text('title', 0.06, row ? 0.518 : 0.734, row ? 0.428 : 0.88, row ? 72 * unit : 72)
      text('body', 0.065, row ? 0.675 : 0.815, row ? 0.448 : 0.874, row ? 32 * unit : 36)
      text('footer', 0.065, row ? 0.883 : 0.919, row ? 0.45 : 0.88, footer)
      break
    }
    case 'sound-check': {
      image(row ? 0.57 : 0.48, 0, row ? 0.43 : 0.52, row ? 1 : 0.443)
      layers.at(-1)!.cropY = 0.15
      text('label', 0.054, 0.062, row ? 0.468 : 0.371, label)
      text('title', 0.047, row ? 0.178 : 0.181, row ? 0.486 : 0.397, row ? 98 * unit : 118, 'left', {
        leading: 0.95,
      })
      text('body', 0.056, row ? 0.349 : 0.495, row ? 0.476 : 0.88, body)
      const checks = [
        ['Get consent', 'Demander l’accord'],
        ['Set levels', 'Régler le niveau'],
        ['Listen back', 'Écouter un essai'],
      ]
      checks.forEach(([en, fr], i) => {
        const y = (row ? 0.486 : 0.585) + i * (row ? 0.108 : 0.089)
        const d = row ? (banner ? 0.012 : 0.021) : 0.032
        mark('check-' + i, 'Checklist item', 0.057, y, d, d * ratio)
        note('task-' + i, row ? 0.101 : 0.132, y, row ? 0.417 : 0.785, row ? 38 * unit : 47, en, fr)
      })
      rule(0.056, row ? 0.818 : 0.853, row ? 0.439 : 0.88)
      text('footer', 0.055, 0.895, row ? 0.463 : 0.87, footer)
      break
    }
    case 'press-proof': {
      const colours = ['#149FC1', '#D33D78', '#EDB535', '#686577']
      colours.forEach((ink, i) =>
        mark(
          'ink-' + i,
          'Colour sample',
          row ? 0.055 + i * 0.058 : 0.42 + i * 0.04,
          row ? 0.102 : 0.06,
          row ? 0.053 : 0.036,
          row ? 0.063 : 0.036 * ratio,
          ink,
        ),
      )
      text(
        'label',
        row ? 0.055 : 0.052,
        row ? 0.225 : 0.145,
        row ? 0.36 : 0.896,
        label,
        row ? 'left' : 'center',
      )
      text(
        'title',
        row ? 0.05 : 0.05,
        row ? 0.347 : 0.202,
        row ? 0.409 : 0.9,
        row ? 98 * unit : 112,
        row ? 'left' : 'center',
        { italic: true },
      )
      text(
        'body',
        row ? 0.055 : 0.069,
        row ? 0.634 : 0.332,
        row ? 0.415 : 0.862,
        body,
        row ? 'left' : 'center',
      )
      const x = row ? 0.523 : 0.072
      const width = row ? 0.42 : 0.856
      const checks = [
        ['Names and spelling', 'Noms et orthographe'],
        ['Final trim', 'Format de coupe'],
        ['Colour match', 'Fidélité des couleurs'],
      ]
      checks.forEach(([en, fr], i) => {
        const y = (row ? 0.18 : 0.457) + i * (row ? 0.212 : 0.117)
        mark('divide-' + i, 'Rule', x, y, width, 0.003)
        const n = '0' + (i + 1)
        const top = y + (row ? 0.065 : 0.033)
        word(x, top, width * 0.17, row ? 53 * unit : 59, n, n, 'number-' + i)
        note('proof-' + i, x + width * 0.18, top, width * 0.82, row ? 38 * unit : 44, en, fr)
        Object.assign(layers.at(-1)!, { face: 'LiberationSerif', bold: false })
      })
      rule(x, row ? 0.816 : 0.808, width)
      text(
        'footer',
        row ? 0.055 : 0.06,
        row ? 0.863 : 0.889,
        row ? 0.42 : 0.88,
        footer,
        row ? 'left' : 'center',
      )
      break
    }
    case 'garden-reading': {
      image(row ? 0.033 : 0, row ? 0.068 : 0, row ? 0.415 : 1, row ? 0.864 : 0.478)
      const x = row ? 0.485 : 0.05
      const width = row ? 0.485 : 0.9
      text('label', x, row ? 0.14 : 0.53, width, label, 'center')
      text('title', x, row ? 0.274 : 0.611, width, row ? 91 * unit : 94, 'center', { italic: true })
      rule(row ? 0.664 : 0.436, row ? 0.538 : 0.726, 0.128, 0.004)
      text('body', row ? 0.518 : 0.123, row ? 0.625 : 0.774, row ? 0.42 : 0.754, body, 'center')
      text('footer', x, row ? 0.848 : 0.902, width, footer, 'center')
      break
    }
    case 'night-press': {
      const diameter = row ? (banner ? 0.186 : 0.292) : Math.min(0.61, 0.48 / ratio)
      const x = row ? (banner ? 0.62 : 0.521) : (1 - diameter * 1.454) / 2
      const y = row ? 0.5 - (diameter * ratio) / 2 : 0.34 - (diameter * ratio) / 2
      disc('first-ink', 'Vermilion ink', x, y, diameter)
      disc('second-ink', 'Violet ink', x + diameter * 0.454, y, diameter, 0.81, '#8656C7')
      const width = row ? (banner ? 0.54 : 0.442) : 0.896
      text('label', 0.054, 0.055, width, label)
      text('title', 0.046, row ? 0.207 : 0.605, width, row ? 115 * unit : 133, 'left', { leading: 0.95 })
      text('body', 0.054, row ? 0.573 : 0.744, width, body)
      text('footer', 0.055, row ? 0.858 : 0.902, width, footer)
      break
    }
  }
}
