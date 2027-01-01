import { ActionIcon } from '../../ui/ActionIcon'
import {useRef,type ReactNode,type SyntheticEvent} from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import './inspectorFold.css'

// Keep controls mounted so folding never discards a draft, selection or file input.
// Let each disclosure own its open state, independently of inspector re-renders.
export function InspectorFold({title,icon:Icon,summary,children,className='',onToggle,initiallyOpen=false}:{
  title:string
  icon:LucideIcon
  summary?:ReactNode
  children:ReactNode
  className?:string
  onToggle?:(event:SyntheticEvent<HTMLDetailsElement>)=>void
  initiallyOpen?:boolean
}) {
  const initialized=useRef(false)
  return <details ref={el=>{if(el&&!initialized.current){el.open=initiallyOpen;initialized.current=true}}} className={'sv-fold '+className} onToggle={onToggle}>
    <summary aria-label={title}>
      <ActionIcon icon={Icon}/><b>{title}</b><span>{summary}</span><ChevronDown aria-hidden/>
    </summary>
    <div className="sv-fold-body">{children}</div>
  </details>
}

// A direct command (for example, editing a caption from its preview) should
// reveal just the destination, before the caller moves focus or scrolls.
export function revealSetting(element:Element|null|undefined) {
  for(let node=element;node;node=node.parentElement){
    if(node instanceof HTMLDetailsElement)node.open=true
  }
}
