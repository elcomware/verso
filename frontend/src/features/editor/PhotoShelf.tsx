import { useState, useEffect } from 'react'
import { localNamespace } from '../../adapters/platform'
import { photoShelfGroups, nextPhotoRecent, recentPhotoKey } from './photoShelfGroups'
import { Check } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { jpegSource } from '../catalog/catalog'
import { included, mediaRule, photoAccess, preferences, type Asset } from '../media/mediaStore'
import { id, formatInfo, type Project } from '../projects/model'
import { validLayerPhoto } from '../media/raster'
import type { Layer } from '../layers/layers'
import { placed, usePlacement, type Placement } from './placement'
import './photoShelf.css'

type Props={
  project:Project;pageId:string;selection:string;replacing:boolean
  place:(layer:Layer)=>void;workspace?:string
}

// The small offline shelf uses only Verso's bundled, licensed photographs.
// Recent selections and collection memberships are local metadata, filtered
// to eligible included photos. Other sources stay in the full reviewed picker.
export function PhotoShelf({project,pageId,selection,replacing,place,workspace}:Props){
  const rights=usePolicy()
  const fr=project.locale==='fr'
  const drag=usePlacement()
  const [query,search]=useState('')
  const [subject,setSubject]=useState('')
  const [expanded,expand]=useState(false)
  const [picked,pick]=useState<Asset>()
  const [busy,work]=useState(false)
  const [error,warn]=useState(false)
  const [,refresh]=useState(0)
  const scoped=workspace&&workspace===localNamespace()?workspace:undefined
  const historyKey=recentPhotoKey(scoped)
  useEffect(()=>{
    const changed=(e:StorageEvent)=>{if(e.key===historyKey||e.key===scoped+'.studio-media-v1')refresh(v=>v+1)}
    window.addEventListener('storage',changed)
    return ()=>window.removeEventListener('storage',changed)
  },[historyKey,scoped])
  function readRecent():unknown{
    try{return historyKey?JSON.parse(localStorage.getItem(historyKey)||'[]'):[]}catch{return []}
  }
  const allowed=rights.can('projects.write')&&rights.can('assets.read')&&rights.enabled('tool.media')
  const begin=useOperation(project,pageId,selection,replacing,workspace,rights.plan,
    rights.matrix,allowed)
  if(!allowed)return null
  const permitted=included.filter(asset=>{
    const key=mediaRule(asset)
    return key&&photoAccess(key).every(k=>rights.enabled(k))
  })
  const categories=[...new Set(permitted.map(a=>a.category))].sort()
  const available=permitted.map(a=>a.id)
  const groups=photoShelfGroups(available,readRecent(),scoped?preferences(scoped).collections:[])
  const selectedGroup=groups.collections.find(g=>'collection:'+g.id===subject)
  const recent=subject==='recent'&&groups.recent.length>0
  const category=categories.includes(subject)?subject:''
  const filterValue=recent?'recent':selectedGroup?'collection:'+selectedGroup.id:category
  const ids=recent?groups.recent:selectedGroup?.items
  const byId=new Map(permitted.map(a=>[a.id,a]))
  const ordered=ids?ids.flatMap(id=>byId.get(id)??[]):permitted
  const translated:Record<string,string>={Architecture:'Architecture',Landscape:'Paysages',Hospitality:'Hôtellerie',
    Furniture:'Mobilier',Craft:'Artisanat',Dining:'Restauration',Wellness:'Bien-être',People:'Personnes',
    Fashion:'Mode',Product:'Produits',Floral:'Fleurs',Music:'Musique',Sport:'Sport'}
  const categoryName=(value:string)=>fr?(translated[value]??value):value
  const term=query.toLowerCase().trim()
  const options=ordered.filter(asset=>(!category||asset.category===category)&&
    [asset.name,asset.category,categoryName(asset.category),asset.tags].join(' ').toLowerCase().includes(term))
  // Browse stays full-catalogue unless the user explicitly chooses a filter.
  const overview=!replacing&&!term&&!filterValue
  const visible=overview&&!expanded?options.slice(0,6):options
  const label=fr?'Rechercher une photo':'Search photos'
  async function choose(asset:Asset,point?:Parameters<Placement>[0]){
    const libraryItem=mediaRule(asset)
    if(busy||!libraryItem||!photoAccess(libraryItem).every(key=>rights.requireAccess(key)))return
    const guard=begin()
    work(true)
    warn(false)
    try{
      const image=new Image()
      image.src=asset.src
      await image.decode()
      const photo=await jpegSource(asset.src)
      guard()
      if(!validLayerPhoto(photo))throw Error()
      const [w,h]=formatInfo(project.format)
      const ratio=image.naturalWidth*h/(image.naturalHeight*w)
      const width=Math.min(.55,.55*ratio)
      place(placed({id:id(),kind:'image',photo,name:asset.name,libraryItem,
        w:width,h:width/ratio,photoFit:'fit'},point))
      // This is explicit recent selection, not a claim of persisted project use.
      // Store only a bundled ID, never source pixels, project IDs or private files.
      if(historyKey&&scoped===localNamespace())try{
        localStorage.setItem(historyKey,JSON.stringify(nextPhotoRecent(readRecent(),asset.id,available)))
        refresh(v=>v+1)
      }catch{}
    }catch(e){
      if(!(e instanceof DOMException&&e.name==='AbortError'))warn(true)
    }finally{work(false)}
  }
  return <section className="photo-shelf" data-replacing={replacing} aria-busy={busy}>
    <b>{replacing?(fr?'Remplacer la photo':'Replace photo'):(fr?'Photos incluses':'Included photos')}</b>
    <input type="search" aria-label={label} placeholder={label} value={query}
      onChange={e=>{search(e.target.value);pick(undefined)}}/>
    {categories.length>0&&<label className="photo-category">
      {groups.recent.length||groups.collections.length?(fr?'Parcourir':'Browse'):(fr?'Catégorie':'Category')}
      <select aria-label={fr?'Catégorie de photo':'Photo category'} value={filterValue}
        onChange={e=>{setSubject(e.target.value);pick(undefined)}}>
        <option value="">{groups.recent.length||groups.collections.length?(fr?'Toutes les photos':'All included photos'):(fr?'Toutes les catégories':'All categories')}</option>
        {groups.recent.length>0&&<option value="recent">{fr?'Choix récents':'Recently chosen'} ({groups.recent.length})</option>}
        <optgroup label={fr?'Catégories':'Categories'}>
          {categories.map(name=><option key={name} value={name}>{categoryName(name)}</option>)}
        </optgroup>
        {groups.collections.length>0&&<optgroup label={fr?'Collections · photos incluses':'Collections · included photos'}>
          {groups.collections.map(g=><option key={g.id} value={'collection:'+g.id}>{g.name} ({g.items.length})</option>)}
        </optgroup>}
      </select>
    </label>}
    {!options.length&&<small role="status">{fr?'Aucune photo disponible.':'No matching photos.'}</small>}
    <div className="photo-tiles">
      {visible.map(asset=><button type="button" key={asset.id} data-photo={asset.id}
        disabled={busy} title={asset.name} aria-label={asset.name} aria-pressed={picked===asset}
        {...(replacing?{}:drag(point=>choose(asset,point)))}
        onClick={()=>innerWidth<=680?pick(asset):choose(asset)}>
        <img src={asset.src} loading="lazy" draggable={false} alt=""/>
        {picked===asset&&<Check size={16}/>}
      </button>)}
    </div>
    {overview&&options.length>6&&<button className="photo-expand" type="button" aria-expanded={expanded}
      onClick={()=>{expand(!expanded);pick(undefined)}}>
      {expanded?(fr?'Afficher moins de photos':'Show fewer photos'):
        (fr?'Afficher toutes les photos':'Show all photos')+' ('+options.length+')'}
    </button>}
    {picked&&visible.includes(picked)&&<button className="photo-choose" type="button" disabled={busy}
      onClick={()=>choose(picked)}>{replacing?(fr?'Remplacer la photo':'Replace photo'):(fr?'Insérer la photo':'Insert photo')}</button>}
    {error&&<small role="alert">{fr?'Impossible d’utiliser cette photo.':'Could not place this photo.'}</small>}
  </section>
}
