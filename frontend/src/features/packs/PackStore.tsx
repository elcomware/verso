import { PreviewActions } from '../plans/PreviewActions'
import { useTemplateColours } from '../brand/TemplateColours'
import { useEffect, useRef, useState } from 'react'
import { Bookmark, Check, ChevronDown, ArrowUpRight, Pin, Search, SlidersHorizontal } from 'lucide-react'
import { features } from '../../app/release'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { packs } from '../catalog/guidedProjects'
import { blankPage, createProject, id, type Project } from '../projects/model'
import { plans, type Plan } from '../plans/plans'
import { libraryPacks, validLayers } from '../layers/layers'
import { groupInsert } from '../layers/layerFolders'
import { canReuseLayers, eligible, entitled } from '../creative/access'
import { catalogue, entryRule, instantiate, type Entry } from '../creative/catalogue'
import { EntryPreview } from '../creative/LibraryPicker'
import { photos, photoAllowed, type Photo } from '../creative/photos'
import { Organisation } from '../teams/Organisation'
import { categories, matchesWords, tagLine } from './packDiscovery'
import { PackRecovery } from './PackRecovery'
import { PackDownloads, PackNavigation, type PackMode } from './PackDownloads'
import { AnnualButton, PackOffers } from './PackOffers'
import type { PackDiscoveryTarget } from '../media/discoveryIndex'
import './packStore.css'
import { CategoryIcon, categoryColor } from '../../ui/CategoryIcon'
import { packMaterial, materialCategory } from '../../ui/creativeMaterial'
import '../../ui/creativeMaterial.css'

// The photos, artwork recipes and layouts ship inside the app. Store only references
// per local account. Neither these preferences nor past installations grant access.
function readShelf(key?: string): string[] {
  if (!key) return []
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(rows) ? libraryPacks.filter(name => rows.includes(name)) : []
  } catch {
    return []
  }
}
export function usePackShelf(prefix?: string) {
  const installedKey = prefix && prefix + 'installed-v1'
  const savedKey = prefix && prefix + 'saved'
  const [installed, setInstalled] = useState(() => readShelf(installedKey))
  const [saved, setSaved] = useState(() => readShelf(savedKey))
  const [error, setError] = useState('')
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key || e.key === installedKey) setInstalled(readShelf(installedKey))
      if (!e.key || e.key === savedKey) setSaved(readShelf(savedKey))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [installedKey, savedKey])
  function toggle(name: string, action: 'bookmark' | 'install') {
    const install = action === 'install',
      key = install ? installedKey : savedKey
    if (!key) return setError('Local storage is unavailable in this workspace.')
    const rows = readShelf(key)
    const next = rows.includes(name) ? rows.filter((n) => n !== name) : [...rows, name]
    try {
      localStorage.setItem(key, JSON.stringify(next))
      if (install) setInstalled(next)
      else setSaved(next)
      setError('')
    } catch {
      setError('Could not update this device. Check your storage space and try again.')
    }
  }
  return { installed, saved, toggle, error, clear: () => setError('') }
}

type Props = {
  plan: () => void
  open: (p: Project) => void
  shelf: ReturnType<typeof usePackShelf>
  target?:PackDiscoveryTarget
  clearTarget?:()=>void
}
const industryName = (name: string) => (name === 'Nonprofit' ? 'Nonprofit / NGO' : name)
function Filter({
  label,
  value,
  options,
  display = industryName,
  pick,
}: {
  label: string
  value: string
  options: readonly string[]
  display?: (name: string) => string
  pick: (s: string) => void
}) {
  return (
    <label className="pk-filter">
      <select aria-label={label} value={value} onChange={(e) => pick(e.target.value)}>
        {options.map((v) => (
          <option key={v} value={v}>
            {display(v)}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  )
}


const shelves = ['All packs', 'Installed', 'Saved'] as const
const blank = blankPage()
const lines = libraryPacks.map(name => {
  const sector = packs.find(p => p.name === name)
  return {
    name,
    sector:sector?.sector ?? 'Components',
    tags:sector ? [tagLine(sector,false),tagLine(sector,true)] : ['Components','Composants'],
    parts:catalogue.filter(e=>e.pack===name),
    media:photos.filter(p=>p.pack===name),
  }
}).filter(row=>row.parts.length || row.media.length).sort((a,b)=>
  Number(b.sector==='Components')-Number(a.sector==='Components'))
type Row = typeof lines[number]
const materialFor=(row:Row)=>packMaterial(row.media.length,row.parts.map(part=>part.kind))
const industries = [...new Set(lines.map(p=>p.sector))].sort()

function PackArt({item,fr}:{item:Row;fr:boolean}) {
  // Show one photograph and two native components for a mixed collection.
  const mixed=item.sector==='Components' && item.media.length>0
  const media=mixed?item.media.slice(0,1):item.media
  const parts=mixed?item.parts.slice(0,2):item.parts
  return <span className={media.length?'pk-photo-art':'pk-piece-art'} aria-hidden>
    {media.map(p=><img key={p.id} alt="" loading="lazy" src={p.preview}/>)}
    {parts.map(entry=><EntryPreview key={entry.key} entry={entry} page={blank} fr={fr}/>)}
  </span>
}

function PackDialog({item,close,shelf,open,plan}: Props & {item:Row;close:()=>void}) {
  const rights=usePolicy(), {fr}=rights, lang=Number(fr)
  const t=(en:string,french:string)=>fr?french:en
  const {enabled,brand}=useTemplateColours()
  const palette=enabled?brand:null
  const current=useRef(rights)
  current.current=rights
  const live=useRef(true)
  useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
  const [busy,wait]=useState(false),[error,warn]=useState('')
  const {name,parts,media}=item
  const rule='pack.'+name
  const active=shelf.installed.includes(name), saved=shelf.saved.includes(name)
  const allowed=entitled(name,rights)
  const viewPlan=()=>{close();plan()}
  async function usePart(asset:Entry|Photo) {
    if(busy)return
    const key='load' in asset?'photo.'+asset.id:entryRule(asset)
    if(!current.current.requireAccess(key))return
    if(!entitled(name,current.current))return viewPlan()
    const pg=blankPage()
    const label='label' in asset ? asset.label[lang] : asset.name[lang]
    const unavailable=t('Check your workspace access.','Vérifiez vos droits dans cet espace.')
    wait(true);warn('')
    try {
      if('load' in asset) {
        if(!photoAllowed(asset,current.current))return warn(unavailable)
        const src=await asset.load()
        if(!live.current)return
        pg.layers=[{id:id(),kind:'image',photo:src,name:label.slice(0,60),photoFit:'fit',x:0,y:0,w:1,h:1,libraryPack:name,libraryItem:key}]
      } else {
        const layers=instantiate(asset.key,'square',pg,current.current,undefined,undefined,palette)
        if(!layers)return warn(unavailable)
        if(palette){
          pg.brand={...pg.brand!,name:palette.name,ink:palette.ink,paper:palette.paper,accent:palette.accent}
          pg.fill=palette.paper
        }else if(asset.kind==='pattern')pg.fill=asset.motif.paper
        pg.layers=layers.length>1?groupInsert(layers,label):layers
      }
      const r=current.current
      if(!r.requireAccess(key))return
      if(!r.can('assets.read') || !canReuseLayers(pg.layers,r) || !validLayers(pg))return warn(unavailable)
      close()
      open({...createProject(),name:label,locale:fr?'fr':'en',format:'square',pages:[pg]})
    } catch {if(live.current)warn(t('Could not load this item.','Chargement impossible.'))}
    finally {if(live.current)wait(false)}
  }
  const [choice,select]=useState<Entry|Photo>(parts[0]??media[0])
  const keyOf=(asset:Entry|Photo)=>'load' in asset?'photo.'+asset.id:entryRule(asset)
  const label=(asset:Entry|Photo)=>'load' in asset?asset.label[lang]:asset.name[lang]
  const preview=(asset:Entry|Photo)=>'load' in asset?
    <img alt="" src={asset.preview}/>:<EntryPreview entry={asset} page={blank} fr={fr}/>
  return <Dialog title={name} width={960} close={close} closeLabel={t('Close','Fermer')}>
    <section className="creative-view pk-pieces" data-creative-material={materialFor(item)} style={categoryColor(materialCategory(materialFor(item)))}>
      <PackRecovery name={rule}/>
      <div className="pk-browser">
        <div className="pk-stage">
          {choice&&<div className="pk-artwork" key={keyOf(choice)}>{preview(choice)}</div>}
          <div className="creative-grid">
          {[...parts,...media].map(asset=><button type="button" className="creative-tile" key={keyOf(asset)}
            aria-pressed={asset===choice} disabled={busy} onClick={()=>{select(asset);warn('')}}>
            {preview(asset)}<strong>{label(asset)}</strong>
          </button>)}
        </div>
        </div>
        {choice&&<aside className="pk-item-detail" aria-label={t('Item preview','Aperçu de l’élément')}>
          <small className="pk-material-eyebrow">{t('Verso collection','Collection Verso')}</small>
          <h3>{name}</h3>
          <p>{item.tags[lang]}</p>
          <dl>
            {!!media.length&&<><dt>Photos</dt><dd>{media.length}</dd></>}
            {!!parts.length&&<><dt>{t('Design elements','Éléments graphiques')}</dt><dd>{parts.length}</dd></>}
          </dl>
          <strong>{label(choice)}</strong>
          <small>{'load' in choice?'Photo':choice.kind==='pattern'?t('Pattern','Motif'):
            choice.kind==='component'?t('Component','Composant'):t('Graphic','Illustration')}</small>
      <div className="creative-actions">
        {allowed || active ? <button type="button" className="sb" onClick={()=>shelf.toggle(name,'install')}>
          <Pin size={16}/>{active?t('Unpin pack','Détacher'):t('Pin pack','Épingler')}</button> : null}
        <button className="sb" onClick={()=>shelf.toggle(name,'bookmark')} aria-pressed={saved}>
          <Bookmark size={16} fill={saved?'currentColor':'none'}/>{saved?t('Saved','Enregistré'):t('Save pack','Enregistrer')}</button>
      </div>
          {!allowed&&features.plans&&<AnnualButton offerKey={rule}/>}
          {(shelf.error||error)&&<p role="alert">{error||shelf.error}</p>}
        </aside>}
      </div>
      {choice&&<footer className="pk-preview-footer">
        <p>{t('The selected item opens as an editable copy. The pack remains unchanged.',
          'L’élément choisi s’ouvre en copie modifiable. Le pack reste inchangé.')}</p>
        <div className="pk-preview-controls">
          <button type="button" className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
          <PreviewActions access={[keyOf(choice),rule,'tool.graphics']} className="pk-copy-action">
            <button type="button" className="sb dark" disabled={busy||!rights.can('projects.write')}
              onClick={()=>void usePart(choice)}>
              {t('Open a copy','Ouvrir une copie')}<ArrowUpRight size={16}/>
            </button>
          </PreviewActions>
        </div>
      </footer>}
    </section>
  </Dialog>
}
export function PackStore(props: Props) {
  return features.packs ? <Catalogue {...props} /> : null
}
function Catalogue(props:Props) {
  const rights=usePolicy(), {fr}=rights, {shelf}=props
  const t=(en:string,french:string)=>fr?french:en
  const [mode,chooseMode]=useState<PackMode>(props.target?'media':'bundled')
  const [target,rememberTarget]=useState(props.target)
  const [section,go]=useState<(typeof shelves)[number]>('All packs')
  const [tier,plan]=useState('All plans'),[sector,industry]=useState('All industries')
  const [query,search]=useState(''),[sort,order]=useState('Featured')
  const [expanded,expand]=useState(false)
  const [shortcuts,showShortcuts]=useState(false)
  const [view,choose]=useState('All items')
  const [item,show]=useState<Row>()
  const selected=section==='Installed'?shelf.installed:section==='Saved'?shelf.saved:null
  const shelfRows=lines.filter(p=>!selected||selected.includes(p.name))
  const results=shelfRows.filter(p=>
    (tier==='All plans'||eligible(p.name,rights).includes(tier as Plan)) &&
    (sector==='All industries'||p.sector===sector) &&
    (view==='All items'||(view==='Photos'?p.media.length>0:p.parts.some(e=>e.kind===view))) &&
    matchesWords(query,p.name,p.sector,...p.tags,...p.parts.flatMap(e=>[...e.name,...e.category]),
      ...p.media.flatMap(m=>['photo',...m.label,m.keywords])))
  if(sort==='A to Z')results.sort((a,b)=>a.name.localeCompare(b.name))
  if(sort==='Included first')results.sort((a,b)=>Number(entitled(b.name,rights))-Number(entitled(a.name,rights)))
  const featured=lines.find(row=>row.media.some(photo=>photo.id==='plate-hotel'))??lines.find(row=>row.media.length)
  const filtered=tier!=='All plans'||sector!=='All industries'||!!query||view!=='All items'
  function clear(){search('');choose('All items');plan('All plans');industry('All industries')}
  const inspect=(name:string)=>{
    const match=lines.find(p=>p.name===name)
    if(match){chooseMode('bundled');show(match)}
  }
  const labels:Record<string,string>={
    'All packs':t('All packs','Tous'),Installed:t('Pinned','Épinglés'),Saved:t('Saved','Enregistrés'),
    'All industries':t('All industries','Tous les secteurs'),'All plans':t('All plans','Toutes les offres'),
    'All items':t('All items','Tous les éléments'),pattern:t('Patterns','Motifs'),component:t('Components','Composants'),
    Components:t('Components','Composants'),Featured:t('Featured','Sélection'),'A to Z':t('A to Z','De A à Z'),
    'Included first':t('Included first','Inclus en premier'),
  }
  const display=(name:string)=>labels[name]??industryName(name)
  if(mode!=='bundled')return <section className="pack-store">
    <PackDownloads open={props.open} mode={mode} chooseMode={chooseMode} inspect={inspect} initialTarget={target} targetConsumed={()=>{rememberTarget(undefined);props.clearTarget?.()}}/>
  </section>
  return <section className="pack-store" data-filters={expanded}>
    {featured&&section==='All packs'&&!filtered&&<section className="pack-hero">
      <img src={featured.media[0].preview} alt=""/>
      <small>{t('Verso collection','Collection Verso')}</small>
      <h2>{featured.name}</h2>
      <span>{featured.tags[Number(fr)]}</span>
      <button className="sb" onClick={()=>show(featured)}>{t('Explore pack','Explorer le pack')} →</button>
    </section>}
    <div className="pk-head">
      <div className="pk-browse">
        <h2>{t('Curated collections','Collections choisies')}</h2>
        <button type="button" className="pk-toggle" aria-expanded={expanded}
          aria-label={t('Pack filters','Filtres de packs')} onClick={()=>expand(!expanded)}>
          <SlidersHorizontal/>
        </button>
      </div>
      <PackNavigation mode={mode} chooseMode={chooseMode}/>
      <div className="pk-shelves" role="group" aria-label={t('Pack library','Packs')}>
        {shelves.map(tab=><button key={tab} aria-pressed={section===tab} onClick={()=>{go(tab);clear()}}>
          {display(tab)}<span>{(tab==='Installed'?shelf.installed:tab==='Saved'?shelf.saved:lines).length}</span>
        </button>)}
      </div>
    </div>
    {features.teams&&rights.enabled('packs')&&rights.signedIn&&<Organisation open={props.open} shelf={section} query={query}
      hidden={tier!=='All plans'||sector!=='All industries'||view!=='All items'}/>}
    {features.plans&&section==='All packs'&&!filtered&&<PackOffers inspect={inspect}/>}
    <div className="pk-discovery-controls" data-shortcuts={shortcuts}>
    <div className="pk-facet-bar">
    <div className="pk-categories" role="group" aria-label={t('Pack categories','Catégories')} style={categoryColor("packs")}>
      {[...categories,['Components','Components','Composants']].map(([key,en,french])=>
        <button key={key} aria-pressed={sector===key} onClick={()=>industry(key)}>{t(en,french)}</button>)}
    </div>
    <div className="pk-summary">
      <b aria-live="polite">{filtered?t(
        results.length+' of '+shelfRows.length+' '+(shelfRows.length===1?'pack':'packs'),
        results.length+' sur '+shelfRows.length+' '+(shelfRows.length===1?'pack':'packs')):results.length+' '+(results.length===1?'pack':'packs')}</b>
      {filtered&&<button onClick={clear}>{t('Clear filters','Effacer les filtres')}</button>}
    </div>
    </div>
    <div className="pk-filters">
      <label className="pk-search"><Search/><input type="search" onFocus={()=>expand(true)} aria-label={t('Search packs','Rechercher des packs')}
        placeholder={t('Search packs or parts','Rechercher un pack ou un élément')} value={query} onChange={e=>search(e.target.value)}/></label>
      <Filter display={display} label={t('Industry','Secteur')} value={sector} options={['All industries',...industries]} pick={industry}/>
      {features.plans&&<Filter display={display} label={t('Plan','Offre')} value={tier} options={['All plans',...plans]} pick={plan}/>}
      <Filter display={display} label={t('Sort packs','Trier')} value={sort} options={['Featured','Included first','A to Z']} pick={order}/>
      <Filter display={display} label={t('Contents','Contenu')} value={view} options={['All items','component','pattern','Photos']} pick={choose}/>
      <button type="button" className="pk-category-toggle" aria-expanded={shortcuts} aria-label={t('Category shortcuts','Raccourcis de catégories')}
        onClick={()=>showShortcuts(!shortcuts)}><SlidersHorizontal/><span>{t('Categories','Catégories')}</span></button>
    </div>
    </div>
    <div className="pk-grid">
      {results.map(p=>{
        const installed=shelf.installed.includes(p.name), saved=shelf.saved.includes(p.name)
        return <article key={p.name} data-creative-material={materialFor(p)} style={categoryColor(materialCategory(materialFor(p)))}>
          <button className="g-pack" onClick={()=>show(p)} aria-label={t('Preview ','Aperçu ')+p.name}>
            <PackArt item={p} fr={fr}/>
            <span className="pk-label creative-material-caption"><b>{p.name}</b></span>
            <small className="pk-card-meta" title={p.tags[Number(fr)]}>
              <span className="pk-counts" aria-label={t('Pack contents','Contenu du pack')}>
                {!!p.parts.length&&<span>{p.parts.length} {p.parts.length===1?t('design part','élément créatif'):t('design parts','éléments créatifs')}</span>}
                {!!p.media.length&&<span>{p.media.length} {p.media.length===1?t('photo','photo'):t('photos','photos')}</span>}
              </span>
              {installed&&<span className="pk-installed"><Check/>{display('Installed')}</span>}
            </small>
          </button>
          <button className="pk-bookmark" aria-label={(saved?t('Unsave ','Retirer '):t('Save ','Enregistrer '))+p.name}
            aria-pressed={saved} onClick={()=>shelf.toggle(p.name,'bookmark')}>
            <Bookmark fill={saved?'currentColor':'none'}/></button>
        </article>
      })}
    </div>
    {!item&&shelf.error&&<p role="alert">{shelf.error}</p>}
    {!results.length&&<div className="pk-empty" data-creative-material="collection" style={categoryColor("packs")}>
      <span className="creative-material-emblem" aria-hidden="true"><CategoryIcon kind="packs" size={22}/></span>
      <h2>{t('No packs here','Aucun pack ici')}</h2>
      <button data-access="action.packs.browse_all_packs" className="sb" onClick={()=>{clear();go('All packs')}}>{t('Browse all packs','Voir tous les packs')}</button>
    </div>}
    {item&&<PackDialog {...props} item={item} close={()=>{shelf.clear();show(undefined)}}/>}
  </section>
}
