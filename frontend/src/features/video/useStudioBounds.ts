import {useLayoutEffect,useRef} from 'react'

// Align transactional controls with the editor itself, including a user-resized
// timeline. A short monitor gets the compact dialog with its own scrolling.
export function useStudioBounds(active=true,scriptRail=false){
  const ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const monitor=document.querySelector('.pm-root .pm-monitor')
    const timeline=document.querySelector('.pm-root .pm-timeline')
    const bin=scriptRail?document.querySelector('.pm-root .pm-bin'):undefined
    const options=scriptRail?document.querySelector('.pm-root .pm-options'):undefined
    const dialog=ref.current?.closest('dialog')
    if(!active||!dialog||!monitor||!timeline)return
    function measure(){
      const top=monitor!.getBoundingClientRect().top
      const height=timeline!.getBoundingClientRect().top-top
      dialog!.toggleAttribute('data-docked',height>=390&&innerWidth>=1120)
      dialog!.style.setProperty('--film-top',Math.round(top)+'px')
      dialog!.style.setProperty('--film-height',Math.floor(height)+'px')
      if(bin&&options){
        const left=bin.getBoundingClientRect(), right=options.getBoundingClientRect()
        dialog!.style.setProperty('--film-script-left',Math.round(left.left)+'px')
        dialog!.style.setProperty('--film-script-width',Math.round(left.width)+'px')
        dialog!.style.setProperty('--film-record-width',Math.round(right.width)+'px')
      }
    }
    const obs=new ResizeObserver(measure)
    obs.observe(monitor)
    obs.observe(timeline)
    if(bin)obs.observe(bin)
    if(options)obs.observe(options)
    addEventListener('resize',measure)
    measure()
    return ()=>{
      obs.disconnect()
      removeEventListener('resize',measure)
      dialog.removeAttribute('data-docked')
      dialog.style.removeProperty('--film-top')
      dialog.style.removeProperty('--film-height')
      for(const key of ['--film-script-left','--film-script-width','--film-record-width'])dialog.style.removeProperty(key)
    }
  },[active,scriptRail])
  return ref
}
