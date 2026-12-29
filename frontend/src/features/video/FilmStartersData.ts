import { blankPage, createProject, type Copy, type Locale, type Page, type Project } from '../projects/model'
import type { Field, Layer } from '../layers/layers'
import { defaults } from '../animation/timing'
import { stock } from '../catalog/Art'
import { buildDesign, jpegSource } from '../catalog/catalog'

// Every scene is a normal, editable page. The closing action is the last
// headline so touching Text in Video takes the user straight to that copy.
type Pair = [string, string]
type Shot = [seconds: number, photo: string, title: Pair, body: Pair]
type Script = { name: Pair; kind: Pair; shots: Shot[] }
const films = {
  tip: {
    name: ['First light', 'Premières lueurs'],
    kind: ['Photo tip', 'Conseil photo'],
    shots: [
      [
        3,
        'valley',
        ['First light', 'Premiers\nrayons'],
        ['One tip for photographing a sunrise.', 'Une astuce pour photographier l’aube.'],
      ],
      [
        4,
        'valley',
        ['Meter for\nthe sky.', 'Visez le ciel.'],
        [
          'Tap the bright sky on your screen. The colours return.',
          'Touchez la zone claire de l’écran pour retrouver les couleurs.',
        ],
      ],
      [
        4,
        'valley',
        ['Try it\ntomorrow.', 'À vous\nde jouer.'],
        [
          'Save this tip for your next early walk.',
          'Gardez ce conseil pour votre prochaine balade à l’aube.',
        ],
      ],
    ],
  },
  demo: {
    name: ['The evening ritual', 'Le rituel du soir'],
    kind: ['Product demo', 'Démonstration'],
    shots: [
      [
        3,
        'essence',
        ['Body oil', 'Huile corps'],
        ['An evening ritual in two steps.', 'Un rituel du soir en deux gestes.'],
      ],
      [
        4,
        'essence',
        ['One pump', 'Une dose'],
        ['Warm a little oil between your palms.', 'Chauffez un peu d’huile entre vos mains.'],
      ],
      [
        4,
        'essence',
        ['Slow circles', 'En cercles'],
        [
          'Smooth it over damp skin after your shower.',
          'Après la douche, appliquez l’huile sur la peau humide.',
        ],
      ],
      [
        4,
        'petal',
        ['Try the oil', 'À découvrir'],
        ['Ask for a sample at our counter.', 'Demandez un échantillon en boutique.'],
      ],
    ],
  },
  testimonial: {
    name: ['At the wheel', 'Au tour de potier'],
    kind: ['Testimonial', 'Témoignage'],
    shots: [
      [
        4,
        'clay',
        ['“My first\nbowl.”', '« Mon premier\nbol. »'],
        ['Ana, ceramics student', 'Ana, élève en céramique'],
      ],
      [
        5,
        'clay',
        ['“I kept the\nlittle dent.”', '« J’ai gardé\nle petit creux. »'],
        ['It fits my thumb perfectly.', 'Mon pouce s’y pose si bien.'],
      ],
      [
        4,
        'clay',
        ['Make your\nown.', 'À votre tour.'],
        ['Book a place in the beginners’ class.', 'Réservez votre place au cours d’initiation.'],
      ],
    ],
  },
  event: {
    name: ['After dark', 'Jazz de nuit'],
    kind: ['Event', 'Événement'],
    shots: [
      [3, 'jazz', ['LATE\nJAZZ', 'JAZZ\nDE NUIT'], ['Friday   /   8 pm', 'Vendredi   /   20 h']],
      [
        4,
        'jazz',
        ['ONE\nSTAGE', 'UNE\nSCÈNE'],
        ['A local trio. Two sets. Doors open at 7 pm.', 'Un trio local. Deux sets. Ouverture à 19 h.'],
      ],
      [
        4,
        'jazz',
        ['GET\nTICKETS', 'RÉSERVEZ'],
        ['Box office at the Riverside Club.', 'Billetterie du Riverside Club.'],
      ],
    ],
  },
  crop: {
    name: ['A closer look', 'De plus près'],
    kind: ['Before & after', 'Avant et après'],
    shots: [
      [
        3,
        'facade',
        ['Two views.', 'Deux vues.'],
        ['One photograph, two different crops.', 'Une photo, deux cadrages.'],
      ],
      [
        3,
        'facade',
        ['Before', 'Avant'],
        ['See the whole building in its setting.', 'Le plan large situe le bâtiment.'],
      ],
      [
        3,
        'facade',
        ['After', 'Après'],
        ['A tight crop reveals the geometry.', 'Le plan serré révèle la géométrie.'],
      ],
      [
        4,
        'facade',
        ['Try a crop.', 'Recadrez.'],
        ['Share two views of your street.', 'Partagez deux vues de votre rue.'],
      ],
    ],
  },
  service: {
    name: ['Supper for two', 'Dîner pour deux'],
    kind: ['Service', 'Service'],
    shots: [
      [
        3,
        'catch',
        ['Supper\nfor two', 'Dîner\npour deux'],
        ['A private chef at your table.', 'Un chef à votre table.'],
      ],
      [
        4,
        'haven',
        ['Pick a date', 'La date'],
        [
          'Tell us where you’re hosting and what you love to eat.',
          'Où aura lieu le dîner ? Quels sont vos plats préférés ?',
        ],
      ],
      [
        4,
        'catch',
        ['Choose\na menu', 'Le menu'],
        ['We send two seasonal menus and a quote.', 'Recevez deux menus de saison et un devis.'],
      ],
      [
        4,
        'catch',
        ['Book a\ntasting', 'Dégustation'],
        ['Send us a message to arrange a tasting.', 'Contactez-nous pour organiser une dégustation.'],
      ],
    ],
  },
} satisfies Record<string, Script>
type Film = keyof typeof films
const originals = {
  film: { name: ['Resort film', 'Collection été'], kind: ['Fashion', 'Mode'] },
  running: { name: ['Run Local', 'Courir ici'], kind: ['Run club', 'Club de course'] },
} satisfies Record<string, Omit<Script, 'shots'>>
export type Starter = Film | keyof typeof originals
const catalog = { ...films, ...originals }
export const starterKeys = Object.keys(catalog) as Starter[]
export function starterLabel(key: Starter, locale: Locale) {
  const lang = locale === 'fr' ? 1 : 0
  return { name: catalog[key].name[lang], kind: catalog[key].kind[lang] }
}

function artwork(key: Film, photo: string, index: number, closing: boolean): Layer[] {
  const layers: Layer[] = []
  const box = (id: string, ink: string, y = 0, h = 1, opacity = 1, x = 0, w = 1) =>
    layers.push({ id, name: id, kind: 'box', ink, x, y, w, h, opacity })
  const image = (y: number, h: number, zoom = 1, x = 0, w = 1, cropY = 0.5) =>
    layers.push({ id: 'image', name: 'Photograph', kind: 'image', photo, x, y, w, h, cropY, zoom })
  const text = (field: Field, ink: string, y: number, size: number, face: Layer['face'], center = false) =>
    layers.push({
      id: field,
      kind: 'text',
      field,
      name:
        field === 'title'
          ? closing
            ? 'Closing action'
            : 'Headline'
          : field === 'label'
            ? 'Section'
            : 'Supporting text',
      x: 0.09,
      y,
      w: 0.82,
      size,
      ink,
      face,
      align: center ? 'center' : 'left',
      bold: face === 'Narrow' || (face === 'DM' && field !== 'body'),
      tracking: field === 'label' ? 3 : field === 'title' ? -size * 0.037 : 0,
      leading: field === 'title' ? 0.98 : 1.22,
    })
  const ivory = '#FFF6E4'
  switch (key) {
    case 'tip':
      box('Paper', '#F9F0DA')
      image(0, 0.51, index === 1 ? 1.75 : 1)
      text('label', '#984119', 0.545, 33, 'DM')
      text('title', '#42251F', 0.603, index === 2 ? 134 : 144, 'Display')
      text('body', '#42251F', 0.785, 52, 'DM')
      break
    case 'demo':
      box('Paper', '#EBEADB')
      text('label', '#394437', 0.096, 33, 'DM', true)
      text('title', '#27372C', 0.161, 127, 'CormorantGaramond', true)
      image(0.27, 0.45, [1, 2.45, 1.8, 1][index], 0.09, 0.82, index === 1 ? 0.12 : 0.55)
      text('body', '#27372C', 0.765, 53, 'DM', true)
      break
    case 'testimonial':
      box('Paper', '#143E37')
      image(0, 0.48, index === 1 ? 1.85 : 1, 0, 1, index === 1 ? 0.94 : 0.3)
      text('label', '#E3BC84', 0.522, 31, 'DM')
      text('title', '#FFF8E6', 0.584, 119, 'CormorantGaramond')
      text('body', '#FFF8E6', 0.765, 53, 'DM')
      break
    case 'event':
      image(0, 1, index === 1 ? 1.65 : 1, 0, 1, 0.25)
      box('Backdrop', '#171521', 0, 1, 0.26)
      box('Programme', '#171521', 0.745, 0.255)
      text('label', '#FFFFFF', 0.098, 36, 'DM')
      text('title', '#F6FC73', 0.47, closing ? 175 : 225, 'Narrow')
      text('body', '#FFFFFF', 0.785, 52, 'DM')
      break
    case 'crop':
      box('Paper', '#202632')
      text('label', '#F4C69B', 0.097, 31, 'DM')
      text('title', '#F7F8FA', 0.155, 133, 'DM')
      image(0.272, 0.445, index >= 2 ? 2.7 : 1, 0.09, 0.82, 0.36)
      text('body', '#F7F8FA', 0.76, 54, 'DM')
      break
    case 'service':
      image(0, 1, index === 2 ? 1.8 : 1)
      box('Tint', '#281307', 0, 1, 0.24)
      box('Menu', '#75301F', 0.26, 0.48, 1, 0.055, 0.89)
      text('label', ivory, 0.318, 32, 'DM', true)
      text('title', ivory, 0.385, 132, 'Display', true)
      text('body', ivory, 0.568, 50, 'DM', true)
      break
  }
  return layers
}
// Gallery cards need a single poster. Decode the rest only on Preview or Use.
export async function filmPoster(key: Starter) {
  const project = await buildFilmStarter(key, 'en', true)
  const shots = key === 'film' || key === 'running' ? undefined : films[key].shots
  const seconds = shots ? shots.reduce((sum, [s]) => sum + s, 0)
    : project.pages.reduce((sum, page) => sum + page.duration, 0)
  return { page: project.pages[0], format: project.format, count: shots?.length ?? project.pages.length, seconds }
}
export async function buildFilmStarter(key: Starter, locale: Locale, posterOnly = false): Promise<Project> {
  const { name } = starterLabel(key, locale)
  if (key === 'film' || key === 'running') {
    const project = await buildDesign(key, 'story', locale)
    return {
      ...project,
      name,
      contentType: 'video',
      platform: 'TikTok',
      pages: project.pages.map((page) => ({ ...page, timing: { ...defaults, effect: 'Zoom', keys: [] } })),
    }
  }
  const script: Script = films[key]
  const photos = new Map<string, Promise<string>>()
  const pages = await Promise.all(
    (posterOnly ? script.shots.slice(0, 1) : script.shots).map(async ([duration, src, title, body], index): Promise<Page> => {
      if (!photos.has(src)) photos.set(src, jpegSource(stock[src]))
      const end = index === script.shots.length - 1
      const copy = (i: 0 | 1): Copy => {
        const label =
          key === 'testimonial' && !end
            ? i
              ? 'EXEMPLE DE TÉMOIGNAGE'
              : 'SAMPLE TESTIMONIAL'
            : script.kind[i].toUpperCase()
        return {
          title: title[i],
          body: body[i],
          label: label + '   /   0' + (index + 1),
          footer: '',
          caption: title[i].replaceAll('\n', ' ') + '\n\n' + body[i],
          alt: body[i],
        }
      }
      const zoom = key === 'event' ? 107 : key === 'crop' ? 102 : 104
      return {
        ...blankPage(),
        duration,
        edition: 'motion-' + key,
        en: copy(0),
        fr: copy(1),
        layers: artwork(key, await photos.get(src)!, index, end),
        timing: {
          ...defaults,
          // These film starters already specify a camera move for every cut.
          effect: 'Zoom',
          seconds: 1.4,
          dissolve: index ? (key === 'event' ? 0.12 : 0.38) : 0,
          keys: [
            { time: 0, scale: 100 },
            { time: duration, scale: zoom },
          ],
        },
      }
    }),
  )
  return { ...createProject(), contentType:'video', name, platform: 'TikTok', format: 'story', locale, pages }
}
