import { searchWords } from '../layers/elements/elements'
import { partColour } from './parts'
import { useTemplateColours } from '../brand/TemplateColours'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Grid2X2, Images, Layers, LockKeyhole, Plus, Search, Shapes } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import { layerBounds, type LayerGroup } from '../layers/layerGroupGeometry'
import { stack, validLayers, type Layer } from '../layers/layers'
import { id, type Format, type Page } from '../projects/model'
import { compose, drawScene } from '../rendering/scene'
import { fonts, load } from '../rendering/render'
import { accessLabel, canReuseLayers, entitled, type Pack } from './access'
import { catalogue, entryRule, instantiate, materialise, type Entry } from './catalogue'
import './library.css'
import './libraryPicker.css'

const Photos = lazy(() => import('./PhotoLibrary'))
const tabs = [
  ['component', Layers, 'Components', 'Composants'],
  ['vector', Shapes, 'Elements', 'Éléments'],
  ['pattern', Grid2X2, 'Patterns', 'Motifs'],
  ['photo', Images, 'Photos', 'Photos'],
] as const
type Tab = typeof tabs[number][0]
type Component = Extract<Entry, {kind:'component'}>
type Props = {
  page: Page
  format: Format
  group?: LayerGroup
  insert: (layers: Layer[], name: string) => boolean
  close: () => void
}
type PreviewProps = {entry: Entry; page: Page; fr: boolean; value?: number; color?: string}
const normal = (s:string) => s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase()

// Render into a private buffer. Swapping tabs or changing colour mid-render
// must neither overwrite a newer thumbnail nor insert anything into a project.
export function EntryPreview({entry, page, fr, value, color}:PreviewProps) {
  const {enabled,brand}=useTemplateColours()
  const palette=enabled?brand:null
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    let live = true
    async function render() {
      if (entry.kind === 'component') await fonts
      if (!live) return
      const layers = materialise(entry, 'square', page, fr, value, color, true, palette)
      const sample = {...page, layers, copyOverrides: undefined}
      const scene = compose(sample, 'square', fr?'fr':'en')
      const bounds = layerBounds(scene.items)
      const buffer = document.createElement('canvas')
      buffer.width = canvas.width
      buffer.height = canvas.height
      const c = buffer.getContext('2d')!
      const k = Math.min(buffer.width / Math.max(bounds.w,1), buffer.height / Math.max(bounds.h,1)) * .78
      c.translate(buffer.width / 2, buffer.height / 2)
      c.scale(k,k)
      c.translate(-bounds.x - bounds.w / 2, -bounds.y - bounds.h / 2)
      await drawScene(c, scene, sample, null, load, '')
      if (live) {
        const target = canvas.getContext('2d')!
        target.clearRect(0,0,buffer.width,buffer.height)
        target.drawImage(buffer,0,0)
      }
    }
    canvas.hidden = false
    void render().catch(() => { if (live) canvas.hidden = true })
    return () => { live = false }
  },[entry, page, fr, value, color, palette])
  const pattern = entry.kind === 'pattern' ? entry.motif : null
  const background = pattern ? (page.light ? palette?.paper??pattern.paper : palette?.ink??pattern.deep) : entry.kind==='vector'&&!page.light ? palette?.ink : palette?.paper
  return <canvas ref={ref} aria-hidden="true" width={entry.kind==='component'?632:316}
    height={entry.kind==='component'?400:200} style={{background}}/>
}

export default function LibraryPicker({page, format, group, insert, close}:Props) {
  const rights = usePolicy(), {fr} = rights
  const {enabled,brand}=useTemplateColours()
  const palette=enabled?brand:null
  const t = (en:string, french:string) => fr ? french : en
  const lang = Number(fr)
  const [tab, choose] = useState<Tab>('component')
  const [term, search] = useState(''), [filter, narrow] = useState('')
  const [limit, expand] = useState(24)
  const [error, explain] = useState('')
  const [selected, select] = useState<Component>()
  const [color, tint] = useState('')
  const [value, number] = useState('')
  const room = 64 - stack(page).length
  const body = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLButtonElement | null>(null)
  const disabled = !rights.enabled('tool.graphics')
    ? t('Graphics access is required.','L’accès aux graphiques est requis.')+' '+rights.unlock('tool.graphics')
    : !rights.can('projects.write') || !rights.can('assets.read')
      ? t('Read-only workspace.', 'Espace en lecture seule.')
      : group?.locked ? t('Unlock the group before inserting.', 'Déverrouillez le groupe avant cet ajout.')
      : room < 1 ? t('This page already has 64 layers.', 'Cette page contient déjà 64 calques.') : ''
  const reset = () => { explain(''); expand(24); body.current?.scrollTo(0,0) }
  function change(tab:Tab) {
    choose(tab); search(''); narrow(''); select(undefined); reset()
  }
  function back() {
    select(undefined); explain('')
    requestAnimationFrame(() => previous.current?.focus())
  }
  const groupName = (e:Entry) => e.kind === 'vector' ? e.category[lang] : e.pack ?? 'Verso'
  const choices = catalogue.filter(e => e.kind===tab)
  const labels = [...new Set(choices.map(groupName))]
  const drawable=t('Hand-drawn artwork','Dessins à la main')
  const words = normal(term).split(/\s+/)
  const found = choices.filter(e => {
    const full = normal([...e.name,...e.category,e.pack??'Verso',e.key,e.kind==='vector'?searchWords(e.asset):''].join(' '))
    return (!filter || (filter===drawable ? e.kind==='vector' && e.asset.drawReady : groupName(e)===filter)) && words.every(word=>full.includes(word))
  })
  const locked = (pack?:Pack) => (pack??'Verso')+' · '+accessLabel(pack,rights)
  function place(layers:Layer[], name:string) {
    if (disabled) return explain(disabled)
    if (!canReuseLayers(layers, rights)) return explain(t('Unavailable.', 'Indisponible.'))
    if (layers.length > room) return explain(fr
      ? `Il faut ${layers.length} calques. Il reste ${room} places sur 64.`
      : `This needs ${layers.length} layers. You have room for ${room} more out of 64.`)
    if (!layers.length || !validLayers({...page, layers}) || !insert(layers,name))
      return explain(t('This item does not fit. Try a larger group or deselect it.',
        'Cet élément ne tient pas dans le groupe. Agrandissez ou désélectionnez le groupe.'))
    close()
  }
  function add(entry:Entry, n?:number, ink?:string) {
    if(!rights.requireAccess(entryRule(entry)))return
    const layers = instantiate(entry.key,format,page,rights,n,ink,palette)
    if (!layers) return explain(disabled || locked(entry.pack))
    place(layers,entry.name[lang])
  }
  function activate(e:Entry, el:HTMLButtonElement) {
    if(!rights.requireAccess(entryRule(e)))return
    if (!entitled(e.pack, rights)) return explain(locked(e.pack))
    if (e.kind !== 'component') return add(e)
    previous.current = el
    explain('')
    tint(partColour(e.part,palette)); number(String(e.part.number ?? '')); select(e)
  }
  // A photo may finish decoding after a group lock or permission change.
  const current = useRef(place)
  current.current = place
  function photo(src:string, name:string, libraryPack?:Pack, libraryItem?:string) {
    current.current([{kind:'image', id:id(), photo:src, photoFit:'fit', name:name.slice(0,60),
      libraryPack, libraryItem, x:.18, y:.18, w:.64, h:.64}], name)
  }
  const sequence = selected?.part.key === 'sequence'
  const discount = ['discount','offer'].includes(selected?.part.key??'')
  const min = sequence ? 2 : 0, max = sequence ? 5 : discount ? 100 : 999
  const numeric = selected?.part.number !== undefined
  const amount = numeric && value !== '' ? Number(value) : undefined
  const valid = !numeric || (amount!==undefined && Number.isInteger(amount) && amount>=min && amount<=max)
  const numberName = sequence ? t('Steps','Étapes') : discount ? t('Discount (%)','Remise (%)') : t('Number','Nombre')
  const title = t('Creative library','Bibliothèque créative')
  const status = disabled || error
  const find = t('Search this category','Rechercher dans cette catégorie')
  return createPortal(<Dialog title={title} width={880} close={close} closeLabel={t('Close','Fermer')}>
    <div className="vl-picker">
      <div className="creative-dialog-tabs" role="group" aria-label={t('Library sections','Rubriques')}>
        {tabs.map(([key,Icon,en,french])=><button type="button" key={key} aria-pressed={tab===key}
          onClick={()=>change(key)}><Icon size={16}/>{t(en,french)}</button>)}
      </div>
      {status && <div className="creative-notice" role="status"><LockKeyhole size={15}/>{status}</div>}
      {tab==='photo' ? <Suspense fallback={<p role="status">{t('Loading…','Chargement…')}</p>}>
        <Photos choose={photo}/>
      </Suspense> : <div className="creative-view">
        {selected && <form className="vl-configure" onSubmit={e=>{
          e.preventDefault()
          if (valid) add(selected,amount,color)
        }}>
          <div className="vl-preview">
            <EntryPreview entry={selected} fr={fr} page={page} value={amount} color={color}/>
          </div>
          <div className="vl-options">
            <button type="button" className="vl-back" onClick={back} autoFocus>
              <ArrowLeft size={15}/>{t('All components','Tous les composants')}
            </button>
            <h3>{selected.name[lang]}</h3>
            {numeric && <label>{numberName}
              <input type="number" min={min} max={max} step={1} value={value} required
                onChange={e=>{number(e.target.value);explain('')}}/>
            </label>}
            <label>{t('Colour','Couleur')}
              <input type="color" value={color} onChange={e=>tint(e.target.value)}/>
            </label>
            {brand&&<span className="tc-presets">{[...new Set([brand.ink,brand.paper,brand.accent,selected.part.color])].map(hex=>
              <button key={hex} aria-label={hex} type="button" title={hex} aria-pressed={hex.toLowerCase()===color.toLowerCase()}
                style={{backgroundColor:hex}} onClick={()=>tint(hex)}/>)}</span>}
            <button type="submit" data-access={entryRule(selected)} className="sb dark"  disabled={!!disabled || !valid}>
              <Plus size={16}/>{t('Insert','Insérer')}
            </button>
          </div>
        </form>}
        <div hidden={!!selected}>
          <div className="creative-tools">
            <label><Search size={16}/><input type="search" value={term} placeholder={find} aria-label={find}
              onChange={e=>{search(e.target.value);reset()}}/></label>
            <select value={filter} aria-label={t('Filter by collection','Filtrer par collection')}
              onChange={e=>{narrow(e.target.value);reset()}}>
              <option value="">{tab==='vector'? t('All categories','Toutes les catégories'):t('All collections','Toutes les collections')}</option>
              {tab==='vector'&&<option>{drawable}</option>}
              {labels.map(name=><option key={name}>{name}</option>)}
            </select>
            <small>{found.length} {found.length===1?t('result','résultat'):t('results','résultats')}</small>
          </div>
          <div className="vl-scroll" ref={body}>
            {!found.length && <p role="status">{t('No match. Try a different search.', 'Aucun résultat. Modifiez la recherche.')}
              {tab==='vector'&&<button type="button" className="sb vl-more" onClick={()=>{search('');narrow(drawable);reset()}}>
                {t('Show hand-drawn artwork','Voir les dessins à la main')}
              </button>}
            </p>}
            <div className="creative-grid">
              {found.slice(0,limit).map(e=>{
                const key=entryRule(e), isLocked=!rights.enabled(key)||!entitled(e.pack,rights)
                return <button key={e.key} data-access={key} type="button" className="creative-tile" title={e.name[lang]}
                  onClick={event=>activate(e,event.currentTarget)}>
                  <EntryPreview entry={e} page={page} fr={fr}/>
                  <strong>{e.name[lang]}</strong>
                  <small>{isLocked && <LockKeyhole size={13}/>}{isLocked?rights.unlock(key):groupName(e)}</small>
                </button>
              })}
            </div>
            {limit<found.length && <button type="button" className="sb vl-more"
              onClick={()=>expand(limit+24)}>{t('Show more','Voir plus')}</button>}
          </div>
        </div>
      </div>}
    </div>
  </Dialog>,document.body)
}
