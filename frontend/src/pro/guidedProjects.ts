import { packFrench } from '../features/packs/packFrench'
import { technologyArt } from './technologyArt'
import { includesPlan, type Plan } from '../features/plans/plans'
import { blankPage, createProject, formatInfo, type Page, type Project, type Format } from '../model'
import { neutral, mix, type Brand } from '../brand'
import { photos } from '../editions'
import type { Layer } from '../layers'
import { compose } from '../scene'
import { fitArtwork } from './artFit'

export type Procedure = 'Steps' | 'Workflow' | 'Data' | 'Compare'
export type Entry = { label: string; detail: string }
export type Collection = {
  name: string
  sector: string
  topic: string
  plan: Plan
  brand: string
  color: string
  images: number[]
  title: string
  copy: string[]
  guide: string
  steps: Entry[]
}
export function lines(input: string): Entry[] {
  return input
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((l) => {
      const [title, ...detail] = l.split(/[|\t]/)
      return { label: title.trim(), detail: detail.join(' | ').trim() }
    })
}
function pack(
  name: string,
  sector: string,
  topic: string,
  plan: Collection['plan'],
  brand: string,
  color: string,
  images: number[],
  title: string,
  copy: string[],
  guide: string,
  steps: string,
): Collection {
  return {
    name,
    sector,
    topic,
    plan,
    brand,
    color,
    images,
    title,
    copy,
    guide,
    steps: lines(steps.replaceAll('~', '\n')),
  }
}
export const packs = [
  pack(
    'Hotel essentials',
    'Hospitality',
    'Hotels & resorts',
    'Mini',
    'Île Hotels',
    '#153f33',
    [1, 6, 2],
    'A slower weekend.',
    [
      'Suites overlooking the bay',
      'Breakfast in the courtyard',
      'An afternoon under the palms',
      'Book a private stay',
    ],
    'Your arrival guide',
    'Confirm your stay | Check the dates in your booking email.~Bring your ID | Have your passport or ID card ready.~Meet us at reception | Check in from 3 pm at the main desk.~Collect your room key | Your host will show you to your suite.',
  ),
  pack(
    'Studio collection',
    'Retail',
    'Furniture',
    'Free',
    'Forma',
    '#ae402c',
    [5, 7, 0],
    'A seat of your own.',
    ['Make room for a reading corner', 'Choose your finish', 'Settle in and take a seat'],
    'Find your perfect fit',
    'Measure the space | Leave enough room to move around.~Match the height | Compare the seat to your desk.~Choose a fabric | Request swatches for your room.~Confirm delivery | Pick the best date for your schedule.',
  ),
  pack(
    'Campus life',
    'Education',
    'Admissions',
    'Max',
    'Westfield',
    '#183452',
    [4, 7, 6],
    'Make your mark.',
    ['Meet our teachers', 'Tour the campus', 'Find your subjects', 'Come to open day'],
    'How to apply',
    'Choose a programme | Explore course options and requirements.~Prepare your documents | Include copies of your latest results.~Visit our campus | Arrange a meeting with our team.~Apply online | Submit your application before the deadline.',
  ),
  pack(
    'Field to table',
    'Hospitality',
    'Restaurants',
    'Free',
    'Table No. 3',
    '#514728',
    [2, 6, 1],
    'In season today.',
    ['Fresh from the harbour', 'Local produce, seasonal plates', 'Join us for dinner'],
    'A table for you',
    'Choose a date | Select lunch or dinner.~Tell us about your party | Include dietary requirements.~Confirm your booking | Check your inbox for your reservation.',
  ),
  pack(
    'The ritual',
    'Wellness',
    'Skin care',
    'Max',
    'Neroli',
    '#89512b',
    [3, 0, 6],
    'A gentler routine.',
    ['The morning ritual', 'Behind the formula', 'Explore our collection'],
    'Refill your bottle',
    'Bring your empty bottle | Take it to any of our stores.~Choose a refill | Explore the fragrance collection.~Leave the rest to us | Our team will prepare your bottle.',
  ),
  pack(
    'Inside the studio',
    'Arts',
    'Makers & workshops',
    'Mini',
    'Workshop',
    '#623731',
    [0, 5, 7],
    'Shaped by hand.',
    [
      'Start with a ball of clay',
      'Feel the wheel turn',
      'Shape your own vessel',
      'Join our next session',
    ],
    'Your first workshop',
    'Book a seat | Choose a suitable date.~Dress for making | Bring comfortable clothes.~Learn the basics | Our team will demonstrate each step.~Collect your work | We will contact you after firing.',
  ),
  pack(
    'Field report',
    'Nonprofit',
    'Community projects',
    'Free',
    'Field Notes',
    '#355643',
    [6, 4, 7],
    'A year in the field.',
    ['Where the work began', 'Voices from the community', 'What comes next'],
    'Start a local project',
    'Listen | Invite local partners to share their priorities.~Build a plan | Agree on roles and realistic dates.~Collect feedback | Meet again to check the results.',
  ),
  pack(
    'Learning together',
    'Education',
    'Teacher development',
    'Mini',
    'Teaching Lab',
    '#203f58',
    [4, 0, 7],
    'What changed in class?',
    ['Observe one lesson', 'Ask a colleague', 'Try a new approach', 'Reflect on progress'],
    'Observe a lesson',
    'Agree on a focus | Select a single question to explore.~Watch and listen | Collect concrete examples of learning.~Share feedback | Compare what each observer noticed.~Follow up | Pick one change for next week.',
  ),
  pack(
    'Open house',
    'Real estate',
    'Property tours',
    'Ultimate',
    'Habitat',
    '#533524',
    [7, 1, 5],
    'A closer look.',
    ['Step into the courtyard', 'Explore the living spaces', 'View the neighbourhood'],
    'Plan your visit',
    'Select a property | Save the locations you like.~Request a tour | Send us your available dates.~Meet your agent | Confirm the address and meeting point.',
  ),
  pack(
    'Summit series',
    'Events',
    'Talks & conferences',
    'Free',
    'Open Forum',
    '#353766',
    [4, 7, 5],
    'The floor is yours.',
    ['Hear the opening keynote', 'Join a roundtable', 'Reserve a seat'],
    'Host a roundtable',
    'Choose a question | Pick a topic your guests can debate.~Invite a mix of voices | Include people who see the issue differently.~Open the floor | Give every guest time to respond.~Share the notes | Send a short summary to everyone who came.',
  ),
  pack(
    'Trail journal',
    'Travel',
    'Walking tours',
    'Mini',
    'Ridgeline',
    '#854528',
    [6, 1, 2],
    'Beyond the ridge.',
    [
      'Walk the valley at first light',
      'Pause for a picnic',
      'Follow the river home',
      'Join the next walk',
    ],
    'Plan a guided walk',
    'Explore the routes | Compare terrain, distance and walking time.~Select a departure | Check the meeting point and return time.~Introduce yourself | Tell your guide about your group.~Pack for the day | Check the forecast and your guide’s kit list.',
  ),
  pack(
    'Design practice',
    'Professional services',
    'Architecture & interiors',
    'Max',
    'Atrium',
    '#243d48',
    [7, 5, 1],
    'A space to gather.',
    ['Light from the courtyard', 'Room for conversation', 'Details in oak', 'Arrange a consultation'],
    'From brief to build',
    'Define the brief | Share your priorities, budget and timeline.~Survey the site | Map the light and the flow of people.~Review the concept | Compare plans, materials and finishes.~Confirm the details | Approve drawings before work begins.',
  ),
  pack(
    'Product pulse',
    'Technology',
    'SaaS & product analytics',
    'Mini',
    'Metric Desk',
    '#102342',
    [0, 1, 2],
    'Your week in data.',
    ['Track active users', 'See new accounts', 'Compare devices', 'Build your first report'],
    'Create a dashboard',
    'Select a project | Open the workspace you want to track.~Add a metric | Choose active users, signups or sessions.~Set the time range | Compare this week with the previous one.~Share your view | Invite teammates to read the report.',
  ),
  pack(
    'Sunday fellowship',
    'Christian',
    'Church & ministry',
    'Free',
    'Grace Chapel',
    '#443052',
    [7, 6, 1],
    'A seat for you.',
    ['Worship with us', 'Join a prayer group', 'Stay for lunch'],
    'Your first Sunday',
    'Meet the hosts | Look for the welcome table at the door.~Join the service | Pick up a songbook as you come in.~Stay for lunch | Meet your neighbours in the hall.',
  ),
  pack(
    'Business briefing',
    'Business',
    'Teams & operations',
    'Mini',
    'Cedar Works',
    '#173c47',
    [5, 7, 2],
    'Our next quarter.',
    ['Review results', 'Pick one priority', 'Agree on next steps'],
    'Run a team review',
    'Gather the facts | Share one result from each team.~Discuss priorities | Choose the goal with the biggest impact.~Assign the work | Name a lead and agree on a date.',
  ),
]
// The free sample has its own copy. Paid packages have independent content and proof sheets.
export const editorial: Collection = {
  ...packs[0],
  name: 'Coastal editorial',
  plan: 'Free',
  brand: 'Coastal Notes',
  color: '#274653',
  images: [1, 6, 2, 1],
  title: 'A day on the coast.',
  guide: 'The coastal trail',
  steps: lines(
    'First light | Follow the ridge above the bay.\nMidmorning | Take the stone steps down to the beach.\nLunch | Ask for the catch of the day at the quay.\nSunset | Return through the old town at dusk.',
  ),
  copy: [
    'Catch the sunrise from the ridge.',
    'Share the day’s catch at the quay.',
    'Walk back before the sun sets.',
    'Save this route for your next free day.',
  ],
}
export const presets: Record<Procedure, Entry[]> = {
  Steps: editorial.steps,
  Workflow: lines(
    'Booking on file? | Search by surname and arrival date.\nCheck in | Confirm the room and hand over the key.\nTrace the booking | Ask for the confirmation email.',
  ),
  Data: lines('Booked directly | 48\nTravel agents | 32\nBooking sites | 20'),
  Compare: lines(
    'Ridge walk | A steep climb with views over the bay. Allow two hours.\nQuay lunch | Pick a fish at the harbour market. The café grills it for two.',
  ),
}
export const procedureNames: Record<Procedure, string> = {
  Steps: editorial.guide,
  Workflow: 'Guest arrivals',
  Data: '100 sample bookings',
  Compare: 'A day by the sea',
}
type Brief = Pick<Design,'title'|'rows'>
export const coastalFrench:Record<Procedure|'Post',Brief>={
  Post:{title:'Un jour sur la côte.',rows:lines(
    'Voir le soleil se lever sur la crête.\nPartager la pêche du jour sur le quai.\nRentrer à pied avant la nuit.\nGardez cet itinéraire pour votre prochain jour de repos.')},
  Steps:{title:'Le sentier côtier',rows:lines(
    'À l’aube | Suivez la crête qui domine la baie.\nDans la matinée | Descendez les marches en pierre vers la plage.\nÀ midi | Sur le quai, demandez le poisson du jour.\nAu crépuscule | Rentrez par la vieille ville.')},
  Workflow:{title:'Accueil des clients',rows:lines(
    'Réservation trouvée ? | Recherchez par nom et date d’arrivée.\nAccueillir le client | Confirmez la chambre et remettez la clé.\nVérifier le dossier | Demandez le courriel de confirmation.')},
  Data:{title:'100 réservations fictives',rows:lines('En direct | 48\nAgences de voyages | 32\nSites de réservation | 20')},
  Compare:{title:'Une journée en bord de mer',rows:lines(
    'Sur la crête | Une montée raide avec vue sur la baie. Comptez deux heures.\nSur le quai | Choisissez un poisson au marché. Le café le grille pour deux.')},
}
export function sampleBrand(item: Collection): Brand {
  return {
    ...neutral,
    name: item.brand,
    ink: item.color,
    accent: item.color,
    paper: item.sector === 'Technology' ? '#EDF3FA' : '#F9F5EE',
    heading: item.sector === 'Technology' ? 'Inter' : 'LiberationSerif',
  }
}
export function shot(pack: Collection, index: number) {
  const image = pack.images[index % pack.images.length]
  return pack.sector === 'Technology' ? technologyArt(image) : photos[image][1]
}
// Editions share the parent collection’s configured entitlement, including custom plans.
export function packRule(pack: Collection) {
  if (pack.name === 'Sunday fellowship') return 'pack.Summit series'
  if (pack.name === 'Business briefing') return 'pack.Product pulse'
  return 'pack.' + pack.name
}
export function canUse(pack: Collection, current: Plan, matrix?: import('../features/plans/plans').Matrix) {
  if (matrix && packs.some((p) => p.name === pack.name))
    return matrix[current.toLowerCase()]?.[packRule(pack)] === 1
  return includesPlan(current, pack.plan)
}

export type Design = {
  title: string
  coverDetail?: string
  rows: Entry[]
  kit: Brand
  pack: Collection
  picture: string
  credit?: string
  format: Format
  kind?: Procedure
}
const block = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  ink: string,
  opacity = 1,
): Layer => ({
  id,
  kind: 'box',
  x,
  y,
  w,
  h,
  ink,
  opacity,
})
const picture = (photo: string, h: number): Layer => ({
  id: 'image',
  name: 'Photograph',
  kind: 'image',
  photo,
  x: 0,
  y: 0,
  w: 1,
  h,
})
function layout(
  input: Design, title: string, body: string, label: string, light: boolean, french?: Entry,
) {
  const { kit, format } = input
  const p = blankPage(kit)
  const words = (title: string, body: string) => ({
    ...p.en,
    title,
    body,
    label,
    caption: [title, body].filter(Boolean).join('\n\n'),
    alt: [title, body].filter(Boolean).join('. '),
  })
  const layers: Layer[] = []
  const page: Page = {
    ...p,
    light,
    logo: kit.logo ? 'full' : 'none',
    en: words(title, body),
    fr: words(french?.label ?? title, french?.detail ?? body),
    layers,
  }
  const capacity = new Map<string, number>()
  const text = (
    id: string,
    str: string,
    x: number,
    y: number,
    w: number,
    size: number,
    maxHeight: number,
    opt: Partial<Layer> = {},
  ) => {
    layers.push({
      id,
      name: id,
      kind: 'text',
      en: str,
      fr: opt.field ? page.fr[opt.field] : str,
      x,
      y,
      w,
      size,
      leading: 1.1,
      tracking: 0,
      ...opt,
    })
    capacity.set(id, maxHeight)
  }
  const mark = (ink: string, width = 0.84) => {
    if (kit.logo) layers.push({ id: 'logo', kind: 'brand', name: 'Logo', x: 0.06, y: 0.035, w: 0.25 })
    else if (label)
      text('Brand', label, 0.065, 0.05, width, 28, 0.07, { field: 'label', tracking: 3, ink })
  }
  // Fit the same measured text used in exports. Never truncate user content.
  const finish = () => {
    if(input.pack.name===editorial.name)return fitArtwork(page,format,Object.fromEntries(capacity))
    // Both copies share a single font size. Fit French after English so
    // longer headings and step details cannot collide on first open.
    for (const lang of french ? ['en', 'fr'] as const : ['en'] as const) {
      for (let pass = 0; pass < 20; pass++) {
        const scene = compose(page, format, lang)
        let changed = false
        for (const item of scene.items) {
          const limit = capacity.get(item.l.id)
          if (!limit || item.h <= scene.h * limit || !item.raw || item.size <= 14) continue
          item.l.size = Math.max(14, Math.floor(item.size * 0.88))
          changed = true
        }
        if (!changed) break
      }
    }
    return page
  }
  return { text, mark, layers, finish }
}
function slide(input: Design, index: number, entry: Entry, french?: Entry) {
  const { kit, pack, rows } = input
  const isLast = index > 0 && index === rows.length
  const inset = index % 2 === 1 && !isLast
  const label = kit.name === neutral.name ? '' : kit.name.toUpperCase()
  const { text, mark, layers, finish } = layout(input, entry.label, entry.detail, label, inset, french)
  const ink = inset ? kit.ink : isLast ? kit.paper : '#FFFFFF'
  if (!isLast) {
    const photo = index === 0 && input.picture ? input.picture : shot(pack, pack.name===editorial.name?index:Math.max(0, index - 1))
    if (inset) layers.push({
      ...picture(photo, 0.4), x: 0.065, w: 0.87, y: 0.15,
      ...(photo === photos[4][1] && { cropY: 0.08 }),
    })
    else
      layers.push(picture(photo, 1), {
        ...block('Shade', 0, 0, 1, 1, '#0D1016', 0.69),
        name: 'Photo shading',
        photoShade: true,
      })
  }
  mark(ink)
  if(pack.name===editorial.name) {
    // A single moving baseline ties the alternating full-bleed and inset plates together.
    layers.push(block('Progress',.065,.894,.87*(index+1)/(rows.length+1),.004,ink))
    if(isLast){
      const colour=mix(kit.ink,kit.paper,.45)
      for(let j=0;j<3;j++)layers.push(block('Tide-'+j,.065,.16+j*.013,.19-j*.04,.005,colour))
    }
  }
  const x = 0.065,
    y = isLast ? 0.26 : inset ? 0.59 : entry.detail ? 0.43 : pack.sector === 'Technology' ? 0.66 : 0.595
  const stop = entry.detail ? (inset ? 0.755 : 0.68) : 0.88
  const italic = (value: string) => {
    const from = value.lastIndexOf(' ') + 1
    return from && kit.heading === 'LiberationSerif' ? [{ from, to: value.length, italic: true }] : []
  }
  text('Headline', entry.label, x, y, 0.87, index ? 114 : 165, stop - y, {
    field: 'title',
    face: kit.heading === 'LiberationSerif' ? 'CormorantGaramond' : (kit.heading ?? kit.font),
    ink,
    bold: kit.heading !== 'LiberationSerif',
    leading: 0.95,
    tracking: -2,
    runs: { en: italic(entry.label), fr: italic(french?.label ?? entry.label) },
  })
  if (entry.detail)
    text('Detail', entry.detail, x, stop + 0.012, 0.85, 42, 0.89 - stop, {
      field: 'body',
      ink,
      bold: false,
    })
  text(
    'Page-number',
    String(index + 1).padStart(2, '0') + '   /   ' + String(rows.length + 1).padStart(2, '0'),
    x,
    0.917,
    0.78,
    26,
    0.06,
    { ink, tracking: 3 },
  )
  return finish()
}

function graphic(input: Design, french?: Pick<Design, 'title' | 'rows'>) {
  const { kit, title, rows, format, pack, picture: cover, kind } = input,
    ink = kit.ink,
    paper = kit.paper
  const summary = (items: Entry[]) =>
    items.map((r) => [r.label, r.detail].filter(Boolean).join(' — ')).join('\n')
  const { mark, text, layers, finish } = layout(
    input,
    title,
    summary(rows),
    kit.name === neutral.name ? '' : kit.name.toUpperCase(),
    true,
    french && { label: french.title, detail: summary(french.rows) },
  )
  const tint = mix(paper, ink, 0.09)
  const coastal=pack.name===editorial.name
  const chart=coastal&&kind==='Data'
  const compare=coastal&&kind==='Compare'
  const banner = picture(cover || shot(pack, coastal&&kind==='Steps'?1:0), 0.29)
  // Set the infographic heading on the mesh below the dashboard, clear of its labels.
  if (pack.sector === 'Technology' && (!cover || cover === shot(pack, 0))) banner.cropY = 1
  // Panoramic crops cut off the speakers' faces. Give the sample portraits
  // their own frame and keep the title entirely on the facing colour panel.
  const portrait =
    !!french && !cover && format === 'portrait' &&
    (banner.photo === photos[4][1] || banner.photo === photos[0][1])
  if(coastal&&!cover) {
    if(chart||kind==='Workflow') {
      layers.push(block('Banner',0,0,1,.29,ink))
      const accent=mix(ink,paper,.63)
      if(chart) {
        for(let j=0;j<4;j++)layers.push(block('Index-'+j,.803+j*.035,.106-j*.018,.022,.019+j*.018,j===3?paper:accent))
      }else{
        layers.push(
          block('Fork',.824,.075,.097,.004,accent),block('Parent',.867,.045,.01,.03,accent),
          block('Left',.824,.079,.01,.023,accent),block('Right',.911,.079,.01,.023,accent),
          block('Start',.855,.039,.034,.016,paper),block('Accept',.812,.098,.034,.016,paper),
          block('Review',.899,.098,.034,.016,accent),
        )
      }
    } else if(!compare)layers.push(banner,block('Shade',0,0,1,.29,'#0C1C20',.51))
  }else if (portrait) {
    layers.push({ ...banner, x: 0.62, w: 0.38 }, block('Shade', 0, 0, 0.62, 0.29, pack.color))
  } else layers.push(banner, block('Shade', 0, 0, 1, 0.29, '#0D1016', 0.59))
  const titleInk=compare&&!cover?ink:coastal&&!cover&&(chart||kind==='Workflow')?paper:'#FFFFFF'
  mark(titleInk, portrait ? .5 : coastal?.7:.84)
  const headWidth = portrait ? 0.51 : 0.88
  text('Headline', title, 0.06, portrait ? 0.115 : 0.15, headWidth, 113, portrait ? 0.15 : 0.125, {
    field: 'title',
    ink: titleInk,
    bold: chart,
    face: chart ? kit.font : kit.heading === 'LiberationSerif' ? 'CormorantGaramond' : (kit.heading ?? kit.font),
    tracking: -2,
  })
  const heading = (j: number, x: number, y: number, w: number, h: number, size = 38, center = false) => {
    const row = rows[j]
    const align = center ? 'center' : 'left'
    text('Step-' + (j + 1), row.label, x, y, w, size, row.detail ? h * 0.43 : h, {
      ink, align, fr: french?.rows[j].label ?? row.label,
    })
    if (row.detail)
      text('Note-' + (j + 1), row.detail, x, y + h * 0.45, w, size * 0.8, h * 0.52, {
        ink,
        bold: false,
        align,
        fr: french?.rows[j].detail ?? row.detail,
      })
  }
  if (kind === 'Workflow') {
    layers.push(
      block('Decision', 0.17, 0.335, 0.66, 0.15, tint),
      block('Stem', 0.495, 0.485, 0.01, 0.062, ink),
      block('Split', 0.257, 0.54, 0.486, 0.005, ink),
    )
    heading(0, 0.18, 0.356, 0.64, 0.113, 43, true)
    for (let j = 0; j < 2; j++) {
      const x = 0.055 + j * 0.484
      layers.push(
        block('Path-' + j, x + 0.202, 0.54, 0.01, 0.06, ink),
        block('Action-' + j, x, 0.6, 0.407, 0.27, coastal&&!j?mix(ink,paper,.77):tint),
      )
      text('Branch-' + j, j ? 'NO' : 'YES', x, 0.624, 0.407, 26, 0.04, { align: 'center', tracking: 3, fr:j?'NON':'OUI' })
      heading(j + 1, x + 0.02, 0.674, 0.367, 0.176, 39, true)
    }
  } else if (kind === 'Compare') {
    rows.forEach((r, j) => {
      const x = 0.05 + 0.47 * j
      if(compare&&!cover)layers.push({
        ...picture(shot(pack,j?2:1),.252),id:'Route-'+j,x,y:.31,w:.43,
      })
      const top=compare&&!cover?.606:.405
      text('Option-name-'+j,r.label,x,top,.43,62,.1,{face:kit.heading??kit.font,bold:false,fr:french?.rows[j].label??r.label})
      layers.push(block('Rule-'+j,x,top+.106,.43,.003,ink))
      text('Details-'+j,r.detail,x,top+.137,.43,36,.88-top-.137,{bold:false,fr:french?.rows[j].detail??r.detail})
    })
  } else {
    const height = 0.56 / rows.length,
      max = chart&&french?100:Math.max(...rows.map((r) => Number(r.detail) || 0), 1)
    const ratio = formatInfo(format)[0] / formatInfo(format)[1]
    if (kind === 'Steps' && rows.length > 1)
      layers.push(
        block(
          'Connector',
          0.112,
          0.33 + height * 0.43,
          0.01,
          height * (rows.length - 1),
          mix(ink, paper, 0.65),
        ),
      )
    rows.forEach((row, j) => {
      const top = 0.33 + j * height,
        center = top + height * 0.43
      if (kind === 'Data') {
        const amount = Number(row.detail)
        text('Category-' + j, row.label, 0.06, top, 0.62, 43, height * 0.38,{fr:french?.rows[j].label??row.label})
        text('Value-' + j, row.detail, 0.69, top, 0.25, 40, height * 0.38, { align: 'right' })
        layers.push(block('Track-' + j, 0.06, top + height * 0.5, 0.88, height * 0.19, tint))
        if (Number.isFinite(amount) && amount > 0)
          layers.push(
            block(
              'Bar-' + j,
              0.06,
              top + height * 0.5,
              Math.max(0.01, (0.88 * amount) / max),
              height * 0.19,
              chart?mix(ink,paper,.13*(j%3)):ink,
            ),
          )
      } else {
        const diameter = Math.min(0.108, (height * 0.78) / ratio)
        layers.push({
          ...block(
            'Point-' + j,
            0.117 - diameter / 2,
            center - (diameter * ratio) / 2,
            diameter,
            diameter * ratio,
            ink,
          ),
          kind: 'ellipse',
        })
        const size = Math.floor(diameter * 340)
        text(
          'Number-' + j,
          String(j + 1).padStart(2, '0'),
          0.063,
          center - (size * ratio) / 2160,
          0.108,
          size,
          0.055,
          { align: 'center', ink: paper },
        )
        const h = Math.min(0.115, height * 0.86)
        heading(j, 0.215, center - h / 2, 0.72, h, 42)
      }
    })
  }
  layers.push(block('Footer-rule', 0.06, 0.91, 0.88, 0.002, mix(ink, paper, 0.7)))
  text('Footer', kit.name === neutral.name ? '' : kit.name.toUpperCase(), 0.06, 0.935, 0.55, 24, 0.045, {
    tracking: 2,
  })
  text('Type', kind!.toUpperCase(), 0.69, 0.935, 0.25, 24, 0.045, {
    align: 'right', tracking: 2, fr: ({Steps:'ÉTAPES',Workflow:'PROCESSUS',Data:'DONNÉES',Compare:'COMPARATIF'})[kind!],
  })
  return finish()
}
// Guided creation and pack previews share these layouts. Once a user
// changes the brief, never pair their words with unrelated sample text.
function frenchExample({ pack, kind, title, rows }: Design) {
  if(pack.name===editorial.name){
    const example=kind?presets[kind]:pack.copy.map(label=>({label,detail:''}))
    if(title===(kind?procedureNames[kind]:pack.title)&&example.length===rows.length&&
      rows.every((r,i)=>r.label===example[i].label&&r.detail===example[i].detail))return coastalFrench[kind??'Post']
    return
  }
  const fr = packFrench[pack.name]
  if (!fr || (kind && kind !== 'Steps')) return
  if (kind === 'Steps') {
    if (title !== pack.guide || rows.length !== pack.steps.length ||
        rows.some((r, i) => r.label !== pack.steps[i].label || r.detail !== pack.steps[i].detail)) return
    return { title: fr.guide, rows: fr.steps.map(([label, detail]) => ({ label, detail })) }
  }
  if (title !== pack.title || rows.length !== pack.copy.length ||
      rows.some((r, i) => r.label !== pack.copy[i] || r.detail)) return
  return { title: fr.title, rows: fr.copy.map((label) => ({ label, detail: '' })) }
}

export function materialize(input: Design, carousel: boolean): Project {
  const {kind,pack}=input
  const sample=coastalFrench[kind??'Post']
  const frenchDraft=pack.name===editorial.name&&!input.coverDetail&&input.title===sample.title&&
    input.rows.length===sample.rows.length&&input.rows.every((r,i)=>r.label===sample.rows[i].label&&r.detail===sample.rows[i].detail)
  if(frenchDraft)input={...input,title:kind?procedureNames[kind]:pack.title,
    rows:kind?presets[kind]:pack.copy.map(label=>({label,detail:''}))}
  const { title, format, rows } = input
  const french = input.coverDetail ? undefined : frenchExample(input)
  const slides =
    input.kind === 'Workflow'
      ? rows.map((r, i) => ({
          ...r,
          label: i === 0 ? r.label : (i === 1 ? 'Yes — ' : 'No — ') + r.label,
        }))
      : rows
  const translation=(j:number)=>{
    if(!j)return french?{label:french.title,detail:''}:undefined
    const row=(french?.rows??rows)[j-1]
    if(kind==='Workflow'&&j>1)return {...row,label:(j===2?'Oui — ':'Non — ')+row.label}
    return french?row:undefined
  }
  const pages = carousel
    ? [{ label: title, detail: input.coverDetail ?? '' }, ...slides].map((row, j) =>
        slide(input, j, row, translation(j)),
      )
    : [graphic(input, french)]
  if (input.picture && input.credit) {
    for (const lang of ['en', 'fr'] as const) pages[0][lang].caption += '\n\n' + input.credit
  }
  return { ...createProject(), ...(frenchDraft&&{locale:'fr' as const}), format, name: (frenchDraft?sample.title:title).trim().slice(0, 78) || 'Untitled design', pages }
}

// Store proofs and editable projects share the same layout functions and bundled assets.
export const packAssets = [
  'Carousel',
  'Infographic',
  'Square post',
  'Artwork',
  'Photo background',
  'Pattern background',
] as const
export type PackAsset = (typeof packAssets)[number]

export function packProject(pack: Collection, asset: PackAsset): Project {
  const kit = sampleBrand(pack)
  const format = asset === 'Square post' ? 'square' : asset === 'Artwork' ? 'story' : 'portrait'
  const input: Design = {
    title: pack.title,
    rows: pack.copy.map((label) => ({ label, detail: '' })),
    kit,
    pack,
    format,
    picture: '',
  }
  if (asset === 'Carousel') return materialize(input, true)
  if (asset === 'Infographic')
    return materialize({ ...input, title: pack.guide, rows: pack.steps, kind: 'Steps' }, false)

  const design: Project = { ...createProject(kit), format, name: pack.name + ' · ' + asset }
  if (asset === 'Photo background') {
    design.pages = [{ ...blankPage(kit), picture: shot(pack, 0), light: false, shade: 12 }]
    return design
  }
  const { ink, paper } = kit
  const pattern = asset === 'Pattern background'
  const post = asset === 'Square post'
  const title = pattern ? '' : post ? pack.title : pack.copy[0]
  const body = pattern ? '' : pack.copy[pack.copy.length - 1]
  const fr = pattern ? undefined : packFrench[pack.name]
  const { layers, mark, text, finish } = layout(
    input,
    title,
    body,
    pattern ? '' : pack.brand.toUpperCase(),
    post,
    fr && { label: post ? fr.title : fr.copy[0], detail: fr.copy.at(-1)! },
  )
  if (post) {
    const framed = [
      'Christian',
      'Business',
      'Technology',
      'Professional services',
      'Travel',
      'Events',
      'Wellness',
      'Education',
      'Arts',
    ].includes(pack.sector)
    if (framed) {
      layers.push({
        ...picture(shot(pack, 0), 0.51),
        x: 0.055,
        w: 0.89,
        y: 0.14,
        cropY: pack.sector === 'Technology' ? 0.42 : pack.images[0] === 4 ? 0.15 : 0.5,
      })
      mark(ink)
      text('Headline', title, 0.055, 0.69, 0.89, 103, 0.15, {
        field: 'title',
        ink,
        face: pack.sector === 'Technology' ? 'Inter' : 'CormorantGaramond',
        leading: 0.97,
      })
      text('Invitation', body, 0.055, 0.88, 0.89, 32, 0.08, { field: 'body', ink, bold: true })
    } else {
      layers.push({ ...picture(shot(pack, 0), 1), x: 0.54, w: 0.46 })
      text('Imprint', pack.brand.toUpperCase(), 0.055, 0.063, 0.43, 25, 0.085, {
        field: 'label',
        ink,
        tracking: 2,
      })
      layers.push(block('Rule', 0.055, 0.174, 0.425, 0.003, ink))
      text('Headline', title, 0.055, 0.29, 0.43, 120, 0.44, {
        field: 'title',
        ink,
        face: pack.sector === 'Technology' ? 'Inter' : 'CormorantGaramond',
        leading: 0.96,
      })
      text('Invitation', body, 0.055, 0.826, 0.42, 33, 0.115, { field: 'body', ink, bold: true })
    }
  } else {
    // The artwork is made of native, editable layers. Keep a quiet area for the headline.
    const motif = (
      {
        Technology: 'signal',
        Travel: 'peaks',
        Nonprofit: 'hills',
        Arts: 'vessel',
        Retail: 'tiles',
        'Real estate': 'windows',
        Hospitality: pack.images[0] === 1 ? 'arches' : 'tiles',
        Events: 'sunrise',
        Education: pack.images[1] === 7 ? 'windows' : 'tiles',
        Wellness: 'sunrise',
        'Professional services': 'arches',
      } as Record<string, string>
    )[pack.sector]
    const top = pattern ? 0.5 : 0.49
    const height = pattern ? 0.5 : 0.35
    const tone = (f: number) => mix(ink, paper, f)
    const motifs: Layer[] = []
    // Both frames have a drawing area close to 8:5. Work in these local
    // coordinates so the artwork also fits a text-free background.
    const cut = (
      id: string,
      x: number,
      y: number,
      w: number,
      h: number,
      light: number,
      angle = 0,
      oval = false,
    ) =>
      motifs.push({
        ...block(id, x / 1000, top + (y * height) / 625, w / 1000, (h * height) / 625, tone(light)),
        angle,
        kind: oval ? 'ellipse' : 'box',
      })
    if (pack.name === 'Sunday fellowship') {
      for (const centre of [220, 500, 780]) {
        const y = centre === 500 ? 48 : 154
        for (let i = 0; i < 2; i++) {
          const r = 122 - 20 * i
          const light = i === 0 ? 0.25 : centre === 500 ? 0.57 : 0.72
          cut('Arch-' + centre + i, centre - r, y + 20 * i, r * 2, r * 2, light, 0, true)
          cut('Pane-' + centre + i, centre - r, y + 122, r * 2, 430 - y - 20 * i, light)
        }
      }
      cut('Cross-upright', 484, 164, 32, 282, 0.99)
      cut('Cross-arms', 420, 254, 160, 32, 0.99)
      cut('Sill', 60, 555, 880, 20, 0.23)
    } else if (pack.name === 'Business briefing') {
      for (let i = 0; i < 5; i++) {
        const x = 116 + i * 160
        const h = [110, 204, 164, 285, 352][i]
        cut('Column-' + i, x, 556 - h, 128, h, 0.64 - i * 0.11)
        cut('Point-' + i, x + 42, 474 - h, 44, 44, 0.18, 0, true)
        cut('Inset-' + i, x + 52, 484 - h, 24, 24, 0.97, 0, true)
      }
      cut('Baseline', 72, 556, 856, 12, 0.12)
    } else if (pack.name === 'Campus life') {
      // The left and right sheets fan away from the gutter.
      for (const side of [-1, 1]) {
        const edge = side === -1 ? 'Left' : 'Right'
        for (let i = 0; i < 6; i++) {
          const size = 397 - i * 37
          const angle = ((12 + 7 * i) * Math.PI) / 180
          const x = 500 + side * ((Math.cos(angle) * size) / 2 + 9)
          const y = 335 - (Math.sin(angle) * size) / 2
          cut(
            edge + '-sheet-' + i,
            x - size / 2,
            y - 140,
            size,
            280,
            0.22 + i * 0.128,
            -side * (12 + 7 * i),
          )
        }
      }
      cut('Binding', 493, 336, 14, 160, 0.14)
      cut('Bookmark', 561, 263, 35, 220, 0.36)
    } else if (pack.name === 'Learning together') {
      // Two overlapping speech forms, with individually selectable lines.
      cut('Question', 68, 24, 560, 364, 0.9, 0, true)
      cut('Question-tail', 165, 296, 124, 110, 0.9, -20)
      for (let i = 0; i < 3; i++)
        cut('Question-line-' + i, 184, 138 + 49 * i, i === 2 ? 179 : 289, 15, 0.17)
      cut('Answer-edge', 354, 211, 588, 388, 0, 0, true)
      cut('Answer', 371, 229, 554, 352, 0.47, 0, true)
      cut('Answer-tail', 731, 473, 108, 94, 0.47, 22)
      for (let i = 0; i < 3; i++) cut('Pause-' + i, 521 + i * 100, 373, 51, 51, 0.95, 0, true)
    } else if (pack.name === 'Field to table') {
      // Porcelain rim, hand-set cutlery and a citrus garnish.
      for (const [i, d] of [560, 527, 504, 414, 389].entries())
        cut('Porcelain-' + i, 500 - d / 2, 312 - d / 2, d, d, [0.82, 0.25, 0.96, 0.71, 0.86][i], 0, true)
      cut('Fork', 134, 212, 24, 327, 0.85)
      cut('Shoulder', 103, 201, 86, 78, 0.85, 0, true)
      for (let i = 0; i < 4; i++) cut('Tine-' + i, 105 + i * 23, 94, 13, 144, 0.85)
      cut('Handle', 851, 273, 27, 266, 0.85)
      cut('Blade', 817, 85, 61, 253, 0.85, 0, true)
      cut('Spine', 847, 88, 31, 241, 0.85)
      cut('Rind', 371, 194, 250, 250, 0.31, 0, true)
      cut('Pith', 383, 206, 226, 226, 0.73, 0, true)
      for (let i = 0; i < 5; i++) cut('Slice-' + i, 392, 315, 208, 8, 0.97, i * 36)
      cut('Leaf', 538, 138, 130, 67, 0.12, -37, true)
    } else if (pack.name === 'Summit series') {
      // Concentric sound waves behind a suspended microphone.
      for (const [i, d] of [578, 547, 489, 473, 417, 400].entries())
        cut('Wave-' + i, 500 - d / 2, 300 - d / 2, d, d, i % 2 ? 0 : 0.17 + i * 0.052, 0, true)
      cut('Mount', 346, 186, 308, 308, 0.65, 0, true)
      cut('Mount-opening', 368, 165, 264, 303, 0, 0, true)
      cut('Stand', 488, 484, 24, 100, 0.85)
      cut('Base', 373, 570, 254, 22, 0.85)
      cut('Capsule-top', 400, 78, 200, 200, 0.93, 0, true)
      cut('Capsule-bottom', 400, 219, 200, 200, 0.93, 0, true)
      cut('Capsule', 400, 178, 200, 145, 0.93)
      for (let i = 0; i < 5; i++) cut('Vent-' + i, 394, 176 + 32 * i, 108, 12, 0.1)
    } else if (pack.name === 'Design practice') {
      // A measured floor plan with two rooms and a return stair.
      for (let i = 0; i < 6; i++) cut('Axis-' + i, 106 + 156 * i, 0, 10, 618, 0.16)
      for (let i = 0; i < 4; i++) cut('Datum-' + i, 53, 69 + 156 * i, 899, 2, 0.24)
      cut('Outer-wall', 106, 65, 788, 475, 0.93)
      cut('Interior', 128, 87, 744, 431, 0.08)
      cut('North-window', 192, 71, 243, 9, 0.35)
      cut('South-window', 161, 524, 155, 9, 0.35)
      cut('Entry', 463, 514, 119, 30, 0)
      cut('Partition', 569, 84, 18, 190, 0.93)
      cut('Return', 569, 384, 18, 143, 0.93)
      cut('Landing', 584, 269, 293, 16, 0.93)
      for (let i = 0; i < 8; i++) cut('Stair-' + i, 594 + 34 * i, 103, 19, 144, 0.17 + i * 0.081)
      cut('Island', 195, 142, 291, 93, 0.4)
      cut('Table', 265, 299, 156, 156, 0.74, 0, true)
      for (let i = 0; i < 4; i++) {
        const theta = (i * Math.PI) / 2
        cut(
          'Seat-' + i,
          302 + 109 * Math.sin(theta),
          360 - 109 * Math.cos(theta),
          82,
          34,
          0.39,
          (i % 2) * 90,
          true,
        )
      }
    } else if (motif === 'signal') {
      // A movable spectrum with a quieter mirrored reflection.
      for (let i = 0; i < 18; i++) {
        const h =
          (height * [12, 18, 28, 22, 46, 56, 34, 28, 42, 54, 68, 42, 35, 23, 32, 27, 15, 9][i]) / 100
        const x = 0.06 + 0.0495 * i,
          y = top + height * 0.7
        const color = mix('#83edf0', '#9999f6', i / 17)
        motifs.push(block('Signal-' + i, x, y - h, 0.036, h, color))
        motifs.push(block('Reflection-' + i, x, y + 0.006, 0.036, h * 0.32, color, 0.28))
      }
    } else if (motif === 'peaks') {
      for (let i = 0; i < 7; i++) {
        const x = 0.075 + 0.122 * i
        motifs.push({
          ...block(
            'Trail-' + i,
            x,
            top + height * [0.52, 0.35, 0.2, 0.31, 0.16, 0.29, 0.46][i],
            0.09,
            height * 0.52,
            tone(0.87 - i * 0.095),
          ),
          angle: i < 3 || i === 4 ? 26 : -26,
        })
      }
    } else if (motif === 'vessel') {
      for (let i = 0; i < 9; i++) {
        const w = [0.33, 0.29, 0.34, 0.51, 0.6, 0.64, 0.62, 0.55, 0.42][i]
        motifs.push({
          ...block(
            'Clay-' + i,
            0.5 - w / 2,
            top + i * height * 0.1,
            w,
            height * 0.097,
            tone(0.84 - i * 0.055),
          ),
          kind: 'ellipse',
        })
      }
    } else if (motif === 'sunrise') {
      for (let i = 0; i < 7; i++) {
        const w = 0.79 - i * 0.1,
          y = top + height * i * 0.13
        motifs.push({
          ...block(
            'Arc-' + i,
            0.5 - w / 2,
            y,
            w,
            w * (pattern ? 0.8 : 0.5625),
            tone(i % 2 ? 0 : 0.26 + i * 0.11),
          ),
          kind: 'ellipse',
        })
      }
      motifs.push(block('Horizon', 0, top + height * 0.94, 1, 0.2, ink))
    } else if (motif === 'windows') {
      for (let i = 0; i < 5; i++) {
        const x = 0.066 + i * 0.176
        motifs.push(block('Facade-' + i, x, top, 0.166, height * 0.96, tone(0.16 + i * 0.075)))
        motifs.push({
          ...block(
            'Light-' + i,
            x,
            top + height * (i % 2 ? 0 : 0.4),
            0.166,
            height * 0.55,
            tone(0.94 - i * 0.077),
          ),
          kind: 'ellipse',
        })
      }
    } else if (motif === 'hills') {
      // Sun over receding hills
      motifs.push({
        ...block('Sun', 0.58, top, 0.29, 0.29 * (pattern ? 0.8 : 0.5625), tone(0.95)),
        kind: 'ellipse',
      })
      for (let i = 0; i < 5; i++)
        motifs.push({
          ...block(
            'Ridge-' + i,
            i % 2 ? 0.3 : 0,
            top + height * (0.28 + i * 0.115),
            0.96,
            height * 1.12,
            tone(0.62 - i * 0.11),
          ),
          kind: 'ellipse',
        })
    } else if (motif === 'arches') {
      // Colonnade
      for (let i = 0; i < 7; i++) {
        const y = top + height * (6 - i) * 0.08
        const x = 0.05 + i * 0.13
        motifs.push({
          ...block('Arch-' + i, x, y, 0.12, 0.12 * (pattern ? 0.8 : 0.5625), tone(0.2 + i * 0.11)),
          kind: 'ellipse',
        })
        motifs.push(
          block(
            'Column-' + i,
            x,
            y + 0.06 * (pattern ? 0.8 : 0.5625),
            0.12,
            1 - y - 0.03,
            tone(0.2 + i * 0.11),
          ),
        )
      }
    } else {
      // Modular print
      for (let i = 0; i < 8; i++) {
        const y = top + (Math.floor(i / 4) * height) / 2
        motifs.push({
          ...block(
            'Tile-' + i,
            0.06 + (i % 4) * 0.22,
            y,
            0.218,
            height / 2 - 0.003,
            tone([0.54, 0.92, 0.2, 0.65][i % 4]),
          ),
          kind: [1, 3, 4, 6].includes(i) ? 'ellipse' : 'box',
        })
      }
    }
    for (const shape of motifs) layers.push({ ...shape, folderId: 'motif', folderName: 'Artwork' })
    if (!pattern) {
      layers.push(block('Foot', 0, 0.85, 1, 0.15, ink))
      mark(paper)
      text('Headline', title, 0.06, 0.17, 0.88, 154, 0.28, {
        field: 'title',
        ink: paper,
        face: pack.sector === 'Technology' ? 'Inter' : 'CormorantGaramond',
        leading: 0.96,
      })
      text('Invitation', body, 0.065, 0.899, 0.86, 41, 0.08, { field: 'body', ink: paper, bold: true })
    }
  }
  design.pages = [finish()]
  return design
}
