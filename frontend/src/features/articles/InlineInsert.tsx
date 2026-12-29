import { usePolicy } from '../../app/Policy'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AudioLines, FilePlus2, Heading2, Heading3, ImagePlus, List, ListOrdered, MessageSquareQuote,
  Minus, MousePointerClick, Pilcrow, Quote, Search, Sigma, Table2, Video, X,
} from 'lucide-react'
import { plain } from '../editor/SidePanels'
import { articleKinds, type Block } from './articleText.ts'
import './inlineInsert.css'
import { labels } from './ArticleElements'

const icons={
  paragraph:Pilcrow,h2:Heading2,h3:Heading3,quote:Quote,list:List,ordered:ListOrdered,image:ImagePlus,
  video:Video,audio:AudioLines,button:MousePointerClick,table:Table2,equation:Sigma,divider:Minus,
  pagebreak:FilePlus2,callout:MessageSquareQuote,
}

type Props={kinds?:readonly Block['kind'][];anchor:HTMLElement;fr:boolean;choose:(kind:Block['kind'])=>void;close:(restore:boolean)=>void}
export function InlineInsert({kinds=articleKinds,fr,anchor,choose,close}:Props) {
  const rights=usePolicy()
  const [term,find]=useState('')
  const [index,select]=useState(0)
  const box=useRef<HTMLDivElement>(null)
  const options=kinds.filter(k=>plain(labels[k][fr?1:0]).includes(plain(term.trim())))
  const name=fr?'Insérer un bloc':'Insert block'
  useLayoutEffect(()=>{
    const menu=box.current!
    function place() {
      const field=anchor.getBoundingClientRect()
      const {offsetHeight:h,offsetWidth:w}=menu
      const below=field.top+Math.min(38,field.height)+5
      menu.style.left=Math.max(8,Math.min(field.left,window.innerWidth-w-8))+'px'
      menu.style.top=Math.max(8,Math.min(window.innerHeight-h-8,below+h+8>window.innerHeight&&field.top>h+8?
        field.top-h-5:below))+'px'
    }
    place()
    const observer=new ResizeObserver(place)
    observer.observe(menu)
    const dismiss=(e:Event)=>{
      if(!menu.contains(e.target as Node))close(false)
    }
    document.addEventListener('pointerdown',dismiss,true)
    document.addEventListener('focusin',dismiss,true)
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place,true)
    return ()=>{
      observer.disconnect()
      document.removeEventListener('pointerdown',dismiss,true)
      document.removeEventListener('focusin',dismiss,true)
      window.removeEventListener('resize',place)
      window.removeEventListener('scroll',place,true)
    }
  },[anchor,close])
  useLayoutEffect(()=>{
    box.current?.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})
  },[index,term])
  return createPortal(<div ref={box} className="wr-inserter"
    onKeyDown={e=>{
      if(e.nativeEvent.isComposing)return
      if(e.key==='Escape'){e.preventDefault();close(true)}
      else if(e.key==='ArrowDown'||e.key==='ArrowUp') {
        e.preventDefault()
        if(options.length)select((index+(e.key==='ArrowDown'?1:-1)+options.length)%options.length)
      } else if(e.key==='Enter'&&e.target instanceof HTMLInputElement) {
        e.preventDefault()
        if(options[index]&&rights.requireAccess('block.'+options[index]))choose(options[index])
      }
    }}>
    <header><Search size={14}/>
      <input autoFocus type="text" role="combobox" aria-label={name} aria-expanded="true"
        aria-controls="wr-choices" aria-activedescendant={options.length?'wr-choice-'+index:undefined}
        placeholder={fr?'Rechercher un bloc…':'Find a block…'} value={term} onChange={e=>{find(e.target.value);select(0)}}/>
      <button type="button" aria-label={fr?'Fermer le menu':'Close menu'} onClick={()=>close(true)}><X size={15}/></button>
    </header>
    <div id="wr-choices" role="listbox" aria-label={name}>
      {options.map((kind,i)=>{
        const Icon=icons[kind]
        return <button key={kind} data-access={'block.'+kind} id={'wr-choice-'+i} type="button" role="option" tabIndex={-1}
          aria-selected={index===i} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(kind)}>
          <Icon size={16}/>{labels[kind][fr?1:0]}
        </button>
      })}
      {!options.length&&<p role="status">{fr?'Aucun résultat':'No matching blocks'}</p>}
    </div>
  </div>,anchor.closest('dialog,.sv-write')||document.body)
}
