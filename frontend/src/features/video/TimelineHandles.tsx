import { useRef, type PointerEvent } from 'react'
type Edge = 'start'|'end'|'move'
export type DragGuide = {from:number; to:number; label:string}
type Props = {
  from:number; to:number; duration:number; fr:boolean; movable?:boolean
  stop:()=>void; guide:(value?:DragGuide)=>void
  calculate:(edge:Edge,delta:number,commit:boolean)=>DragGuide|undefined
}

// Commit once on release so Undo restores the entire gesture, even after
// hundreds of intermediate pointer events.
export function TimelineHandles({from,to,duration,fr,movable,stop,guide,calculate}:Props){
  const drag=useRef<{id:number;x:number;scale:number;edge:Edge}|undefined>(undefined)
  function handle(edge:Edge, at:number, label:string) {
    if(at<0||at>duration+.001)return null
    function update(e:PointerEvent,commit=false) {
      const d=drag.current
      if(!d||e.pointerId!==d.id)return
      e.stopPropagation()
      const dx=e.clientX-d.x
      if(Math.abs(dx)>=2)guide(calculate(d.edge,dx*d.scale,commit))
      else guide()
      if(commit){drag.current=undefined;guide()}
    }
    return <i className={'pm-grab pm-grab-'+edge} data-edge={edge} title={label}
      aria-hidden="true" style={{left:Math.min(100,100*at/duration)+'%'}}
      onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}
      onPointerDown={e=>{
        if(e.button!==0||!e.isPrimary)return
        e.stopPropagation();e.preventDefault()
        const width=e.currentTarget.closest('.pm-clip,.pm-rows')!.getBoundingClientRect().width
        drag.current={id:e.pointerId,x:e.clientX,scale:duration/width,edge}
        e.currentTarget.setPointerCapture(e.pointerId)
        stop()
      }}
      onPointerMove={e=>update(e)}
      onPointerUp={e=>update(e,true)}
      onLostPointerCapture={()=>{drag.current=undefined;guide()}}
      onPointerCancel={()=>{drag.current=undefined;guide()}}
    />
  }
  return <>
    {handle('start',from,fr?'Ajuster le début':'Drag to trim the start')}
    {handle('end',to,fr?'Ajuster la fin':'Drag to trim the end')}
    {movable&&((Math.min(to,duration)-from)/duration>.045)&&handle('move',(from+Math.min(to,duration))/2,fr?'Déplacer le son':'Drag to move audio')}
  </>
}
