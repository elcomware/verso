import { useLayoutEffect, useRef, type RefObject } from 'react'

type Point={x:number;y:number}
type Options={
  enabled:boolean;page:string;zoom:number;split:boolean
  setZoom:(amount:number)=>void
  inspect:(id?:string)=>void
}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})

// Phone gestures own the viewport, never a layer transaction. Resize handles,
// crop, drawing, inline text and mouse/pen gestures retain their normal engine.
export function useCanvasTouch(stage:RefObject<HTMLDivElement|null>,options:Options) {
  const state=useRef(options)
  useLayoutEffect(()=>{state.current=options})
  useLayoutEffect(()=>{
    const el=stage.current
    const board=el?.querySelector<HTMLElement>('.pe-board')
    if(!options.enabled||!el||!board)return
    const touches=new Map<number,Point>()
    let origin:Point|undefined
    let id:string|undefined
    let pinch:{distance:number;zoom:number;fx:number;fy:number}|undefined
    let action='tap',raf=0
    const coords=(e:PointerEvent)=>({x:e.clientX,y:e.clientY})
    const consume=(e:PointerEvent)=>{e.stopPropagation();e.preventDefault()}
    const start=(e:PointerEvent)=>{
      const target=e.target as HTMLElement
      if(target.closest('[data-sampling]')||e.pointerType!=='touch'||(!touches.size&&target.closest('button,input,textarea,[contenteditable],[data-grip]')))return
      consume(e)
      el.setPointerCapture(e.pointerId)
      touches.set(e.pointerId,coords(e))
      const [a,b]=touches.values()
      if(!b){
        const r=board.getBoundingClientRect()
        // A cover may bleed beyond the exported board. Taps in the gutter
        // should still reach Page settings instead of selecting clipped art.
        id=a.x<r.left||a.x>r.right||a.y<r.top||a.y>r.bottom?undefined:
          target.closest<HTMLElement>('[data-layer]')?.dataset.layer
        action='tap'
        origin=a
      }else if(touches.size===2){
        action='pinch'
        const mid=midpoint(a,b)
        const r=board.getBoundingClientRect()
        pinch={distance:Math.max(distance(a,b),1),zoom:state.current.zoom,fx:(mid.x-r.left)/r.width,fy:(mid.y-r.top)/r.height}
      }
    }
    const move=(e:PointerEvent)=>{
      const prev=touches.get(e.pointerId)
      if(!prev)return
      consume(e)
      const next=coords(e)
      touches.set(e.pointerId,next)
      if(action==='tap'&&origin&&distance(origin,next)>6)action='pan'
      if(state.current.split)return
      if(action==='pan')el.scrollBy(prev.x-next.x,prev.y-next.y)
      if(action!=='pinch'||!pinch||touches.size!==2)return
      const [a,b]=touches.values()
      const {fx,fy,distance:initial,zoom}=pinch
      const mid=midpoint(a,b)
      state.current.setZoom(Math.min(4,Math.max(.25,zoom*distance(a,b)/initial)))
      cancelAnimationFrame(raf)
      raf=requestAnimationFrame(()=>{
        const rect=board.getBoundingClientRect()
        el.scrollBy(rect.left+rect.width*fx-mid.x,rect.top+rect.height*fy-mid.y)
      })
    }
    const end=(e:PointerEvent)=>{
      if(!touches.delete(e.pointerId))return
      consume(e)
      if(e.type==='pointerup'&&action==='tap'&&origin&&distance(origin,coords(e))<=6)state.current.inspect(id)
      action='ended'
      pinch=undefined
    }
    // Prevent a compatibility click from pressing a control in the newly
    // opened sheet when the viewport shrinks under the finger on touchend.
    const preventClick=(e:TouchEvent)=>{if(touches.size&&e.cancelable)e.preventDefault()}
    el.addEventListener('touchstart',preventClick,{capture:true,passive:false})
    el.addEventListener('pointerdown',start,true)
    el.addEventListener('pointermove',move,true)
    el.addEventListener('pointerup',end,true)
    el.addEventListener('pointercancel',end,true)
    el.addEventListener('lostpointercapture',end,true)
    return ()=>{
      cancelAnimationFrame(raf)
      el.removeEventListener('touchstart',preventClick,true)
      el.removeEventListener('pointerdown',start,true)
      el.removeEventListener('pointermove',move,true)
      el.removeEventListener('pointerup',end,true)
      el.removeEventListener('pointercancel',end,true)
      el.removeEventListener('lostpointercapture',end,true)
    }
  },[stage,options.enabled,options.page])
}
