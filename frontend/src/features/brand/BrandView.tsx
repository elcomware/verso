import { KitFonts, KitPhotography } from './KitMedia'
import {useOperation} from '../../ui/useOperation'
import {kitShelf,type KitEntry} from './kitShelf'
import {NewKit,Palette,ApplyKit} from './KitDialogs'
import {kitFile,kitCatalog} from './portableKit'
import {packExtension} from '../../ports/nativeFiles'
import { useTemplateColours } from './TemplateColours'
import { pageColours } from './templatePalette'
import { brandFormat, isBrandFormat } from '../projects/fileFormats.ts'
import { FontPicker, ReattachFont, useLocalFaces } from '../typography/FontPicker'
import { validFace, type Face } from '../typography/faces'
import { fontAvailable, fontLabel, renderFace } from '../typography/localFonts'
import { BrandSeries, validSeries, type Series } from './BrandSeries'
import { ColourSpectrum } from '../../ui/ColourSpectrum'
import { usePolicy } from '../../app/Policy'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Ellipsis,
  Maximize2,
  Pencil,
  Plus,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { neutral, withBrand, brandLocked, contrast, mix, validBrand, type Brand } from './brand'
import { type Layer, stack } from '../layers/layers'
import { blankPage, createProject, id, type Project, type Page } from '../projects/model'
import { approach } from '../creative/flow'
import { badgeShape, numberLabel } from '../creative/parts'
import type { KitData } from './Kits'
import { saveBlob } from '../../adapters/platform'
import { photo } from '../rendering/render'
import { compose } from '../rendering/scene'
import { Preview } from '../rendering/Preview'
import { Dialog } from '../../ui/UI'
import { covers } from '../catalog/Art'
import { maison } from '../catalog/catalog'
import './brandview.css'

type Props = {
  rows?: import('../projects/model').Summary[]
  teamName?:string
  editTarget?:import('../projects/project').EditTarget
  incoming?:File
  kits: KitData
  open: (p: Project) => void
  p: Project
  workspace: string
  notify: (msg: string) => void
  openTool: () => void
}
type Panel = 'Brand assets' | 'Usage rules' | 'Voice & copy' | 'Permissions'
type Modal =
  | 'options'
  | 'name'
  | 'theme'
  | 'apply'
  | 'pages'
  | 'share'
  | 'logo'
  | 'colour'
  | 'font'
  | 'review'
  | 'zoom'
  | 'import'
  | null
type Swatch = { name: string; hex: string; role?: 'accent' | 'ink' | 'paper' }
type TypeStyle = { name: string; face: Face; bold: boolean; example: string }
export type Kit = {
  photos?: string[]
  brand: Brand
  series?: Series[]
  wordmark: string
  variations: string[]
  colors: Swatch[]
  styles: TypeStyle[]
  rules: string
  tone: string
  rights: string
}
const panels: Panel[] = ['Brand assets', 'Usage rules', 'Voice & copy', 'Permissions']
const logos = ['Primary', 'Reversed', 'Monogram']
const cssHex = /^#[0-9a-f]{6}$/i
const spacer = <span className="spacer" />
function fromBrand(b?: Brand | null): Kit {
  const sample = !b
  const brand = b || maison
  return {
    brand,
    series: undefined,
    wordmark: sample ? 'ORA' : brand.name,
    variations: ['', ''],
    colors: [
      { name: 'Ink', hex: brand.ink, role: 'ink' },
      { name: sample ? 'Vermilion' : 'Accent', hex: brand.accent, role: 'accent' },
      ...(sample
        ? [
            { name: 'Sand', hex: '#E2C6A4' },
            { name: 'Sea blue', hex: '#729DB9' },
          ]
        : []),
      { name: sample ? 'Porcelain' : 'Paper', hex: brand.paper, role: 'paper' },
    ],
    styles: [
      {
        name: 'Display title',
        face: sample ? 'CormorantGaramond' : (brand.heading ?? brand.font),
        bold: false,
        example: 'Discover',
      },
      { name: 'Body', face: sample ? 'DM' : brand.font, bold: false, example: 'Ask the team' },
      { name: 'Label', face: sample ? 'DM' : brand.font, bold: true, example: 'OUR APPROACH' },
    ],
    rules: sample
      ? 'Use the primary wordmark on dark backgrounds and the reversed version on light surfaces. Leave a clear margin around the logo.'
      : '',
    tone: sample ? 'Keep copy calm, concise and specific. Name the fabric, place or time of day.' : '',
    rights: '',
  }
}
function validProfile(k: Kit) {
  return (
    k &&
    validBrand(k.brand) &&
    (k.photos===undefined || (Array.isArray(k.photos) && k.photos.length<=12 &&
      new Set(k.photos).size===k.photos.length && k.photos.every(id=>typeof id==='string' && id.length<=160))) &&
    (k.series === undefined || validSeries(k.series)) &&
    k.brand.logo.length <= 600000 &&
    [k.wordmark, k.rules, k.tone, k.rights].every((v) => typeof v === 'string' && v.length <= 3000) &&
    k.wordmark.length <= 80 &&
    Array.isArray(k.variations) &&
    k.variations.length === 2 &&
    k.variations.every(
      (v) =>
        typeof v === 'string' &&
        v.length <= 600000 &&
        (!v || /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(v)),
    ) &&
    Array.isArray(k.styles) &&
    k.styles.length >= 3 &&
    k.styles.length <= 12 &&
    k.styles.every(
      (s) =>
        s &&
        validFace(s.face) &&
        typeof s.name === 'string' &&
        s.name.length <= 40 &&
        typeof s.example === 'string' &&
        s.example.length <= 80 &&
        typeof s.bold === 'boolean',
    ) &&
    Array.isArray(k.colors) &&
    k.colors.length >= 3 &&
    k.colors.length <= 16 &&
    k.colors.every(
      (c) =>
        c &&
        cssHex.test(c.hex) &&
        typeof c.name === 'string' &&
        c.name.length <= 40 &&
        (!c.role || ['ink', 'accent', 'paper'].includes(c.role)),
    ) &&
    (['ink', 'accent', 'paper'] as const).every(
      (role) => k.colors.filter(c => c.role === role).length === 1 &&
        k.colors.find(c => c.role === role)?.hex === k.brand[role],
    )
  )
}
function retrieve(key: string, b: Brand | null): Kit {
  if (key && b)
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (validProfile(saved) && Object.keys(b).every((k) => saved.brand[k] === b[k as keyof Brand]))
        return saved
    } catch {}
  return fromBrand(b)
}
// Use the free process artwork for both the live proof and its editable copy.
function brandProof(kit: Kit, fr: boolean): Project {
  const { brand, wordmark, styles } = kit
  const pages = approach.map(({label, note, symbol}, index) => {
    const page = blankPage(brand)
    page.light = index % 2 === 0
    page.fill = page.light ? brand.paper : brand.ink
    const ink = page.light ? brand.ink : brand.paper
    const number = numberLabel(index + 1)
    for (const j of [0, 1] as const) {
      const copy = page[j ? 'fr' : 'en']
      copy.label = j ? 'NOTRE MÉTHODE' : 'OUR APPROACH'
      copy.title = label[j]
      copy.body = note[j]
      copy.caption = [label[j],note[j]].join('\n\n')
      copy.alt = [wordmark, number, label[j],note[j]].join(' · ')
    }
    page.layers = [
      brand.logo ? { id:'wordmark', name:'Logo', kind:'brand', x:.08, y:.055, w:.26 }
        : { id:'wordmark', name:'Wordmark', kind:'text', en:wordmark, fr:wordmark, ink,
            x:.08, y:.068, w:.68, size:Math.min(44, Math.max(15, 770 / wordmark.length)),
            face:styles[2].face, bold:styles[2].bold },
      { id:id(), name:'Page', kind:'text', en:number, fr:number, ink, face:styles[2].face,
        x:.78, y:.068, w:.14, size:38, bold:styles[2].bold, align:'right' },
      badgeShape(id(), {x:.08, y:.164, w:.84, h:.003}, brand.accent, 0),
      badgeShape(id(), {x:.08, y:.232, w:.298, h:.2384}, mix(page.fill,brand.accent,.2), 50),
      { id:id(), name:'Icon', kind:'element', elementId:symbol, x:.139, y:.2792, w:.18, h:.144, ink },
      { id:id(), kind:'text', field:'label', x:.08, y:.557, w:.84, size:27, tracking:3 },
      { id:id(), kind:'text', field:'title', x:.075, y:.621, w:.86, size:112, leading:1.05 },
      { id:id(), kind:'text', field:'body', x:.08, y:.775, w:.84, size:45, leading:1.25 },
      badgeShape(id(), {x:.08, y:.95, w:.84*(index+1)/approach.length, h:.009},brand.accent,50),
    ]
    return page
  })
  return { ...createProject(brand), pages, locale:fr?'fr':'en', contentType:'carousel',
    name:fr?'Notre méthode':'How we work' }
}
function proof(page: Page, kit: Kit) {
  if (brandLocked(page)) return page
  const { brand: b, styles, wordmark } = kit
  const palette=pageColours(page,b)
  const base = withBrand(palette, b)
  // These templates have dark and light areas on the same page. A single
  // foreground applied to every text field would hide text on the panels.
  if(page.layers?.some(l=>l.decoration||l.id==='process-mark'))return base
  const sample = covers.includes(page.edition ?? '') || page.brand?.name === maison.name
  const fill = page.light ? b.ink : b.paper
  const plain = sample && page.edition === 'final'
  // A title edited by the creator is copy, even on the sample's closing page.
  const replacesTitle = plain && page.en.title === 'ORA' && page.fr.title === 'ORA'
  const layers = stack(base).map((item): Layer => {
    const l = { ...item }
    if (plain && l.field === 'footer') {
      l.x = 0.08
      l.w = 0.84
      l.align = 'center'
    }
    if (l.id === 'paper' && plain) l.ink = b.accent
    if (l.id === 'wordmark' && sample) {
      if (b.logo) return { id: 'wordmark', name: 'Logo', kind: 'brand', x: l.x, y: l.y, w: 0.24 }
      l.en = l.fr = wordmark
      l.name = 'Wordmark'
      l.ink = fill
      l.size = Math.min(67, Math.floor(493 / Math.max(1, wordmark.length)))
      l.size = Math.max(14, l.size)
      l.tracking = -0.5
    }
    if (l.field) {
      const style = styles[l.field === 'title' ? 0 : l.field === 'body' ? 1 : 2]
      l.face = style.face
      l.bold = style.bold
      l.ink = fill
      if (l.field === 'title' && plain) {
        if (replacesTitle) {
          l.runs = undefined
          l.size = Math.max(15, Math.min(335, Math.floor(1070 / Math.max(1, wordmark.length))))
        }
        l.tracking = -1
        l.align = 'center'
        l.ink = contrast(b.accent, b.ink) > contrast(b.accent, b.paper) ? b.ink : b.paper
      }
    }
    return l
  })
  if (b.logo && !layers.some((l) => l.kind === 'brand')) {
    let logoId = 'kit-logo'
    while (layers.some((l) => l.id === logoId)) logoId += '1'
    layers.push({ id: logoId, name: 'Logo', kind: 'brand', x: 0.065, y: 0.048, w: 0.22 })
  }
  base.layers = layers
  if (replacesTitle) {
    base.en = { ...base.en, title: wordmark }
    base.fr = { ...base.fr, title: wordmark }
  }
  return base
}
function apply(kit: Kit, source: Project, preserve: boolean, selection?: Set<string>): Project {
  return {
    ...source,
    id: id(),
    revision: 0,
    updated: new Date().toISOString(),
    name: (source.name + ' · ' + kit.brand.name).slice(0, 80),
    pages: source.pages.map((page) => {
      if (brandLocked(page) || (preserve && page.ownTheme) || (selection && !selection.has(page.id))) return page
      const custom = selection && selection.size < source.pages.length
      return { ...proof(page, kit), ownTheme: custom || undefined }
    }),
  }
}
function PagePicker({
  source, kit, preserve, toggle, back, start,
}: {
  source: Project
  kit: Kit
  preserve: boolean
  toggle: (value: boolean) => void
  back: () => void
  start: (selection: Set<string>) => void
}) {
  const [selected, setSelected] = useState(() => new Set<string>())
  const pages = useMemo(() => source.pages.map((page) => proof(page, kit)), [source, kit])
  const eligible = source.pages.filter((page) => !brandLocked(page) && (!preserve || !page.ownTheme))
  const chosen = new Set(eligible.filter((page) => selected.has(page.id)).map((page) => page.id))
  const all = chosen.size === eligible.length && eligible.length > 0
  return (
    <div className="bv-picker">
      <div className="bv-picker-tools">
        <b title={source.name}>{source.name}</b>
        <button
          className="bv-link"
          disabled={!eligible.length}
          onClick={() => setSelected(new Set(all ? [] : eligible.map((page) => page.id)))}
        >
          {all ? 'Clear selection' : 'Select all'}
        </button>
      </div>
      {source.pages.some((page) => page.ownTheme) && (
        <label className="bv-keep">
          <input type="checkbox" checked={preserve} onChange={(event) => toggle(event.target.checked)} />
          Keep pages with custom themes
        </label>
      )}
      <div className="bv-picker-grid" role="group" aria-label="Pages to style">
        {source.pages.map((page, i) => {
          const active = chosen.has(page.id)
          const locked = brandLocked(page) || (preserve && page.ownTheme)
          return (
            <button
              key={page.id}
              aria-label={'Page ' + (i + 1) + (locked ? ' · protected' : '')}
              aria-pressed={active}
              disabled={locked}
              onClick={() => {
                const next = new Set(chosen)
                if (active) next.delete(page.id)
                else next.add(page.id)
                setSelected(next)
              }}
            >
              <span className="bv-page-proof">
                <Preview p={active ? pages[i] : page} format={source.format} lang={source.locale} scale={0.14} />
              </span>
              <span>
                <b>Page {i + 1}</b>
                {locked ? <ShieldCheck aria-hidden /> : <i>{active && <Check aria-hidden />}</i>}
              </span>
            </button>
          )
        })}
      </div>
      <div className="bv-picker-foot">
        <button className="sb" onClick={back}><ChevronLeft /> Back</button>
        <button className="sb dark" disabled={!chosen.size} onClick={() => start(chosen)}>
          {chosen.size ? 'Apply to ' + chosen.size + (chosen.size === 1 ? ' page' : ' pages') : 'Select pages'}
        </button>
      </div>
    </div>
  )
}
export function BrandView(props: Props) {
  return <BrandWorkspace key={props.workspace} {...props} />
}
function BrandWorkspace({rows=[],teamName,editTarget,incoming,kits, p, open, workspace, notify, openTool }: Props) {
  const rights = usePolicy()
  const defaults=useTemplateColours()
  const {fr} = rights
  const key = workspace ? 'studio-brand-palette-v1-' + workspace : ''
  const [kit, set] = useState(() => retrieve(key, kits.data.brand)),
    [sample, markSample] = useState(!kits.data.brand),
    [dirty, markDirty] = useState(false)
  const [panel, tab] = useState<Panel>('Brand assets'),
    [index, select] = useState(0),
    [modal, show] = useState<Modal>(null)
  const [pageSource, setPageSource] = useState<Project | null>(null)
  const [problem, report] = useState(''),
    [busy, wait] = useState(false),
    [preserve, toggle] = useState(true)
  const [editing, edit] = useState(0),
    [word, inputWord] = useState(''),
    [name, inputName] = useState(''),
    [colour, inputColour] = useState<Swatch>({ name: '', hex: '#000000' }),
    [font, inputFont] = useState<TypeStyle>(kit.styles[0])
  const b = kit.brand
  const t=(en:string,french:string)=>fr?french:en
  const [entry,chooseEntry]=useState<KitEntry>()
  const [shelf,updateShelf]=useState<KitEntry[]>([])
  const [editor,editKit]=useState<'new'|'palette'|'target'>()
  const [kitError,kitWarning]=useState('')
  const canSave=rights.can('assets.write')&&rights.can('assets.read')
  const beginKit=useOperation(workspace,canSave)
  useEffect(()=>{
    const guard=beginKit()
    if(!workspace||!rights.can('assets.read'))return
    kitShelf(workspace,validProfile).then(rows=>{guard();updateShelf(rows)}).catch(e=>{
      if(e?.name!=='AbortError')report(t('Cannot read saved kits.','Lecture des kits impossible.'))
    })
  },[workspace,canSave,rights.can('assets.read')])
  function selectEntry(next?:KitEntry){
    if(dirty||busy)return
    chooseEntry(next)
    set(next?.kit??retrieve(key,kits.data.brand))
    markSample(!next&&!kits.data.brand)
    select(0);tab('Brand assets');report('')
  }
  function manage(view?:typeof editor){
    if(!busy){kitWarning('');editKit(view)}
  }
  async function saveEntry(next:Kit,previous?:KitEntry){
    if(busy||!canSave)return
    const guard=beginKit()
    wait(true)
    try{
      const rows=await kitShelf(workspace,validProfile,{kit:next,previous,guard})
      guard()
      updateShelf(rows);chooseEntry(rows[0]);set(next);markDirty(false);markSample(false)
      select(0);tab('Brand assets');editKit(undefined);kitWarning('');report('')
    }catch(e){
      if((e as Error)?.name==='AbortError')return
      const message=(e as Error)?.message==='Duplicate'?t('Choose another kit name.','Choisissez un autre nom.'):t('Kit not saved. Check storage and reopen the latest version.','Kit non enregistré. Vérifiez le stockage et rouvrez la dernière version.')
      if(editor)kitWarning(message);else report(message)
    }finally{wait(false)}
  }
  useLocalFaces()
  const missingFonts = [...new Set([b.font, b.heading ?? b.font, ...kit.styles.map(s => s.face)])]
    .filter(face => !fontAvailable(face))
  useEffect(() => {
    if (!dirty&&!entry) {
      set(retrieve(key, kits.data.brand))
      markSample(!kits.data.brand)
    }
  }, [kits.data.brand, key])
  useEffect(()=>{if(incoming)void importFile(incoming)},[incoming])
  const campaign = useMemo(() => brandProof(kit,fr),[kit,fr])
  const preview = useMemo(() => apply(kit, campaign, false), [campaign,kit])
  const canUseProof = rights.can('projects.write') && rights.can('assets.read') &&
    rights.enabled('tool.templates') && rights.enabled('tool.graphics') && campaign.pages.length <= rights.pages
  const conflicts = preview.pages.filter(pg => compose(pg, preview.format, preview.locale).overflow).length
  function problemOf(e: unknown) {
    report(e instanceof Error ? e.message : 'Unable to update this kit.')
  }
  function launch(m: Modal) {
    show(m)
    report('')
  }
  function close() {
    launch(null)
  }
  function patch(next: Partial<Kit>) {
    set((old) => ({ ...old, ...next }))
    markDirty(true)
    markSample(false)
    close()
  }
  async function save() {
    if (!validProfile(kit)) return report('Review the brand name, artwork and colour values.')
    wait(true)
    try {
      await kits.save({ brand: b })
      defaults.setEnabled(true)
      markDirty(false)
      markSample(false)
      close()
      if (!key) return notify('Default saved. Export the kit to retain its extended styles.')
      try {
        localStorage.setItem(key, JSON.stringify(kit))
        notify('Brand saved. Extended styles are stored on this device.')
      } catch {
        notify('Default saved. Local storage is full. Export the kit to keep its extended styles.')
      }
    } catch (e) {
      problemOf(e)
    } finally {
      wait(false)
    }
  }
  async function clear() {
    wait(true)
    try {
      await kits.save({ brand: null })
      defaults.setEnabled(false)
      if (key) localStorage.removeItem(key)
      chooseEntry(undefined)
      set(fromBrand())
      markSample(true)
      markDirty(false)
      close()
      notify('Neutral defaults restored. The example kit is available for preview.')
    } catch (e) {
      problemOf(e)
    } finally {
      wait(false)
    }
  }
  async function download(full: boolean) {
    const data = full
      ? { format: brandFormat, brand: b, profile: { ...kit, photos:undefined, rights: allowNotes ? kit.rights : '' } }
      : { format: brandFormat, brand: b }
    try {
      const status = await saveBlob(
        await kitFile(data),
        (full?'verso-kit':'verso-brand')+packExtension,
      )
      close()
      if (full) includeNotes(false)
      if (status !== 'cancelled') notify('Kit exported.')
    } catch (e) {
      problemOf(e)
    }
  }
  async function importFile(file?: File) {
    if (!file) return
    wait(true)
    try {
      if (file.size > 3000000) throw Error('Use a brand file up to 3 MB.')
      const data = await kitCatalog(file,'brand')
      if (!isBrandFormat(data?.format) || !validBrand(data.brand))
        throw Error('Select a valid Verso brand file.')
      const k: Kit = data.profile || fromBrand(data.brand)
      if (!validProfile(k) || k.photos!==undefined || !k.wordmark.trim() ||
          !(['name','logo','accent','ink','paper','heading','font'] as const).every(key => k.brand[key] === data.brand[key]))
        throw Error('The brand file contains unsupported values.')
      for (const logo of [k.brand.logo, ...k.variations]) {
        if (!logo) continue
        const img = new Image()
        img.src = logo
        await img.decode()
        if (img.width > 640 || img.height > 640) throw Error('Logo dimensions exceed 640 pixels.')
      }
      // A new kit replaces the entire profile, including any previous local templates.
      chooseEntry(undefined)
      set(k)
      markDirty(true)
      markSample(false)
      includeNotes(false)
      tab('Brand assets')
      close()
    } catch (e) {
      problemOf(e)
    } finally {
      wait(false)
    }
  }

  function rename() {
    inputName(b.name)
    inputWord(kit.wordmark)
    launch('name')
  }
  function editColour(j: number) {
    edit(j)
    inputColour(kit.colors[j] || { name: '', hex: b.accent })
    launch('colour')
  }
  function editType(j: number) {
    edit(j)
    inputFont(kit.styles[j] || { name: '', face: 'Inter', example: 'New text style', bold: false })
    launch('font')
  }
  function chooseLogo(j: number) {
    edit(j)
    launch('logo')
  }
  function logoAt(j: number) {
    return !j ? b.logo : kit.variations[j - 1]
  }
  function setLogo(url: string) {
    if (!editing) patch({ brand: { ...b, logo: url } })
    else patch({ variations: kit.variations.map((v, j) => (j + 1 === editing ? url : v)) })
  }
  async function upload(file?: File) {
    if (!file) return
    wait(true)
    try {
      const url = await photo(file, true)
      if (url.length > 600000) throw Error('Choose a logo smaller than 600 kB.')
      setLogo(url)
    } catch (e) {
      problemOf(e)
    } finally {
      wait(false)
    }
  }
  function saveColour() {
    const colors = kit.colors.slice()
    const { name, hex, role } = colour
    colors[editing] = { name: name.trim(), hex: hex.toUpperCase(), role }
    patch({ colors, brand: role ? { ...b, [role]: hex.toUpperCase() } : b })
  }
  function saveFont() {
    const styles = kit.styles.slice()
    styles[editing] = { ...font, name: font.name.trim() }
    patch({ styles, brand: { ...b, heading: styles[0].face, font: styles[1].face } })
  }
  function start(source: Project, selection?: Set<string>) {
    const proj = apply(kit, source, preserve, selection)
    if (proj.pages.every((page, i) => page === source.pages[i]))
      return report(source.pages.some(brandLocked)
        ? source.locale === 'fr' ? 'Les pages avec des éléments de marque verrouillés restent inchangées.' : 'Pages with locked brand elements stay unchanged.'
        : 'All pages have custom themes. Turn off protection to include them.')
    if (proj.pages.some((pg) => (pg.layers?.length ?? 0) > 64))
      return report('Remove a layer before adding the logo to this design.')
    if (new Blob([JSON.stringify(proj)]).size > 16 * 1024 * 1024)
      return report('Choose a smaller logo or fewer pages to fit this project.')
    close()
    open(proj)
  }
  const target = (source: Project, label: string) => (
    <div className="bv-target">
      <button className="sb" onClick={() => start(source)}>
        <span>{label}</span>
        <ArrowRight />
      </button>
      {source.pages.length > 1 && (
        <button
          className="sb"
          aria-label={'Choose pages in ' + label}
          onClick={() => {
            setPageSource(source)
            launch('pages')
          }}
        >
          Choose pages
        </button>
      )}
    </div>
  )
  const header = (
    <div className="sx bv-heading">
      <div className="sx bv-id">
        <button data-access="action.brand.edit_kit_name" className="bv-name" onClick={rename} aria-label="Edit kit name">
          <h1>{b.name}</h1>
          <ChevronDown />
        </button>
        <span className="bv-badge">{sample ? 'Example kit' : dirty ? 'Unsaved' : 'My kit'}</span>
        {spacer}
        <button data-access="action.brand.kit_settings" className="sb bv-more" aria-label="Kit settings" onClick={() => launch('options')}>
          <Ellipsis />
        </button>
      </div>
      <div className="sx bv-actions">
        {rights.can('assets.write')&&<button className="sb" onClick={() => launch('theme')}>
          {dirty&&!entry ? (fr?'Enregistrer le kit':'Save kit') : (fr?'Définir par défaut':'Make default')}
        </button>}
        {canSave&&entry&&dirty&&<button className="sb" onClick={()=>void saveEntry(kit,entry)}>{t('Save kit','Enregistrer le kit')}</button>}
        <button data-access="action.brand.preview_the_kit" className="sb bv-show" onClick={() => launch('zoom')} aria-label="Preview the kit">
          <Eye />
        </button>
        <button data-access="action.brand.share_kit" className="sb bv-share" aria-label="Share kit" onClick={() => launch('share')}>
          <Share2 />
          <span>Share kit</span>
        </button>
        <button className="sb dark" onClick={() => launch('apply')}>
          Apply to design
          <ChevronDown />
        </button>
      </div>
    </div>
  )
  const display = (j: number) => {
    const src = logoAt(j),
      icon = j === 2
    const mark = icon ? Array.from(kit.wordmark)[0] : kit.wordmark
    const fg =
      j === 0
        ? b.paper
        : j === 1
          ? b.ink
          : contrast(b.accent, b.ink) > contrast(b.accent, b.paper)
            ? b.ink
            : b.paper
    return (
      <div className="bv-proof" style={{ background: [b.ink, b.paper, b.accent][j], color: fg }}>
        {src ? (
          <img src={src} alt={logos[j]} />
        ) : (
          <span
            style={{
              fontStyle: icon ? 'italic' : 'normal',
              fontSize: icon ? 'min(70px, 75cqw)' : 'min(68px,' + Math.max(4, Math.round(120 / kit.wordmark.length)) + 'cqw)',
            }}
          >
            {mark}
          </span>
        )}
      </div>
    )
  }
  const assets = (
    <div className="bv-assets">
      <section>
        <div className="sx">
          <h2>Logos</h2>
          {spacer}
          <button data-access="action.brand.add_logo" className="bv-link" onClick={() => chooseLogo(0)}>
            Add logo
            <Plus />
          </button>
        </div>
        <div className="bv-logos">
          {logos.map((name, j) => (
            <button onClick={() => chooseLogo(j)} key={name} aria-label={'Edit ' + name + ' logo'}>
              {display(j)}
              <span className="sx">
                <b>{name}</b>
                {spacer}
                <Ellipsis />
              </span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <div className="sx">
          <h2>{t('Colour palette','Palette')}</h2>
          {spacer}
          {canSave&&<button className="bv-link" onClick={()=>manage('palette')}>{t('Edit palette','Modifier la palette')}</button>}
          <button data-access="action.brand.add_colour"
            className="bv-link"
            onClick={() => editColour(kit.colors.length)}
            disabled={kit.colors.length >= 16}
          >
            Add colour
            <Plus />
          </button>
        </div>
        {kits.data.brand&&!entry&&!dirty&&<label className="kit-check">
          <input data-access="tool.brandColours" type="checkbox" checked={defaults.enabled} onChange={e=>defaults.setEnabled(e.target.checked)}/>
          {fr?'Utiliser les couleurs de marque par défaut':'Use brand colours by default'}
        </label>}
        <div className="bv-swatches">
          {kit.colors.map((color, j) => (
            <button key={j} onClick={() => editColour(j)} aria-label={'Edit ' + color.name}>
              <span
                style={{
                  background: color.hex,
                  color: contrast(color.hex, '#ffffff') > 3 ? 'white' : 'black',
                  outlineColor: color.hex,
                }}
                className={color.role === 'accent' ? 'bv-accent' : ''}
              >
                {color.role === 'accent' && <Check />}
              </span>
              <b>{color.name}</b>
              <small>{color.hex}</small>
            </button>
          ))}
        </div>
      </section>
      <section>
        <div className="sx">
          <h2>{t('Typography','Typographie')}</h2>
          {spacer}
          {canSave&&<KitFonts key={entry?.id??'default'} kit={kit} patch={patch}/>}
          <button data-access="action.brand.add_style"
            className="bv-link"
            onClick={() => editType(kit.styles.length)}
            disabled={kit.styles.length >= 12}
          >
            Add style
            <Plus />
          </button>
        </div>
        {missingFonts.length > 0 && <div className="sf-missing" role="status">
          {fr ? 'Inter remplace provisoirement les polices manquantes.' :
            'Inter temporarily replaces missing fonts.'}
          {missingFonts.map(face => <ReattachFont key={face} face={face} />)}
        </div>}
        <div className="bv-typography">
          {kit.styles.map((style, j) => (
            <button key={j} onClick={() => editType(j)} aria-label={'Edit ' + style.name}>
              <div>
                <small>{style.name}</small>
                <b>{fontLabel(style.face, fr)}</b>
              </div>
              <span style={{ fontFamily: renderFace(style.face), fontWeight: style.bold ? 700 : 400 }}>
                {!j && style.example === 'Coastal Forms' ? (
                  <>
                    Coastal <i>Forms</i>
                  </>
                ) : (
                  style.example
                )}
              </span>
              <code>{style.bold ? 'Bold' : j === 0 ? 'Regular / Italic' : 'Regular'}</code>
              <Pencil />
            </button>
          ))}
        </div>
      </section>
      {rights.can('assets.read')&&<KitPhotography key={entry?.id??'default'} kit={kit} patch={patch} workspace={workspace}/>}
    </div>
  )
  const notes = panel === 'Usage rules' ? 'rules' : panel === 'Voice & copy' ? 'tone' : 'rights'
  const [allowNotes, includeNotes] = useState(false)
  const notesForm = (
    <div className="bv-form">
      <h2>{panel}</h2>
      <p>
        {notes === 'rules'
          ? 'Record how colours, typography and logo variants should be used.'
          : notes === 'tone'
            ? 'Document the tone, phrases and editorial conventions that belong to this brand.'
            : 'Keep a record of asset licences, permissions and approvals. These notes do not grant access to your workspace.'}
      </p>
      <textarea
        rows={10}
        aria-label={panel}
        value={kit[notes]}
        maxLength={3000}
        onChange={(e) => patch({ [notes]: e.target.value })}
      />
      {notes === 'rights' && (
        <label className="sx">
          <input data-access="action.brand.include_these_notes_in_the_next_complete_kit_export" type="checkbox" checked={allowNotes} onChange={(e) => includeNotes(e.target.checked)} />
          Include these notes in the next complete kit export
        </label>
      )}
      <div className="sx">
        <small>{kit[notes].length} / 3000</small>
        {spacer}
        <button className="sb dark" onClick={() => launch('theme')}>
          Save kit
        </button>
      </div>
    </div>
  )
  const proofView = (
    <div className="bv-visual">
      <Preview p={preview.pages[index]} format={preview.format} lang={preview.locale} scale={0.74} />
    </div>
  )
  const thumbs = (
    <div className="sx bv-thumbs">
      {preview.pages.map((page, j) => (
        <button
          key={page.id}
          aria-label={'Page ' + (j + 1)}
          aria-current={j === index ? 'page' : undefined}
          onClick={() => select(j)}
        >
          <Preview p={page} format={preview.format} lang={preview.locale} scale={0.1} />
        </button>
      ))}
      {spacer}
      <code>{index + 1} / {preview.pages.length}</code>
      <button
        className="iconbtn"
        aria-label="Previous page"
        disabled={index === 0}
        onClick={() => select(index - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        className="iconbtn"
        aria-label="Next page"
        disabled={index === preview.pages.length-1}
        onClick={() => select(index + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
  const proofPanel = (
    <div className="bv-live">
      <div className="sx">
        <h3>Live preview</h3>
        {spacer}
        <button className="iconbtn" aria-label="Expand preview" onClick={() => launch('zoom')}>
          <Maximize2 />
        </button>
      </div>
      {proofView}
      {editTarget&&rights.can('projects.write')&&rights.can('projects.read')&&<button className="sb dark kit-apply" disabled={busy||!!missingFonts.length} onClick={()=>manage('target')}>{t('Apply to project','Appliquer au projet')}</button>}
      {thumbs}
      <div className="sx bv-match">
        <ShieldCheck />
        <span>
          {conflicts
              ? conflicts + (conflicts === 1 ? ' page needs review' : ' pages need review')
              : 'All '+preview.pages.length+' pages fit this kit'}
        </span>
        {spacer}
        <button data-access="action.brand.review" className="bv-link" onClick={() => launch('review')}>
          Review <ArrowRight />
        </button>
      </div>
    </div>
  )
  const titles = {
    options: 'Kit settings',
    theme: 'Save kit as default?',
    name: 'Brand identity',
    apply: 'Apply to a design',
    pages: 'Choose pages',
    share: 'Share kit',
    logo: 'Logo artwork',
    colour: 'Colour details',
    font: 'Typography style',
    review: 'Campaign review',
    zoom: 'Live preview',
    import: 'Import brand kit',
  }
  return (
    <div className="bv">
      <div className="kit-heading"><h1>{t('Brand kits','Kits de marque')}</h1>{canSave&&<button className="sb" disabled={busy} onClick={()=>manage('new')}><Plus size={17}/>{t('New kit','Nouveau kit')}</button>}</div>
      <nav className="kit-list" aria-label={t('Saved kits','Kits enregistrés')}>
        <button aria-pressed={!entry} disabled={dirty||busy} onClick={()=>selectEntry()}>{t('Workspace default','Par défaut')}</button>
        {shelf.map(row=><button key={row.id} aria-pressed={entry?.id===row.id} disabled={dirty||busy} onClick={()=>selectEntry(row)}>{row.kit.brand.name}</button>)}
      </nav>
      {editor==='new'&&canSave&&<NewKit {...{kit,fr,busy,dirty}} empty={fromBrand(neutral)} workspace={teamName||t('On this device','Sur cet appareil')} close={()=>manage()} error={kitError} save={next=>void saveEntry(next)}/>}
      {editor==='palette'&&canSave&&<Palette {...{kit,fr,busy}} close={()=>manage()} error={kitError} save={next=>void saveEntry(next,entry)}/>}
      {editor==='target'&&editTarget&&<ApplyKit {...{kit,fr,rows}} close={()=>manage()} apply={editTarget}/>}
      {header}
      <div className="bv-tabs">
        {panels.map((s) => (
          <button key={s} onClick={() => tab(s)} aria-current={panel === s ? 'page' : undefined}>
            {s}
          </button>
        ))}
      </div>
      {panel === 'Brand assets' && kit.series && (
        <BrandSeries source={{brand:b, variations:kit.variations, series:kit.series}}
          dirty={dirty} open={open} notify={notify} />
      )}
      <div className="bv-cols">
        {panel === 'Brand assets' ? assets : notesForm}
        {proofPanel}
      </div>
      {modal && (
        <Dialog
          key={modal}
          title={titles[modal]}
          close={close}
          width={modal === 'zoom' || modal === 'pages' ? 700 : 520}
        >
          <div className="bv-form">
            {modal === 'options' && (
              <>
                <button data-access="action.brand.edit_name_and_wordmark" className="sb" onClick={rename}>
                  Edit name and wordmark
                </button>
                <button data-access="action.brand.start_a_neutral_kit" className="sb" onClick={() => patch(fromBrand({ ...neutral, name: 'New brand' }))}>
                  Start a neutral kit
                </button>
                <button data-access="action.brand.make_default" className="sb" onClick={() => launch('theme')}>
                  Make default
                </button>
                <button data-access="action.brand.import_a_kit" className="sb" onClick={() => launch('import')}>
                  <Upload /> Import a kit
                </button>
                <button data-access="action.brand.advanced_brand_settings" className="sb" onClick={openTool}>
                  Advanced brand settings <ArrowRight />
                </button>
                <button
                  className="sb"
                  onClick={() => {
                    set(entry?.kit??retrieve(key, kits.data.brand))
                    markSample(!entry&&!kits.data.brand)
                    markDirty(false)
                    close()
                  }}
                >
                  Discard changes
                </button>
              </>
            )}
            {modal === 'theme' && (
              <>
                <p>
                  Use {b.name} for new content. This replaces the current default. Extra swatches, alternate
                  logos, templates, notes and typography styles are stored on this device.
                </p>
                <button className="sb dark" disabled={busy || kits.busy} onClick={save}>
                  Save as default
                </button>
                {kits.data.brand && (
                  <button className="sb" disabled={busy || kits.busy} onClick={clear}>
                    Remove default and restore neutral colours
                  </button>
                )}
              </>
            )}
            {modal === 'name' && (
              <>
                <label>
                  Kit name
                  <input data-access="action.brand.kit_name"
                    value={name}
                    maxLength={80}
                    onChange={(e) => {
                      inputName(e.target.value)
                      if (word === name || (sample && word === 'ORA')) inputWord(e.target.value)
                    }}
                  />
                </label>
                <label>
                  Wordmark
                  <input value={word} maxLength={80} onChange={(e) => inputWord(e.target.value)} />
                </label>
                <button data-access="action.brand.update_identity"
                  className="sb dark"
                  disabled={!word.trim() || !name.trim()}
                  onClick={() => patch({ wordmark: word.trim(), brand: { ...b, name: name.trim() } })}
                >
                  Update identity
                </button>
              </>
            )}
            {modal === 'apply' && (
              <>
                <p>Open a new copy with this kit on all pages or choose individual pages. Your original stays unchanged.</p>
                {p.pages.some(brandLocked) && <p>{p.locale === 'fr'
                  ? 'Les pages avec un logo ou un texte de marque verrouillé gardent leur thème.'
                  : 'Pages with a locked logo or brand text keep their theme.'}</p>}
                {p.pages.some((page) => page.ownTheme) && (
                  <label className="bv-keep">
                    <input type="checkbox" checked={preserve} onChange={(e) => toggle(e.target.checked)} />
                    Keep pages with custom themes
                  </label>
                )}
                {target(p, 'Current · ' + p.name)}
                {canUseProof && target(campaign, campaign.name)}
              </>
            )}
            {modal === 'pages' && pageSource && (
              <PagePicker
                source={pageSource}
                kit={kit}
                preserve={preserve}
                toggle={toggle}
                back={() => launch('apply')}
                start={(selection) => start(pageSource, selection)}
              />
            )}
            {modal === 'share' && (
              <>
                <p>
                  Download a file to share yourself. The compact file contains the default logo, core colours
                  and font references. Imported font files stay on this device.
                </p>
                <label className="sx">
                  <input data-access="action.brand.include_permission_notes_in_complete_kit"
                    type="checkbox"
                    checked={allowNotes}
                    onChange={(e) => includeNotes(e.target.checked)}
                  />
                  Include permission notes in complete kit
                </label>
                {kit.series && <p>Complete kits include your workspace templates and their text. Share only with authorised users.</p>}
                <button data-access="action.brand.complete_kit" className="sb dark" onClick={() => download(true)}>
                  <Download /> Complete kit
                </button>
                <button data-access="action.brand.compact_brand_file" className="sb" onClick={() => download(false)}>
                  <Download /> Compact brand file
                </button>
              </>
            )}
            {modal === 'import' && (
              <>
                <p>Import a Verso brand pack (.versopack). Review changes before saving your default.</p>
                <input data-access="action.brand.import_kit"
                  aria-label="Import kit"
                  type="file"
                  accept={packExtension}
                  disabled={busy}
                  onChange={(e) => importFile(e.target.files?.[0])}
                />
              </>
            )}

            {modal === 'logo' && (
              <>
                <label>
                  Variant
                  <select data-access="action.brand.variant" value={editing} onChange={(e) => edit(Number(e.target.value))}>
                    {logos.map((role, j) => (
                      <option key={role} value={j}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
                {display(editing)}
                <label>
                  Upload logo
                  <input
                    disabled={busy}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => upload(e.target.files?.[0])}
                  />
                </label>
                {logoAt(editing) && (
                  <>
                    <button className="sb" onClick={() => setLogo('')}>
                      Remove artwork
                    </button>
                    {editing > 0 && (
                      <button data-access="action.brand.use_as_primary"
                        className="sb dark"
                        onClick={() => patch({ brand: { ...b, logo: logoAt(editing) } })}
                      >
                        Use as primary
                      </button>
                    )}
                  </>
                )}
                <button data-access="action.brand.edit_wordmark" className="sb" onClick={rename}>
                  <Pencil /> Edit wordmark
                </button>
              </>
            )}
            {modal === 'colour' && (
              <>
                <label>
                  Colour name
                  <input data-access="action.brand.colour_name"
                    value={colour.name}
                    maxLength={40}
                    onChange={(e) => inputColour({ ...colour, name: e.target.value })}
                  />
                </label>
                <div className="sx">
                  <input data-access="action.brand.pick_colour"
                    aria-label="Pick colour"
                    type="color"
                    value={cssHex.test(colour.hex) ? colour.hex : '#000000'}
                    onChange={(e) => inputColour({ ...colour, hex: e.target.value.toUpperCase() })}
                  />
                  <input data-access="action.brand.hex_colour"
                    aria-label="Hex colour"
                    maxLength={7}
                    value={colour.hex}
                    onChange={(e) => inputColour({ ...colour, hex: e.target.value })}
                  />
                </div>
                <ColourSpectrum name={colour.name} fr={fr} value={cssHex.test(colour.hex) ? colour.hex : undefined}
                  apply={hex => inputColour({ ...colour, hex })}/>
                <button data-access="action.brand.update_colour"
                  className="sb dark"
                  disabled={!colour.name.trim() || !cssHex.test(colour.hex)}
                  onClick={saveColour}
                >
                  Update colour
                </button>
                {!colour.role && editing < kit.colors.length && (
                  <>
                    <button data-access="action.brand.make_accent_colour"
                      className="sb"
                      disabled={!cssHex.test(colour.hex) || !colour.name.trim()}
                      onClick={() => {
                        const colors = kit.colors.slice(),
                          i = colors.findIndex((v) => v.role === 'accent')
                        colors[editing] = { ...colors[i], role: undefined }
                        colors[i] = { ...colour, role: 'accent' }
                        patch({ colors, brand: { ...b, accent: colour.hex } })
                      }}
                    >
                      Make accent colour
                    </button>
                    <button
                      className="sb"
                      onClick={() => patch({ colors: kit.colors.filter((_, j) => j !== editing) })}
                    >
                      Remove colour
                    </button>
                  </>
                )}
              </>
            )}
            {modal === 'font' && (
              <>
                <label>
                  Style name
                  <input data-access="action.brand.style_name"
                    maxLength={40}
                    value={font.name}
                    onChange={(e) => inputFont({ ...font, name: e.target.value })}
                  />
                </label>
                <div className="sf-font-form">
                  Typeface
                  <FontPicker value={font.face} label="Typeface"
                    onChange={face => inputFont({ ...font, face })} />
                </div>
                <label>
                  Example text
                  <input data-access="action.brand.example_text"
                    value={font.example}
                    maxLength={80}
                    onChange={(e) => inputFont({ ...font, example: e.target.value })}
                  />
                </label>
                <label className="sx">
                  <input data-access="action.brand.bold"
                    type="checkbox"
                    checked={font.bold}
                    onChange={(e) => inputFont({ ...font, bold: e.target.checked })}
                  />
                  Bold
                </label>
                <span style={{ fontFamily: renderFace(font.face), fontWeight: font.bold ? 700 : 400, fontSize: 30 }}>
                  {font.example}
                </span>
                <button data-access="action.brand.update_style"
                  className="sb dark"
                  disabled={!font.name.trim() || !font.example.trim()}
                  onClick={saveFont}
                >
                  Update style
                </button>
                {editing >= 3 && editing < kit.styles.length && (
                  <button
                    className="sb"
                    onClick={() => patch({ styles: kit.styles.filter((_, j) => j !== editing) })}
                  >
                    Remove style
                  </button>
                )}
              </>
            )}
            {modal === 'review' && (
              <>
                <p>
                  Check text size and colour contrast in the expanded preview.
                </p>
                <b>Ink and paper contrast · {contrast(b.ink, b.paper).toFixed(1)} to 1</b>
                {preview?.pages.map((pg, j) => (
                  <button
                    className="srow"
                    key={pg.id}
                    onClick={() => {
                      select(j)
                      launch('zoom')
                    }}
                  >
                    Page {j + 1}
                    {spacer}
                    {compose(pg, preview.format, preview.locale).overflow
                      ? 'Check text overflow'
                      : 'Within bounds'}{' '}
                    <ChevronRight />
                  </button>
                ))}
              </>
            )}
            {modal === 'zoom' && (
              <>
                {proofView}
                {thumbs}
              </>
            )}
            {problem && <small role="alert">{problem}</small>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
