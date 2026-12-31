import { useEffect, useRef, useState } from 'react'

const marker = 'versoNavigationOpen'

// Keep exactly one temporary history entry while the drawer is visible.
// Consume it before following a link so Back returns to the underlying page.
export function useNavigationDrawer(overlay:boolean) {
  const [drawer, show] = useState(false)
  const pending = useRef<(() => void) | null>(null)
  const active = useRef(false)
  function change(open:boolean, then?:()=>void) {
    if (pending.current) return
    if (open && overlay && !active.current) {
      try {
        if (!history.state?.[marker]) history.pushState({...history.state,[marker]:true},'',location.href)
      } catch { /* Some embedded hosts expose read-only history. */ }
      active.current=true
      show(true)
    } else if (!open) {
      if (active.current && history.state?.[marker]) {
        pending.current=then||(()=>{})
        history.back()
        return
      }
      active.current=false
      show(false)
      then?.()
    }
  }
  useEffect(()=>{
    const back=()=>{
      const next=pending.current
      pending.current=null
      const visible=!!history.state?.[marker] && overlay
      active.current=visible
      show(visible)
      if(!visible)next?.()
    }
    window.addEventListener('popstate',back)
    return ()=>window.removeEventListener('popstate',back)
  },[overlay])
  return {drawer,change}
}
