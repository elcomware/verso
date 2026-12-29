import { copy, type Campaign } from './EditorialTypes'
import { fieldCampaigns, fieldLayout } from './FieldEditorial'
import { studioCampaigns, studioLayout } from './StudioEditorial'
import { layoutFormat } from '../projects/formats'
import { neutral } from '../brand/brand'
import { photos } from './editions'
import type { Layer, Field } from '../layers/layers'
import { blankPage, type Page, type Format, type Locale } from '../projects/model'

export const categories = [
  { en: 'Educational tips', fr: 'Conseils pratiques' },
  { en: 'Founder notes', fr: 'Paroles de fondateurs' },
  { en: 'Announcements', fr: 'Annonces' },
  { en: 'Service spotlights', fr: 'Nos services' },
  { en: 'Case studies', fr: 'Études de cas' },
  { en: 'Data stories', fr: 'Données en images' },
  { en: 'Checklists', fr: 'Listes de contrôle' },
  { en: 'Events', fr: 'Événements' },
  { en: 'Recruitment', fr: 'Recrutement' },
  { en: 'Product demos', fr: 'Démonstrations de produits' },
  { en: 'Carousels', fr: 'Carrousels' },
  { en: 'Vertical covers', fr: 'Couvertures verticales' },
]
export const campaigns: Campaign[] = [
  {
    id: 'horizon',
    category: 0,
    palette: ['#172E2D', '#F1F1E8', '#A98349'],
    face: 'Display',
    photo: 6,
    en: copy(
      'FIELD GUIDE   /   PHOTOGRAPHY',
      'Find the horizon',
      'Try the same view twice. Give the sky two thirds of the frame, then give that space to the land.',
      'Save this exercise',
      'Two photographs, one viewpoint. Which image draws your eye to the ridge? Try both crops before you leave.',
      'A mountain ridge illustrates a framing exercise. Give two thirds of the image to the sky, then to the land.',
    ),
    fr: copy(
      'SUR LE TERRAIN   /   PHOTO',
      'Où placer l’horizon ?',
      'Prenez deux photos du même paysage. Réservez deux tiers du cadre au ciel, puis au sol.',
      'Gardez cet exercice',
      'Deux photos, un seul point de vue. Sur laquelle le relief attire-t-il le regard ? Testez les deux cadrages sur place.',
      'Une crête illustre un exercice de cadrage. Réservez deux tiers de la photo au ciel, puis au sol.',
    ),
  },
  {
    id: 'brief',
    category: 0,
    palette: ['#182440', '#F0F3F7', '#E45733'],
    face: 'DM',
    en: copy(
      'WRITING   /   QUICK CHECK',
      'A clearer brief',
      'Who will read it?\nWhat should they do?\nWhen is it due?',
      'Ask before you write',
      'Before the first draft, answer each question in one sentence. Share those three lines with the person who requested the work.',
      'A three-question writing checklist covers the reader, the action and the deadline.',
    ),
    fr: copy(
      'RÉDACTION   /   MÉMO',
      'Un brief précis',
      'Qui va le lire ?\nQuelle action attendez-vous ?\nPour quelle date ?',
      'À vérifier avant d’écrire',
      'Avant de rédiger, répondez à chaque question en une phrase. Envoyez ces trois lignes à la personne qui vous a confié le projet.',
      'Trois questions pour préparer un texte. Qui va le lire, quelle action est attendue et pour quelle date ?',
    ),
  },
  {
    id: 'kiln',
    category: 1,
    palette: ['#3D261F', '#F5EDE3', '#AC5F3F'],
    face: 'CormorantGaramond',
    photo: 0,
    en: copy(
      'FOUNDER’S NOTE   /   CERAMICS',
      'A cup to hold',
      'I kept the first cup I made. Its handle was too small. Now I test each new shape at breakfast.',
      'What makes a cup yours?',
      'My first handle looked right on the shelf. At breakfast, I could barely fit a finger through it. What do you love about your everyday cup?',
      'A potter holds a clay vessel and explains why she tests new cup handles at breakfast.',
    ),
    fr: copy(
      'MOT DE LA FONDATRICE   /   CÉRAMIQUE',
      'Ma première tasse',
      'J’ai gardé ma première tasse. Son anse était trop petite. Depuis, je teste chaque modèle au petit déjeuner.',
      'Et vous, quelle tasse aimez-vous ?',
      'Sur une étagère, la première anse semblait parfaite. Le matin, j’y glissais à peine un doigt. Qu’aimez-vous dans votre tasse préférée ?',
      'Une céramiste tient un pot et raconte pourquoi elle teste ses anses au petit déjeuner.',
    ),
  },
  {
    id: 'letter',
    category: 1,
    palette: ['#352139', '#FAF0EB', '#B57370'],
    face: 'LiberationSerif',
    en: copy(
      'A LETTER FROM THE FOUNDER',
      '“I almost cut the quiet page.”',
      'You told me the blank page at the end of each issue was where you wrote your own ideas. It stays.',
      'Tell me what you’d keep',
      'I had planned to fill that last page with more photographs. Your letters changed my mind. What else should stay in the next issue?',
      'A founder explains that the last page of the magazine will stay blank so readers can make notes.',
    ),
    fr: copy(
      'LE MOT DU FONDATEUR',
      '« J’ai failli enlever la page blanche. »',
      'Vous m’avez dit que la dernière page de la revue accueillait vos idées. Elle restera libre.',
      'Que faut-il garder ?',
      'Je pensais ajouter des photos sur cette dernière page. Vos lettres m’ont fait changer d’avis. Que souhaitez-vous garder dans le prochain numéro ?',
      'Le fondateur de la revue explique que la dernière page restera blanche pour les notes des lecteurs.',
    ),
  },
  {
    id: 'doors',
    category: 2,
    palette: ['#282927', '#F5F0DB', '#DE6335'],
    face: 'Narrow',
    photo: 7,
    review: 'date',
    en: copy(
      'OPEN STUDIO   /   14 JUNE',
      'OPEN DOORS',
      'Join us from 2 to 6 pm for a walk through our latest architectural models.',
      'Message us for directions',
      'We’re opening the model room on 14 June, from 2 to 6 pm. Bring your questions about scale and materials. Message us for the address.',
      'A concrete façade beside an invitation to view architectural models on 14 June, 2 to 6 pm.',
    ),
    fr: copy(
      'ATELIER   /   14 JUIN',
      'PORTES OUVERTES',
      'De 14 h à 18 h, découvrez nos dernières maquettes d’architecture à l’atelier.',
      'Demandez-nous le plan d’accès',
      'Le 14 juin de 14 h à 18 h, venez voir nos maquettes. Posez vos questions sur les échelles et les matériaux. Écrivez-nous pour obtenir l’adresse.',
      'Une façade en béton accompagne une invitation à découvrir les maquettes le 14 juin de 14 h à 18 h.',
    ),
  },
  {
    id: 'hours',
    category: 2,
    palette: ['#152F47', '#F9EFE2', '#C9553C'],
    face: 'Montserrat',
    review: 'date',
    en: copy(
      'BOOKSHOP   /   NEW HOURS',
      'Late Thursdays',
      'From 3 April, the shop stays open until 8 pm every Thursday. Our other hours stay the same.',
      'Plan your next visit',
      'Thursday browsers, take your time. From 3 April you can stop by for a book until 8 pm. Which shelf will you visit first?',
      'The bookshop will close at 8 pm on Thursdays from 3 April. Other hours are unchanged.',
    ),
    fr: copy(
      'LIBRAIRIE   /   HORAIRES',
      'Jeudis prolongés',
      'Dès le 3 avril, la librairie fermera à 20 h chaque jeudi. Les autres horaires restent inchangés.',
      'Préparez votre visite',
      'Le jeudi, prenez le temps de feuilleter un livre. Dès le 3 avril, nous resterons ouverts jusqu’à 20 h. Quel rayon visiterez-vous en premier ?',
      'La librairie fermera à 20 h le jeudi à partir du 3 avril. Les autres horaires ne changent pas.',
    ),
  },
  {
    id: 'room',
    category: 3,
    palette: ['#313A27', '#F4F0E8', '#A47C36'],
    face: 'Display',
    photo: 5,
    review: 'offer',
    en: copy(
      'INTERIORS   /   CONSULTATION',
      'A room to move',
      'Bring a floor plan and two photos. In 45 minutes we’ll sketch a layout around the furniture you own.',
      'Ask for a time slot',
      'A chair in the way of a door? Bring two photos and your room measurements to a 45-minute layout session. Message us for times and fees.',
      'A chair illustrates a 45-minute room planning session using your measurements, photos and existing furniture.',
    ),
    fr: copy(
      'INTÉRIEURS   /   CONSEIL',
      'Place au passage',
      'Apportez un plan et deux photos. En 45 minutes, nous dessinerons un agencement avec vos meubles.',
      'Demandez un créneau',
      'Une chaise gêne le passage ? Apportez deux photos et les mesures de la pièce pour une séance de 45 minutes. Écrivez-nous pour les tarifs et les horaires.',
      'Une chaise illustre une séance de 45 minutes pour réorganiser une pièce à partir de vos mesures et de deux photos.',
    ),
  },
  {
    id: 'supper',
    category: 3,
    palette: ['#411F24', '#FAF1E5', '#BC7653'],
    face: 'CormorantGaramond',
    photo: 2,
    review: 'offer',
    en: copy(
      'PRIVATE DINING',
      'Dinner for eight',
      'We plan the menu, cook in your kitchen and serve three courses at your table.',
      'Request a sample menu',
      'Hosting eight at home? Send us your date and dietary preferences. We’ll suggest a three-course menu and provide a quote.',
      'A plated fish dish illustrates a private chef service for a three-course dinner at home for eight.',
    ),
    fr: copy(
      'CHEF À DOMICILE',
      'À huit à table',
      'Nous préparons le menu, cuisinons chez vous et servons trois plats à votre table.',
      'Demandez un exemple de menu',
      'Vous recevez huit personnes ? Indiquez-nous la date et vos préférences alimentaires. Nous vous proposerons un menu en trois services et un devis.',
      'Une assiette de poisson illustre un service de chef à domicile pour huit personnes et trois plats.',
    ),
  },
  ...fieldCampaigns,
  ...studioCampaigns,
]

const extendedLayouts = new Map([
  ...fieldCampaigns.map(c => [c.id, fieldLayout] as const),
  ...studioCampaigns.map(c => [c.id, studioLayout] as const),
])

export function editorialNotice(page: Pick<Page, 'edition'>, lang: Locale) {
  const campaign = campaigns.find((c) => 'editorial-' + c.id === page.edition)
  if (campaign?.category === 8)
    return lang === 'en'
      ? 'Confirm the vacancy and application details before posting.'
      : 'Confirmez le poste et les modalités de candidature avant publication.'
  const review = campaign?.review
  if (!review) return ''
  if (review === 'figures')
    return lang === 'en'
      ? 'Check the sample figures and their source before posting.'
      : 'Vérifiez les chiffres donnés en exemple et leur source avant publication.'
  return review === 'date'
    ? lang === 'en'
      ? 'Confirm sample date and hours before posting.'
      : 'Confirmez la date et les horaires avant publication.'
    : lang === 'en'
      ? 'Confirm the service offer before posting.'
      : 'Vérifiez les conditions de l’offre avant publication.'
}
export const categoryName = (c: Campaign, l: Locale) => categories[c.category][l]
const normalize = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
export function editorialMatches(term: string) {
  const q = normalize(term)
  return campaigns.filter((c) =>
    normalize(
      [
        categoryName(c, 'en'),
        categoryName(c, 'fr'),
        c.photo === undefined ? 'typography typographie' : 'photography photo',
        ...Object.values(c.en),
        ...Object.values(c.fr),
      ].join(' '),
    ).includes(q),
  )
}

export function editorialPage(c: Campaign, format: Format, light: boolean): Page {
  format = layoutFormat(format)
  const [ink, paper, accent] = c.palette
  const p: Page = {
    ...blankPage({ ...neutral, ink, paper, accent }),
    edition: 'editorial-' + c.id,
    ownTheme: true,
    light,
    en: { ...c.en },
    fr: { ...c.fr },
  }
  const layers: Layer[] = []
  p.layers = layers
  const text = (
    field: Field,
    x: number,
    y: number,
    w: number,
    size: number,
    align: Layer['align'] = 'left',
    extra: Partial<Layer> = {},
  ) => {
    const title = field === 'title',
      label = field === 'label'
    const face = title ? c.face : 'DM'
    layers.push({
      kind: 'text',
      field,
      id: field,
      name: { title: 'Headline', label: 'Section', body: 'Details', footer: 'Call to action' }[field],
      x,
      y,
      w,
      size,
      align,
      face,
      bold: title ? ['DM', 'Montserrat', 'Narrow'].includes(face) : field !== 'body',
      tracking: label ? 2 : title ? -1 : 0,
      leading: title ? 1.03 : 1.25,
      ...extra,
    })
  }
  const image = (x: number, y: number, w: number, h: number, mask?: Layer['mask']) => {
    if (c.photo === undefined) return
    const [name, photo] = photos[c.photo]
    layers.push({
      kind: 'image',
      id: 'photo',
      name,
      photo,
      x,
      y,
      w,
      h,
      mask,
      cropY: c.photo === 0 ? 0.35 : 0.5,
    })
  }
  const rule = (x: number, y: number, w: number, h = 0.003) =>
    layers.push({ kind: 'box', name: 'Accent line', id: 'line-' + layers.length, x, y, w, h, ink: accent })
  const word = (x: number, y: number, w: number, size: number, en: string, fr: string, id = 'display') =>
    layers.push({
      kind: 'text',
      id,
      name: 'Feature type',
      en,
      fr,
      x,
      y,
      w,
      face: 'Narrow',
      bold: true,
      size: format === 'square' ? size * 0.8 : size,
      leading: 1,
      tracking: -1,
    })
  const row = format === 'cover' || format === 'landscape' || format === 'wide'
  const draw = extendedLayouts.get(c.id)
  if (draw) {
    draw({ c, row, format, text, rule, word, image, layers, accent })
    return p
  }
  if (row) {
    const reverse = c.id === 'room' || c.id === 'doors'
    const photo = c.photo !== undefined
    const x = reverse ? 0.04 : photo ? 0.49 : 0.07,
      w = photo ? 0.468 : 0.85
    if (photo) image(reverse ? 0.555 : 0, 0, 0.445, 1)
    else rule(0.032, 0.08, 0.01, 0.84)
    text('label', x, 0.082, w, format === 'cover' ? 44 : 29)
    text('title', x, 0.22, w, format === 'cover' ? 116 : photo ? 84 : 92)
    rule(x, 0.57, w, 0.005)
    text('body', x, 0.615, w, format === 'cover' ? 52 : 34)
    text('footer', x, 0.868, w, format === 'cover' ? 42 : 28)
    return p
  }
  switch (c.id) {
    case 'horizon':
      text('label', 0.063, 0.06, 0.875, 26)
      text('title', 0.06, 0.122, 0.88, 92)
      image(0, 0.25, 1, 0.455)
      text('body', 0.064, 0.75, 0.86, 37)
      text('footer', 0.064, 0.915, 0.87, 29)
      break
    case 'brief':
      text('label', 0.069, 0.067, 0.86, 28)
      rule(0.07, 0.127, 0.86)
      text('title', 0.065, 0.18, 0.87, 100)
      word(0.07, 0.41, 0.13, 55, '01\n02\n03', '01\n02\n03')
      layers.at(-1)!.leading = 1.93
      text('body', 0.225, 0.417, 0.72, 48, 'left', { leading: 2.21 })
      rule(0.07, 0.78, 0.86)
      text('footer', 0.068, 0.862, 0.85, 35)
      break
    case 'kiln':
      image(0.058, 0.057, 0.43, 0.372)
      text('label', 0.54, 0.08, 0.392, 25)
      rule(0.54, 0.403, 0.39)
      text('title', 0.055, 0.486, 0.9, 114, 'left', { italic: true })
      text('body', 0.06, 0.683, 0.82, 40)
      text('footer', 0.06, 0.899, 0.86, 30)
      break
    case 'letter':
      text('label', 0.07, 0.096, 0.86, 26, 'center')
      rule(0.43, 0.194, 0.14, 0.005)
      text('title', 0.066, 0.278, 0.868, 92, 'center', { italic: true })
      text('body', 0.145, 0.624, 0.71, 39, 'center')
      text('footer', 0.07, 0.856, 0.86, 32, 'center')
      break
    case 'doors':
      image(0.41, 0, 0.59, 0.57)
      text('label', 0.055, 0.064, 0.31, 29)
      rule(0.061, 0.278, 0.26, 0.009)
      text('title', 0.05, 0.61, 0.91, 119)
      text('body', 0.057, 0.765, 0.875, 38)
      text('footer', 0.058, 0.91, 0.88, 28)
      break
    case 'hours':
      text('label', 0.066, 0.06, 0.87, 27)
      word(0.054, 0.171, 0.9, 288, '8 PM', '20 H')
      rule(0.065, 0.445, 0.87, 0.012)
      text('title', 0.058, 0.505, 0.905, 91)
      text('body', 0.063, 0.686, 0.78, 40)
      text('footer', 0.063, 0.894, 0.86, 31)
      break
    case 'room':
      image(0.58, 0, 0.42, 1)
      text('label', 0.054, 0.064, 0.49, 22)
      text('title', 0.048, 0.241, 0.49, 90)
      rule(0.055, 0.501, 0.15, 0.005)
      text('body', 0.055, 0.566, 0.462, 37)
      text('footer', 0.055, 0.883, 0.49, 27)
      break
    case 'supper':
      text('label', 0.06, 0.062, 0.88, 27, 'center')
      text('title', 0.045, 0.127, 0.91, 115, 'center', { italic: true })
      image(0.225, 0.267, 0.55, 0.42, 'ellipse')
      text('body', 0.16, 0.741, 0.68, 36, 'center')
      text('footer', 0.07, 0.895, 0.86, 30, 'center')
  }
  return p
}

// Text and caption edits live on the page. Carry forward layer overrides,
// added shapes, crop settings and locks when the destination changes.
export function reflowEditorial(page: Page, from: Format, to: Format): Page | undefined {
  const campaign = campaigns.find(c => page.edition === 'editorial-' + c.id)
  if (!campaign || !page.layers || from === to) return
  const before = editorialPage(campaign, from, page.light).layers!
  const after = editorialPage(campaign, to, page.light).layers!
  const keys = (layer: Layer) => Object.keys(layer) as (keyof Layer)[]
  const untouched = (x: Layer, y: Layer) =>
    [...keys(x), ...keys(y)].every(key => x[key] === y[key])
  if (before.length === page.layers.length &&
      page.layers.every((l,i) => untouched(l, before[i]))) return {...page, layers: after}

  const layers = page.layers.flatMap(layer => {
    const old = before.find(l => l.id === layer.id && l.kind === layer.kind)
    if (!old || layer.locked) return [layer]
    const next = after.find(l => l.id === old.id && l.kind === old.kind)
    // Only discard an unchanged built-in ornament absent in the new layout.
    if (!next) return untouched(layer,old) && !layer.field ? [] : [layer]
    const result = {...layer}
    for (const key of ['x','y','w','h','size','leading','tracking','align','mask','italic'] as const)
      if (layer[key] === old[key]) Object.assign(result, { [key]: next[key] })
    return [result]
  })
  for (const [index,layer] of after.entries()) {
    if (layers.length >= 64 || before.some(l => l.id === layer.id) || layers.some(l => l.id === layer.id)) continue
    layers.splice(index,0,layer)
  }
  return {...page,layers}
}
