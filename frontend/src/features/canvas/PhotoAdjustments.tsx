import { ActionIcon } from '../../ui/ActionIcon'
import { useRef } from 'react'
import { Crop, Images, RotateCcw } from 'lucide-react'
import { neutralTone, toneKeys, activePhotoTone, photoTonePresets, type ToneKey } from '../layers/photoTone'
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
        <ActionIcon icon={Images} tone="diagram"/>{fr?'Remplacer':'Replace'}
      </button>
      <button type="button" className="pe-btn outline" data-access="action.canvas.live_crop"
        onClick={()=>{a.beginCrop();if(innerWidth<=1100)hide()}} disabled={item.hidden||a.cropping}>
        <ActionIcon icon={Crop} tone="diagram"/>{fr?'Recadrer':'Crop'}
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


// Apply the exact same tone recipe as the five individual sliders. The page
// preview, PNG and PDF all use the existing renderer; manual adjustment
// immediately becomes Custom rather than falsely retaining a preset label.
export function PhotoFilters({a}:{a:ReturnType<typeof useCanvas>}) {
  const active=activePhotoTone(a.item!.l.tone)?.key
  const fr=a.fr
  return <div className="photo-filters">
    <small>{fr?'Réglages de couleur modifiables. La photo originale reste intacte.':'Editable colour treatments. Your original photo stays unchanged.'}</small>
    <div role="group" aria-label={fr?'Filtres de couleur':'Colour filters'}>
      {photoTonePresets.map(preset=><button key={preset.key} type="button" className="pe-btn outline"
        aria-pressed={active===preset.key} onClick={()=>{if(active!==preset.key)a.patch({tone:preset.tone?{...preset.tone}:undefined})}}>
        {preset.name[Number(fr)]}
      </button>)}
    </div>
    <small role="status">{fr?'Réglage actuel':'Current treatment'} · {active?photoTonePresets.find(p=>p.key===active)!.name[Number(fr)]:fr?'Personnalisé':'Custom'}</small>
  </div>
}
