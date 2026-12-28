import { industry, diagram, illustration } from './IndustryCampaigns'
import { defaults } from '../animation/timing'
import { blankPage, createProject, type Format, type Locale, type Page, type Project } from '../projects/model'
import { neutral, mix, type Brand } from '../brand/brand'
import { compose } from '../rendering/scene'
import { tune } from '../rendering/artwork'
import type { Layer } from '../layers/layers'

type Pair = [string, string]
export type Campaign = {
  layout?:
    | 'agenda'
    | 'reflection'
    | 'plan'
    | 'clay'
    | 'rooms'
    | 'swatches'
    | 'itinerary'
    | 'menu'
    | 'route'
    | 'notes'
  markers?: string[]
  colors: [string, string, string]
  styles: [number, number]
  label: Pair
  title: Pair
  lead: Pair
  subject: Pair
  steps: Pair[]
  close: Pair
  body: Pair
  action: Pair
}
export const campaigns: Record<string, Campaign> = {
  ...industry,
  'Product pulse': {
    colors: ['#0B1B3E', '#EDF5FF', '#57B7FF'],
    styles: [19, 20],
    label: ['PRODUCT RELEASE', 'NOUVEAUTÉ'],
    title: ['Meet the weekly brief.', 'Voici le bilan de la semaine.'],
    lead: [
      'A single view of your team’s activity, ready every Monday.',
      'Chaque lundi, retrouvez toute l’activité de votre équipe en un coup d’œil.',
    ],
    subject: ['Where readers tune in', 'Les appareils de lecture'],
    steps: [
      ['Desktop', 'Ordinateur'],
      ['Mobile', 'Téléphone'],
      ['Tablet', 'Tablette'],
    ],
    close: ['Make it yours.', 'À vous de jouer.'],
    body: [
      'Choose your project, add the measures that matter and invite a colleague.',
      'Choisissez votre projet, ajoutez vos indicateurs et invitez un collègue.',
    ],
    action: ['Create a brief', 'Créer un bilan'],
  },
  'Campus life': {
    colors: ['#182B3A', '#FFF8EA', '#B35A30'],
    styles: [21, 22],
    label: ['OPEN DAY', 'PORTES OUVERTES'],
    title: ['A morning at school.', 'Une matinée à l’école.'],
    lead: [
      'Step into a lesson and meet the people who will teach your child.',
      'Assistez à un cours et rencontrez les enseignants de votre enfant.',
    ],
    subject: ['Your morning', 'Votre matinée'],
    steps: [
      ['Welcome in the library', 'Accueil à la bibliothèque'],
      ['Visit a science class', 'Visite du laboratoire'],
      ['Questions for teachers', 'Échange avec les enseignants'],
    ],
    close: ['Bring your questions.', 'Venez avec vos questions.'],
    body: [
      'Tell us your child’s year group so we can arrange a classroom visit.',
      'Indiquez la classe de votre enfant pour organiser la visite.',
    ],
    action: ['Book a visit', 'Réserver une visite'],
  },
  'Field report': {
    colors: ['#133C33', '#F7F4E8', '#41AE91'],
    styles: [23, 24],
    label: ['COMMUNITY WATER FORUM', 'FORUM LOCAL SUR L’EAU'],
    title: ['Where does the water go?', 'Où va l’eau ?'],
    lead: [
      'Map the routes people take for water and the places where they wait.',
      'Cartographions les trajets pour chercher de l’eau et les points d’attente.',
    ],
    subject: ['A listening walk', 'Une marche d’écoute'],
    steps: [
      ['Walk the route together', 'Parcourir le trajet ensemble'],
      ['Mark each waiting point', 'Repérer les points d’attente'],
      ['Agree on one priority', 'Choisir une priorité commune'],
    ],
    close: ['Bring the map back.', 'Retrouvons-nous autour de la carte.'],
    body: [
      'Invite residents to check the findings before sharing the next steps.',
      'Invitez les habitants à vérifier les constats avant de présenter les prochaines étapes.',
    ],
    action: ['Join the forum', 'Participer au forum'],
  },
}

// The store and editor use the same document. Fit both languages together
// before handing over the editable layers. No stock or private brand files.
export function campaignProject(
  name: string,
  format: Format = 'portrait',
  locale: Locale = 'en',
  inverse = false,
  supplied?: Campaign,
  localBrand?: Brand,
): Project {
  const c = supplied ?? campaigns[name]
  const tech = !localBrand && name === 'Product pulse',
    school = !localBrand && name === 'Campus life'
  const [ink, paper, accent] = c.colors
  const brand = localBrand ?? {
    ...neutral,
    name,
    ink,
    paper,
    accent,
    ...(supplied ? { heading: 'Montserrat' as const } : {}),
  }
  const large = format === 'story',
    wide = format === 'landscape'
  const pages = [0, 1, 2].map((i): Page => {
    const middle = i === 1
    const light = (tech ? middle : i !== 2) !== inverse
    const bg = light ? paper : ink
    const serif = school || ['menu', 'itinerary', 'notes', 'clay', 'rooms'].includes(c.layout ?? '')
    const center = !!c.layout && !wide && !middle && serif
    const fg = light ? ink : paper
    const layers: Layer[] = []
    const style = c.styles[i === 0 ? 0 : 1]
    const page: Page = { ...blankPage(brand), style, light, layers, duration: middle ? 6 : 4 }
    if (supplied) {
      page.edition = 'account-brand'
      page.logo = 'full'
    }
    const adjust = tune(page, format, {
      mask: c.layout ? 56 : 28,
      ...(c.layout ? { material: 'auto' as const, depth: 32 } : {}),
      scale: middle ? 77 : large ? 123 : wide ? 87 : 100,
      intensity: supplied
        ? middle
          ? 24
          : 88
        : c.layout
          ? middle
            ? 20
            : i === 0
              ? 12
              : 72
          : middle
            ? 48
            : 100,
    })
    Object.assign(page, adjust)
    const heading = middle ? c.subject : i === 0 ? c.title : c.close
    const body = middle ? (['', ''] as Pair) : i === 0 ? c.lead : c.body
    const label: Pair = middle && tech ? ['SAMPLE DATA', 'DONNÉES FICTIVES'] : c.label
    for (const lang of ['en', 'fr'] as const) {
      const j = lang === 'en' ? 0 : 1
      const detail = middle
        ? c.steps
            .map(
              (s, k) =>
                s[j] +
                (c.markers ? ' ' + c.markers[k] : '') +
                (tech
                  ? ' ' + [56, 32, 12][k] + '%'
                  : school
                    ? ' ' + ['09:00', '09:30', '10:15'][k]
                    : ''),
            )
            .join(' · ')
        : body[j]
      page[lang] = {
        label: label[j],
        title: heading[j],
        body: body[j],
        footer: i === 2 ? c.action[j] : '',
        caption: heading[j] + '\n\n' + detail,
        alt: heading[j] + ' ' + detail,
      }
    }
    const caps: Record<string, number> = {}
    function text(
      id: string,
      str: Pair,
      x: number,
      y: number,
      w: number,
      size: number,
      limit: number,
      opts: Partial<Layer> = {},
    ) {
      layers.push({
        id,
        kind: 'text',
        name: id,
        x,
        y,
        w,
        size,
        en: str[0],
        fr: str[1],
        leading: 1.04,
        ink: fg,
        face: 'Inter',
        tracking: 0,
        ...opts,
        // Apply workspace fonts before measuring and fitting both translations.
        ...(localBrand && { face: opts.field === 'title' ? localBrand.heading ?? localBrand.font : localBrand.font }),
      })
      caps[id] = limit
    }
    function box(id: string, x: number, y: number, w: number, h: number, color: string) {
      layers.push({ id, name: id, kind: 'box', x, y, w, h, ink: color })
    }
    text('Section', label, 0.067, 0.06, supplied ? 0.602 : 0.713, large ? 32 : 24, 0.06, {
      field: 'label',
      bold: true,
      tracking: 2,
    })
    const step = '0' + (i + 1) + ' / 03'
    if (supplied) layers.push({ id: 'logo', kind: 'brand', name: 'Logo', x: 0.704, y: 0.054, w: 0.224 })
    else text('Sequence', [step, step], 0.79, 0.06, 0.14, large ? 31 : 24, 0.06, { align: 'right' })
    box('Rule', 0.067, 0.125, 0.866, 0.002, fg)
    text(
      'Headline',
      heading,
      center ? 0.09 : 0.065,
      middle ? 0.17 : 0.193,
      wide ? 0.58 : 0.82,
      middle ? (large ? 108 : 89) : large ? 139 : 113,
      middle ? 0.16 : 0.257,
      {
        field: 'title',
        align: center ? 'center' : 'left',
        face: supplied ? 'Montserrat' : serif ? 'LiberationSerif' : tech ? 'Inter' : 'DM',
        bold: !serif,
        tracking: school ? -1 : -3,
      },
    )
    if (!middle) {
      text(
        'Introduction',
        body,
        center ? 0.155 : 0.07,
        0.484,
        wide ? 0.43 : center ? 0.69 : large ? 0.79 : 0.58,
        large ? 49 : 38,
        0.158,
        { field: 'body', align: center ? 'center' : 'left', leading: 1.19 },
      )
      if (!supplied && c.layout && i === 0) illustration(name, layers, wide, large, fg, bg)
      if (i === 2) {
        box('Invitation', center ? 0.295 : 0.07, 0.719, wide ? 0.375 : 0.41, 0.082, fg)
        text(
          'Action',
          c.action,
          center ? 0.31 : 0.085,
          0.741,
          wide ? 0.345 : 0.38,
          large ? 39 : 31,
          0.042,
          {
            align: 'center',
            ink: light ? paper : ink,
            textBackground: fg,
            bold: true,
          },
        )
      }
    } else if (c.layout) {
      diagram(c, text, box, layers, fg, bg, large, wide)
    } else {
      if (school) box('Path', 0.073, 0.4, 0.01, 0.36, mix(fg, light ? paper : ink, 0.45))
      c.steps.forEach((pair, k) => {
        const y = 0.38 + k * 0.18
        if (tech) {
          const n = [56, 32, 12][k]
          text('Device' + k, pair, 0.07, y, 0.46, large ? 46 : 37, 0.078, { bold: true })
          text('Value' + k, [n + '%', n + '%'], 0.53, y, 0.16, large ? 46 : 37, 0.078, {
            align: 'right',
            bold: true,
          })
          box('Track' + k, 0.07, y + 0.084, 0.62, 0.023, mix(ink, paper, light ? 0.85 : 0.24))
          box('Share' + k, 0.07, y + 0.084, (0.62 * n) / 100, 0.023, fg)
        } else if (school) {
          layers.push({
            id: 'Point' + k,
            kind: 'ellipse',
            x: 0.066,
            y: y + 0.009,
            w: 0.024,
            h: (0.024 * 1080) / (large ? 1920 : wide ? 607.5 : format === 'square' ? 1080 : 1350),
            ink: fg,
          })
          const marker = ['09:00', '09:30', '10:15'][k]
          text('Stage' + k, [marker, marker], 0.114, y, 0.153, large ? 42 : 38, 0.065, { bold: true })
          text('Instruction' + k, pair, 0.3, y, wide ? 0.45 : 0.57, large ? 51 : 39, 0.115, {
            face: 'LiberationSerif',
          })
        } else {
          // A stepped route with numbered waypoints instead of a timetable.
          const x = 0.069 + k * 0.075
          const number = '0' + (k + 1)
          const panel = mix(fg, light ? paper : ink, 0.91)
          box('Waypoint' + k, x, y - 0.028, 0.705, 0.15, panel)
          box('Edge' + k, x, y - 0.028, 0.011, 0.15, accent)
          text('Number' + k, [number, number], x + 0.032, y, 0.145, large ? 103 : 74, 0.092, {
            face: 'DM',
            textBackground: panel,
            tracking: -2,
          })
          text('Direction' + k, pair, x + 0.19, y, 0.49, large ? 48 : 39, 0.102, {
            face: 'DM',
            textBackground: panel,
            leading: 1.12,
          })
        }
      })
    }
    for (let pass = 0; pass < 18; pass++) {
      const tooTall = new Set<Layer>()
      for (const lang of ['en', 'fr'] as const) {
        const scene = compose(page, format, lang)
        for (const item of scene.items)
          if (
            item.raw &&
            (item.h > scene.h * caps[item.l.id] ||
              item.rows.some((row) =>
                /^[?!:;»]+$/.test(
                  row.parts
                    .map((part) => part.value)
                    .join('')
                    .trim(),
                ),
              ))
          )
            tooTall.add(item.l)
      }
      if (!tooTall.size) break
      for (const l of tooTall) l.size = Math.max(16, Math.floor(l.size! * 0.92))
    }
    const layout = compose(page, format, locale)
    for (const item of layout.items) {
      if (item.l.id === 'Action') item.l.y = 0.76 - item.h / layout.h / 2
      if (/^(Number|Direction)/.test(item.l.id)) {
        const k = Number(item.l.id.slice(-1))
        item.l.y = 0.427 + k * 0.18 - item.h / layout.h / 2
      }
    }
    return page
  })
  return { ...createProject(brand), name: name + ' · ' + pages[0][locale].title, format, locale, pages }
}

// Keep the chart and instructions steady for the full reading interval.
export function campaignVideo(design: Project): Project {
  return {
    ...design,
    contentType: 'video',
    videoProject: true,
    pages: design.pages.map((page, i) => ({
      ...page,
      timing: {
        ...defaults,
        effect: i === 0 ? 'Fade' : 'None',
        seconds: 0.45,
        dissolve: i === 0 ? 0 : 0.35,
        keys:
          i === 1
            ? []
            : [
                { time: 0, scale: i === 0 ? 100 : 103 },
                { time: page.duration, scale: i === 0 ? 103 : 100 },
              ],
      },
    })),
  }
}
