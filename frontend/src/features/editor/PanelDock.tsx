import { useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { GripHorizontal, PanelLeft, PanelRight, PanelsTopLeft, RotateCcw, X } from 'lucide-react'
import './panelDock.css'

type Role='inspector'|'outline'
type Edge='left'|'right'
type Point={x:number;y:number}
type Position=Edge|Point
type Layout=Record<Role,Position>
const key='sv-panel-positions'
const defaults:Layout={outline:'left',inspector:'right'}
function valid(p:Position){return p==='left'||p==='right'||(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))}
function restore():Layout{
  try{
    const s=JSON.parse(localStorage.getItem(key)||'null')
    if(s&&valid(s.outline)&&valid(s.inspector)&&s.outline!==s.inspector)return s
  }catch{/* Optional preference. */}
  return defaults
}
let layout=restore()
const listeners=new Set<()=>void>()
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function save(next:Layout){
  layout=next
  try{localStorage.setItem(key,JSON.stringify(next))}catch{/* In-memory layout for private profiles. */}
  listeners.forEach(fn=>fn())
}
const snapshot=()=>layout
export function usePosition(role:Role){return useSyncExternalStore(subscribe,snapshot)[role]}

type Drag={id:number;x:number;y:number;origin:Point;start:Position;target?:Position}
type Props={role:Role;fr:boolean;grip:RefObject<HTMLDivElement|null>;size:number}
const panelSelectors={inspector:'.sv-inspector,.pe-inspect,.pm-options,#wr-properties',outline:'.pe-layers,.pm-bin,.wr-outline'}
const titleHeight=18

// Keep the original mounted panel, selection, undo history and scroll state.
// Only coordinates and the docked grid column change during a move.
export function PanelDock({role,fr,grip,size}:Props){
  const other=role==='outline'?'inspector':'outline'
  const position=usePosition(role)
  const [moving,move]=useState<Point>()
  const handle=useRef<HTMLButtonElement>(null)
  const menu=useRef<HTMLDialogElement>(null)
  const drag=useRef<Drag|null>(null)
  const suppress=useRef(false)
  const [choices,choose]=useState(false)
  const t=(en:string,f:string)=>fr?f:en
  const title=role==='outline'?t('Move pages and layers','Déplacer les pages et les calques'):t('Move inspector','Déplacer les propriétés')
  function set(at:Position){
    const next={...layout,[role]:at}
    if(at===next[other])next[other]=at==='left'?'right':'left'
    save(next);choose(false)
  }
  useLayoutEffect(()=>{
    const button=handle.current!,work=button.parentElement!
    const panel=work.querySelector<HTMLElement>(':scope > :is('+panelSelectors[role]+')')
    if(!panel||!grip.current)return
    const members=[button,panel,grip.current]
    const target=moving??position
    const dock=typeof target==='string'?target:'float'
    const front=()=>{work.dataset.front=role}
    const place=()=>{
      const height=Math.min(Math.max(work.clientHeight-14,120),Math.max(330,Math.round(work.clientHeight*.78)))
      const x=typeof target==='string'?0:Math.min(Math.max(target.x,5),Math.max(5,work.clientWidth-size-6))
      const y=typeof target==='string'?0:Math.min(Math.max(target.y,5),Math.max(5,work.clientHeight-height-6))
      for(const node of members){
        node.dataset.panelSlot=dock
        node.dataset.dockRole=role
        node.style.setProperty('--panel-width',size+'px')
        node.style.setProperty('--panel-x',x+'px')
        node.style.setProperty('--panel-y',y+'px')
        node.style.setProperty('--panel-height',height+'px')
      }
    }
    place()
    const watch=new ResizeObserver(place)
    watch.observe(work)
    for(const node of members){node.addEventListener('pointerdown',front,true);node.addEventListener('focusin',front)}
    return ()=>{
      watch.disconnect()
      for(const node of members){
        node.removeEventListener('pointerdown',front,true);node.removeEventListener('focusin',front)
        delete node.dataset.panelSlot
        delete node.dataset.dockRole
      }
    }
  },[role,grip,size,position,moving])
  function point(){
    const el=handle.current!
    const b=el.getBoundingClientRect(),root=el.parentElement!.getBoundingClientRect()
    return {x:b.left-root.left,y:b.top-root.top}
  }
  function end(commit:boolean){
    const d=drag.current
    drag.current=null
    move(undefined)
    if(!d)return
    const node=handle.current!
    if(node.hasPointerCapture(d.id))node.releasePointerCapture(d.id)
    delete node.dataset.snap
    if(commit&&d.target)set(d.target)
  }
  useLayoutEffect(()=>{
    const cancel=(e:KeyboardEvent)=>{if(drag.current&&e.key==='Escape'){e.stopPropagation();end(false)}}
    window.addEventListener('keydown',cancel,true)
    return ()=>window.removeEventListener('keydown',cancel,true)
  },[])
  useLayoutEffect(()=>{
    const el=menu.current
    if(!el||!choices)return
    el.showModal()
    const b=handle.current!.getBoundingClientRect()
    el.style.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,b.left+(b.width-el.offsetWidth)/2))+'px'
    el.style.top=Math.max(8,Math.min(innerHeight-el.offsetHeight-8,b.bottom+4))+'px'
    return ()=>el.close()
  },[choices])
  return <>
    <button type="button" ref={handle} className="sv-panel-handle" aria-label={title}
      title={title+t(' · Drag or click for options',' · Glisser ou cliquer pour les options')}
      aria-haspopup="dialog" aria-expanded={choices}
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary)return
        e.stopPropagation()
        suppress.current=false
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,origin:point(),start:position}
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e=>{
        const d=drag.current
        if(d?.id!==e.pointerId)return
        const dx=e.clientX-d.x,dy=e.clientY-d.y
        if(!d.target&&Math.hypot(dx,dy)<4)return
        const b=e.currentTarget.parentElement!.getBoundingClientRect()
        const p={x:d.origin.x+dx,y:d.origin.y+dy}
        const snap=e.clientX<b.left+36?'left':e.clientX>b.right-36?'right':''
        e.currentTarget.dataset.snap=snap
        d.target=snap||p
        suppress.current=true
        move(p)
      }}
      onPointerUp={e=>{if(e.pointerId===drag.current?.id)end(true)}}
      onPointerCancel={()=>end(false)} onLostPointerCapture={()=>end(false)}
      onKeyDown={e=>{
        if(e.key==='Home'){e.preventDefault();save(defaults);return}
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
        e.preventDefault();e.stopPropagation()
        const p=point(),step=e.shiftKey?60:16
        if(e.key==='ArrowLeft')p.x-=step
        if(e.key==='ArrowRight')p.x+=step
        if(e.key==='ArrowUp')p.y-=step
        if(e.key==='ArrowDown')p.y+=step
        set(p)
      }}
      onClick={e=>{if(!suppress.current||e.detail===0)choose(true);suppress.current=false}}>
      <GripHorizontal size={17}/>
    </button>
    {choices&&<dialog ref={menu} className="sv-panel-options" aria-label={title}
      onCancel={e=>{e.preventDefault();e.stopPropagation();choose(false)}}
      onClick={e=>{if(e.target===e.currentTarget)choose(false)}}>
      <div>
        <header>{title}<button type="button" aria-label={t('Close','Fermer')} onClick={()=>choose(false)}><X/></button></header>
        <button type="button" aria-pressed={position==='left'} onClick={()=>set('left')}><PanelLeft/>{t('Dock left','Ancrer à gauche')}</button>
        <button type="button" aria-pressed={position==='right'} onClick={()=>set('right')}><PanelRight/>{t('Dock right','Ancrer à droite')}</button>
        <button type="button" aria-pressed={typeof position!=='string'} onClick={()=>set({x:position==='right'?point().x-65:65,y:35})}>
          <PanelsTopLeft/>{t('Float panel','Panneau flottant')}</button>
        <button type="button" onClick={()=>{save(defaults);choose(false)}}><RotateCcw/>{t('Reset panel positions','Réinitialiser les positions')}</button>
      </div>
    </dialog>}
  </>
}
