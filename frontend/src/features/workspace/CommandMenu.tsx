import {useLayoutEffect, type ReactNode} from 'react'
import {useModalFocus} from '../../ui/useModalFocus'
import './commandMenu.css'

export function CommandMenu({trigger,title,align='end',close,children}:{
  trigger:HTMLElement;title:string;align?:'start'|'end';close:()=>void;children:ReactNode
}) {
  const ref=useModalFocus()
  useLayoutEffect(()=>{
    const menu=ref.current!
    function place(){
      const {bottom,right,left}=trigger.getBoundingClientRect()
      const x=align==='end'?right-menu.offsetWidth:left
      menu.style.left=Math.max(6,Math.min(innerWidth-6-menu.offsetWidth,x))+'px'
      menu.style.top=Math.max(6,Math.min(innerHeight-menu.offsetHeight-6,bottom+6))+'px'
    }
    place()
    menu.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true})
    const observer=new ResizeObserver(place)
    observer.observe(menu)
    window.addEventListener('resize',place)
    return ()=>{observer.disconnect();window.removeEventListener('resize',place)}
  },[trigger,ref,align])
  return <dialog className="sv-command-menu" aria-label={title} ref={ref}
    onClick={e=>{if(e.target===ref.current)close()}} onCancel={e=>{e.stopPropagation();close()}}
    onKeyDown={e=>{
      e.stopPropagation()
      if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return
      e.preventDefault()
      const rows=Array.from(e.currentTarget.querySelectorAll('button'))
      const index=rows.indexOf(e.target as HTMLButtonElement)
      rows[e.key==='Home'?0:e.key==='End'?rows.length-1:
        (index+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length]?.focus()
    }}>
    <div>{children}</div>
  </dialog>
}
