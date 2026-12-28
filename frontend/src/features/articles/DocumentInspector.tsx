import type { ReactNode } from 'react'
import { PanelRightClose, SlidersHorizontal } from 'lucide-react'

export type InspectorLink = [selector: string, title: string]
const key=(selector:string)=>selector.slice(1)

// Hidden panels retain edited field values and portal targets across tabs.
// Only the active tab belongs to the focus order or accessibility tree.
export function DocumentPanel({name,current,children}:{
  name:string;current:string;children:ReactNode
}) {
  return <div id={'panel-'+key(name)} role="tabpanel" aria-labelledby={'tab-'+key(name)}
    hidden={current!==name} className="wr-inspector-panel">{children}</div>
}

export function DocumentInspector({links,fr,close,visit,current}:{
  links:InspectorLink[]
  fr:boolean
  current:string
  close?:()=>void
  visit:(selector:string,keyboard?:boolean)=>void
}) {
  return <div className="wr-inspector-head">
    <div>
      <SlidersHorizontal size={15}/>
      <strong>{fr?'Inspecteur':'Inspector'}</strong>
      {close&&<button type="button" aria-label={fr?'Masquer l’inspecteur':'Hide inspector'}
        title={fr?'Masquer l’inspecteur':'Hide inspector'} onClick={close}><PanelRightClose size={15}/></button>}
    </div>
    {links.length>1&&<nav role="tablist" aria-label={fr?'Sections de l’inspecteur':'Inspector sections'}>
      {links.map(([selector,title],i)=><button key={selector} type="button" role="tab"
        id={'tab-'+key(selector)} aria-controls={'panel-'+key(selector)}
        aria-selected={current===selector} tabIndex={current===selector?0:-1}
        onClick={()=>visit(selector)} onKeyDown={event=>{
          const n=links.length
          const target=event.key==='ArrowLeft'?(i+n-1)%n:event.key==='ArrowRight'?(i+1)%n:
            event.key==='Home'?0:event.key==='End'?n-1:-1
          if(target>=0){event.preventDefault();visit(links[target][0],true)}
        }}>{title}</button>)}
    </nav>}
  </div>
}
