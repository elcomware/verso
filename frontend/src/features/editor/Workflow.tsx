import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties, type MouseEventHandler } from 'react'
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp, PenLine, PanelsTopLeft,
  Film, Send, type LucideIcon,
} from 'lucide-react'
import { useHints } from './OutlineBar'
import { glyph } from '../../ui/glyph'
import { StageIcon } from '../../ui/StageIcon'
import { StageDock } from './StageDock'
import {rulerScale,type RulerUnit} from './rulerScale'
import './workflow.css'
import './stageDock.css'

export type Stage = 'write' | 'design' | 'video' | 'publish'
const stages = [
  ['write','Write','Écrire',PenLine],
  ['design','Design','Création',PanelsTopLeft],
  ['video','Video','Vidéo',Film],
  ['publish','Publish','Publier',Send],
] as const
type WorkflowProps = {
  stage: Stage
  onChange: (stage: Stage) => void
  fr?: boolean
  video?: boolean
  visual?: boolean
  defaultIcons?:boolean
  end?: ReactNode
}

export function Workflow({stage,onChange,fr,video=true,visual,defaultIcons,end}:WorkflowProps) {
  return <StageDock fr={fr} defaultIcons={defaultIcons}>
    <nav aria-label={fr?'Étape de création':'Editing mode'} className="sv-modes">
      {stages.map(([id,en,french])=>{
        if (id==='video'&&!video) return null
        const label=fr?french:en
        const activeMedia=id==='video'&&stage==='video'
        const action=activeMedia?(fr?'Éditeur vidéo et audio':'Video & audio editor'):visual&&id==='design'
          ? stage==='video' ? (fr?'Retour au canevas':'Back to canvas') : (fr?'Éditeur de création':'Canvas editor')
          : visual&&id==='video' ? (fr?'Éditeur vidéo':'Video editor') : label
        return <button key={id} type="button" data-stage={id} data-access={id==='video'?'video':id==='design'?undefined:'stage.'+id} title={id==='video'?(fr?'Éditeur vidéo et audio':'Video & audio editor'):action} aria-label={action}
          aria-current={stage===id?'step':undefined} aria-pressed={stage===id}
          onClick={()=>{if(stage!==id) onChange(id)}}><StageIcon kind={id} realistic/>{id==='video'?(fr?'Produire':'Produce'):label}</button>
      })}
    </nav>
    {end}
  </StageDock>
}

export function Command({icon:Icon,label,title,active,disabled,onClick,onMouseDown,access}:{
  access?:string
  icon:LucideIcon;label:string;title?:string;active?:boolean;disabled?:boolean
  onClick:MouseEventHandler<HTMLButtonElement>;onMouseDown?:MouseEventHandler<HTMLButtonElement>
}) {
  return <button type="button" className="sv-command" data-access={access} title={title||label} aria-label={label}
    aria-pressed={active} disabled={disabled} onMouseDown={onMouseDown} onClick={onClick}>
    {glyph(Icon)}<span>{label}</span>
  </button>
}

export function Group({label,children}:{label:string;children:ReactNode}) {
  return <div role="group" className="sv-group" aria-label={label}>
    <div className="sv-group-actions">{children}</div><span aria-hidden>{label}</span>
  </div>
}

// Restrict scroll to the command strip. Reserve space for a scroll control only
// when it is needed. A long translation must not shrink the document.
export function Ribbon({name,fr,children,end,className=''}:{
  name:string;fr?:boolean;children:ReactNode;end?:ReactNode;className?:string
}) {
  const hints=useHints()
  const bar=useRef<HTMLDivElement>(null)
  const [edge,setEdge]=useState(0)
  const [folded,fold]=useState(false)
  const refresh=()=>{
    const el=bar.current
    if(!el||folded)return
    setEdge((el.scrollLeft>1?1:0)+(el.scrollWidth-el.scrollLeft-el.clientWidth>1?2:0))
  }
  useLayoutEffect(()=>{
    const node=bar.current!
    if(folded) return
    refresh()
    // Watch the strip itself. Typing renders the same commands again, and
    // measuring on every render would force a layout for each keystroke.
    const observer=new ResizeObserver(refresh)
    const watch=()=>{
      observer.disconnect()
      observer.observe(node)
      for (const child of node.children) observer.observe(child)
    }
    watch()
    const groups=new MutationObserver(()=>{ watch(); refresh() })
    groups.observe(node,{childList:true})
    return ()=>{ observer.disconnect(); groups.disconnect() }
  },[folded,fr])
  useEffect(()=>{
    const el=bar.current!
    const wheel=(e:WheelEvent)=>{
      if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||el.scrollWidth<=el.clientWidth+1) return
      e.preventDefault()
      el.scrollLeft+=e.deltaY
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>el.removeEventListener('wheel',wheel)
  },[])
  const slide=(dir:number)=>bar.current?.scrollBy({left:dir*Math.max(150,bar.current.clientWidth*.72),behavior:'auto'})
  const foldTitle=folded?(fr?'Développer le ruban':'Expand ribbon'):(fr?'Réduire le ruban':'Collapse ribbon')
  return <div className={'sv-ribbon '+className} data-folded={folded} {...hints.events} role="region" aria-label={name}
    onKeyDown={e=>{
      if(!(e.target instanceof HTMLButtonElement)||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
      const actions=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.sv-group button:enabled')).filter(b=>b.offsetWidth>0)
      const index=actions.indexOf(e.target)
      if(index<0)return
      e.preventDefault()
      e.stopPropagation()
      actions[e.key==='Home'?0:e.key==='End'?actions.length-1:(index+(e.key==='ArrowRight'?1:-1)+actions.length)%actions.length].focus()
    }}>
    {hints.tooltip}
    {!folded&&edge!==0&&<button type="button" className="sv-step" disabled={!(edge&1)} onClick={()=>slide(-1)}
      aria-label={fr?'Outils précédents':'Previous tools'}><ChevronLeft/></button>}
    <div className="sv-band" ref={bar} onScroll={refresh} hidden={folded}>{children}</div>
    {!folded&&edge!==0&&<button type="button" className="sv-step" disabled={!(edge&2)} onClick={()=>slide(1)}
      aria-label={fr?'Outils suivants':'Next tools'}><ChevronRight/></button>}
    {!folded&&end&&<div className="sv-end">{end}</div>}
    <button type="button" className="sv-step sv-fold" onClick={()=>fold(!folded)}
      aria-label={foldTitle} title={foldTitle} aria-expanded={!folded}>
      {folded?<><ChevronDown/>{fr?'Outils':'Tools'}</>:<ChevronUp/>}
    </button>
  </div>
}

// Rulers occupy the two fixed viewport edges. Only the graduated strips
// travel with the board, so zero stays on the page origin while panning.
export function BoardRulers({w,h,screenWidth,unit,major,ppi,fr,onSettings,viewportSelector='.pe-stage',paperSelector='.pe-board'}:{w:number;h:number;screenWidth:number;unit:RulerUnit;major:number;ppi:number;fr:boolean;onSettings:()=>void;viewportSelector?:string;paperSelector?:string}) {
  const box=useRef<HTMLDivElement>(null)
  const [measured,measure]=useState({x:screenWidth,y:screenWidth*h/w})
  useLayoutEffect(()=>{
    const el=box.current!
    const host=el.parentElement!
    const viewport=host.querySelector<HTMLElement>(viewportSelector)
    const paper=viewport?.querySelector<HTMLElement>(paperSelector)
    if(!viewport||!paper)return
    let handle=0
    const update=()=>{
      handle=0
      const wall=viewport.getBoundingClientRect()
      const parent=host.getBoundingClientRect()
      const board=paper.getBoundingClientRect()
      const css=el.style
      css.left=(wall.left-parent.left-host.clientLeft)+'px'
      css.top=(wall.top-parent.top-host.clientTop)+'px'
      css.width=viewport.clientWidth+'px'
      css.height=viewport.clientHeight+'px'
      css.setProperty('--vx',(board.left-wall.left)+'px')
      css.setProperty('--vy',(board.top-wall.top)+'px')
      measure(old=>old.x===board.width&&old.y===board.height?old:{x:board.width,y:board.height})
    }
    const schedule=()=>{ if(!handle)handle=requestAnimationFrame(update) }
    const observer=new ResizeObserver(update)
    for(const node of [host,viewport,paper])observer.observe(node)
    viewport.addEventListener('scroll',schedule,{passive:true})
    update()
    return ()=>{
      observer.disconnect()
      viewport.removeEventListener('scroll',schedule)
      cancelAnimationFrame(handle)
    }
  },[w,h,screenWidth,viewportSelector,paperSelector])
  const decimals=new Intl.NumberFormat(fr?'fr':'en',{maximumFractionDigits:4,useGrouping:false})
  return <div ref={box} className="sv-rulers">
    {[w,h].map((total,j)=>{
      const size=j?measured.y:measured.x
      const scale=rulerScale(total,size,unit,major,ppi)
      const orientation=j?'height':'width'
      const style={[orientation]:size,'--ruler-major':scale.majorPixels+'px',
        '--ruler-minor':scale.minorPixels+'px','--ruler-minor-colour':scale.minorPixels>=4?'color-mix(in srgb,var(--sv-muted) 55%,transparent)':'transparent',
        '--ruler-major-colour':scale.majorPixels>=2?'color-mix(in srgb,var(--sv-muted) 72%,transparent)':'transparent'} as CSSProperties
      return <div key={j} className={j?'sv-measure-y':'sv-measure-x'} aria-hidden="true">
        <div className="sv-scale" style={style} data-unit={unit} data-major={scale.major}>
          {scale.labels.map(tick=><span key={tick.value} data-ruler-label={tick.value}
            style={{[j?'top':'left']:tick.offset}}>{decimals.format(tick.value)}</span>)}
        </div>
      </div>
    })}
    <button type="button" className="sv-origin" title={fr?'Réglages des règles':'Ruler settings'} aria-label={fr?'Réglages des règles':'Ruler settings'} onClick={onSettings}>{unit==='percent'?'%':unit}</button>
  </div>
}
