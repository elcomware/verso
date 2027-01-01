import { useRef } from 'react'
import { Crop, Images, RotateCcw } from 'lucide-react'
import { neutralTone, toneKeys, type ToneKey } from '../layers/photoTone'
import type { useCanvas } from './Canvas'
import './photoAdjustments.css'

const names:Record<ToneKey,[string,string]>={
  exposure:['Exposure','Exposition'],contrast:['Contrast','Contraste'],
  warmth:['Warmth','Chaleur'],highlights:['Highlights','Hautes lumières'],shadows:['Shadows','Ombres'],
}

export function PhotoPreviewSource({a,replace,hide}:{
  a:ReturnType<typeof useCanvas>;replace:()=>void;hide:()=>void
}){
  const item=a.item!.l
  const fr=a.fr
  return <div className="photo-preview-source">
    <img src={item.photo} alt={fr?'Original':'Original photo'} draggable={false}/>
    <div>
      <button type="button" className="pe-btn outline" onClick={replace} data-access="tool.media">
        <Images/>{fr?'Remplacer':'Replace'}
      </button>
      <button type="button" className="pe-btn outline" data-access="action.canvas.live_crop"
        onClick={()=>{a.beginCrop();if(innerWidth<=1100)hide()}} disabled={item.hidden||a.cropping}>
        <Crop/>{fr?'Recadrer':'Crop'}
      </button>
    </div>
  </div>
}

export function PhotoAdjustments({a}:{a:ReturnType<typeof useCanvas>}) {
  const drag=useRef(false)
  const started=useRef(false)
  const item=a.item!.l
  const values=item.tone??neutralTone
  const fr=a.fr
  const reset=fr?'Réinitialiser les réglages':'Reset adjustments'
  const end=()=>{drag.current=false;started.current=false}
  const set=(key:ToneKey,value:number)=>{
    const next={...values,[key]:value}
    a.patch({tone:toneKeys.some(k=>next[k])?next:undefined},!started.current)
    started.current=drag.current
  }
  return <div className="photo-adjustments">
    {toneKeys.map(key=>{
      const name=names[key][fr?1:0]
      return <label key={key}>{name}
        <input type="range" min={-100} max={100} step={1} value={values[key]} aria-label={name}
          onPointerDown={()=>{drag.current=true;started.current=false}}
          onPointerCancel={end} onPointerUp={end} onBlur={end}
          onChange={e=>set(key,e.target.valueAsNumber)}/>
        <output>{values[key]>0?'+':''}{values[key]}%</output>
      </label>
    })}
    <button type="button" className="pe-btn" title={reset} disabled={!item.tone}
      onClick={()=>a.patch({tone:undefined})}><RotateCcw/>{reset}</button>
  </div>
}
