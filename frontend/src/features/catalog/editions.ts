import { patterns, patternSlots } from '../backgrounds/PatternDesigns'
import { layoutFormat } from '../projects/formats'
import clay from '../../../../assets/builtin/images/photographs/clay.jpg?inline'
import haven from '../../../../assets/builtin/images/photographs/haven.jpg?inline'
import dining from '../../../../assets/builtin/images/photographs/catch.jpg?inline'
import essence from '../../../../assets/builtin/images/photographs/essence.jpg?inline'
import speaker from '../../../../assets/builtin/images/photographs/speaker.jpg?inline'
import chair from '../../../../assets/builtin/images/photographs/chair.jpg?inline'
import valley from '../../../../assets/builtin/images/photographs/valley.jpg?inline'
import facade from '../../../../assets/builtin/images/photographs/facade.jpg?inline'
import { blankPage, type Format, type Copy, type Page } from '../projects/model'
import { neutral } from '../brand/brand'
import { type Field, type Layer } from '../layers/layers'

export const photos = [
  ['Ceramics', clay],
  ['Courtyard', haven],
  ['Dining', dining],
  ['Skincare', essence],
  ['Portrait', speaker],
  ['Furniture', chair],
  ['Mountains', valley],
  ['Architecture', facade],
] as const
const frame = (photo: string, x = 0, y = 0, w = 1, h = 1): Layer => ({
  id: 'photograph',
  kind: 'image',
  name: 'Photograph',
  photo,
  x,
  y,
  w,
  h,
  cropY: photo === speaker ? 0.14 : photo === clay ? 0.31 : 0.5,
})
const panel = (x: number, y: number, w: number, h: number, opacity: number, ink: string): Layer => ({
  id: 'panel',
  kind: 'box',
  name: 'Panel',
  x,
  y,
  w,
  h,
  opacity,
  ink,
})
const rule = (x: number, y: number, w: number): Layer => ({
  id: 'rule',
  kind: 'line',
  name: 'Rule',
  x,
  y,
  w,
  h: 0.0025,
})
const text = (
  field: Field,
  x: number,
  y: number,
  w: number,
  size: number,
  props: Partial<Layer> = {},
): Layer => ({
  id: 'print-' + field,
  kind: 'text',
  field,
  name: { label: 'Eyebrow', title: 'Headline', body: 'Supporting text', footer: 'Footer' }[field],
  x,
  y,
  w,
  size,
  leading: field === 'title' ? 0.97 : 1.25,
  tracking: field === 'label' ? 4 : field === 'title' ? -2 : 0,
  ...props,
})
const serif: Partial<Layer> = { face: 'LiberationSerif', bold: false }
const center: Partial<Layer> = { align: 'center' }
function copy(label: string, title: string, body: string, alt: string, caption: string): Copy {
  return { label, title, body, footer: '', alt, caption }
}
function edition(
  name: string,
  category: string,
  light: boolean,
  ink: string,
  paper: string,
  accent: string,
  en: Copy,
  fr: Copy,
  layers: Layer[],
  logoY = 0.04,
) {
  const page: Page = {
    ...blankPage({
      ...neutral,
      ink,
      paper,
      accent,
      heading: layers.find((l) => l.field === 'title')?.face as typeof neutral.heading,
    }),
    edition: name.toLowerCase().replaceAll(' ', '-'),
    light,
    en,
    fr,
    layers: [
      ...layers.map((l) => (l.field === 'title' ? { ...l, face: undefined } : l)),
      { id: 'brand', kind: 'brand', name: 'Logo', x: 0.772, y: logoY, w: 0.17 },
    ],
  }
  return { name, category, page }
}
// Each art direction uses editable layers. The image and copy travel with the project.
export const editions = [
  edition(
    'Clay workshop',
    'Events',
    true,
    '#3C231D',
    '#F7EEDF',
    '#96462C',
    copy(
      'OPEN STUDIO',
      'Hands in clay',
      'Saturday   /   10 am – 1 pm',
      'A ceramicist shapes a terracotta pot in a sunlit workshop.',
      'Join our Saturday ceramics workshop. Make a pot by hand and learn how to finish the rim. Send a message to reserve a seat.',
    ),
    copy(
      'ATELIER OUVERT',
      'Mains d’argile',
      'Samedi   /   10 h – 13 h',
      'Une céramiste façonne un pot en terre cuite dans son atelier.',
      'Venez façonner votre premier pot en argile ce samedi. Envoyez un message pour réserver une place.',
    ),
    [
      frame(clay, 0, 0, 1, 0.68),
      text('label', 0.055, 0.718, 0.68, 24),
      text('title', 0.05, 0.757, 0.93, 144, serif),
      rule(0.055, 0.893, 0.89),
      text('body', 0.055, 0.925, 0.89, 34),
    ],
    0.707,
  ),
  edition(
    'Courtyard stay',
    'Travel',
    false,
    '#1A2720',
    '#FFF7E7',
    '#FFDCA3',
    copy(
      'WEEKEND ESCAPE',
      'After the sun\nslips away',
      'Two nights by the water',
      'Palm trees reflected in a hotel pool as the sun sets.',
      'Start with a sunset swim and wake up to breakfast on the terrace. Ask us about available weekends.',
    ),
    copy(
      'ÉVASION',
      'Quand le soleil\nse couche',
      'Deux nuits au bord de l’eau',
      'Des palmiers se reflètent dans la piscine au coucher du soleil.',
      'Une baignade au coucher du soleil, puis un petit déjeuner en terrasse. Contactez-nous pour connaître les disponibilités.',
    ),
    [
      frame(haven),
      panel(0, 0.58, 1, 0.42, 0.72, '#101D19'),
      text('label', 0.065, 0.625, 0.7, 23),
      text('title', 0.06, 0.672, 0.9, 118, serif),
      text('body', 0.068, 0.9, 0.85, 32),
    ],
    0.61,
  ),
  edition(
    'Form study',
    'Products',
    true,
    '#262421',
    '#EFE9DC',
    '#AB3014',
    copy(
      'FURNITURE   /   01',
      'The sling chair',
      'Brushed steel. Burnt orange canvas.',
      'An orange canvas lounge chair with a tubular steel frame.',
      'A single panel of warm orange canvas wraps around a polished steel frame. Message us for dimensions.',
    ),
    copy(
      'MOBILIER   /   01',
      'Le fauteuil',
      'Acier brossé et toile orange.',
      'Un fauteuil en toile orange sur une structure en acier.',
      'Un seul panneau de toile orange tendu sur une structure tubulaire en acier. Écrivez-nous pour connaître les dimensions.',
    ),
    [
      text('label', 0.06, 0.057, 0.7, 23),
      text('title', 0.053, 0.114, 0.92, 121, { tracking: -3 }),
      frame(chair, 0.055, 0.244, 0.89, 0.608),
      rule(0.055, 0.894, 0.89),
      text('body', 0.055, 0.923, 0.89, 30),
    ],
  ),
  edition(
    'Supper menu',
    'Food',
    false,
    '#122F27',
    '#FFF6DD',
    '#EAD48B',
    copy(
      'ON THE MENU',
      'Catch of the day',
      'Charcoal grill   /   Lime   /   Fresh herbs',
      'Whole grilled fish served with lime, tomato relish and plantain.',
      'Tonight’s catch comes straight off the charcoal grill with plantain, chopped tomatoes and a squeeze of lime. Join us for dinner.',
    ),
    copy(
      'À LA CARTE',
      'Pêche du jour',
      'Feu de bois   /   Citron vert   /   Herbes',
      'Poisson entier grillé, citron vert, tomates et plantains.',
      'Ce soir, le poisson est grillé au feu de bois et servi avec des plantains, des tomates et du citron vert. À table !',
    ),
    [
      text('label', 0.06, 0.053, 0.72, 25),
      text('title', 0.055, 0.106, 0.91, 129, serif),
      frame(dining, 0, 0.237, 1, 0.64),
      text('body', 0.04, 0.922, 0.92, 32, center),
    ],
  ),
  edition(
    'Forest trail',
    'Travel',
    false,
    '#1B291F',
    '#FBFAEB',
    '#F9E7B2',
    copy(
      'WALKING CLUB',
      'At first light',
      'Sunday   ·   Meet at the trailhead at 6 am',
      'Sunrise over forested hills and mist in the valleys.',
      'Meet us at the trailhead for a gentle Sunday walk. Bring water, comfortable shoes and time for the view.',
    ),
    copy(
      'CLUB DE RANDONNÉE',
      'À l’aube',
      'Dimanche   ·   Départ du sentier à 6 h',
      'Le soleil se lève sur des collines boisées et des vallées brumeuses.',
      'Rejoignez-nous pour une marche tranquille ce dimanche. Prévoyez de l’eau et des chaussures confortables.',
    ),
    [
      frame(valley),
      panel(0, 0, 1, 1, 0.45, '#0C180F'),
      text('label', 0.04, 0.55, 0.92, 26, center),
      text('title', 0.03, 0.605, 0.94, 164, { ...serif, ...center, italic: true }),
      rule(0.42, 0.8, 0.16),
      text('body', 0.035, 0.848, 0.93, 32, center),
    ],
  ),
  edition(
    'Live conversation',
    'Events',
    true,
    '#182F33',
    '#EBF1E8',
    '#13645E',
    copy(
      'LIVE INTERVIEW',
      'A better way\nto lead.',
      'Thursday   /   6 pm GMT',
      'A smiling man wearing glasses beside a sunny window.',
      'What would change if leaders spent more time listening? Join us on Thursday for a live conversation and bring your questions.',
    ),
    copy(
      'EN DIRECT',
      'Diriger\nà l’écoute.',
      'Jeudi   /   18 h GMT',
      'Un homme souriant porte des lunettes près d’une fenêtre.',
      'Et si on prenait le temps d’écouter son équipe ? Retrouvons-nous jeudi en direct pour en parler. Vos questions sont les bienvenues.',
    ),
    [
      frame(speaker, 0.06, 0.052, 0.88, 0.51),
      text('label', 0.06, 0.603, 0.65, 24),
      text('title', 0.054, 0.661, 0.91, 121),
      text('body', 0.06, 0.9, 0.9, 35),
    ],
    0.591,
  ),
  edition(
    'Skin ritual',
    'Products',
    true,
    '#412D1E',
    '#FFFAEA',
    '#745136',
    copy(
      'BATH & BODY',
      'Neroli',
      'Plant oils for the daily ritual',
      'Amber pump bottle on a stone plinth with sunlit olive branches.',
      'Our new bath oil pairs neroli with a gentle citrus finish. Ask for a sample the next time you visit.',
    ),
    copy(
      'BAIN & CORPS',
      'Néroli',
      'Des huiles pour le rituel quotidien',
      'Un flacon ambré posé sur un socle en pierre sous des branches d’olivier.',
      'Notre nouvelle huile de bain associe le néroli à une note d’agrumes. Demandez un échantillon lors de votre prochaine visite.',
    ),
    [
      frame(essence),
      panel(0.06, 0.66, 0.88, 0.295, 0.96, '#FFFAEA'),
      text('label', 0.09, 0.694, 0.82, 22, center),
      text('title', 0.08, 0.718, 0.84, 145, { ...serif, ...center, tracking: 2 }),
      text('body', 0.08, 0.879, 0.84, 29, center),
    ],
  ),
  edition(
    'Architecture review',
    'Design',
    false,
    '#222529',
    '#F2F1EB',
    '#EFC896',
    copy(
      'ARCHITECTURE   /   08',
      'Light and\nstructure',
      'A study in cast concrete',
      'Late afternoon light on a cantilevered concrete building.',
      'Follow the sun across a concrete façade. The same deep overhang that shades the windows creates this sharp line of light.',
    ),
    copy(
      'ARCHITECTURE   /   08',
      'Lumière et\nstructure',
      'Étude du béton coulé',
      'La lumière de fin de journée souligne un porte-à-faux en béton.',
      'Le soleil redessine la façade au fil des heures. Le porte-à-faux qui protège les fenêtres trace aussi cette ligne de lumière.',
    ),
    [
      text('label', 0.065, 0.06, 0.7, 24),
      rule(0.064, 0.12, 0.875),
      text('title', 0.06, 0.16, 0.86, 118, { face: 'Montserrat' }),
      text('body', 0.065, 0.372, 0.86, 33),
      frame(facade, 0.06, 0.454, 0.94, 0.546),
    ],
  ),
]

// Reflow the starter's untouched slots on resize. Preserve text, replacement
// photographs, crop, colours and any geometry the designer has overridden.
function slots(page: Page, format: Format): Layer[] {
  format = layoutFormat(format)
  const layers = page.layers!
  const cover = format === 'cover'
  if (!cover && format !== 'landscape' && format !== 'wide') return layers
  const split = cover ? 0.38 : 0.47
  const x = split + 0.045,
    w = 0.955 - x
  return layers.map((l) => {
    if (l.kind === 'image') return { ...l, x: 0, y: 0, w: split, h: 1 }
    if (l.kind === 'brand') return { ...l, x: 0.84, y: 0.065, w: 0.12 }
    if (l.kind === 'line') return { ...l, x, y: 0.69, w, h: 0.004 }
    if (l.kind === 'box') return { ...l, hidden: true }
    if (l.field === 'title')
      return {
        ...l,
        x,
        y: cover ? 0.32 : 0.29,
        w,
        align: 'left',
        size: cover ? 131 : Math.min(118, l.size ?? 118),
        tracking: -1,
      }
    // Wide formats scale type by the height of the canvas. Compensate in
    // these starter slots so details survive a feed-width preview.
    if (l.field === 'label')
      return { ...l, x, y: 0.13, w: w - 0.12, align: 'left', size: cover ? 83 : 43, tracking: 2 }
    return { ...l, x, y: 0.765, w, align: 'left', size: cover ? 93 : 54 }
  })
}
export function reflow(page: Page, previous: Format, format: Format): Page {
  if (previous === format || !page.edition || !page.layers) return page
  const reference = editions.find((e) => e.page.edition === page.edition)?.page
  const pattern = patterns.find(brief => brief.id === page.edition)
  if (!reference && !pattern) return page
  const before = pattern ? patternSlots(pattern, previous) : slots(reference!, previous),
    after = pattern ? patternSlots(pattern, format) : slots(reference!, format)
  const layers = page.layers.map((l) => {
    const index = before.findIndex((other) => other.id === l.id)
    if (index < 0 || l.locked) return l
    const next = { ...l }
    for (const key of ['x', 'y', 'w', 'h', 'size', 'tracking', 'align', 'hidden'] as const) {
      if (l[key] === before[index][key]) Object.assign(next, { [key]: after[index][key] })
    }
    return next
  })
  return { ...page, layers }
}
