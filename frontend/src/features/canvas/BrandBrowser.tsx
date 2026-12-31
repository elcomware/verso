import type { ReactNode } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import type { Brand } from '../brand/brand'
import type { useCanvas } from './Canvas'
import { usePolicy } from '../../app/Policy'
import './brandBrowser.css'

export function BrandBrowser({a,brand,swatches,close,children}:{
  a:ReturnType<typeof useCanvas>;brand?:Brand|null;swatches:string[]
  close:()=>void;children:ReactNode
}){
  const {can}=usePolicy()
  const {fr,item}=a
  const layer=item?.l
  const compatible=can('projects.write')&&layer&&!layer.locked&&!layer.hidden&&!a.group&&
    layer.kind!=='image'&&layer.kind!=='brand'
  const title=fr?'Réglages de marque':'Brand settings'
  const back=fr?'Retour aux calques':'Back to layers'
  const apply=(ink:string)=>{
    if(!compatible)return
    if(layer.outlineOnly)a.patch({strokeInk:ink})
    else if(a.words)a.applyLetters({ink})
    else a.apply({ink})
  }
  return <dialog open className="tool-sheet canvas-browser brand-browser" aria-label={title}>
    <header>
      <button type="button" title={back} aria-label={back} onClick={close}><ArrowLeft size={15}/></button>
      <h2>{title}</h2>
      <button type="button" aria-label={fr?'Fermer':'Close tools'} onClick={close}><X size={16}/></button>
    </header>
    <div className="tool-body">
      {brand&&<section className="brand-selection">
        <strong>{brand.name}</strong>
        <small>{fr?'Couleurs de la sélection':'Selection colours'}</small>
        <div>{swatches.map(ink=><button type="button" key={ink} disabled={!compatible}
          style={{background:ink}} aria-label={(fr?'Appliquer à la sélection ':'Apply to selection ')+ink}
          title={ink} onClick={()=>apply(ink)}/>)}</div>
        {compatible&&layer.kind==='text'?<div>
          <button type="button" onClick={()=>a.patch({face:brand.heading??brand.font,bold:true})}>{fr?'Titre':'Heading'}</button>
          <button type="button" onClick={()=>a.patch({face:brand.font,bold:false})}>{fr?'Corps du texte':'Body text'}</button>
        </div>:!compatible&&<small>{fr?'Sélectionnez un texte ou une forme déverrouillée.':'Select unlocked text or a shape.'}</small>}
      </section>}
      {children}
    </div>
  </dialog>
}
