import { createContext, useId, useState, type ReactNode, type Ref } from 'react'
import { ChevronLeft, ChevronRight, CircleHelp } from 'lucide-react'
import { usePolicy } from '../../app/Policy'

export const pageSize = 8

export const GalleryContext = createContext({
  workspace: '', section: '', notify: (_: string) => {},
  ideas: false, switchSource: (_: string) => {},
})

export function SourceSwitch({value, change, ideas}: {
  value:string; change:(key:string)=>void; ideas:boolean
}) {
  const {fr}=usePolicy()
  if (!ideas) return null
  return <div className="sv-library-switch" role="group" aria-label={fr?'Type de modèle':'Template type'}>
    {[['visual',fr?'Visuels':'Visuals'],
      ['ideas',fr?'Idées de création':'Design ideas']].map(([id,name])=>
      <button type="button" key={id} aria-pressed={value===id}
        onClick={()=>{if(value!==id)change(id)}}>{name}</button>)}
  </div>
}

export function GalleryPager({index,count,browse,perPage=pageSize}:{
  index:number; count:number; perPage?:number; browse:(page:number)=>void
}) {
  const {fr}=usePolicy()
  const total=Math.ceil(count/perPage)
  if(!count)return null
  const first=index*perPage
  function go(button:HTMLButtonElement,next:number){
    browse(next)
    const grid=button.closest('.sh-results')?.querySelector<HTMLElement>('.sh-grid')
    if(grid && grid.getBoundingClientRect().top<0) grid.scrollIntoView({block:'start'})
  }
  return <nav className="sx sh-pagination" aria-label={fr?'Pages de modèles':'Template pages'}>
    <small aria-live="polite">{first+1}–{Math.min(count,first+perPage)} {fr?'sur':'of'} {count} {fr?'modèle':'template'}{count>1?'s':''}</small>
    <span className="spacer"/>
    <button type="button" aria-label={fr?'Résultats précédents':'Previous results'} className="iconbtn"
      disabled={!index} onClick={e=>go(e.currentTarget,index-1)}><ChevronLeft/></button>
    {Array.from({length:total},(_,n)=> Math.abs(n-index)<=2||n===total-1||n===0 ?
      <button type="button" key={n} aria-label={(fr?'Page de résultats ':'Results page ')+(n+1)}
        aria-pressed={n===index} onClick={e=>go(e.currentTarget,n)}>{n+1}</button> :
      n===1||n===total-2?<span key={n}>…</span>:null)}
    <button type="button" aria-label={fr?'Résultats suivants':'Next results'} className="iconbtn"
      disabled={index>=total-1} onClick={e=>go(e.currentTarget,index+1)}><ChevronRight/></button>
  </nav>
}


// Shared catalogue grammar: results, exactly one selected preview/details
// surface, and source-specific actions. Callers still own all filtering,
// selection, copy authorization and mobile modal authority.
export function GallerySplit({className,results,preview}:{className:string;results:ReactNode;preview?:ReactNode}) {
  return <div className={'gallery-selection '+className} data-gallery-split="true">{results}{preview}</div>
}
export function GalleryPreview({className,title,label,heading='h2',headerAction,summary,children,asideRef}:{className:string;title:string;label:string;
  heading?:'h2'|'h3';headerAction?:ReactNode;summary?:string;children:ReactNode;asideRef?:Ref<HTMLElement>}) {
  const Heading=heading
  return <aside ref={asideRef} className={'gallery-preview '+className} aria-label={label} data-gallery-preview="true">
    <div className="sx gallery-preview-header"><Heading title={title}>{title}</Heading>{headerAction&&<><span className="spacer"/>{headerAction}</>}</div>
    {summary&&<small>{summary}</small>}
    {children}
  </aside>
}
export function GalleryHelp({label,children}:{label:string;children:ReactNode}) {
  const [open,setOpen]=useState(false),id=useId()
  return <span className="gallery-help" onKeyDown={e=>{if(e.key==='Escape')setOpen(false)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <button type="button" aria-label={label} title={label} aria-expanded={open} aria-controls={id}
      onClick={()=>setOpen(v=>!v)}><CircleHelp size={16} aria-hidden/></button>
    <span id={id} hidden={!open} role="status" className="gallery-help-body">{children}</span>
  </span>
}
