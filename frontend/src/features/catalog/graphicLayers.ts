import { formatInfo, id, type Format, type Locale, type Page } from '../projects/model.ts'
import { stack, type Layer } from '../layers/layers.ts'
import { contrast, mix, neutral } from '../brand/brand.ts'

export type GraphicField = {
  name: string
  en: string
  fr: string
  length: number
  max?: number
}
const field = (name: string, length: number, en: string, fr = en): GraphicField =>
  ({ name, length, en, fr })
const number = (name: string, example: string, max = 999999999): GraphicField =>
  ({ ...field(name, 12, example), max })

export const graphics = {
  'Progress bar': [
    field('Measure', 38, 'Annual goal reached', 'Objectif annuel atteint'),
    number('Percent', '72', 100),
  ],
  'Compare values': [
    field('Label 1', 16, 'North', 'Nord'), number('Value 1', '84'),
    field('Label 2', 16, 'Central', 'Centre'), number('Value 2', '59'),
    field('Label 3', 16, 'South', 'Sud'), number('Value 3', '36'),
  ],
  'Process steps': [
    field('Step 1', 20, 'Discover', 'Découvrir'),
    field('Step 2', 20, 'Design', 'Concevoir'),
    field('Step 3', 20, 'Deliver', 'Livrer'),
  ],
  'Key figure': [
    field('Figure', 12, '4,820', '4 820'),
    field('Label', 46, 'New members this year', 'Nouveaux membres cette année'),
  ],
  'Speaker title': [
    field('Name', 36, 'Afi Mensah'),
    field('Role', 56, 'Creative director', 'Directrice de création'),
  ],
  'Event details': [
    field('Event', 38, 'Open studio', 'Portes ouvertes'),
    field('Date', 19, '18 April', '18 avril'),
    field('Time', 18, '18:00 GMT'),
    field('Location', 36, 'Lomé, Togo'),
  ],
  'Call to action': [field('Action', 36, 'Reserve your place', 'Réservez votre place')],
  Quote: [
    field('Quote', 130, 'Make the first step small enough to take today.',
      'Commencez par une étape assez simple pour la franchir dès aujourd’hui.'),
    field('Attribution', 44, 'Afi Mensah'),
  ],
}
export type Graphic = keyof typeof graphics
export const graphicNames = Object.keys(graphics) as Graphic[]
export type GraphicStyle = {
  position: 'top' | 'middle' | 'bottom'
  theme: 'light' | 'dark'
  accent: string
}
export type GraphicData = Record<string, string>

export function graphicDefaults(name: Graphic, lang: Locale): GraphicData {
  return Object.fromEntries(graphics[name].map((f) => [f.name, f[lang]]))
}
export function graphicStyle(page: Page): GraphicStyle {
  return {
    theme: page.light ? 'dark' : 'light',
    position: 'bottom',
    accent: page.brand?.accent && page.brand.accent !== neutral.accent ? page.brand.accent : '#0b776f',
  }
}

export function graphicLimit(page: Page, added: number) {
  const available = 64 - stack(page).length
  return added > available
    ? 'This graphic needs ' + added + ' layers. Only ' + available + ' of 64 are available on this page.'
    : ''
}

function clean(name: Graphic, values: GraphicData) {
  const data: GraphicData = {}
  for (const f of graphics[name]) {
    const value = values[f.name]?.trim()
    if (!value) throw Error('Enter a value for ' + f.name + '.')
    if (f.max !== undefined) {
      if (!/^\d+(?:\.\d{1,2})?$/.test(value) || +value > f.max)
        throw Error(f.name + ' must be between 0 and ' + f.max + ' with up to two decimal places.')
      data[f.name] = String(+value)
    } else {
      if (value.length > f.length) throw Error(f.name + ' is limited to ' + f.length + ' characters.')
      data[f.name] = value.replace(/\s+/g, ' ')
    }
  }
  return data
}

// Text widths are in em. The editor supplies measurements from its own fonts.
// The fallback keeps the generator usable in non-browser project tooling.
type Measure = (s: string, face: string, bold: boolean) => number
const estimate: Measure = (s) => [...s].reduce((n, c) =>
  n + (/\s/.test(c) ? 0.32 : /[a-z0-9]/.test(c) ? 0.67 : 1.04), 0)

export function graphicLayers(
  name: Graphic,
  values: GraphicData,
  style: GraphicStyle,
  format: Format,
  measure: Measure = estimate,
): Layer[] {
  const data = clean(name, values)
  if (!/^#[0-9a-f]{6}$/i.test(style.accent)) throw Error('Choose a six-digit accent colour.')
  const [pw, ph] = formatInfo(format)
  const width = 1080, height = width * ph / pw
  const [cw, ch] = ({
    'Progress bar': [900, 176],
    'Compare values': [916, 252],
    'Process steps': [918, 186],
    'Key figure': [820, 206],
    'Speaker title': [772, 178],
    'Event details': [906, 192],
    'Call to action': [664, 128],
    Quote: [920, 266],
  } as const)[name]
  const inset = Math.min(86, height * 0.068)
  const scale = Math.min(1, (height - 2 * inset) / ch)
  const x0 = (width - cw * scale) / 2
  const y0 = style.position === 'top' ? inset
    : style.position === 'middle' ? (height - ch * scale) / 2 : height - inset - ch * scale
  const dark = style.theme === 'dark'
  const paper = dark ? '#192126' : '#faf9f5'
  const ink = dark ? '#faf9f6' : '#162125'
  const muted = mix(ink, paper, 0.22)
  const accent = style.accent
  const onAccent = contrast(accent, '#ffffff') > contrast(accent, '#101515') ? '#ffffff' : '#101515'
  const track = mix(paper, ink, 0.14)
  const folderId = id()
  const layers: Layer[] = []
  const add = (label: string, x: number, y: number, w: number, spec: Pick<Layer,'kind'> & Partial<Layer>) =>
    layers.push({
      id: id(), name: label, folderId, folderName: name, ...spec,
      x: (x0 + x * scale) / width, y: (y0 + y * scale) / height,
      w: Math.max(0.01, w * scale / width),
    })
  function panel(label: string, x: number, y: number, w: number, h: number, ink: string) {
    if (!w) return
    // Sub-minimum bars use coverage instead of exaggerating a tiny nonzero value.
    const opacity = Math.min(1, w * scale / (width * 0.01))
    add(label, x, y, w, { kind: 'box', ink, h: h * scale / height, ...(opacity < 1 ? { opacity } : {}) })
  }
  type TypeStyle = { colour?: string; align?: Layer['align']; regular?: boolean; serif?: boolean; lines?: number }
  function type(label: string, value: string, x: number, centre: number, w: number, size: number, opt: TypeStyle = {}) {
    const face = opt.serif ? 'LiberationSerif' : 'Inter'
    const bold = !opt.regular
    const lines = opt.lines ?? 1
    const leading = 1.14
    const length = (v: string) => measure(v, face, bold)
    // Break multi-line passages at word boundaries. Limit the measured line
    // widths so exported copy stays in the card even for long names and URLs.
    const rows: string[] = []
    for (const word of value.split(' ')) {
      const next = rows.length ? rows.at(-1) + ' ' + word : word
      if (rows.length && rows.length < lines && length(next) * size > w * 0.97)
        rows.push(word)
      else if (rows.length) rows[rows.length - 1] = next
      else rows.push(word)
    }
    const px = Math.min(size, w * 0.97 / Math.max(...rows.map(length)))
    const nominal = px * scale / Math.min(1, height / 1000)
    if (nominal < 8 || px < 12) throw Error('Shorten ' + label + ' to fit the graphic.')
    const text = rows.join('\n')
    add(label, x, centre - rows.length * leading * px / 2, w, {
      kind: 'text', en: text, fr: text, face, bold, leading,
      size: nominal, align: opt.align ?? 'left', ink: opt.colour ?? ink,
    })
  }

  panel('Panel', 0, 0, cw, ch, paper)
  switch (name) {
    case 'Progress bar':
      panel('Track', 44, 118, 812, 17, track)
      panel('Progress', 44, 118, 812 * +data.Percent / 100, 17, accent)
      type('Measure', data.Measure, 44, 64, 590, 36)
      type('Percent', data.Percent + '%', 642, 64, 214, 54, { align: 'right' })
      break
    case 'Compare values': {
      const max = Math.max(1e-9, ...[1, 2, 3].map((n) => +data['Value ' + n]))
      for (const n of [1, 2, 3]) {
        const y = 62 + 64 * (n - 1)
        const value = data['Value ' + n]
        panel('Track ' + n, 282, y - 9, 426, 18, track)
        panel('Bar ' + n, 282, y - 9, 426 * +value / max, 18, accent)
        type('Label ' + n, data['Label ' + n], 40, y, 223, 30)
        type('Value ' + n, value, 726, y, 150, 32, { align: 'right' })
      }
      break
    }
    case 'Process steps':
      for (const n of [1, 2, 3]) {
        const x = 40 + (n - 1) * 284
        panel('Marker ' + n, x, 32, 66, 57, accent)
        if (n < 3) panel('Connector ' + n, x + 85, 59, 180, 3, track)
        type('Number ' + n, '0' + n, x, 60, 66, 28, { align: 'center', colour: onAccent })
        type('Step ' + n, data['Step ' + n], x, 130, 267, 33)
      }
      break
    case 'Key figure':
      panel('Divider', 356, 38, 11, 130, accent)
      type('Figure', data.Figure, 30, 103, 296, 92, { align: 'center' })
      type('Label', data.Label, 404, 103, 376, 36, { lines: 3 })
      break
    case 'Speaker title':
      panel('Accent', 0, 0, 16, ch, accent)
      type('Name', data.Name, 56, 65, 666, 50)
      type('Role', data.Role, 56, 125, 666, 30, { colour: muted, regular: true })
      break
    case 'Event details':
      panel('Date block', 0, 0, 267, ch, accent)
      type('Date', data.Date, 17, 72, 233, 42, { colour: onAccent, align: 'center' })
      type('Time', data.Time, 17, 125, 233, 26, { colour: onAccent, align: 'center', regular: true })
      type('Event', data.Event, 309, 70, 558, 45)
      type('Location', data.Location, 309, 128, 558, 30, { colour: muted, regular: true })
      break
    case 'Call to action':
      panel('Action block', 542, 0, 122, ch, accent)
      type('Arrow', '→', 542, 60, 122, 58, { align: 'center', colour: onAccent })
      type('Action', data.Action, 38, 64, 470, 40)
      break
    case 'Quote':
      panel('Rule', 44, 48, 11, 168, accent)
      type('Quote', data.Quote, 99, 104, 764, 43, { lines: 3, regular: true, serif: true })
      type('Attribution', data.Attribution, 99, 212, 764, 25, { colour: muted })
      break
  }
  return layers
}
