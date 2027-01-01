import { useState } from 'react'
import { Check } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import { jpegSource } from '../catalog/catalog'
import { included, mediaRule, photoAccess, type Asset } from '../media/mediaStore'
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
// External media, uploads with originals, credits and pack entitlements stay
// in the full picker, where the source and usage review are available.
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
  const allowed=rights.can('projects.write')&&rights.can('assets.read')&&rights.enabled('tool.media')
  const begin=useOperation(project,pageId,selection,replacing,workspace,rights.plan,
    rights.matrix,allowed)
  if(!allowed)return null
  const permitted=included.filter(asset=>{
    const key=mediaRule(asset)
    return key&&photoAccess(key).every(k=>rights.enabled(k))
  })
  const categories=[...new Set(permitted.map(a=>a.category))].sort()
  const category=categories.includes(subject)?subject:''
  const translated:Record<string,string>={Architecture:'Architecture',Landscape:'Paysages',Hospitality:'Hôtellerie',
    Furniture:'Mobilier',Craft:'Artisanat',Dining:'Restauration',Wellness:'Bien-être',People:'Personnes',
    Fashion:'Mode',Product:'Produits',Floral:'Fleurs',Music:'Musique',Sport:'Sport'}
  const categoryName=(value:string)=>fr?(translated[value]??value):value
  const term=query.toLowerCase().trim()
  const options=permitted.filter(asset=>(!category||asset.category===category)&&
    [asset.name,asset.category,categoryName(asset.category),asset.tags].join(' ').toLowerCase().includes(term))
  // Quick browse is not a recent-files claim. Search and categories always
  // cover the entire entitled built-in catalogue, and replacement stays full.
  const overview=!replacing&&!term&&!category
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
    }catch(e){
      if(!(e instanceof DOMException&&e.name==='AbortError'))warn(true)
    }finally{work(false)}
  }
  return <section className="photo-shelf" data-replacing={replacing} aria-busy={busy}>
    <b>{replacing?(fr?'Remplacer la photo':'Replace photo'):(fr?'Photos incluses':'Included photos')}</b>
    <input type="search" aria-label={label} placeholder={label} value={query}
      onChange={e=>{search(e.target.value);pick(undefined)}}/>
    {categories.length>0&&<label className="photo-category">
      {fr?'Catégorie':'Category'}
      <select aria-label={fr?'Catégorie de photo':'Photo category'} value={category}
        onChange={e=>{setSubject(e.target.value);pick(undefined)}}>
        <option value="">{fr?'Toutes les catégories':'All categories'}</option>
        {categories.map(name=><option key={name} value={name}>{categoryName(name)}</option>)}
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
