import { useLayoutEffect, useRef, useState, type ReactNode, type KeyboardEvent, type PointerEvent } from 'react'
import { GripHorizontal, GripVertical, ChevronsRight, ChevronsLeft, MoveHorizontal, MoveVertical } from 'lucide-react'
import { useHints } from './OutlineBar'

type Point = {x:number; y:number}
type Drag = {id:number; start:Point; origin:Point; target?:Point}
const preference='sv-mode-palette'
const snap=20

function restore():Point|null {
  try {
    const p=JSON.parse(localStorage.getItem(preference) || 'null')
    if (Number.isFinite(p?.x)&&Number.isFinite(p?.y)) return {x:p.x,y:p.y}
  } catch { /* A disposable profile may not allow preferences. */ }
  return null
}

// Only the handle moves the palette. Authoring gestures, the document and its
// undo history never receive move events or contain the workspace preference.
export function StageDock({children,fr}:{children:ReactNode;fr?:boolean}) {
  const {events,tooltip}=useHints()
  const [position,setPosition]=useState(restore)
  const [icons,setIcons]=useState(()=>{
    try {return localStorage.getItem(preference+'-labels')==='hidden'} catch {return false}
  })
  function toggleLabels(){
    setIcons(!icons)
    try {localStorage.setItem(preference+'-labels',icons?'visible':'hidden')} catch { /* in-memory preference */ }
  }
  const [horizontal,setHorizontal]=useState(()=>{
    try {return localStorage.getItem(preference+'-axis')==='row'} catch {return false}
  })
  function turn(){
    setHorizontal(!horizontal)
    try {localStorage.setItem(preference+'-axis',horizontal?'column':'row')} catch { /* in-memory preference */ }
  }
  const palette=useRef<HTMLDivElement>(null)
  const drag=useRef<Drag|null>(null)
  const suppress=useRef(false)
  const bounds=useRef({top:42,right:0,bottom:0})

  function draw(target:Point) {
    const el=palette.current!
    const {top,right,bottom}=bounds.current
    const x=Math.max(6,Math.min(right,Math.round(target.x)))
    const y=Math.max(top+5,Math.min(bottom,Math.round(target.y)))
    el.style.setProperty('--dock-x',x+'px')
    el.style.setProperty('--dock-y',y+'px')
    return {x,y}
  }
  useLayoutEffect(()=>{
    const el=palette.current!
    const head=el.closest('.sv-workspace')!.querySelector<HTMLElement>('.pe-head,.ar-top')!
    const size=()=>{
      const top=head.offsetHeight
      el.style.setProperty('--dock-top',top+'px')
      bounds.current={top,right:window.innerWidth-el.offsetWidth-6,bottom:window.innerHeight-el.offsetHeight-6}
      if(drag.current?.target)draw(drag.current.target)
      else if(position)draw(position)
    }
    size()
    const observer=new ResizeObserver(size)
    observer.observe(head)
    observer.observe(el)
    window.addEventListener('resize',size)
    return ()=>{
      observer.disconnect()
      window.removeEventListener('resize',size)
    }
  },[position,horizontal])

  function save(next:Point|null) {
    setPosition(next)
    try {
      if(next) localStorage.setItem(preference,JSON.stringify(next))
      else localStorage.removeItem(preference)
    } catch { /* Keep the current view usable with storage disabled. */ }
  }
  function finish(commit:boolean) {
    const el=palette.current!
    const target=drag.current?.target
    drag.current=null
    delete el.dataset.moving
    delete el.dataset.snap
    if(target&&commit)save(target.x<=snap?null:draw(target))
    else if(position)draw(position)
  }
  function move(e:PointerEvent<HTMLButtonElement>) {
    const d=drag.current
    if(d?.id!==e.pointerId)return
    const dx=e.clientX-d.start.x,dy=e.clientY-d.start.y
    if(!d.target&&Math.hypot(dx,dy)<4)return
    const el=palette.current!
    if(!d.target){
      el.dataset.moving='true'
      // The rail is now only as tall as its tools. A one-event drag can
      // finish before ResizeObserver delivers the new dimensions.
      bounds.current.bottom=window.innerHeight-el.offsetHeight-6
      suppress.current=true
    }
    d.target={x:d.origin.x+dx,y:d.origin.y+dy}
    el.dataset.snap=String(d.target.x<=snap)
    draw(d.target)
  }
  function keys(e:KeyboardEvent<HTMLButtonElement>) {
    const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0
    const dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0
    if(!dx&&!dy&&e.key!=='Home'&&e.key!=='Escape')return
    e.preventDefault()
    e.stopPropagation()
    if(drag.current) {finish(false);return}
    if(!dx&&!dy){save(null);return}
    const rect=palette.current!.getBoundingClientRect()
    const step=e.shiftKey?64:16
    const target={x:(position?rect.x:80)+dx*step, y:rect.y+dy*step}
    save(position?draw(target):target)
  }

  const action=position?(fr?'Ancrer à gauche':'Dock on left'):(fr?'Détacher la barre':'Float editing modes')
  const tip=fr?'Glisser ou déplacer avec les flèches. Origine pour ancrer.':
    'Drag or use arrow keys to move. Press Home to dock on the left.'
  const axis=horizontal?(fr?'Passer à la verticale':'Arrange vertically'):(fr?'Passer à l’horizontale':'Arrange horizontally')
  const labels=icons?(fr?'Afficher les libellés':'Show tool labels'):(fr?'Masquer les libellés':'Hide tool labels')
  return <div {...events} data-icons={icons} data-axis={horizontal?'row':'column'} ref={palette} className="sv-stage" data-dock={position?'float':'left'}>
    <button type="button" className="sv-grab" aria-label={action} aria-description={tip} title={action}
      onKeyDown={keys}
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary||drag.current)return
        suppress.current=false
        const {x,y}=palette.current!.getBoundingClientRect()
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.focus({preventScroll:true})
        drag.current={id:e.pointerId,start:{x:e.clientX,y:e.clientY},origin:{x,y}}
      }}
      onPointerMove={move}
      onPointerUp={e=>{if(drag.current?.id===e.pointerId)finish(true)}}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)finish(false)}}
      onClick={e=>{
        if(e.detail&&suppress.current)return
        save(position?null:{x:28,y:bounds.current.top+84})
      }}>
      {position&&horizontal?<GripVertical aria-hidden/>:<GripHorizontal aria-hidden/>}
    </button>
    {children}
    {position&&<button className="sv-turn" type="button" title={axis} aria-label={axis} onClick={turn}>
      {horizontal?<MoveVertical size={16} aria-hidden/>:<MoveHorizontal size={16} aria-hidden/>}
    </button>}
    <button type="button" className="sv-labels" aria-label={labels} title={labels} onClick={toggleLabels}>
      {icons?<ChevronsRight size={16} aria-hidden/>:<ChevronsLeft size={16} aria-hidden/>}
    </button>
    {tooltip}
  </div>
}
