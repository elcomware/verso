import { useEffect, useRef, useState } from 'react'
import { Shuffle } from 'lucide-react'
import { portrait } from '../../composition/people'
import { formatInfo, id, type Format } from '../../projects/model'
import { drawElement } from './draw'
import type { Layer } from '../layers'

type Props = {
  fr:boolean; disabled:boolean; format:Format
  insert:(layers:Layer[],name:string)=>void
}
const swatches=['#532b21','#78432a','#aa5e38','#c58354','#e2a375','#f1c5a0','#f7d4ba']

export default function PortraitPicker({fr,disabled,format,insert}:Props) {
  const t=(en:string,french:string)=>fr?french:en
  const canvas=useRef<HTMLCanvasElement>(null)
  const [head,face]=useState(0)
  const [body,dress]=useState(0)
  const [hair,style]=useState(0)
  const [skin,tone]=useState(swatches[3])
  const [cloth,dye]=useState('#1d5768')
  const [detail,trim]=useState('#f5bf74')
  const [width,height]=formatInfo(format)
  const edge=Math.min(width,height)*.49, w=edge/width, h=edge/height
  const layers=portrait({head,body,hair,skin,cloth,detail,locale:fr?'fr':'en'},{x:(1-w)/2,y:(1-h)/2,w,h})
  useEffect(()=>{
    const context=canvas.current!.getContext('2d')!
    context.clearRect(0,0,320,320)
    for (const part of layers) {
      context.save()
      drawElement(context,part.elementId!,320,320,part.ink!)
      context.restore()
    }
  },[layers])
  function variation(){
    const next=(n:number)=>(n+1+Math.floor(Math.random()*3))%4
    face(next(head)); style(next(hair)); dress(next(body))
  }
  return <div className="ve-person">
    <canvas ref={canvas} width={320} height={320} aria-label={t('Portrait preview','Aperçu du portrait')}/>
    {([[t('Face','Visage'),head,face],[t('Hair','Coiffure'),hair,style],[t('Outfit','Tenue'),body,dress]] as const)
      .map(([name,current,set])=><label key={name}>{name}
        <select value={current} onChange={e=>set(+e.target.value)}>
          {[0,1,2,3].map(i=><option value={i} key={i}>{name} {i+1}</option>)}
        </select>
      </label>)}
    <div className="ve-skins">{swatches.map(c=><button type="button" key={c}
      style={{background:c}} aria-pressed={c===skin} aria-label={t('Skin tone ','Teint ')+c} onClick={()=>tone(c)}/>)}</div>
    <div className="ve-samples">
      <label><input type="color" value={skin} onChange={e=>tone(e.target.value)}/>{t('Skin','Peau')}</label>
      <label><input type="color" value={cloth} onChange={e=>dye(e.target.value)}/>{t('Fabric','Tissu')}</label>
      <label><input type="color" value={detail} onChange={e=>trim(e.target.value)}/>{t('Detail','Détail')}</label>
    </div>
    <button type="button" onClick={variation}><Shuffle size={14}/>{t('Try another combination','Autre combinaison')}</button>
    <button type="button" disabled={disabled} onClick={()=>insert(layers.map(l=>({...l,id:id()})),t('Portrait','Personnage'))}>
      {t('Add portrait','Ajouter le personnage')}
    </button>
  </div>
}
