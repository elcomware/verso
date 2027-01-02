import { logoRoles, logoArtwork, logoOnSurface, roleSurface, surfaceOf, roleBackdrop, putLogoArtwork, validLogoRoles, promoteAccent, type LogoMode, type LogoSurface } from './logoRoles'
import { KitFonts, KitPhotography } from './KitMedia'
import {useOperation} from '../../ui/useOperation'
import {kitShelf,type KitEntry} from './kitShelf'
import {NewKit,Palette,ApplyKit} from './KitDialogs'
import {kitFile,kitCatalog} from './portableKit'
import {packExtension} from '../../ports/nativeFiles'
import { useTemplateColours } from './TemplateColours'
import { pageColours, over } from './templatePalette'
import { maisonOraArtwork } from './maisonOraArtwork'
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
import { neutral, withBrand, brandLocked, contrast, mix, validBrand, brandWithPalette, sameBrand, type Brand } from './brand'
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
  monochrome?: string
  primarySurface?: LogoSurface
  colors: Swatch[]
  styles: TypeStyle[]
  rules: string
  tone: string
  rights: string
}
const panels: Panel[] = ['Brand assets', 'Usage rules', 'Voice & copy', 'Permissions']
const cssHex = /^#[0-9a-f]{6}$/i
const spacer = <span className="spacer" />
const sampleArtwork=(src:string)=>!!src&&Object.values(maisonOraArtwork).some(art=>art===src)
function fromBrand(b: Brand | null, fr: boolean): Kit {
  const t = (en: string, french: string) => fr ? french : en
  const sample = !b
  const brand = b || {...maison,logo:maisonOraArtwork.primary,labelStyle:{face:'DM' as Face,bold:true},extraSwatches:['#E2C6A4','#729DB9']}
  return {
    brand,
    series: undefined,
    wordmark: sample ? 'ORA' : brand.name,
    variations: sample?[maisonOraArtwork.reversed,maisonOraArtwork.monogram]:['',''],
    ...(sample?{monochrome:maisonOraArtwork.monochrome,primarySurface:'dark' as const}:{}),
    colors: [
      { name: t('Ink', 'Encre'), hex: brand.ink, role: 'ink' },
      { name: sample ? t('Vermilion', 'Vermillon') : 'Accent', hex: brand.accent, role: 'accent' },
      ...(brand.extraSwatches??[]).map((hex,i)=>({name:sample?[t('Sand','Sable'),t('Sea blue','Bleu mer')][i]:
        t('Colour ','Couleur ')+(i+1),hex})),
      { name: sample ? t('Porcelain', 'Porcelaine') : t('Paper', 'Papier'), hex: brand.paper, role: 'paper' },
    ],
    styles: [
      {
        name: t('Display title', 'Grand titre'),
        face: sample ? 'CormorantGaramond' : (brand.heading ?? brand.font),
        bold: false,
        example: t('Discover', 'Découvrir'),
      },
      { name: t('Body', 'Corps du texte'), face: sample ? 'DM' : brand.font, bold: false, example: t('Ask the team', 'Voir avec l’équipe') },
      { name: t('Label', 'Libellé'), face: sample ? 'DM' : brand.labelStyle?.face??brand.font, bold: brand.labelStyle?.bold??true, example: t('OUR APPROACH', 'NOTRE MÉTHODE') },
    ],
    rules: sample
      ? t('Choose the intended contrast surface for each authored logo. Leave a clear margin around the artwork.', 'Choisissez le fond de contraste prévu pour chaque logo. Laissez une marge autour du visuel.')
      : '',
    tone: sample ? t('Keep copy calm, concise and specific. Name the fabric, place or time of day.', 'Adoptez un ton posé, concis et précis. Indiquez le tissu, le lieu ou l’heure.') : '',
    rights: sample?t('The four supplied Maison Ora marks are original Verso demonstration artwork, using bundled SIL OFL typefaces and original geometry. They are example assets, not third-party or client marks. This note does not cover uploaded replacements.','Les quatre logos Maison Ora fournis sont des visuels de démonstration originaux de Verso, réalisés avec les polices intégrées SIL OFL et une géométrie originale. Ce sont des exemples, pas des logos tiers ni de clients. Cette note ne couvre pas les visuels importés.'): '',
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
    validLogoRoles(k) &&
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
    (!k.brand.labelStyle || (k.brand.labelStyle.face===k.styles[2].face&&k.brand.labelStyle.bold===k.styles[2].bold)) &&
    (!k.brand.extraSwatches?.length || sameBrand(k.brand,brandWithPalette(k.brand,k.colors))) &&
    (['ink', 'accent', 'paper'] as const).every(
      (role) => k.colors.filter(c => c.role === role).length === 1 &&
        k.colors.find(c => c.role === role)?.hex === k.brand[role],
    )
  )
}
function canonicalKit(k:Kit):Kit {
  const label=k.styles[2]
  return {...k,brand:{...brandWithPalette(k.brand,k.colors),labelStyle:{face:label.face,bold:label.bold}}}
}
function retrieve(key: string, b: Brand | null, fr: boolean): Kit {
  if (key && b)
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (validProfile(saved) && sameBrand(saved.brand,b))
        return canonicalKit(saved)
    } catch {}
  return fromBrand(b, fr)
}
// Use the free process artwork for both the live proof and its editable copy.
function brandProof(kit: Kit, fr: boolean, mode:LogoMode): Project {
  const { brand, wordmark, styles } = kit
  const pages = approach.map(({label, note, symbol}, index) => {
    const page = blankPage(brand)
    page.light = index % 2 === 0
    page.fill = page.light ? brand.paper : brand.ink
    const ink = page.light ? brand.ink : brand.paper
    const chosen=logoOnSurface(kit,surfaceOf(page.fill)??(page.light?'light':'dark'),mode)
    page.brand={...brand,logo:chosen.src}
    page.logo=chosen.src?'full':'none'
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
      chosen.src ? { id:'wordmark', name:'Logo', kind:'brand', x:.08, y:.055, w:.26 }
        : { id:'wordmark', name:'Wordmark', kind:'text', en:wordmark, fr:wordmark, ink:over(page.fill,brand),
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
      l.ink = over(page.fill??(page.light?b.paper:b.ink),b)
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
function proofKit(kit:Kit,page:Page,artwork:boolean):Kit {
  return artwork?{...kit,brand:{...kit.brand,logo:page.brand?.logo??''}}:kit
}
function apply(kit: Kit, source: Project, preserve: boolean, selection?: Set<string>, artwork=false): Project {
  return {
    ...source,
    id: id(),
    revision: 0,
    updated: new Date().toISOString(),
    name: (source.name + ' · ' + kit.brand.name).slice(0, 80),
    pages: source.pages.map((page) => {
      if (brandLocked(page) || (preserve && page.ownTheme) || (selection && !selection.has(page.id))) return page
      const custom = selection && selection.size < source.pages.length
      return { ...proof(page, proofKit(kit,page,artwork)), ownTheme: custom || undefined }
    }),
  }
}
function PagePicker({
  source, kit, preserve, toggle, back, start, artwork=false,
}: {
  source: Project
  kit: Kit
  artwork?:boolean
  preserve: boolean
  toggle: (value: boolean) => void
  back: () => void
  start: (selection: Set<string>) => void
}) {
  const {fr} = usePolicy()
  const t = (en: string, french: string) => fr ? french : en
  const [selected, setSelected] = useState(() => new Set<string>())
  const pages = useMemo(() => source.pages.map((page) => proof(page,proofKit(kit,page,artwork))), [source, kit,artwork])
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
          {all ? t('Clear selection', 'Désélectionner') : t('Select all', 'Tout sélectionner')}
        </button>
      </div>
      {source.pages.some((page) => page.ownTheme) && (
        <label className="bv-keep">
          <input type="checkbox" checked={preserve} onChange={(event) => toggle(event.target.checked)} />
          {t('Keep pages with custom themes', 'Préserver les pages avec un thème personnalisé')}
        </label>
      )}
      <div className="bv-picker-grid" role="group" aria-label={t('Pages to style', 'Pages à modifier')}>
        {source.pages.map((page, i) => {
          const active = chosen.has(page.id)
          const locked = brandLocked(page) || (preserve && page.ownTheme)
          return (
            <button
              key={page.id}
              aria-label={'Page ' + (i + 1) + (locked ? t(' · protected', ' · protégée') : '')}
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
        <button className="sb" onClick={back}><ChevronLeft /> {t('Back', 'Retour')}</button>
        <button className="sb dark" disabled={!chosen.size} onClick={() => start(chosen)}>
          {chosen.size ? t('Apply to ', 'Appliquer à ') + chosen.size + (chosen.size === 1 ? ' page' : ' pages') : t('Select pages', 'Choisir les pages')}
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
  const [kit, set] = useState(() => retrieve(key, kits.data.brand, fr)),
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
  const logos = fr ? ['Principal', 'Inversé', 'Monogramme','Monochrome'] : ['Primary', 'Reversed', 'Monogram','Monochrome']
  const [logoMode,chooseMode]=useState<LogoMode>('auto')
  const activeMode=logoMode!=='auto'&&!logoArtwork(kit,logoMode)?'auto':logoMode
  const logoName=(role:typeof logoRoles[number])=>logos[logoRoles.indexOf(role)]
  const surfaceName=(surface:LogoSurface)=>surface==='light'?t('Light surface','Fond clair'):t('Dark surface','Fond sombre')
  const panelLabel = (key: Panel) => fr ? {
    'Brand assets': 'Éléments',
    'Usage rules': 'Règles d’usage',
    'Voice & copy': 'Ton et textes',
    'Permissions': 'Droits',
  }[key] : key
  const [entry,chooseEntry]=useState<KitEntry>()
  const [shelf,updateShelf]=useState<KitEntry[]>([])
  const [editor,editKit]=useState<'new'|'palette'|'target'>()
  const [kitError,kitWarning]=useState('')
  const canSave=rights.can('assets.write')&&rights.can('assets.read')
  const beginKit=useOperation(workspace,canSave)
  const beginLogo=useOperation(workspace,entry?.id,editing,modal,kit,canSave)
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
    set(next?canonicalKit(next.kit):retrieve(key, kits.data.brand, fr))
    markSample(!next&&!kits.data.brand)
    chooseMode('auto');select(0);tab('Brand assets');report('')
  }
  function manage(view?:typeof editor){
    if(!busy){kitWarning('');editKit(view)}
  }
  async function saveEntry(next:Kit,previous?:KitEntry){
    if(busy||!canSave)return
    next=canonicalKit(next)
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
      set(retrieve(key, kits.data.brand, fr))
      markSample(!kits.data.brand)
    }
  }, [kits.data.brand, key, fr])
  useEffect(()=>{if(incoming)void importFile(incoming)},[incoming])
  const campaign = useMemo(() => brandProof(kit,fr,activeMode),[kit,fr,activeMode])
  const preview = useMemo(() => apply(kit, campaign, false,undefined,true), [campaign,kit])
  const canUseProof = rights.can('projects.write') && rights.can('assets.read') &&
    rights.enabled('tool.templates') && rights.enabled('tool.graphics') && campaign.pages.length <= rights.pages
  const conflicts = preview.pages.filter(pg => compose(pg, preview.format, preview.locale).overflow).length
  function problemOf(e: unknown) {
    report(e instanceof Error ? e.message : t('Unable to update this kit.', 'Mise à jour du kit impossible.'))
  }
  function launch(m: Modal) {
    show(m)
    report('')
  }
  function close() {
    launch(null)
  }
  function patch(next: Partial<Kit>) {
    set((old) => canonicalKit({ ...old, ...next }))
    markDirty(true)
    markSample(false)
    close()
  }
  async function save() {
    if (!validProfile(kit)) return report(t('Review the brand name, artwork and colour values.', 'Vérifiez le nom de la marque, les visuels et les couleurs.'))
    wait(true)
    try {
      const saved=canonicalKit(kit)
      await kits.save({ brand: saved.brand })
      set(saved)
      defaults.setEnabled(true)
      markDirty(false)
      markSample(false)
      close()
      if (!key) return notify(t('Default saved. Export the kit to retain its extended styles.', 'Kit par défaut enregistré. Exportez-le pour conserver ses styles supplémentaires.'))
      try {
        localStorage.setItem(key, JSON.stringify(saved))
        notify(t('Brand saved. Extended styles are stored on this device.', 'Marque enregistrée. Les styles supplémentaires sont conservés sur cet appareil.'))
      } catch {
        notify(t('Default saved. Local storage is full. Export the kit to keep its extended styles.', 'Kit par défaut enregistré. Le stockage local est plein. Exportez le kit pour conserver ses styles supplémentaires.'))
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
      set(fromBrand(null, fr))
      markSample(true)
      markDirty(false)
      close()
      notify(t('Neutral defaults restored. The example kit is available for preview.', 'Couleurs neutres rétablies. Vous pouvez consulter le kit d’exemple.'))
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
      if (status !== 'cancelled') notify(t('Kit exported.', 'Kit exporté.'))
    } catch (e) {
      problemOf(e)
    }
  }
  async function importFile(file?: File) {
    if (!file) return
    wait(true)
    try {
      if (file.size > 3000000) throw Error(t('Use a brand file up to 3 MB.', 'Le fichier de marque est limité à 3 Mo.'))
      const data = await kitCatalog(file,'brand')
      if (!isBrandFormat(data?.format) || !validBrand(data.brand))
        throw Error(t('Select a valid Verso brand file.', 'Sélectionnez un fichier de marque Verso valide.'))
      const k: Kit = data.profile || fromBrand(data.brand, fr)
      if (!validProfile(k) || k.photos!==undefined || !k.wordmark.trim() ||
          !sameBrand(k.brand,data.brand))
        throw Error(t('The brand file contains unsupported values.', 'Ce fichier de marque contient des valeurs non prises en charge.'))
      for (const logo of logoRoles.map(role=>logoArtwork(k,role))) {
        if (!logo) continue
        const img = new Image()
        img.src = logo
        await img.decode()
        if (img.width > 640 || img.height > 640) throw Error(t('Logo dimensions exceed 640 pixels.', 'Les dimensions du logo dépassent 640 pixels.'))
      }
      // A new kit replaces the entire profile, including any previous local templates.
      chooseEntry(undefined)
      chooseMode('auto')
      set(canonicalKit(k))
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
    inputFont(kit.styles[j] || { name: '', face: 'Inter', example: t('New text style', 'Nouveau style'), bold: false })
    launch('font')
  }
  function chooseLogo(j: number) {
    if(!canSave)return
    edit(j)
    launch('logo')
  }
  function logoAt(j: number) {return logoArtwork(kit,logoRoles[j])}
  function setLogo(url: string) {
    if(!canSave)return
    patch(putLogoArtwork(kit,logoRoles[editing],url))
  }
  async function upload(file?: File) {
    if (!file||!canSave) return
    const guard=beginLogo()
    wait(true)
    try {
      const url = await photo(file, true)
      guard()
      if (url.length > 600000) throw Error(t('Choose a logo smaller than 600 kB.', 'Choisissez un logo de moins de 600 ko.'))
      setLogo(url)
    } catch (e) {
      if((e as Error)?.name!=='AbortError')problemOf(e)
    } finally {
      wait(false)
    }
  }
  function colourCandidate(){
    const colors=kit.colors.slice()
    colors[editing]={name:colour.name.trim(),hex:colour.hex.toUpperCase(),role:colour.role}
    const brand=brandWithPalette(b,colors)
    return {colors,brand,ready:validBrand(brand)&&colors.filter(c=>!c.role).length===(brand.extraSwatches?.length??0)}
  }
  function accentCandidate(){
    const colors=promoteAccent(kit.colors.map((c,i)=>i===editing?{...colour,hex:colour.hex.toUpperCase(),name:colour.name.trim()}:c),editing)
    if(!colors)return undefined
    const brand=brandWithPalette(b,colors)
    return validBrand(brand)&&colors.filter(c=>!c.role).length===(brand.extraSwatches?.length??0)?{colors,brand}:undefined
  }
  function saveColour() {
    const {colors,brand,ready}=colourCandidate()
    if(!ready)return
    patch({colors,brand})
  }
  function saveFont() {
    const styles = kit.styles.slice()
    styles[editing] = { ...font, name: font.name.trim() }
    patch({ styles, brand: { ...b, heading: styles[0].face, font: styles[1].face, labelStyle:{face:styles[2].face,bold:styles[2].bold} } })
  }
  function start(source: Project, selection?: Set<string>) {
    const proj = apply(kit, source, preserve, selection,source.id===campaign.id)
    if (proj.pages.every((page, i) => page === source.pages[i]))
      return report(source.pages.some(brandLocked)
        ? fr ? 'Les pages avec des éléments de marque verrouillés restent inchangées.' : 'Pages with locked brand elements stay unchanged.'
        : t('All pages have custom themes. Turn off protection to include them.', 'Toutes les pages ont des thèmes personnalisés. Désactivez la protection pour les inclure.'))
    if (proj.pages.some((pg) => (pg.layers?.length ?? 0) > 64))
      return report(t('Remove a layer before adding the logo to this design.', 'Retirez un calque avant d’ajouter le logo à cette création.'))
    if (new Blob([JSON.stringify(proj)]).size > 16 * 1024 * 1024)
      return report(t('Choose a smaller logo or fewer pages to fit this project.', 'Choisissez un logo plus petit ou moins de pages pour ce projet.'))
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
          aria-label={t('Choose pages in ', 'Choisir les pages de ') + label}
          onClick={() => {
            setPageSource(source)
            launch('pages')
          }}
        >
          {t('Choose pages', 'Choisir les pages')}
        </button>
      )}
    </div>
  )
  const header = (
    <div className="sx bv-heading">
      <div className="sx bv-id">
        <button data-access="action.brand.edit_kit_name" className="bv-name" onClick={rename} aria-label={t('Edit kit name', 'Modifier le nom du kit')}>
          <h1>{b.name}</h1>
          <ChevronDown />
        </button>
        <span className="bv-badge">{sample ? t('Example kit', 'Exemple') : dirty ? t('Unsaved', 'Modifié') : t('My kit', 'Mon kit')}</span>
        {spacer}
        <button data-access="action.brand.kit_settings" className="sb bv-more" aria-label={t('Kit settings', 'Paramètres du kit')} onClick={() => launch('options')}>
          <Ellipsis />
        </button>
      </div>
      <div className="sx bv-actions">
        {rights.can('assets.write')&&<button className="sb" onClick={() => launch('theme')}>
          {dirty&&!entry ? (fr?'Enregistrer le kit':'Save kit') : (fr?'Définir par défaut':'Make default')}
        </button>}
        {canSave&&entry&&dirty&&<button className="sb" onClick={()=>void saveEntry(kit,entry)}>{t('Save kit','Enregistrer le kit')}</button>}
        <button data-access="action.brand.preview_the_kit" className="sb bv-show" onClick={() => launch('zoom')} aria-label={t('Preview the kit', 'Aperçu du kit')}>
          <Eye />
        </button>
        <button data-access="action.brand.share_kit" className="sb bv-share" aria-label={t('Share kit', 'Partager le kit')} onClick={() => launch('share')}>
          <Share2 />
          <span>{t('Share kit', 'Partager le kit')}</span>
        </button>
        <button className="sb dark" onClick={() => launch('apply')}>
          {t('Apply to design', 'Appliquer à une création')}
          <ChevronDown />
        </button>
      </div>
    </div>
  )
  const display = (j: number) => {
    const role=logoRoles[j],src=logoAt(j)
    const surface=role==='primary'||role==='reversed'?roleSurface(kit,role):'light'
    const bg=role==='monogram'?b.accent:roleBackdrop(b,surface)
    const fg=over(bg,b)
    return <div className="bv-proof" data-logo-role={role} data-logo-stored={!!src} data-logo-sample={sampleArtwork(src)||undefined}
      style={{background:bg,color:fg}}>
      {src?<img src={src} alt={logos[j]}/>:
        role==='primary'?<><span className="bv-text-wordmark" style={{color:fg,fontSize:'min(52px,'+Math.max(4,Math.round(120/Math.max(1,kit.wordmark.length)))+'cqw)'}}>{kit.wordmark}</span><small style={{color:fg}}>{t('Text only','Texte seul')}</small></>:
        <small style={{color:fg}}>{t('No artwork','Aucun visuel')}</small>}
    </div>
  }
  const assets = (
    <div className="bv-assets">
      <section>
        <div className="sx">
          <h2>Logos</h2>
          {spacer}
          <button data-access="action.brand.add_logo" className="bv-link" disabled={!canSave||busy} onClick={() => chooseLogo(0)}>
            {t('Add logo', 'Ajouter un logo')}
            <Plus />
          </button>
        </div>
        <div className="bv-logos">
          {logos.map((name, j) => (
            <button onClick={() => chooseLogo(j)} disabled={!canSave||busy} key={name} aria-label={fr ? 'Modifier le logo · ' + name : 'Edit ' + name + ' logo'}>
              {display(j)}
              <span className="sx">
                <b>{name}</b>
                {spacer}
                <Ellipsis />
              </span>
              <small className="bv-logo-surface">{j<2?surfaceName(roleSurface(kit,j===0?'primary':'reversed')):j===2?t('Symbol artwork','Visuel symbole'):t('One-colour artwork','Visuel monochrome')}{sampleArtwork(logoAt(j))?' · '+t('Sample','Exemple'):''}</small>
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
            {t('Add colour', 'Ajouter une couleur')}
            <Plus />
          </button>
        </div>
        {kits.data.brand&&!entry&&!dirty&&<label className="kit-check">
          <input data-access="tool.brandColours" type="checkbox" checked={defaults.enabled} onChange={e=>defaults.setEnabled(e.target.checked)}/>
          {fr?'Utiliser les couleurs de marque par défaut':'Use brand colours by default'}
        </label>}
        <div className="bv-swatches">
          {kit.colors.map((color, j) => (
            <button key={j} onClick={() => editColour(j)} aria-label={t('Edit ', 'Modifier ') + color.name}>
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
              <small>{color.hex} · {color.role==='ink'?t('Text','Texte'):color.role==='paper'?t('Surface','Fond'):color.role==='accent'?t('Accent','Accent'):t('Extra','Complément')}</small>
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
            {t('Add style', 'Ajouter un style')}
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
            <button key={j} onClick={() => editType(j)} aria-label={t('Edit ', 'Modifier ') + style.name}>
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
              <code>{style.bold ? t('Bold','Gras') : t('Regular','Normal')}</code>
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
      <h2>{panelLabel(panel)}</h2>
      <p>
        {notes === 'rules'
          ? t('Record how colours, typography and logo variants should be used.', 'Décrivez comment utiliser les couleurs, la typographie et les variantes du logo.')
          : notes === 'tone'
            ? t('Document the tone, phrases and editorial conventions that belong to this brand.', 'Précisez le ton, les expressions et les conventions rédactionnelles propres à cette marque.')
            : t('Keep a record of asset licences, permissions and approvals. These notes do not grant access to your workspace.', 'Consignez les licences, autorisations et validations des ressources. Ces notes ne donnent pas accès à votre espace.')}
      </p>
      <textarea
        rows={10}
        aria-label={panelLabel(panel)}
        value={kit[notes]}
        maxLength={3000}
        onChange={(e) => patch({ [notes]: e.target.value })}
      />
      {notes === 'rights' && (
        <label className="sx">
          <input data-access="action.brand.include_these_notes_in_the_next_complete_kit_export" type="checkbox" checked={allowNotes} onChange={(e) => includeNotes(e.target.checked)} />
          {t('Include these notes in the next complete kit export', 'Inclure ces notes dans le prochain export du kit complet')}
        </label>
      )}
      <div className="sx">
        <small>{kit[notes].length} / 3000</small>
        {spacer}
        <button className="sb dark" onClick={() => launch('theme')}>
          {t('Save kit', 'Enregistrer le kit')}
        </button>
      </div>
    </div>
  )
  const previewSurface=surfaceOf(preview.pages[index].fill)??(preview.pages[index].light?'light':'dark')
  const activeLogo=logoOnSurface(kit,previewSurface,activeMode)
  const proofView = <><div className="bv-logo-preview-controls">
    <label><span>{t('Preview logo','Logo de l’aperçu')}</span><select aria-label={t('Preview logo','Logo de l’aperçu')} value={activeMode} onChange={e=>chooseMode(e.target.value as LogoMode)}>
      <option value="auto">{t('Automatic by surface','Automatique par fond')}</option>
      {logoRoles.map(role=><option key={role} value={role} disabled={!logoArtwork(kit,role)}>{logoName(role)}</option>)}
    </select></label>
    <small role="status" data-logo-role={activeLogo.role} data-logo-stored={!!activeLogo.src} data-logo-sample={sampleArtwork(activeLogo.src)||undefined}>
      <b>{logoName(activeLogo.role)} · {surfaceName(previewSurface)}</b>
      {activeLogo.src?(sampleArtwork(activeLogo.src)?t('Stored sample artwork','Visuel d’exemple enregistré'):t('Stored artwork','Visuel enregistré')):t('Missing artwork · text wordmark only','Visuel absent · texte uniquement')}
    </small>
  </div><div className="bv-visual">
      <Preview p={preview.pages[index]} format={preview.format} lang={preview.locale} scale={0.74} />
    </div></>
  const thumbs = (
    <div className="sx bv-thumbs">
      {preview.pages.map((page, j) => (
        <button
          key={page.id}
          className="bv-thumb"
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
        className="iconbtn bv-previous"
        aria-label={t('Previous page', 'Page précédente')}
        disabled={index === 0}
        onClick={() => select(index - 1)}
      >
        <ChevronLeft />
      </button>
      <button
        className="iconbtn bv-next"
        aria-label={t('Next page', 'Page suivante')}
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
        <h3>{t('Live preview', 'Aperçu en direct')}</h3>
        {spacer}
        <button className="iconbtn" aria-label={t('Expand preview', 'Agrandir l’aperçu')} onClick={() => launch('zoom')}>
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
              ? conflicts + (conflicts === 1 ? t(' page needs review', ' page à vérifier') : t(' pages need review', ' pages à vérifier'))
              : fr ? 'Les ' + preview.pages.length + ' pages sont adaptées au kit' : 'All '+preview.pages.length+' pages fit this kit'}
        </span>
        {spacer}
        <button data-access="action.brand.review" className="bv-link" onClick={() => launch('review')}>
          {t('Review', 'Vérifier')} <ArrowRight />
        </button>
      </div>
    </div>
  )
  const titles = {
    options: t('Kit settings', 'Paramètres du kit'),
    theme: t('Save kit as default?', 'Utiliser ce kit par défaut ?'),
    name: t('Brand identity', 'Identité de marque'),
    apply: t('Apply to a design', 'Appliquer à une création'),
    pages: t('Choose pages', 'Choisir les pages'),
    share: t('Share kit', 'Partager le kit'),
    logo: t('Logo artwork', 'Visuel du logo'),
    colour: t('Colour details', 'Détails de la couleur'),
    font: t('Typography style', 'Style typographique'),
    review: t('Campaign review', 'Vérification de la campagne'),
    zoom: t('Live preview', 'Aperçu en direct'),
    import: t('Import brand kit', 'Importer un kit de marque'),
  }
  return (
    <div className="bv">
      <div className="kit-heading"><h1>{t('Brand kits','Kits de marque')}</h1>{canSave&&<button className="sb" disabled={busy} onClick={()=>manage('new')}><Plus size={17}/>{t('New kit','Nouveau kit')}</button>}</div>
      <nav className="kit-list" aria-label={t('Saved kits','Kits enregistrés')}>
        <button aria-pressed={!entry} disabled={dirty||busy} onClick={()=>selectEntry()}>{t('Workspace default','Par défaut')}</button>
        {shelf.map(row=><button key={row.id} aria-pressed={entry?.id===row.id} disabled={dirty||busy} onClick={()=>selectEntry(row)}>{row.kit.brand.name}</button>)}
      </nav>
      {editor==='new'&&canSave&&<NewKit {...{kit,fr,busy,dirty}} empty={{...fromBrand(neutral, fr),primarySurface:'light'}} workspace={teamName||t('On this device','Sur cet appareil')} close={()=>manage()} error={kitError} save={next=>void saveEntry(next)}/>}
      {editor==='palette'&&canSave&&<Palette {...{kit,fr,busy}} close={()=>manage()} error={kitError} save={next=>void saveEntry(next,entry)}/>}
      {editor==='target'&&editTarget&&<ApplyKit {...{kit,fr,rows,workspace}} close={()=>manage()} apply={editTarget}/>}
      {header}
      <div className="bv-tabs">
        {panels.map((s) => (
          <button key={s} onClick={() => tab(s)} aria-current={panel === s ? 'page' : undefined}>
            {panelLabel(s)}
          </button>
        ))}
      </div>
      {panel === 'Brand assets' && kit.series && (
        <BrandSeries source={{brand:b, variations:kit.variations, monochrome:kit.monochrome,primarySurface:kit.primarySurface, series:kit.series}}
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
          closeLabel={t('Close', 'Fermer')}
          close={close}
          width={modal === 'zoom' || modal === 'pages' ? 700 : 520}
        >
          <div className="bv-form">
            {modal === 'options' && (
              <>
                <button data-access="action.brand.edit_name_and_wordmark" className="sb" onClick={rename}>
                  {t('Edit name and wordmark', 'Modifier le nom et le logo texte')}
                </button>
                <button data-access="action.brand.start_a_neutral_kit" className="sb" onClick={() => patch(fromBrand({ ...neutral, name: t('New brand', 'Nouvelle marque') }, fr))}>
                  {t('Start a neutral kit', 'Créer un kit neutre')}
                </button>
                <button data-access="action.brand.make_default" className="sb" onClick={() => launch('theme')}>
                  {t('Make default', 'Définir par défaut')}
                </button>
                <button data-access="action.brand.import_a_kit" className="sb" onClick={() => launch('import')}>
                  <Upload /> {t('Import a kit', 'Importer un kit')}
                </button>
                <button data-access="action.brand.advanced_brand_settings" className="sb" onClick={openTool}>
                  {t('Advanced brand settings', 'Réglages avancés de la marque')} <ArrowRight />
                </button>
                <button
                  className="sb"
                  onClick={() => {
                    set(entry?.kit??retrieve(key, kits.data.brand, fr))
                    markSample(!entry&&!kits.data.brand)
                    markDirty(false)
                    close()
                  }}
                >
                  {t('Discard changes', 'Annuler les modifications')}
                </button>
              </>
            )}
            {modal === 'theme' && (
              <>
                <p>
                  {fr ? <>Utilisez {b.name} par défaut pour vos nouvelles créations. Les autres couleurs, variantes du logo,
                    modèles, notes et styles typographiques restent sur cet appareil.</> :
                    <>Use {b.name} for new content. This replaces the current default. Extra swatches, alternate
                      logos, templates, notes and typography styles are stored on this device.</>}
                </p>
                <button className="sb dark" disabled={busy || kits.busy} onClick={save}>
                  {t('Save as default', 'Enregistrer par défaut')}
                </button>
                {kits.data.brand && (
                  <button className="sb" disabled={busy || kits.busy} onClick={clear}>
                    {t('Remove default and restore neutral colours', 'Retirer le kit par défaut et rétablir les couleurs neutres')}
                  </button>
                )}
              </>
            )}
            {modal === 'name' && (
              <>
                <label>
                  {t('Kit name', 'Nom du kit')}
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
                  {t('Wordmark', 'Logo texte')}
                  <input value={word} maxLength={80} onChange={(e) => inputWord(e.target.value)} />
                </label>
                <button data-access="action.brand.update_identity"
                  className="sb dark"
                  disabled={!word.trim() || !name.trim()}
                  onClick={() => patch({ wordmark: word.trim(), brand: { ...b, name: name.trim() } })}
                >
                  {t('Update identity', 'Mettre à jour l’identité')}
                </button>
              </>
            )}
            {modal === 'apply' && (
              <>
                <p>{t('Open a new copy with this kit on all pages or choose individual pages. Your original stays unchanged.', 'Ouvrez une copie avec ce kit sur toutes les pages ou sur certaines pages. L’original reste intact.')}</p>
                {p.pages.some(brandLocked) && <p>{fr
                  ? 'Les pages avec un logo ou un texte de marque verrouillé gardent leur thème.'
                  : 'Pages with a locked logo or brand text keep their theme.'}</p>}
                {p.pages.some((page) => page.ownTheme) && (
                  <label className="bv-keep">
                    <input type="checkbox" checked={preserve} onChange={(e) => toggle(e.target.checked)} />
                    {t('Keep pages with custom themes', 'Préserver les pages avec un thème personnalisé')}
                  </label>
                )}
                {target(p, t('Current · ', 'En cours · ') + p.name)}
                {canUseProof && target(campaign, campaign.name)}
              </>
            )}
            {modal === 'pages' && pageSource && (
              <PagePicker
                source={pageSource}
                kit={kit}
                preserve={preserve}
                artwork={pageSource.id===campaign.id}
                toggle={toggle}
                back={() => launch('apply')}
                start={(selection) => start(pageSource, selection)}
              />
            )}
            {modal === 'share' && (
              <>
                <p>
                  {t('Download a file to share yourself. Compact includes primary artwork only, core colours and font references. Complete includes stored logo variants and surface preference. Imported font files stay on this device.',
                    'Téléchargez le fichier à partager. Le fichier compact comprend le logo principal, les couleurs et les références de polices. Le fichier complet comprend les variantes enregistrées et le choix de fond. Les polices importées restent sur cet appareil.')}
                </p>
                <label className="sx">
                  <input data-access="action.brand.include_permission_notes_in_complete_kit"
                    type="checkbox"
                    checked={allowNotes}
                    onChange={(e) => includeNotes(e.target.checked)}
                  />
                  {t('Include permission notes in complete kit', 'Inclure les notes sur les droits dans le kit complet')}
                </label>
                {kit.series && <p>{t('Complete kits include your workspace templates and their text. Share only with authorised users.', 'Le kit complet contient les modèles de votre espace et leurs textes. Partagez-le uniquement avec les personnes autorisées.')}</p>}
                <button data-access="action.brand.complete_kit" className="sb dark" onClick={() => download(true)}>
                  <Download /> {t('Complete kit', 'Kit complet')}
                </button>
                <button data-access="action.brand.compact_brand_file" className="sb" onClick={() => download(false)}>
                  <Download /> {t('Compact brand file', 'Fichier de marque compact')}
                </button>
              </>
            )}
            {modal === 'import' && (
              <>
                <p>{t('Import a Verso brand pack (.versopack). Review changes before saving your default.', 'Importez un kit de marque Verso (.versopack). Vérifiez les modifications avant de le définir par défaut.')}</p>
                <input data-access="action.brand.import_kit"
                  aria-label={t('Import kit', 'Importer le kit')}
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
                  {t('Variant', 'Variante')}
                  <select data-access="action.brand.variant" disabled={busy} value={editing} onChange={(e) => edit(Number(e.target.value))}>
                    {logos.map((role, j) => (
                      <option key={role} value={j}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
                {editing<2&&<label>{t('Primary artwork surface','Fond du logo principal')}
                  <select value={roleSurface(kit,'primary')} disabled={busy} onChange={e=>{
                    if(!canSave)return
                    const primarySurface=e.target.value as LogoSurface
                    set(old=>({...old,primarySurface}));markDirty(true);markSample(false)
                  }}>
                    <option value="light">{surfaceName('light')}</option>
                    <option value="dark">{surfaceName('dark')}</option>
                  </select>
                  <small>{t('Reversed uses the opposite surface. Supply separate artwork; no recolouring is generated.','Le logo inversé utilise le fond opposé. Importez un visuel distinct ; aucune recoloration automatique.')}</small>
                </label>}
                {display(editing)}
                <label>
                  {t('Upload logo', 'Importer un logo')}
                  <input
                    disabled={busy}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => upload(e.target.files?.[0])}
                  />
                </label>
                {logoAt(editing) && (
                  <>
                    <button className="sb" disabled={busy||!canSave} onClick={() => setLogo('')}>
                      {t('Remove artwork', 'Retirer le visuel')}
                    </button>
                    {editing > 0 && (
                      <button data-access="action.brand.use_as_primary"
                        disabled={busy||!canSave}
                        className="sb dark"
                        onClick={() => patch({ brand: { ...b, logo: logoAt(editing) } })}
                      >
                        {t('Use as primary', 'Utiliser comme logo principal')}
                      </button>
                    )}
                  </>
                )}
                <button data-access="action.brand.edit_wordmark" className="sb" onClick={rename}>
                  <Pencil /> {t('Edit wordmark', 'Modifier le logo texte')}
                </button>
              </>
            )}
            {modal === 'colour' && (
              <>
                <label>
                  {t('Colour name', 'Nom de la couleur')}
                  <input data-access="action.brand.colour_name"
                    value={colour.name}
                    maxLength={40}
                    onChange={(e) => inputColour({ ...colour, name: e.target.value })}
                  />
                </label>
                <div className="sx">
                  <input data-access="action.brand.pick_colour"
                    aria-label={t('Pick colour', 'Choisir la couleur')}
                    type="color"
                    value={cssHex.test(colour.hex) ? colour.hex : '#000000'}
                    onChange={(e) => inputColour({ ...colour, hex: e.target.value.toUpperCase() })}
                  />
                  <input data-access="action.brand.hex_colour"
                    aria-label={t('Hex colour', 'Couleur hexadécimale')}
                    maxLength={7}
                    value={colour.hex}
                    onChange={(e) => inputColour({ ...colour, hex: e.target.value })}
                  />
                </div>
                <ColourSpectrum name={colour.name} fr={fr} value={cssHex.test(colour.hex) ? colour.hex : undefined}
                  apply={hex => inputColour({ ...colour, hex })}/>
                <button data-access="action.brand.update_colour"
                  className="sb dark"
                  disabled={!colour.name.trim() || !cssHex.test(colour.hex) || !colourCandidate().ready}
                  onClick={saveColour}
                >
                  {t('Update colour', 'Mettre à jour la couleur')}
                </button>
                {!colour.role && editing < kit.colors.length && (
                  <>
                    <button data-access="action.brand.make_accent_colour"
                      className="sb"
                      disabled={!cssHex.test(colour.hex) || !colour.name.trim() || !accentCandidate()}
                      onClick={()=>{const next=accentCandidate();if(next)patch(next)}}
                    >
                      {t('Make accent colour', 'Utiliser comme couleur d’accent')}
                    </button>
                    <button
                      className="sb"
                      onClick={() => patch({ colors: kit.colors.filter((_, j) => j !== editing) })}
                    >
                      {t('Remove colour', 'Retirer la couleur')}
                    </button>
                  </>
                )}
              </>
            )}
            {modal === 'font' && (
              <>
                <label>
                  {t('Style name', 'Nom du style')}
                  <input data-access="action.brand.style_name"
                    maxLength={40}
                    value={font.name}
                    onChange={(e) => inputFont({ ...font, name: e.target.value })}
                  />
                </label>
                <div className="sf-font-form">
                  {t('Typeface', 'Police')}
                  <FontPicker fr={fr} value={font.face} label={t('Typeface', 'Police')}
                    onChange={face => inputFont({ ...font, face })} />
                </div>
                <label>
                  {t('Example text', 'Texte d’exemple')}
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
                  {t('Bold', 'Gras')}
                </label>
                <span style={{ fontFamily: renderFace(font.face), fontWeight: font.bold ? 700 : 400, fontSize: 30 }}>
                  {font.example}
                </span>
                <button data-access="action.brand.update_style"
                  className="sb dark"
                  disabled={!font.name.trim() || !font.example.trim()}
                  onClick={saveFont}
                >
                  {t('Update style', 'Mettre à jour le style')}
                </button>
                {editing >= 3 && editing < kit.styles.length && (
                  <button
                    className="sb"
                    onClick={() => patch({ styles: kit.styles.filter((_, j) => j !== editing) })}
                  >
                    {t('Remove style', 'Retirer le style')}
                  </button>
                )}
              </>
            )}
            {modal === 'review' && (
              <>
                <p>
                  {t('Check text size and colour contrast in the expanded preview.', 'Vérifiez la taille du texte et le contraste des couleurs dans l’aperçu agrandi.')}
                </p>
                <b>{t('Ink and paper contrast', 'Contraste encre et papier')} · {contrast(b.ink, b.paper).toFixed(1)}{t(' to 1', ' pour 1')}</b>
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
                      ? t('Check text overflow', 'Vérifier le débordement du texte')
                      : t('Within bounds', 'Texte dans le cadre')}{' '}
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
