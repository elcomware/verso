import {GuideControls,RulerControls,type Guides} from './GuideSettings'
import { useEffect, useId, useRef, useState } from 'react'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Columns3, Eye, Grid3x3, Maximize, Minimize, Minus, Plus, Ruler, Scan, ScanLine, Magnet } from 'lucide-react'
import './canvasBar.css'

type Props={
  fr:boolean; zoom:number; fit:number; pageWidth:number; width:number
  setZoom:(v:number)=>void
  guides:Guides; pageHeight:number; focus:boolean
  toggleGrid:()=>void; toggleRulers:()=>void; toggleSafe:()=>void; toggleFocus:()=>void; resize:()=>void; rulerSettingsRequest:number
}

export function CanvasViewMenu(p:Props) {
  const [open,show]=useState(false)
  const [revealRuler,reveal]=useState(false)
  const id=useId()
  const root=useRef<HTMLDivElement>(null)
  const button=useRef<HTMLButtonElement>(null)
  const t=(en:string,fr:string)=>p.fr?fr:en
  const title=t('Canvas view','Affichage du canevas')
  const label=t('Canvas zoom','Zoom du canevas')
  const fit=t('Fit canvas','Ajuster au canevas')
  const focus=t('Focus canvas','Plein écran')
  const percent=Math.round(p.width/p.pageWidth*100)+'%'
  const hide=()=>{show(false);reveal(false);button.current?.focus({preventScroll:true})}
  useEffect(()=>{if(p.rulerSettingsRequest){show(true);reveal(true)}},[p.rulerSettingsRequest])
  useEffect(()=>{
    if(!open)return
    const outside=(event:Event)=>{
      if(!root.current?.contains(event.target as Node))show(false)
    }
    const keys=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
        e.preventDefault()
        e.stopImmediatePropagation()
        hide()
      }
    }
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('focusin',outside,true)
    window.addEventListener('keydown',keys,true)
    return ()=>{
      document.removeEventListener('pointerdown',outside,true)
      document.removeEventListener('focusin',outside,true)
      window.removeEventListener('keydown',keys,true)
    }
  },[open])

  const selector=<label className="ss-zoom" title={label}>
    <span>{percent}</span><ChevronDown aria-hidden/>
    <select aria-label={label} value={p.zoom===1?'fit':'custom'}
      onChange={e=>p.setZoom(e.target.value==='fit'?1:Number(e.target.value)*p.pageWidth/p.fit/100)}>
      <option disabled hidden value="custom">{percent}</option>
      <option value="fit">{fit}</option>
      {[25,50,75,100,125,150,200].filter(n=>n*p.pageWidth/p.fit/100<=4).map(n=>
        <option key={n} value={n}>{n}%</option>)}
    </select>
  </label>
  return <div className="ss-view" ref={root}>
    {open?<span className="ss-zoom" aria-hidden>{percent}<ChevronDown/></span>:selector}
    <button type="button" className="pe-btn ss-view-button" title={title} aria-label={title}
      aria-controls={open?id:undefined} aria-expanded={open} ref={button} onClick={()=>{reveal(false);show(!open)}}>
      <Eye/><span>{t('View','Vue')}</span><ChevronDown/>
    </button>
    {open&&<div className="ss-view-menu" id={id} role="group" aria-label={title}>
      {revealRuler ? <>
        <div className="ss-ruler-heading"><button type="button" aria-label={t('Back to view','Retour à l’affichage')} onClick={()=>reveal(false)}><ArrowLeft/></button><strong>{t('Ruler settings','Réglages des règles')}</strong></div>
        <RulerControls guides={p.guides} fr={p.fr} resize={()=>{hide();p.resize()}}/>
      </>:<>
      <div className="ss-view-scale">
        <button type="button" title={t('Zoom out','Zoom arrière')} disabled={p.zoom<=.25}
          onClick={()=>p.setZoom(Math.max(.25,p.zoom-.15))}><Minus/></button>
        {selector}
        <button type="button" title={t('Zoom in','Zoom avant')} disabled={p.zoom>=4}
          onClick={()=>p.setZoom(Math.min(4,p.zoom+.15))}><Plus/></button>
        <button type="button" title={fit} aria-label={fit} onClick={()=>p.setZoom(1)}><Scan/>{t('Fit','Ajuster')}</button>
      </div>
      {([
        [t('Rulers','Règles'),Ruler,p.guides.rulers,p.toggleRulers],
        [t('Grid','Grille'),Grid3x3,p.guides.grid,p.toggleGrid],
        [t('Layout guides','Repères de mise en page'),Columns3,p.guides.layout.shown,()=>p.guides.update({layout:!p.guides.layout.shown})],
        [t('Snap to objects','Magnétisme'),Magnet,p.guides.snap,()=>p.guides.update({snap:!p.guides.snap})],
        [t('Safe area','Zone de sécurité'),ScanLine,p.guides.safe,p.toggleSafe],
      ] as const).map(([name,Icon,on,toggle])=>
        <button type="button" key={name} title={name} aria-pressed={on} onClick={toggle}>
          <Icon/>{name}{on&&<Check/>}
        </button>)}
      <button type="button" className="ss-ruler-entry" onClick={()=>reveal(true)}><Ruler/>{t('Ruler settings','Réglages des règles')}<ChevronRight/></button>
      <GuideControls guides={p.guides} width={p.pageWidth} height={p.pageHeight} fr={p.fr}/>
      <button type="button" className="ss-focus-toggle" title={focus} aria-pressed={p.focus}
        onClick={()=>{hide();p.toggleFocus()}}>
        {p.focus?<Minimize/>:<Maximize/>}{p.focus?t('Exit focus','Quitter le plein écran'):focus}
      </button>
      </>}
    </div>}
  </div>
}
