import {fields,labels,categories,sectionTerms,normalise,type Tab,type PropertyJump,type Key} from './settingIndex'
import { useHints } from './OutlineBar'
import { createContext, useContext, useRef, useState, useLayoutEffect, type ReactNode } from 'react'
import { RotateCcw, Search, History, X, SwatchBook, Layers, Film } from 'lucide-react'
import {ActionIcon} from '../../ui/ActionIcon'
import {InspectorFold} from './InspectorFold'
import type { Layer } from '../layers/layers'
import { usePolicy } from '../../app/Policy'
import { FlatTabStrip } from '../../ui/FlatTabStrip'

const tabs: Record<Tab,string> = {Content:'Contenu',Type:'Police',Photo:'Photo',Layout:'Disposition',Appearance:'Aspect',Motion:'Animation'}
const settings=createContext<{typeFill?:boolean;locked?:boolean;kind?:Layer['kind'];fr?:boolean;tab:Tab|null; query:string; changed:boolean;different:Key[];jump?:PropertyJump;restore?:(keys:Key[])=>void}>({tab:null,query:'',changed:false,different:[]})
// Poster text places its paint controls alongside typography. Keep one
// live picker when switching tabs, searching or reviewing overrides.
export function TypeFill({children,style}:{children:ReactNode;style?:ReactNode}) {
  const {typeFill,fr}=useContext(settings)
  return typeFill ? <div className="vf-fill">
    <InspectorFold icon={SwatchBook} title={fr?'Remplissage':'Fill'} className="vf-fill-section" initiallyOpen>{children}</InspectorFold>
    {style&&<InspectorFold icon={Layers} title="Style" className="vf-style" initiallyOpen>{style}</InspectorFold>}
  </div> : null
}

export function useSection(title:string) {
  const {locked,kind,fr,tab,query,changed,different,restore,jump}=useContext(settings)
  const base=fields[title as keyof typeof fields]??[]
  const isLine=kind==='line'&&title==='Shape'
  const names:readonly Key[]=isLine?[...base,'strokeStyle','h']:base
  function found() {
    const terms=normalise(sectionTerms(title,kind))
    return normalise(query).split(/\s+/).every(s=>terms.includes(s))
  }
  const matches=query?found():tab===null||tab===categories[title]||
    (title==='Shape'&&tab==='Appearance')
  const keys=names.filter(key=>different.includes(key))
  // Thickness and markers resize the line about its axis. Restore the two
  // frame values together without treating a move alone as a style change.
  const resetKeys:Key[]=isLine&&keys.includes('h')?[...keys,'y']:keys
  return {fr,locked,query,visible:!changed&&matches,expand:!!query,count:keys.length,restore:()=>restore?.(resetKeys),jump}
}

export function InspectorTools({layer,fr,phoneText=false,posterText=false,reset,jump,heading,group,actions,colours,children}:{
  phoneText?:boolean; posterText?:boolean; jump?:PropertyJump; heading:ReactNode; group:ReactNode; actions:ReactNode; colours:ReactNode
  layer:Layer; fr:boolean; reset:(value:Partial<Layer>)=>void; children:ReactNode
}) {
  const video = usePolicy().enabled('video')
  const initialTab:Tab=phoneText||posterText?'Type':layer.visual||layer.kind==='text'||layer.kind==='element'?'Content':layer.kind==='image'?'Photo':'Layout'
  const [tab,choose]=useState<Tab>(initialTab)
  const [query,find]=useState('')
  const [searching,setSearching]=useState(false)
  const searchButton=useRef<HTMLButtonElement>(null)
  const hints=useHints()
  function endSearch(restore=false) {
    find('')
    setSearching(false)
    if(restore)requestAnimationFrame(()=>searchButton.current?.focus({preventScroll:true}))
  }
  const [changed,only]=useState(false)
  const initial=useRef(layer).current
  const mobileTabs:Partial<Record<Tab,string>>={Type:'Style',Layout:fr?'Espacement':'Spacing',Appearance:fr?'Effets':'Effects'}
  const posterTabs:Partial<Record<Tab,string>>={Layout:fr?'Disposition':'Arrange',Appearance:fr?'Effets':'Effects'}
  const label=(t:Tab)=>(phoneText&&mobileTabs[t])||(posterText&&posterTabs[t])||(fr?tabs[t]:t)
  const order:Tab[]=phoneText?['Type','Layout','Appearance','Content','Motion']:Object.keys(tabs) as Tab[]
  const choices=order.filter(t=>(t!=='Motion'||video)&&(t!=='Type'||layer.kind==='text')&&(t!=='Photo'||layer.kind==='image'))
  const jumpTo=jump?.layer===layer.id?jump:undefined
  const [focus,focusSection]=useState<PropertyJump>()
  useLayoutEffect(()=>{
    if(!jumpTo)return
    choose(jumpTo.tab)
    endSearch()
    only(false)
    focusSection(jumpTo)
  },[jumpTo])
  function restore(keys:Key[]) {
    if(layer.locked)return
    // Palette overrides target the source illustration. Reset them with
    // that source, and never apply its paints to a different replacement.
    const next:Partial<Layer>=Object.fromEntries(keys.map(key=>[key,initial[key]]))
    if(keys.includes('elementId'))next.elementPalette=initial.elementPalette
    else if(keys.includes('elementPalette')&&initial.elementId!==layer.elementId)next.elementPalette=undefined
    reset(next)
  }
  const different=Object.values(fields).flat().filter(key=>initial[key]!==layer[key] && (typeof layer[key]!=='object'||JSON.stringify(initial[key])!==JSON.stringify(layer[key])))
  const search=fr?'Chercher un réglage':'Find a setting'
  const clear=()=>{choose(initialTab);find('');only(false)}
  const dismiss=fr?'Fermer la recherche':'Close search'
  const changedLabel=fr?'Modifications depuis la sélection':'Changes since selection'
  const typeFill=posterText && tab==='Type' && !changed && !query.trim()
  return <settings.Provider value={{typeFill,locked:layer.locked,kind:layer.kind,fr,tab,query:query.trim(),changed,different,restore,jump:focus}}>
    <div data-panel-heading="true" className="pe-heading sv-layer-heading" {...hints.events}>
      {hints.tooltip}
      {searching?<div className="ss-search">
        <Search aria-hidden/>
        <input autoFocus aria-label={search} placeholder={search} type="search" value={query}
          onChange={e=>find(e.target.value)}
          onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();endSearch(true)}}}/>
        <button type="button" title={dismiss} aria-label={dismiss} onClick={()=>endSearch(true)}><X/></button>
      </div>:<>
        <div className="sv-layer-meta">{heading}</div>
        {group}
        <button ref={searchButton} type="button" className="pe-btn" title={search} aria-label={search}
          onClick={()=>{only(false);setSearching(true)}}><Search/></button>
      </>}
      <button type="button" className="pe-btn sv-layer-history" title={changedLabel} aria-label={changedLabel}
        aria-pressed={changed} onClick={()=>{only(!changed);endSearch()}}>
        <History aria-hidden/>{different.length>0&&<small>{different.length}</small>}
      </button>
      {actions}
    </div>
    {!typeFill&&colours}
    <div className="ss-settings" data-inspector-tab={query||changed?undefined:tab}>
      <FlatTabStrip className="ss-tabs" label={fr?'Réglages du calque':'Layer settings'}
        items={choices.map(t=>({key:t,text:label(t)}))} current={!query&&!changed?tab:null} focusKey={tab}
        select={t=>{
          const section=phoneText&&({Type:'Typography',Layout:'Spacing',Appearance:'Shadow'} as Partial<Record<Tab,string>>)[t]
          focusSection(section?{layer:layer.id,tab:t,section}:undefined)
          choose(t);endSearch();only(false)
        }}/>
      {changed && <div className="ss-overrides">
        <small>{changedLabel}</small>
        {different.map(key=>{
          const label=labels[key][fr?1:0]
          const value=layer[key]
          return <div key={key}>{label}
            <output>{typeof value==='number'?+value.toFixed(4):typeof value==='object'||key==='photo'?(fr?'Modifié':'Changed'):String(value??'—')}</output>
            <button type="button" aria-label={(fr?'Réinitialiser ':'Reset ')+label} disabled={layer.locked}
              onClick={()=>restore([key])}><RotateCcw/></button>
          </div>
        })}
        {!different.length&&<p role="status">{fr?'Aucun réglage de calque modifié.':'No layer settings changed.'}</p>}
        <button type="button" onClick={clear}>{fr?'Retour aux réglages':'Back to settings'}</button>
      </div>}
    </div>
    <div className="ss-inspector-body" data-inspector-tab={query||changed?undefined:tab} role="region" key={changed?'changes':query?'search':tab}
      aria-label={changed?changedLabel:query?search:label(tab)}>{!changed&&children}
      {!changed&&!query&&video&&tab==='Appearance'&&<button type="button" className="vf-adjust"
        data-access="motion.enabled" onClick={()=>{
          choose('Motion')
          focusSection({layer:layer.id,tab:'Motion',section:'Animation'})
        }}><ActionIcon icon={Film} tone="video"/>{fr?'Animation du calque':'Layer animation'}</button>}
      {query.trim()&&<small className="ss-no-settings" role="status">{fr?'Aucun réglage trouvé.':'No setting matches.'}
        <button type="button" onClick={clear}>{fr?'Effacer la recherche':'Clear search'}</button></small>}
    </div>
  </settings.Provider>
}
