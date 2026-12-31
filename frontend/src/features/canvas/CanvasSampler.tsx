import { useLayoutEffect, useRef, useState } from 'react'
import { Pipette } from 'lucide-react'
import type { Swatch } from '../layers/selectionPaint'
import type { useCanvas } from './Canvas'
import './canvasSampler.css'

type Props={a:ReturnType<typeof useCanvas>;target:Swatch}

// The canvas is the render source. Sampling never reads the screen or another
// application's pixels, and a preview does not create a document history entry.
export function CanvasSampler({a,target}:Props){
  const [picking,pick]=useState(false)
  const [hex,sample]=useState<string>()
  const [error,warn]=useState(false)
  const [opacity,adjust]=useState<number>()
  const trigger=useRef<HTMLButtonElement>(null)
  const t=(en:string,fr:string)=>a.fr?fr:en
  const enabled=!a.group&&!a.editing&&!a.words
  const alpha=opacity??Math.round((a.item!.l.opacity??1)*100)
  const active=picking||hex!==undefined||opacity!==undefined
  const reset=()=>{
    pick(false)
    warn(false)
    sample(undefined)
    adjust(undefined)
  }
  useLayoutEffect(()=>{
    const frame=a.frame.current
    const canvas=frame?.querySelector('canvas')
    if(!frame||!canvas||!picking)return
    const read=(e:PointerEvent)=>{
      if(!e.isPrimary||e.button!==0)return
      e.preventDefault()
      e.stopPropagation()
      const rect=canvas.getBoundingClientRect()
      const x=Math.floor((e.clientX-rect.left)*canvas.width/rect.width)
      const y=Math.floor((e.clientY-rect.top)*canvas.height/rect.height)
      try{
        const pixel=canvas.getContext('2d')?.getImageData(x,y,1,1).data
        if(!pixel||!pixel[3]){warn(true);return}
        warn(false)
        sample('#'+[...pixel.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase())
        pick(false)
      }catch{
        warn(true)
      }
    }
    frame.dataset.sampling='true'
    frame.addEventListener('pointerdown',read,true)
    return ()=>{
      delete frame.dataset.sampling
      frame.removeEventListener('pointerdown',read,true)
    }
  },[picking,a.frame])
  useLayoutEffect(()=>{
    const escape=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||document.querySelector('dialog[open]'))return
      e.preventDefault()
      e.stopImmediatePropagation()
      if(active){
        reset()
        trigger.current?.focus({preventScroll:true})
      }else a.showPaint(undefined)
    }
    window.addEventListener('keydown',escape,true)
    return ()=>window.removeEventListener('keydown',escape,true)
  },[a.showPaint,active])
  return <div className="canvas-sampler">
    <div>
      <button type="button" ref={trigger} aria-pressed={picking}
        onClick={()=>{pick(!picking);warn(false);sample(undefined)}}>
        <Pipette/>{t('Eyedropper','Pipette')}</button>
      {enabled&&<label>{t('Opacity','Opacité')}
        <input aria-label={t('Selection opacity','Opacité de la sélection')} data-access="layer.opacity"
          type="range" min={0} max={100} value={alpha} onChange={e=>adjust(+e.target.value)}/>
        <output>{alpha}%</output>
      </label>}
    </div>
    {picking&&<small role="status">{error?t('Choose a visible canvas pixel.','Choisissez un pixel visible.'):
      t('Pick a colour on the canvas.','Choisissez une couleur sur le canevas.')}</small>}
    {active&&<div className="canvas-sample-preview">
      <i aria-hidden style={{backgroundColor:hex??target.hex,opacity:alpha/100}}/>
      <output>{hex??target.hex}</output>
      <button type="button" disabled={picking} onClick={()=>{
        if(hex)a.changePaint(target,hex,undefined,enabled&&opacity!==undefined?opacity/100:undefined)
        else if(enabled&&opacity!==undefined)a.patch({opacity:opacity/100})
        reset()
      }}>{t('Apply','Appliquer')}</button>
      <button type="button" onClick={reset}>{t('Cancel','Annuler')}</button>
    </div>}
  </div>
}
