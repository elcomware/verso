import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react'

// Keep one list available. Folding either half hands its space to the other.
type Section = 'pages'|'layers'
export function useOutlineSections(compact:boolean, initial:Section) {
  const [only,set] = useState<Section|null>(null)
  const [phone,choose] = useState<Section>(initial)
  function section(key:Section) {
    const sibling = key === 'pages' ? 'layers' : 'pages'
    return {
      expanded: compact ? phone === key : only !== sibling,
      onExpand(show:boolean) {
        if(compact) choose(show ? key : sibling)
        else set(old => !show ? sibling : old === sibling ? null : old)
      },
    }
  }
  return {compact, pages:section('pages'), layers:section('layers')}
}

type Tip={host:Element; title:string; x:number; y:number; above:boolean}
export function useHints() {
  const [tip,show]=useState<Tip>()
  const timer=useRef<number|undefined>(undefined)
  function clear() {
    window.clearTimeout(timer.current)
    show(undefined)
  }
  function hint(el:EventTarget,keyboard=false) {
    clear()
    const target=el instanceof Element && el.closest<HTMLElement>('button[title],select[title],summary[title]')
    if(!target||!target.title)return
    timer.current=window.setTimeout(()=>{
      if(!target.isConnected)return
      const {x,width,top,bottom}=target.getBoundingClientRect()
      const middle=Math.max(104,Math.min(window.innerWidth-104,x+width/2))
      show({host:target.closest('dialog')??document.body,title:target.dataset.hint||target.title,x:middle,y:top>58?top-6:bottom+5,above:top>58})
    },keyboard?80:400)
  }
  useEffect(()=>()=>window.clearTimeout(timer.current),[])
  return {
    events:{
      onPointerOver:(e:React.PointerEvent)=>{if(e.pointerType!=='touch')hint(e.target)},
      onPointerOut:clear,
      onMouseDown:clear,
      onFocus:(e:React.FocusEvent)=>{if(e.target.matches(':focus-visible'))hint(e.target,true)},
      onBlur:clear,
      onKeyDown:clear,
    },
    tooltip:tip&&createPortal(<span className="ss-outline-hint" role="tooltip"
      data-above={tip.above} style={{left:tip.x,top:tip.y}}>{tip.title}</span>,tip.host),
  }
}

type Props = {
  label:string; count:number|string; fr:boolean; layers?:boolean; dockHeader?:boolean; hideExpandedLabel?:boolean
  expanded:boolean; onExpand:(value:boolean)=>void
  hint:string; searchLabel:string; term:string; search:(value:string)=>void
  children?: ReactNode
}

// Search occupies the title's space. Reordering, filtering and editing
// stay available while the results are narrowed.
export function OutlineBar({label,count,fr,layers,dockHeader,hideExpandedLabel,expanded,onExpand,hint,searchLabel,term,search,children}:Props){
  const [finding,find]=useState(false)
  const button=useRef<HTMLButtonElement>(null)
  const field=useRef<HTMLInputElement>(null)
  const active=expanded&&(finding||!!term)
  const {events,tooltip}=useHints()
  const toggle=(expanded?(fr?'Réduire · ':'Collapse '):(fr?'Développer · ':'Expand '))+label
  const close=fr?'Fermer la recherche':'Close search'
  useLayoutEffect(()=>{
    if(active)field.current?.focus({preventScroll:true})
  },[active])
  function dismiss(){
    search('')
    find(false)
    requestAnimationFrame(()=>button.current?.focus({preventScroll:true}))
  }
  return <div data-panel-heading={dockHeader?'true':undefined} className={'ss-outline-bar'+(layers?' ss-layers-bar':'')} data-searching={active} {...events}>
    <button className="ss-outline-title" type="button" aria-expanded={expanded}
      aria-label={label+' '+count} title={toggle} onClick={()=>onExpand(!expanded)}>
      {expanded?<ChevronDown/>:<ChevronRight/>}
      {!active&&<>{!(hideExpandedLabel&&expanded)&&label}<small>{count}</small></>}
    </button>
    {active?<div className="ss-page-find">
      <input ref={field} type="search" aria-label={hint} autoComplete="off"
        placeholder={fr?'Chercher':'Search'} value={term} onChange={e=>search(e.target.value)}
        onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss()}}}/>
      <button type="button" title={close} aria-label={close} onClick={dismiss}><X/></button>
    </div>:<button ref={button} type="button" title={searchLabel} aria-label={searchLabel}
      className="ss-outline-find" data-active={!!term} onClick={()=>{onExpand(true);find(true)}}>
      <Search/>
    </button>}
    {children}
    {tooltip}
  </div>
}
