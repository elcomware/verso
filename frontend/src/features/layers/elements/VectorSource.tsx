import { usePolicy } from '../../../app/Policy'
import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft, ArrowRight, Check, Combine, Diamond, Expand, Image as ImageIcon,
  LayoutGrid, MapPin, MessageSquare, Minus, MoveRight, PenLine, Search, Shapes, Users, X, ZoomIn,
  type LucideIcon,
} from 'lucide-react'
import { InspectorFold } from '../../editor/InspectorFold'
import type { Layer } from '../layers'
import { elements } from './catalog'
import { categories, elementGroups, filterElements, type ElementAsset } from './elements'
import { peoplePaths } from './people'
import { Preview } from './ElementPicker'
import './vectorSource.css'

type Group = keyof typeof elementGroups
type Props = { l: Layer; fr: boolean; change: (patch: Partial<Layer>) => void }
type Selection = { items: ElementAsset[]; index: number }
const icons: Record<Group, LucideIcon> = {
  Geometry: Shapes, Icons: LayoutGrid, Markers: MapPin, Callouts: MessageSquare, Connectors: MoveRight,
  Flowchart: Combine, Rules: Minus, Illustrations: ImageIcon, Drawable: PenLine, People: Users,
}
const groups = (Object.keys(elementGroups) as Group[]).map(key => ({
  key, items: filterElements(elements, key, ''),
}))
const label = (item: ElementAsset, fr: boolean) => fr ? item.fr : item.en

const Artwork=memo(function Artwork({item,l}: {item:ElementAsset; l:Layer}) {
  return <Preview item={item} ink={l.ink!} paper={l.elementPaper}
    palette={item.id===l.elementId ? l.elementPalette : undefined}/>
})

function AssetGroup({title,icon,items,l,children}:{
  title:string; icon:LucideIcon; items:ElementAsset[]; l:Layer; children:()=>ReactNode
}) {
  const [open,setOpen]=useState(false)
  const samples=items.length>3?[items[0],items[Math.floor(items.length/2)],items[items.length-1]]:items
  return <InspectorFold title={title} icon={icon} className="vf-collection"
    onToggle={e=>setOpen(e.currentTarget.open)}
    summary={<>
      <span className="vf-samples" data-category={items[0]?.category} aria-hidden>{samples.map(item=><Artwork key={item.id} item={item} l={l}/>)}</span>
      <span className="vf-count">{items.length}</span>
    </>}>
    {open&&children()}
  </InspectorFold>
}

function FullPreview({l,fr,selection,close,replace}:{
  l:Layer; fr:boolean; selection:Selection; close:()=>void; replace:(item:ElementAsset)=>void
}) {
  const ref=useRef<HTMLDialogElement>(null)
  const {items}=selection
  const [index,setIndex]=useState(selection.index)
  const item=items[index]
  const selected=l.elementId===item.id
  const step=(by:number)=>setIndex(i=>(i+by+items.length)%items.length)
  useLayoutEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className="vf-preview" aria-label={fr?'Aperçu de l’élément':'Element preview'}
    onClick={e=>{if(e.target===ref.current)close()}} onCancel={close}
    onKeyDown={e=>{
      e.stopPropagation()
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault()
        step(e.key==='ArrowLeft'?-1:1)
      }
    }}>
    <div>
      <header>
        <strong aria-live="polite">{label(item,fr)}</strong>
        <button type="button" aria-label={fr?'Fermer l’aperçu':'Close preview'} onClick={close}><X/></button>
      </header>
      <Artwork item={item} l={l}/>
      <footer>
        <button type="button" aria-label={fr?'Élément précédent':'Previous element'} disabled={items.length<2} onClick={()=>step(-1)}><ArrowLeft/></button>
        <span>{index+1} / {items.length}</span>
        <button type="button" aria-label={fr?'Élément suivant':'Next element'} disabled={items.length<2} onClick={()=>step(1)}><ArrowRight/></button>
        <button type="button" className="vf-use" data-access={'object.'+item.id} disabled={selected||l.locked}
          onClick={()=>{replace(item);close()}}>
          {selected?(fr?'Élément actuel':'Current element'):(fr?'Remplacer l’élément':'Replace element')}
        </button>
      </footer>
    </div>
  </dialog>
}

export default function VectorSource({l,fr,change}: Props) {
  const rights=usePolicy()
  const part=peoplePaths.find(e=>e.id===l.elementId)
  const current=part??elements.find(e=>e.id===l.elementId)
  const [query,find]=useState('')
  const [selection,preview]=useState<Selection>()
  // Put relevant groups first, but don't reorder the list underneath a click.
  const [ordered]=useState(()=>{
    const rank=(key:Group)=>current?.drawReady&&key==='Drawable'?0:current?.person&&key==='People'?1:
      key===current?.category?2:3
    return [...groups].sort((a,b)=>rank(a.key)-rank(b.key))
  })
  if(!current)return null
  const t=(en:string,french:string)=>fr?french:en
  // A registered portrait part must retain the same role and position.
  const variants=part?peoplePaths.filter(e=>Math.floor((e.id-151)/4)===Math.floor((part.id-151)/4)):undefined
  const home=variants??ordered.find(g=>g.items.some(e=>e.id===current.id))!.items
  const results=query.trim()?filterElements(elements,'',query):undefined
  const category=part?t('Portrait','Personnage'):categories[current.category][fr?1:0]
  const enlarge=(items:ElementAsset[],index:number)=>preview({items,index})
  const replace=(item:ElementAsset)=>{
    if(l.locked||item.id===current.id||!rights.requireAccess('object.'+item.id))return
    // Keep the frame, name, group, ink and timeline. Only the source art
    // and its own pigment overrides change.
    change({elementId:item.id,elementPalette:undefined,
      ...(l.name===current.en||l.name===current.fr?{name:label(item,fr)}:{})})
  }
  const grid=(items:ElementAsset[])=>(
    <div className="vf-swaps">
      {items.map((item,index)=>{
        const name=label(item,fr)
        const active=item.id===current.id
        const zoom=t('Preview','Aperçu')+' · '+name
        return <div key={item.id} className="vf-tile">
          <button type="button" className="vf-choose" data-access={'object.'+item.id} aria-pressed={active} disabled={l.locked}
            title={name} onClick={()=>replace(item)}>
            <Artwork item={item} l={l}/>
            <span>{name}</span>
            {active&&<Check aria-hidden/>}
          </button>
          <button type="button" className="vf-magnify" aria-label={zoom} title={zoom}
            onClick={()=>enlarge(items,index)}><ZoomIn aria-hidden/></button>
        </div>
      })}
    </div>
  )
  return <div className="vf-source">
    <button data-access="action.layers.enlarge_preview" type="button" className="vf-current" title={t('Enlarge preview','Agrandir l’aperçu')}
      onClick={()=>enlarge(home,home.findIndex(e=>e.id===current.id))}>
      <Artwork item={current} l={l}/>
      <span><b>{label(current,fr)}</b><small>{category}</small></span>
      <Expand aria-hidden/>
    </button>
    <div className="vf-browse">
      <strong>{t('Replace element','Remplacer l’élément')}</strong>
      {!variants&&<label>
        <Search aria-hidden/>
        <input type="search" aria-label={t('Find replacement','Chercher un autre élément')}
          placeholder={t('Search all elements','Rechercher un élément')} value={query}
          onChange={e=>find(e.target.value)}/>
      </label>}
    </div>
    {variants?<AssetGroup title={t('Variants','Variantes')} icon={Diamond} items={variants} l={l}>
      {()=>grid(variants)}
    </AssetGroup>:results?<div className="vf-results">
      <div className="vf-search-actions">
        <small role="status">{results.length?t('Results','Résultats')+' · '+results.length:t('No matches','Aucun résultat')}</small>
        <button data-access="action.layers.all_categories" type="button" className="vf-adjust" onClick={()=>find('')}>{t('All categories','Toutes les catégories')}</button>
      </div>
      {grid(results)}
    </div>:ordered.map(({key,items})=>
      <AssetGroup key={key} title={elementGroups[key][fr?1:0]} icon={icons[key]} items={items} l={l}>
        {()=>grid(items)}
      </AssetGroup>
    )}
    {selection&&<FullPreview selection={selection} l={l} fr={fr} close={()=>preview(undefined)} replace={replace}/>}
  </div>
}
