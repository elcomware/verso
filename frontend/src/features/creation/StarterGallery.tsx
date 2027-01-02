import { PreviewActions } from '../plans/PreviewActions'
import { useEffect, useContext, useState, type ReactNode } from 'react'
import { Bookmark, Maximize2 } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { GalleryBar, GalleryReset } from './CreationModes'
import { GalleryContext, GalleryPager, SourceSwitch, pageSize } from './GalleryControls'
import { useSaved } from './savedTemplates'
import './starterGallery.css'

type Props<T> = {
  className?: string
  modalPreview?:boolean
  previewTitle?: (item:T)=>string | undefined
  shelf?:{featured:number;more:number;heading:string}
  title: string
  description?: string
  selectedPreviewLabel?: string
  search: {label:string;term:string;set:(value:string)=>void;external?:boolean}
  filters?: ReactNode
  clear: ()=>void
  items: readonly T[]
  access?: (item:T)=>string|readonly string[]
  unavailableAction?: (item:T,close:()=>void)=>ReactNode
  previewAction?: (item:T)=>ReactNode
  identify: (item:T)=>string
  name: (item:T)=>string
  summary: (item:T)=>string
  thumbnail: (item:T)=>ReactNode
  preview: (item:T, expanded:boolean)=>ReactNode
  details: (item:T, expanded:boolean)=>ReactNode
  actions: (item:T, close:()=>void)=>ReactNode
  onCurrent?: (item:T)=>void
  onExpand?: (item:T)=>void
}

export function StarterGallery<T>(props:Props<T>) {
  const { workspace, section, notify, switchSource, ideas } = useContext(GalleryContext)
  const { fr } = usePolicy()
  const { title, search, filters, clear, identify, items, name, summary, thumbnail }=props
  const [only,star]=useState(false)
  const {saved,toggle}=useSaved(workspace+':gallery:'+section,notify)
  const visible=only ? items.filter(s=>saved.includes(identify(s))) : items
  // Scope the page and selection to the result set so filtering cannot
  // leave the previous preview paired with an unrelated action.
  const resultKey=JSON.stringify([search.term,only,...visible.map(identify)])
  const [position,move]=useState({key:'',page:0,id:''})
  if(position.key!==resultKey)move({key:resultKey,page:0,id:''})
  const index=resultKey===position.key ? position.page : 0
  const perPage=props.shelf?props.shelf.featured+props.shelf.more:pageSize
  const shown=visible.slice(index*perPage,(index+1)*perPage)
  const current=(position.key===resultKey&&shown.find(s=>identify(s)===position.id))||shown[0]
  const previewTitle=current && props.previewTitle?.(current)
  const activeID=current?identify(current):''
  useEffect(()=>{if(current)props.onCurrent?.(current)},[activeID])
  const [expanded,expand]=useState(false)
  const [wide,setWide]=useState(()=>window.matchMedia('(min-width:1101px)').matches)
  useEffect(()=>{
    const query=window.matchMedia('(min-width:1101px)')
    const change=()=>setWide(query.matches)
    query.addEventListener('change',change)
    change()
    return ()=>query.removeEventListener('change',change)
  },[])
  // Modal-only shelves retain their historical picker. A small-screen gallery
  // does not mount a second hidden proof or duplicate use/plan controls.
  const showSide=wide&&!props.modalPreview
  const close=()=>expand(false)
  const open=(item:T)=>props.onExpand?props.onExpand(item):expand(true)
  const reset=()=>{clear();star(false);move({key:'',page:0,id:''})}
  const emptySaved=only&&!saved.length
  const requirements=(item:T)=>['tool.templates'].concat(props.access?.(item)??[])
  const panel=(s:T,large:boolean)=><div className={large?'starter-expanded':'starter-panel'} key={identify(s)}>
    <div className="starter-proof">{props.preview(s,large)}</div>
    <div className="starter-details">{props.details(s,large)}</div>
    {props.previewAction?.(s)}
    {props.unavailableAction?.(s,close)??<PreviewActions className="starter-actions" access={requirements(s)}>{props.actions(s,close)}</PreviewActions>}
  </div>
  const tile=(s:T)=>{
    const id=identify(s),marked=saved.includes(id)
    return <div className="sh-tile" key={id} data-starter={id}>
      <button className="sh-open" type="button" aria-label={name(s)} title={name(s)}
        aria-pressed={s===current} aria-haspopup={props.modalPreview||!wide?'dialog':undefined} onClick={()=>{
          move({key:resultKey,page:index,id})
          if(props.modalPreview||window.innerWidth<=1100)open(s)
        }}>
        <div className="sh-cover">{thumbnail(s)}</div>
        <b>{name(s)}</b><small>{summary(s)}</small>
      </button>
      <button type="button" className="iconbtn" aria-pressed={marked}
        aria-label={(marked ? fr?'Désenregistrer ':'Unsave ':fr?'Enregistrer ':'Save ')+name(s)}
        onClick={()=>toggle(id)}><Bookmark size={16} fill={marked?'currentColor':'none'}/></button>
    </div>
  }
  return <div className={'sh-templates starter-gallery '+(props.className??'')}>
    <GalleryBar title={title} search={search.external?undefined:search}>
      {filters}
      <button type="button" className="sb sh-bookmarks" aria-pressed={only}
        title={fr?'Modèles enregistrés':'Saved templates'} aria-label={fr?'Enregistrés':'Saved'}
        onClick={()=>{clear();star(!only)}}>
        <Bookmark size={17} fill={only?'currentColor':'none'}/>
      </button>
    </GalleryBar>
    {props.description&&<p className="starter-description">{props.description}</p>}
    <div className={current&&showSide?'sh-body':'sh-body sh-full'}>
      <div className="sh-results">
        <div className="sh-find" data-compact="true">
          <SourceSwitch value="visual" ideas={ideas} change={switchSource}/>
        </div>
        {props.shelf ? <>
          <div className="sh-grid sh-featured">{shown.slice(0,props.shelf.featured).map(tile)}</div>
          {shown.length>props.shelf.featured && <>
            <h2 className="sh-more-title">{props.shelf.heading}</h2>
            <div className="sh-grid sh-more">{shown.slice(props.shelf.featured).map(tile)}</div>
          </>}
        </> : <div className="sh-grid">{shown.map(tile)}</div>}
        {emptySaved ? <div className="sv-gallery-empty" role="status">
          <span>{fr?'Aucun modèle enregistré.':'No saved templates yet.'}</span>
          <button type="button" className="sb" onClick={reset}>{fr?'Tous les modèles':'Explore templates'}</button>
        </div> : !visible.length ? <GalleryReset fr={fr} clear={reset}/> :
          <GalleryPager perPage={perPage} index={index} count={visible.length} browse={page=>move({key:resultKey,page,id:''})}/>}
      </div>
      {current&&showSide&&<aside className="sh-details" aria-label={props.selectedPreviewLabel??(fr?'Aperçu de la sélection':'Selected preview')}>
        <div className="sx">
          <h2 title={name(current)}>{name(current)}</h2><span className="spacer"/>
          <button type="button" className="iconbtn" aria-label={fr?'Agrandir l’aperçu':'Expand preview'}
            onClick={()=>open(current)}><Maximize2 size={17}/></button>
        </div>
        <small>{summary(current)}</small>
        {!expanded&&panel(current,false)}
      </aside>}
    </div>
    {current&&expanded&&<Dialog title={previewTitle??name(current)} close={close} closeLabel={fr?'Fermer':'Close'} width={previewTitle?788:props.modalPreview?840:740}>
      {!previewTitle&&<small>{summary(current)}</small>}
      {panel(current,true)}
    </Dialog>}
  </div>
}
