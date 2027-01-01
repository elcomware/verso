import {useLayoutEffect,useRef} from 'react'
import {ChevronDown,ChevronUp} from 'lucide-react'
import {usePolicy} from '../app/Policy'
import {withNumericGesture} from './numericGesture'

type Props={
  up:boolean;label:string;title?:string;disabled?:boolean;access?:string;className?:string
  step:(fast:boolean)=>boolean
}

// A first press changes once, then a short hold repeats. A pointer click
// generated after this gesture must not add a second, unexpected step.
export function RepeatStepButton({up,label,title,disabled,access,className,step}:Props){
  const policy=usePolicy()
  const latest=useRef({step,policy,disabled})
  useLayoutEffect(()=>{latest.current={step,policy,disabled}})
  const active=useRef<(()=>void)|undefined>(undefined)
  const pointer=useRef(false)
  const stop=()=>{active.current?.()}
  useLayoutEffect(()=>stop,[])
  useLayoutEffect(()=>{if(disabled)stop()},[disabled])
  function run(node:HTMLButtonElement,fast:boolean,group?:symbol){
    const current=latest.current
    if(current.disabled||!node.isConnected)return false
    // Timer callbacks do not pass through the document's capture guard.
    // Recheck all the same permission boundaries on every actual step.
    for(let el=node.closest<HTMLElement>('[data-access]');el;el=el.parentElement?.closest<HTMLElement>('[data-access]')??null){
      const key=el.dataset.access
      if(key&&!current.policy.requireAccess(key))return false
    }
    return withNumericGesture(group,()=>current.step(fast))
  }
  const Icon=up?ChevronUp:ChevronDown
  return <button type="button" className={['numeric-step-button',up?'num-increase':'num-decrease',className].filter(Boolean).join(' ')}
    aria-label={label} title={title??label} data-access={access} disabled={disabled}
    onPointerDown={event=>{
      if(!event.isPrimary||event.button!==0||disabled)return
      stop()
      event.preventDefault()
      pointer.current=true
      const node=event.currentTarget,id=event.pointerId,fast=event.shiftKey,focused=document.activeElement
      const group=Symbol('numeric hold')
      let timer:ReturnType<typeof setTimeout>|undefined
      const end=(ev:PointerEvent)=>{if(ev.pointerId===id)cleanup()}
      const hidden=()=>{if(document.hidden)cleanup()}
      const endFocus=(ev:FocusEvent)=>{if(ev.target!==focused&&ev.target!==node)cleanup()}
      const cleanup=()=>{
        if(timer!==undefined)clearTimeout(timer)
        window.removeEventListener('pointerup',end,true)
        window.removeEventListener('pointercancel',end,true)
        window.removeEventListener('blur',cleanup)
        document.removeEventListener('visibilitychange',hidden)
        document.removeEventListener('focusin',endFocus,true)
        node.removeEventListener('lostpointercapture',cleanup)
        if(active.current===cleanup)active.current=undefined
        try{if(node.hasPointerCapture(id))node.releasePointerCapture(id)}catch{}
      }
      active.current=cleanup
      window.addEventListener('pointerup',end,true)
      window.addEventListener('pointercancel',end,true)
      window.addEventListener('blur',cleanup)
      document.addEventListener('visibilitychange',hidden)
      document.addEventListener('focusin',endFocus,true)
      node.addEventListener('lostpointercapture',cleanup)
      try{node.setPointerCapture(id)}catch{}
      const tick=()=>{
        if(active.current!==cleanup)return
        if(run(node,fast,group))timer=setTimeout(tick,90)
        else cleanup()
      }
      if(run(node,fast,group))timer=setTimeout(tick,350)
      else cleanup()
    }}
    onBlur={stop}
    onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')pointer.current=false}}
    onClick={event=>{
      const fromPointer=event.detail>0||!!(event.nativeEvent as PointerEvent).pointerType
      if(pointer.current&&fromPointer){pointer.current=false;return}
      pointer.current=false
      run(event.currentTarget,event.shiftKey)
    }}><Icon aria-hidden="true"/></button>
}
