import type { ReactNode } from 'react'
import { ChevronsLeft, SlidersHorizontal } from 'lucide-react'
import { FlatTabStrip } from '../../ui/FlatTabStrip'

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
        title={fr?'Masquer l’inspecteur':'Hide inspector'} onClick={close}><ChevronsLeft size={15}/></button>}
    </div>
    {links.length>1&&<FlatTabStrip className="wr-inspector-tabs" tablist
      label={fr?'Sections de l’inspecteur':'Inspector sections'}
      items={links.map(([selector,title])=>({key:selector,text:title,id:'tab-'+key(selector),controls:'panel-'+key(selector)}))}
      current={current} select={visit}/>}
  </div>
}
