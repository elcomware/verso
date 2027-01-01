import { useEffect, useRef, useState } from 'react'
import '../editor/resizeHandles.css'
import { Download, Monitor, Smartphone } from 'lucide-react'
import { saveBlob } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { mediaBlob } from './plannerMedia'
import type { Destination } from './releaseOptions'

export function PaneGrip({side,fr}:{side:'left'|'right';fr:boolean}) {
  const grip=useRef<HTMLDivElement>(null)
  const origin=useRef(0)
  const left=side==='left'
  const [min,max]=left?[204,350]:[326,490]
  const variable='--ep-'+side
  const label=left?(fr?'Largeur des réseaux':'Channels width'):(fr?'Largeur des détails':'Post details width')
  const width=()=>grip.current!.parentElement!.querySelector(left?'.ep-sources':'.ep-options')!.getBoundingClientRect().width
  function resize(value?:number) {
    const css=grip.current!.parentElement!.style
    if(value===undefined) css.removeProperty(variable)
    else css.setProperty(variable, Math.max(min,Math.min(max,value))+'px')
  }
  useEffect(()=>{
    const el=grip.current!
    const pane=el.parentElement!.querySelector(left?'.ep-sources':'.ep-options')!
    const observer=new ResizeObserver(()=>{
      if(el.isConnected&&el.offsetWidth)el.setAttribute('aria-valuenow',String(Math.round(pane.getBoundingClientRect().width)))
    })
    observer.observe(pane)
    return ()=>observer.disconnect()
  },[left])
  const sign=left?1:-1
  return <div ref={grip} tabIndex={0} className="ep-grip" role="separator" aria-orientation="vertical"
    title={label+(fr?' · Double-cliquez pour réinitialiser':' · Double-click to reset')}
    aria-label={label} aria-valuemin={min} aria-valuemax={max}
    onPointerDown={e=>{
      if(e.button!==0||!e.isPrimary)return
      origin.current=width()-e.clientX*sign
      e.currentTarget.setPointerCapture(e.pointerId)
    }}
    onPointerMove={e=>{
      if(e.currentTarget.hasPointerCapture(e.pointerId))resize(origin.current+e.clientX*sign)
    }}
    onDoubleClick={()=>resize()}
    onKeyDown={e=>{
      if(e.key==='Home')resize(min)
      else if(e.key==='End')resize(max)
      else if(e.key==='Enter')resize()
      else if(['ArrowLeft','ArrowRight'].includes(e.key))
        resize(width()+sign*(e.key==='ArrowRight'?12:-12))
      else return
      e.preventDefault()
    }}/>
}

export function PreviewSize({mobile,change,fr}:{mobile:boolean;change:(v:boolean)=>void;fr:boolean}){
  return <div className="ep-segment ep-size" role="group" aria-label={fr?'Largeur de l’aperçu':'Preview width'}>
    <button type="button" aria-pressed={!mobile} onClick={()=>change(false)} aria-label={fr?'Ordinateur':'Desktop'}>
      <Monitor size={15}/><span>{fr?'Ordinateur':'Desktop'}</span></button>
    <button type="button" aria-pressed={mobile} onClick={()=>change(true)} aria-label="Mobile">
      <Smartphone size={15}/><span>Mobile</span></button>
  </div>
}

type ExportProps={
  fr:boolean; name:string; busy:boolean; setBusy:(v:boolean)=>void; image?:string
  report:(msg:{text:string;error?:boolean})=>void
}

export function ExportPreview({image,name,fr,busy,setBusy,report}:ExportProps) {
  const rights=usePolicy()
  const ext=image?.startsWith('data:image/png')?'png':'jpg'
  const access='export.'+ext
  const label=fr?'Exporter l’image affichée':'Export preview image'
  async function download(){
    if(busy||!image||!rights.enabled(access,'Free'))return
    setBusy(true)
    try{
      const prefix=name.replace(/[^\p{L}\p{N} _-]+/gu,'').trim().slice(0,60)||'Verso'
      const result=await saveBlob(mediaBlob(image),prefix+'.'+ext)
      report({text:result==='cancelled'?(fr?'Export annulé.':'Export cancelled.'):
        result==='shared'?(fr?'Partage demandé.':'Share requested.'):
        (fr?'Enregistrement de l’image demandé.':'Image download requested.')})
    }catch{
      report({text:fr?'Impossible d’exporter l’image.':'Could not export this image.',error:true})
    }finally{setBusy(false)}
  }
  return <button type="button" data-access={access} disabled={busy||!image||!rights.enabled(access,'Free')}
    className="ep-export" onClick={download} title={label} aria-label={label}>
    <Download size={16}/><span>{fr?'Exporter':'Export'}</span>
  </button>
}

type PostProps={
  fr:boolean; direct:Destination[]; total:number; close:()=>void; confirm:()=>void
}

export function ConfirmImmediate({fr,direct,total,close,confirm}:PostProps) {
  return <Dialog title={fr?'Publier maintenant ?':'Publish now?'} width={466} close={close}
    closeLabel={fr?'Fermer':'Close'}>
    <div className="ep-final">
      <p>{fr?'Ces comptes vont recevoir cette publication publique immédiatement.':
        'This post will be public immediately on the following accounts.'}</p>
      <ul>{direct.map(c=><li key={c.id}>{c.name}{!c.network&&<> · <strong>{c.account}</strong></>}</li>)}</ul>
      {total>direct.length&&<p>{fr?'Les autres destinations seront ajoutées à la file selon leurs réglages.':
        'Other destinations will enter the queue with their selected settings.'}</p>}
      <footer>
        <button type="button" className="ep-plain" onClick={close}>{fr?'Annuler':'Cancel'}</button>
        <button type="button" className="ep-primary" onClick={confirm}>
          {fr?'Confirmer la publication':'Confirm public post'}</button>
      </footer>
    </div>
  </Dialog>
}
