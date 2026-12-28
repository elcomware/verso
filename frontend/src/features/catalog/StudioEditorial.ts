import { formatInfo } from '../projects/formats'
import { copy, type Campaign, type EditorialTools } from './EditorialTypes'

const walk: Campaign['palette'] = ['#123F36', '#F8F6E8', '#D95632']

export const studioCampaigns: Campaign[] = [
  {
    id: 'courtyard',
    category: 8,
    photo: 1,
    face: 'CormorantGaramond',
    palette: ['#282738', '#F6EFE0', '#B97835'],
    review: 'offer',
    en: copy(
      'HIRING   /   RECEPTION',
      'Evening\nhost',
      'Welcome guests, arrange late arrivals and share your favourite local spots.',
      'Ask for the job brief',
      'We’re looking for an evening host who knows the neighbourhood. Message us for the shift pattern, pay and application details.',
      'A courtyard at sunset beside an opening for an evening host. Duties include welcoming guests and arranging late arrivals.',
    ),
    fr: copy(
      'RÉCEPTION   /   RECRUTEMENT',
      'Accueil\ndu soir',
      'Recevez les clients, organisez les arrivées tardives et partagez vos bonnes adresses.',
      'Voir la fiche de poste',
      'Vous connaissez bien le quartier ? Notre équipe du soir recrute. Écrivez-nous pour connaître les horaires, le salaire et les modalités de candidature.',
      'Une cour au coucher du soleil illustre une offre à la réception du soir. Le poste comprend l’accueil des clients et les arrivées tardives.',
    ),
  },
  {
    id: 'pressroom',
    category: 8,
    face: 'Narrow',
    palette: ['#171D2D', '#F9F7F0', '#E6493C'],
    review: 'offer',
    en: copy(
      'OPEN ROLE     /     PRINT STUDIO',
      'PRINT\nDESIGNER',
      'Take a magazine from the first grid to the final press check.',
      'Send a portfolio',
      'We’re hiring a print designer. Send us a spread you designed and tell us about a decision you made at proof stage.',
      'Three overlapping ink colours accompany a print design vacancy. The role covers magazine layout and press checks.',
    ),
    fr: copy(
      'POSTE À POURVOIR     /     STUDIO',
      'GRAPHISTE\nÉDITION',
      'Suivez la création d’un magazine, de la grille au bon à tirer.',
      'Envoyez votre portfolio',
      'Notre studio recrute en design éditorial. Envoyez une double page de votre création et expliquez un choix fait sur épreuve.',
      'Trois disques colorés se superposent. Le studio recrute pour la mise en page et le suivi d’impression de magazines.',
    ),
  },
  {
    id: 'dispenser',
    category: 9,
    face: 'Display',
    photo: 3,
    palette: ['#452C1F', '#FAF2E3', '#B47738'],
    en: copy(
      'HOW TO USE   /   REFILLABLE BOTTLE',
      'Twist to open',
      'Hold the collar steady. Turn the pump head to the left until it lifts.',
      'Save for your first refill',
      'Filling your bottle for the first time? Grip the collar, turn the pump head left and let it spring up. Keep the pump for your next bottle.',
      'An amber bottle with a black pump. Hold the collar and turn the pump head left to release it.',
    ),
    fr: copy(
      'MODE D’EMPLOI   /   FLACON RECHARGEABLE',
      'Ouvrir la pompe',
      'Maintenez la bague. Tournez la tête de la pompe vers la gauche pour la libérer.',
      'À garder pour la recharge',
      'Vous venez de remplir votre flacon ? Tenez la bague et tournez la tête de la pompe vers la gauche. Conservez la pompe pour la prochaine recharge.',
      'Flacon ambré à pompe noire. Tenez la bague et tournez la tête de la pompe à gauche pour la libérer.',
    ),
  },
  {
    id: 'soundcut',
    category: 9,
    face: 'DM',
    palette: ['#1E1838', '#F6F2FF', '#7457DF'],
    en: copy(
      'AUDIO EDITOR    /    TRIM',
      'Keep the best take',
      'Drag the handles to isolate a phrase. Play the selection before you trim.',
      'Try it on a voice note',
      'Find the pause just before the phrase. Place the first handle there and the second just after the last word. Listen back before trimming.',
      'An editable waveform shows a phrase selected between two handles. Play the highlighted section before trimming.',
    ),
    fr: copy(
      'ÉDITEUR AUDIO    /    DÉCOUPE',
      'La bonne prise',
      'Déplacez les poignées pour isoler une phrase. Écoutez la sélection avant de couper.',
      'Essayez sur une note vocale',
      'Placez la première poignée dans le silence qui précède la phrase et la seconde juste après le dernier mot. Réécoutez avant de couper.',
      'Sur une onde sonore, deux poignées délimitent une phrase à écouter avant la découpe.',
    ),
  },
  {
    id: 'shadewalk',
    category: 10,
    series: 'shade',
    face: 'Montserrat',
    palette: walk,
    en: copy(
      'CITY WALKS     /     FIELD NOTES',
      'Find the shade',
      'Walk around your block. Mark every shady spot on a sketch of the streets.',
      'Swipe to link the stops',
      'Where do you pause on a warm afternoon? Take a short walk and mark the shady places on a sketch. Swipe for the next step.',
      'Slide one of two. Three red dots mark shady spots on a street map. Draw your own map and mark each place.',
    ),
    fr: copy(
      'À PIED     /     CARNET DE VILLE',
      'Où est l’ombre ?',
      'Faites le tour du quartier. Sur un croquis des rues, marquez les coins à l’ombre.',
      'Suite de la balade',
      'Où aimez-vous faire une pause quand il fait chaud ? Faites un tour et marquez les coins ombragés sur un croquis. Faites défiler pour voir la suite.',
      'Première diapositive sur deux. Trois points rouges indiquent les coins ombragés sur un plan. Repérez les vôtres.',
    ),
  },
  {
    id: 'shaderoute',
    category: 10,
    series: 'shade',
    face: 'Montserrat',
    palette: walk,
    en: copy(
      'CITY WALKS     /     FIELD NOTES',
      'Link the stops',
      'Join the dots to plan a shaded walk. Try it tomorrow at the same time.',
      'Share your route',
      'Join the places you marked. Walk the route again at the same time tomorrow, then share the best stretch with a neighbour.',
      'Slide two of two. A red route links three shady stops. Test the route at the same time tomorrow.',
    ),
    fr: copy(
      'À PIED     /     CARNET DE VILLE',
      'Reliez les points',
      'Tracez un trajet entre les coins ombragés. Testez-le demain à la même heure.',
      'Partagez votre trajet',
      'Reliez les coins à l’ombre sur votre croquis. Demain, à la même heure, suivez le parcours et partagez votre tronçon préféré avec un voisin.',
      'Seconde diapositive sur deux. Un tracé rouge relie trois pauses à l’ombre. Testez le trajet demain à la même heure.',
    ),
  },
  {
    id: 'charcoal',
    category: 11,
    face: 'Narrow',
    photo: 2,
    palette: ['#232815', '#F8EEDA', '#D75A2A'],
    en: copy(
      'SHORT FILM     /     COASTAL KITCHENS',
      'OVER THE COALS',
      'A cook, a whole fish and the sound of the grill.',
      'Watch the short',
      'Listen for the first sizzle. In this short film we follow a whole fish from the market stall to a charcoal grill by the sea.',
      'Short film cover with a platter of grilled fish and herbs. The film follows the catch from market to grill.',
    ),
    fr: copy(
      'COURT MÉTRAGE     /     CUISINE DU LITTORAL',
      'SUR LES BRAISES',
      'Du marché au gril, suivez la pêche du jour.',
      'Voir le film',
      'Écoutez le premier grésillement. Ce court métrage suit un poisson de l’étal du marché jusqu’au gril à charbon près de la mer.',
      'Affiche d’un court métrage avec un poisson grillé aux herbes. Le film retrace son trajet du marché au gril.',
    ),
  },
  {
    id: 'firstdraft',
    category: 11,
    face: 'LiberationSerif',
    photo: 4,
    palette: ['#2E1837', '#F8EFE4', '#B34F6A'],
    en: copy(
      'IN CONVERSATION',
      'The first draft',
      'What do you keep when you start again?',
      'Play the interview',
      'An editor opens an early draft and revisits the single paragraph that survived every rewrite. What stayed in your last piece?',
      'Interview cover with a smiling guest in a circular portrait. The conversation explores what survives a rewrite.',
    ),
    fr: copy(
      'ENTRETIEN',
      'Premier jet',
      'Que gardez-vous du premier jet ?',
      'Voir l’entretien',
      'Un éditeur ouvre son premier brouillon et retrouve le seul paragraphe qui a résisté à chaque réécriture. Et dans votre dernier texte ?',
      'Portrait circulaire d’un invité souriant. L’entretien explore ce qui reste du premier jet après plusieurs réécritures.',
    ),
  },
]

export function studioLayout({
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
  const [width, height] = formatInfo(format)
  const aspect = width / height
  const cover = format === 'cover',
    story = format === 'story' || format === 'pin'
  // Move the illustration as one object while preserving every editable part.
  const folders: Record<string, string> = {
    soundcut: 'Waveform',
    shadewalk: 'Shade map',
    shaderoute: 'Walking route',
    pressroom: 'Printing inks',
    charcoal: 'Film perforations',
    firstdraft: 'Portrait rings',
  }
  const folder = folders[c.id] ? { folderId: 'art-' + c.id, folderName: folders[c.id] } : {}
  const shape = (
    id: string,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    ink: string,
    opacity = 1,
    round = false,
  ) => {
    layers.push({ id, name, kind: round ? 'ellipse' : 'box', x, y, w, h, ink, opacity, ...folder })
  }
  const circle = (
    id: string,
    name: string,
    x: number,
    y: number,
    d: number,
    ink: string,
    opacity = 1,
  ) => {
    shape(id, name, x - d / 2, y - (d * aspect) / 2, d, d * aspect, ink, opacity, true)
  }
  const label = cover ? 45 : row ? 30 : 27
  const body = cover ? 54 : row ? 36 : story ? 45 : 40
  const footer = cover ? 43 : row ? 30 : story ? 36 : 31
  switch (c.id) {
    case 'courtyard': {
      // A narrow hospitality letterhead beside a tall architectural print.
      const divide = row ? 0.4 : 0.51
      image(0.042, 0.049, divide - 0.042, 0.902)
      rule(divide + 0.021, 0.049, 0.01, 0.902)
      const x = divide + 0.068,
        w = 0.96 - x
      text('label', x, 0.084, w, row ? label : 24, 'left', { tracking: 1 })
      text('title', x, row ? 0.215 : 0.231, w, cover ? 110 : row ? 94 : story ? 122 : 108, 'left', {
        italic: true,
        leading: 0.97,
      })
      text('body', x, row ? 0.538 : 0.49, w, row ? body : story ? 39 : 36)
      rule(x, 0.807, w)
      text('footer', divide + 0.1, 0.863, w - 0.032, cover ? footer : row ? 30 : 31)
      break
    }
    case 'pressroom': {
      const cx = row ? 0.743 : 0.5,
        cy = row ? 0.49 : 0.565
      const d = row ? (cover ? 0.175 : 0.186) : story ? 0.335 : 0.276
      const swatches = ['#13A1BB', '#EE2E63', '#F1B72E']
      swatches.forEach((ink, i) =>
        circle(
          'ink-' + i,
          ['Cyan ink', 'Magenta ink', 'Yellow ink'][i],
          cx + (i - 1) * d * 0.63,
          cy + (i === 1 ? 0.11 : -0.11) * d * aspect,
          d,
          ink,
          0.87,
        ),
      )
      text('label', 0.055, 0.056, row ? 0.45 : 0.89, label)
      text(
        'title',
        0.05,
        row ? 0.183 : 0.127,
        row ? 0.46 : 0.9,
        cover ? 95 : row ? 130 : story ? 198 : 173,
        'left',
        { leading: 0.9, tracking: -2 },
      )
      rule(0.055, row ? 0.542 : 0.748, row ? 0.414 : 0.89, 0.007)
      text('body', 0.057, row ? 0.597 : 0.776, row ? 0.41 : 0.88, body)
      text('footer', 0.058, row ? 0.861 : 0.916, row ? 0.43 : 0.88, footer)
      break
    }
    case 'dispenser': {
      const ix = cover ? 0.651 : row ? 0.566 : 0.145,
        iy = row ? 0.073 : 0.137,
        iw = cover ? 0.305 : row ? 0.39 : 0.785,
        ih = row ? 0.854 : 0.505
      shape('backing', 'Gold backing', ix - 0.03, iy + 0.026, iw, ih, accent, 0.35)
      image(ix, iy, iw, ih)
      // Frame the release mechanism even when the bottle base is cropped.
      layers.at(-1)!.cropY = 0.15
      const steps = [0.24, 0.46, 0.68]
      steps.forEach((place, i) =>
        circle(
          'stop-' + i,
          'Pump guide',
          ix - 0.073,
          iy + place * ih,
          cover ? 0.012 : 0.021,
          accent,
          1 - 0.3 * i,
        ),
      )
      text('label', 0.065, row ? 0.101 : 0.061, row ? 0.415 : 0.868, cover ? 40 : row ? 25 : 24)
      text(
        'title',
        0.061,
        row ? 0.265 : 0.704,
        row ? 0.405 : 0.88,
        cover ? 103 : row ? 88 : 93,
        'left',
        { italic: true },
      )
      text('body', 0.065, row ? 0.571 : 0.807, row ? 0.401 : 0.858, row ? body : 36)
      text('footer', 0.065, row ? 0.837 : 0.925, row ? 0.409 : 0.86, row ? footer : 28)
      break
    }
    case 'soundcut': {
      const x = row ? 0.543 : 0.059,
        y = row ? 0.5 : 0.469,
        w = row ? 0.407 : 0.882
      const h = row ? 0.56 : 0.234
      const levels = [
        0.12, 0.33, 0.14, 0.54, 0.37, 0.18, 0.08, 0.19, 0.31, 0.69, 0.87, 0.53, 0.24, 0.44, 0.35, 0.22,
        0.53, 0.72, 0.37, 0.29, 0.16, 0.11, 0.19, 0.45, 0.82, 0.61, 0.24, 0.33, 0.17, 0.12, 0.05,
      ]
      const step = w / levels.length
      const left = x + step * 7,
        right = x + step * 22
      shape('selection', 'Selected phrase', left, y - h / 2, right - left, h, accent, 0.13)
      levels.forEach((v, i) =>
        shape(
          'peak-' + i,
          'Waveform peak',
          x + step * (i + 0.1),
          y - (h * v) / 2,
          Math.max(0.01, step * 0.68),
          h * v,
          accent,
          i < 7 || i >= 22 ? 0.44 : 1,
        ),
      )
      for (const [i, at] of [left, right].entries()) {
        shape('handle-' + i, i ? 'Trim end' : 'Trim start', at - 0.005, y - h / 2, 0.01, h, accent)
        circle('grip-' + i, 'Trim handle', at, y + (i ? 0.5 : -0.5) * h, row ? 0.023 : 0.034, accent)
      }
      text('label', 0.056, row ? 0.114 : 0.071, row ? 0.427 : 0.885, label)
      text(
        'title',
        0.052,
        row ? 0.247 : 0.159,
        row ? 0.413 : 0.892,
        cover ? 115 : row ? 98 : story ? 103 : 88,
      )
      text('body', 0.058, row ? 0.572 : 0.681, row ? 0.415 : 0.777, body)
      text('footer', 0.058, row ? 0.847 : 0.89, row ? 0.42 : 0.87, footer)
      break
    }
    case 'shadewalk':
    case 'shaderoute': {
      // The same streets appear on both cards. The second makes the path
      // explicit and moves the map to the leading side in horizontal formats.
      const route = c.id === 'shaderoute'
      const x = row ? (route ? 0.036 : 0.531) : route ? 0 : 0.059
      const y = row ? 0.091 : route ? 0 : 0.289
      const w = row ? 0.435 : route ? 1 : 0.882
      const h = row ? 0.818 : route ? 0.441 : 0.384
      shape('park', 'Map paper', x, y, w, h, '#D7E7CB')
      const streets = [
        [0, 0, 0.19, 0.35],
        [0.27, 0, 0.32, 0.35],
        [0.67, 0, 0.33, 0.14],
        [0.67, 0.22, 0.33, 0.13],
        [0, 0.44, 0.19, 0.24],
        [0.27, 0.44, 0.32, 0.24],
        [0.67, 0.44, 0.12, 0.56],
        [0.87, 0.44, 0.13, 0.56],
        [0, 0.77, 0.42, 0.23],
        [0.49, 0.77, 0.1, 0.23],
      ]
      streets.forEach(([a, b, u, v], i) =>
        shape(
          'block-' + i,
          'Street block',
          x + w * a,
          y + h * b,
          w * u,
          h * v,
          i === 1 || i === 6 ? '#3F7765' : '#8DB299',
          i === 1 || i === 6 ? 1 : 0.67,
        ),
      )
      if (route) {
        shape('path-a', 'West path', x + w * 0.216, y + h * 0.39, w * 0.028, h * 0.34, accent)
        shape('path-b', 'Market path', x + w * 0.23, y + h * 0.377, w * 0.6, h * 0.036, accent)
        shape('path-c', 'East path', x + w * 0.816, y + h * 0.395, w * 0.028, h * 0.42, accent)
      }
      const d = Math.min(0.066, w * 0.098, (h / aspect) * 0.14)
      for (const [i, [a, b]] of [
        [0.23, 0.727],
        [0.63, 0.395],
        [0.83, 0.814],
      ].entries()) {
        circle('rim-' + i, 'Shade stop', x + a * w, y + b * h, d, '#FCFCED')
        circle('dot-' + i, 'Shade marker', x + a * w, y + b * h, d * 0.64, accent)
      }
      const tx = row && route ? 0.541 : 0.057
      const tw = row ? 0.432 : 0.885
      const number = route ? '02' : '01'
      word(
        tx,
        row ? 0.103 : route ? 0.493 : 0.056,
        row ? 0.09 : 0.127,
        row ? 107 : story ? 145 : 104,
        number,
        number,
        'slide',
      )
      text(
        'label',
        tx + (row ? 0.095 : 0.165),
        row ? 0.14 : route ? 0.522 : 0.081,
        tw - (row ? 0.095 : 0.165),
        cover ? 39 : row ? 26 : story ? 30 : 27,
      )
      text('title', tx, row ? 0.282 : route ? 0.62 : 0.163, tw, cover ? 109 : row ? 83 : 93)
      text('body', tx, row ? 0.562 : route ? 0.735 : 0.727, tw, body)
      text('footer', tx, row ? 0.849 : 0.902, tw, footer)
      break
    }
    case 'charcoal': {
      // Film gate and perforations are editable separately from the artwork.
      const x = row ? 0.027 : 0.065,
        y = row ? 0.06 : story ? 0.205 : 0.155,
        w = row ? 0.414 : 0.87,
        h = row ? 0.88 : story ? 0.316 : 0.379
      image(x, y, w, h)
      for (const side of [0, 1])
        for (let i = 0; i < 7; i++)
          shape(
            'gate-' + side + '-' + i,
            'Film perforation',
            x + (side ? w + 0.012 : -0.024),
            y + ((i + 0.2) * h) / 7,
            0.012,
            h * 0.078,
            accent,
            0.72,
          )
      const tx = row ? 0.539 : 0.066,
        tw = row ? 0.421 : 0.855
      text('label', tx, row ? 0.126 : story ? 0.142 : 0.081, tw, cover ? 41 : row ? 25 : 28, 'left', {
        tracking: 1,
      })
      text('title', tx, row ? 0.262 : 0.562, tw, cover ? 122 : row ? 102 : story ? 139 : 127, 'left', {
        tracking: -1.7,
      })
      text('body', tx, row ? 0.571 : story ? 0.66 : 0.708, tw, row ? body : story ? 43 : 39)
      rule(tx, row ? 0.77 : story ? 0.771 : 0.842, tw, 0.004)
      text('footer', tx, row ? 0.834 : story ? 0.799 : 0.887, tw, footer)
      break
    }
    case 'firstdraft': {
      const cx = row ? 0.286 : 0.5,
        cy = row ? 0.5 : story ? 0.362 : 0.337
      const diameter = row ? (cover ? 0.205 : 0.366) : story ? 0.575 : format === 'square' ? 0.405 : 0.51
      for (const [i, d] of [1.15, 1.09, 1.045].entries())
        circle('echo-' + i, 'Echo', cx, cy, diameter * d, accent, 0.14 + i * 0.12)
      image(cx - diameter / 2, cy - (diameter * aspect) / 2, diameter, diameter * aspect, 'ellipse')
      layers.at(-1)!.cropY = 0.18
      const tx = row ? 0.563 : 0.061,
        tw = row ? 0.382 : 0.878
      text('label', tx, row ? 0.122 : story ? 0.121 : 0.048, tw, label, 'center')
      text(
        'title',
        tx,
        row ? 0.247 : story ? 0.587 : 0.604,
        tw,
        cover ? 106 : row ? 88 : story ? 118 : 105,
        'center',
        { italic: true },
      )
      text('body', tx, row ? 0.578 : story ? 0.69 : 0.733, tw, body, 'center')
      text('footer', tx, row ? 0.82 : story ? 0.799 : 0.899, tw, footer, row ? 'left' : 'center')
      break
    }
  }
}
