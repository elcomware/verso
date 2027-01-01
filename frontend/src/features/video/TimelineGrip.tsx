import { useLayoutEffect, useRef, useState } from 'react'
import { useDivider } from '../editor/SidePanels'

const preference = 'ss-panel-timeline'
const clamp = (n:number, min:number, max:number) => Math.max(min,Math.min(max,Math.round(n)))

// Preserve a usable preview after window, screen orientation and ribbon changes.
// The automatic height follows the first four tracks. Larger mixes can scroll.
export function TimelineGrip({fr,tracks,captions=false,aspect,audioDock=false}:{fr:boolean;tracks:number;captions?:boolean;aspect:number;audioDock?:boolean}) {
  const grip=useRef<HTMLDivElement>(null)
  const [preferred,set]=useState(()=>{
    try {return Number(localStorage.getItem(preference))||0} catch {return 0}
  })
  const [bounds,measure]=useState({min:150,max:540,normal:194,split:false})
  useLayoutEffect(()=>{
    const root=grip.current!.closest<HTMLElement>('.pm-root')!
    const work=root.querySelector<HTMLElement>('.pe-work')!
    const update=()=>{
      const bottomInset=parseFloat(getComputedStyle(root).paddingBottom)||0
      // Export receipts reserve real space below the editor. Use the usable
      // height rather than reallocating those same pixels to the timeline.
      const height=root.clientHeight-bottomInset, short=height<=530
      const dock=audioDock ? root.querySelector<HTMLElement>('.vm-audio-actions') : null
      const dockHeight=dock?.getBoundingClientRect().height??0
      const available=root.getBoundingClientRect().bottom-work.getBoundingClientRect().top-bottomInset-dockHeight
      const min=short?115:150
      const max=Math.max(min,Math.floor(available-(short?126:root.clientWidth<=1100?206:172)))
      const narrowPhone=root.clientWidth<560&&height>=740
      const lanes=tracks+Number(captions)
      // A tall phone has enough unused monitor margin to present captions and
      // the first two audio tracks together. Keep compact empty projects and
      // short/split windows unchanged; larger mixes still scroll.
      let phoneHeight=narrowPhone?Math.min(286,Math.floor(height*.34),194+31*Math.max(0,lanes-1)+(lanes>1?24:0)):194
      // A landscape canvas is width-bound on a tall phone. Use only the
      // monitor's genuine spare vertical room, not the cropped artwork or
      // playback receipt. The work height minus the screen height measures
      // the live mode/format tabs, margins and any fixed adjacent controls.
      // Do not alter portrait films, sparse timelines or explicit resizing.
      if(narrowPhone&&lanes>=3&&aspect>=1.2){
        const screen=work.querySelector<HTMLElement>('.pm-screen')
        if(screen?.clientWidth){
          const chrome=Math.max(100,work.getBoundingClientRect().height-screen.getBoundingClientRect().height)
          const fitHeight=screen.clientWidth*.94/aspect
          const spare=Math.floor(available-chrome-fitHeight-10)
          // The old no-dock lane reserve is a preference, not a reason
          // to shrink width-bound landscape art. The genuine context dock
          // consumes its own space; fit the remaining timeline around the
          // actual canvas, allowing bounded vertical lane scrolling.
          const fitted=Math.min(Math.floor(height*.46),spare)
          phoneHeight=dockHeight>0?Math.max(194,fitted):Math.max(phoneHeight,fitted)
        }
      }
      const normal=short?143:root.clientWidth<=810?phoneHeight:
        root.clientWidth>1100 && height>=740 ?
          // A single real waveform should not consume the room of a full
          // mix. Keep more room for the canvas and its mode inspector;
          // selecting another mode does not resize the same timeline.
          (tracks===0?(captions?174:160):tracks===1?176+26*Number(captions):
            tracks===2?224+26*Number(captions):clamp(Math.min(301,height*.314)+35*Math.max(0,tracks-2),232,Math.max(301,height*.34))) :
        clamp(194+35*(tracks-2),194,Math.max(194,height*.34))
      measure({min,max,normal:Math.min(normal,max),split:getComputedStyle(work).display==='contents'})
    }
    const observer=new ResizeObserver(update)
    for(const el of root.querySelectorAll(':scope > .pe-head, :scope > .sv-tools, :scope > .vm-audio-actions')) observer.observe(el)
    observer.observe(root)
    update()
    return ()=>observer.disconnect()
  },[tracks,captions,aspect,audioDock])
  const {min,max,normal}=bounds
  const size=preferred&&!bounds.split?clamp(preferred,min,max):normal
  const change=(value?:number)=>{
    const n=value===undefined?0:clamp(value,min,max)
    set(n)
    try {
      if(n)localStorage.setItem(preference,String(n))
      else localStorage.removeItem(preference)
    } catch { /* resizing is also available without storage */ }
  }
  const divider=useDivider({size,min,max,reverse:true,change,reset:()=>change()})
  useLayoutEffect(()=>{
    const panel=grip.current!.parentElement!
    // Resize the contents with the panel. The time axis is independent so
    // that dragging never changes the playhead, time scale or clip offsets.
    const short=min===115
    const scale=clamp((size-min)*100/Math.max(1,normal-min),0,100)/100
    const extra=Math.max(0,size-normal), count=Math.max(1,tracks+Number(captions))
    const caption=short?24:26
    const gap=short?1:Math.round(1+scale*2)
    const transport=short?36:Math.round(40+scale*4+Math.min(8,extra/18))
    const ruler=Math.round(21+scale*(short?1:5)+Math.min(8,extra/20))
    const scene=Math.round(28+scale*(short?2:normal>=232?28:12)+Math.min(134,extra/(count+1)))
    const room=(size-transport-ruler-scene-gap*(count+1)-12-Number(captions)*caption)/Math.max(1,tracks)
    // Give a dense stack some growth even before all tracks fit on screen.
    const base=short?24:Math.max(27,32-Math.max(0,count-4))
    // Once every lane fits, do not grow past the available space and
    // leave the first track underneath the sticky scene strip.
    const minimum=23+scale*(base-23)
    // Captions are a single row of text at every timeline size; only
    // real audio waveforms grow when the user deliberately expands.
    const limit=Math.min(96,48+extra/3)
    const lane=Math.min(limit,room>=minimum?room:minimum+extra/(3*count))
    const values={'timeline-h':size,'scene-h':scene,'lane-h':lane,'caption-h':caption,'ruler-h':ruler,'lane-gap':gap,transport}
    for(const [key,value] of Object.entries(values))panel.style.setProperty('--'+key,value+'px')
    panel.dataset.density=lane<29?'compact':lane>44?'large':'normal'
    panel.dataset.thumbnails=scene>=76?'above':'beside'
    return ()=>{
      delete panel.dataset.thumbnails
      for(const key of Object.keys(values))panel.style.removeProperty('--'+key)
      delete panel.dataset.density
    }
  },[size,normal,min,tracks,captions])
  const label=fr?'Redimensionner la timeline':'Resize timeline'
  const hint=fr?'Glisser pour redimensionner. Double-cliquer pour rétablir la taille automatique.':
    'Drag to resize the timeline. Double-click for automatic height.'
  return <div ref={grip} {...divider} className="pm-timeline-resizer" data-access="video.resize" aria-label={label} title={hint}/>
}
