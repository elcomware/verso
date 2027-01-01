import {EditorSidePanel} from '../editor/EditorSidePanel'
import { ActionIcon } from '../../ui/ActionIcon'
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Folder, Search, X, type LucideIcon } from 'lucide-react'
import { useHints } from '../editor/OutlineBar'
import { plain } from '../editor/SidePanels'
import type { PropertyJump, Tab } from '../editor/settingIndex'
import type { useCanvas } from '../canvas/Canvas'

type Engine=ReturnType<typeof useCanvas>
const titles:Partial<Record<Tab,string>>={Content:'Contenu',Layout:'Disposition',Appearance:'Aspect',Motion:'Animation'}
const context=createContext<{tab:Tab;query:string;jump?:PropertyJump}>({tab:'Layout',query:''})

export function GroupSections({a,name,hide,actions,colours,path,children,footer,jump,initial='Layout',motion=false,empty=false}:{
  a:Engine;name:ReactNode;hide:()=>void;actions:ReactNode;colours?:ReactNode;path?:ReactNode;jump?:PropertyJump
  children:ReactNode;footer?:ReactNode;initial?:Tab;motion?:boolean;empty?:boolean
}){
  const fr=a.fr
  const [current,setTab]=useState(initial)
  const [term,setTerm]=useState('')
  const [searching,search]=useState(false)
  const trigger=useRef<HTMLButtonElement>(null)
  const hints=useHints()
  const query=plain(term.trim())
  const tabs=(Object.keys(titles) as Tab[]).filter(tab=>
    (tab!=='Motion'||motion)&&(tab!=='Appearance'||a.group)&&(tab!=='Content'||!empty))
  const tab=tabs.includes(current)?current:'Layout'
  const sectionRef=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{if(sectionRef.current)sectionRef.current.scrollTop=0},[query,tab])
  useLayoutEffect(()=>{
    if(!jump)return
    setTab(jump.tab)
    search(false)
    setTerm('')
  },[jump])
  const find=fr?'Chercher un réglage':'Find a setting'
  const clear=fr?'Fermer la recherche':'Close search'
  const close=fr?'Fermer l’inspecteur':'Close inspector'
  function stop(focus=false){
    search(false)
    setTerm('')
    if(focus)requestAnimationFrame(()=>trigger.current?.focus({preventScroll:true}))
  }
  return <EditorSidePanel side="inspector" className="pe-inspect pe-group-inspector" role="region" aria-label={fr?'Inspecteur':'Inspector'}>
    <div data-panel-heading="true" className="pe-heading sv-layer-heading" {...hints.events}>
      {hints.tooltip}
      {searching?<div className="ss-search">
        <Search aria-hidden/>
        <input autoFocus type="search" placeholder={find} aria-label={find} value={term}
          onChange={e=>setTerm(e.target.value)}
          onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();stop(true)}}}/>
        <button type="button" title={clear} aria-label={clear} onClick={()=>stop(true)}><X/></button>
      </div>:<>
        <ActionIcon icon={Folder} tone="carousel"/>{name}
        <button className="pe-btn" ref={trigger} type="button" title={find} aria-label={find} onClick={()=>search(true)}><Search/></button>
      </>}
      {actions}
      <button type="button" className="pe-btn" title={close} aria-label={close} onClick={hide}><X/></button>
    </div>
    {colours}
    {path}
    {tabs.length>1&&<div className="ss-settings">
      <div role="group" aria-label={fr?'Réglages du groupe':'Group settings'} className="ss-tabs" onKeyDown={e=>{
        const i=tabs.indexOf(tab)
        const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:e.key==='ArrowRight'?(i+1)%tabs.length:
          e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:-1
        if(next<0)return
        e.preventDefault();e.stopPropagation()
        const button=e.currentTarget.querySelectorAll('button')[next]
        button.focus()
        button.click()
      }}>
        {tabs.map(key=><button type="button" key={key} aria-pressed={!query&&key===tab}
          onClick={()=>{setTab(key);stop()}}>{fr?titles[key]:key}</button>)}
      </div>
    </div>}
    <context.Provider value={{tab,query,jump}}>
      <div ref={sectionRef} className="ss-inspector-body ss-container-sections vf-inspect">
        {children}
        {query&&<small className="ss-no-settings" role="status">{fr?'Aucun réglage trouvé.':'No setting matches.'}
          <button type="button" onClick={()=>stop(true)}>{fr?'Effacer la recherche':'Clear search'}</button>
        </small>}
      </div>
    </context.Provider>
    {footer}
  </EditorSidePanel>
}

// Keep drafts and disclosure state intact when the user switches tabs or searches.
export function GroupSection({tab,section,title,keywords,icon:Icon,detail,children,locked=false}:{
  tab:Tab;section?:string;title:string;keywords:string;icon:LucideIcon;detail?:ReactNode;children:ReactNode
  locked?:boolean
}) {
  const {tab:active,query,jump}=useContext(context)
  const [folded,fold]=useState(true)
  const [searchFolded,foldSearch]=useState(false)
  useLayoutEffect(()=>foldSearch(false),[query])
  const target=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{
    if(!section||jump?.section!==section)return
    fold(false)
    const frame=requestAnimationFrame(()=>target.current?.scrollIntoView({block:'start'}))
    return ()=>cancelAnimationFrame(frame)
  },[jump,section])
  const terms=plain(title+' '+keywords)
  const visible=query?query.split(/\s+/).every(word=>terms.includes(word)):active===tab
  const open=query?!searchFolded:!folded
  return <section ref={target} hidden={!visible} className={'ss-container-section'+(visible?' pe-section':'')}>
    <button className="pe-summary" type="button" aria-expanded={open} onClick={()=>query?foldSearch(open):fold(open)}>
      <ActionIcon icon={Icon} tone={tab==='Layout'?'carousel':undefined}/><b>{title}</b>{detail!==undefined&&<small>{detail}</small>}
      {open?<ChevronDown aria-hidden/>:<ChevronRight aria-hidden/>}
    </button>
    <fieldset disabled={locked} hidden={!open}>{children}</fieldset>
  </section>
}
