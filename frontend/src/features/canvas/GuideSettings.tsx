import { useEffect,useRef,useState } from 'react'
import { Minus, Plus, X, Maximize } from 'lucide-react'
import {rulerIntervals,validRulerUnit,validRulerPpi,type RulerUnit} from '../editor/rulerScale'
import { useLayoutReset, useLayoutValue } from '../editor/workspaceLayout'
import {layoutGuides, type LayoutPreferences} from './layoutGuides'
import './guideSettings.css'

type Axis='vertical'|'horizontal'
type Settings=LayoutPreferences & {
  rulers?:boolean; grid?:boolean; safe?:boolean; snap?:boolean
  rulerUnit?:RulerUnit; rulerMajor?:number; rulerPpi?:number
  vertical?:number[]; horizontal?:number[]
}
const maximum=24
function restore(raw:string):Settings{
  try{
    const data=JSON.parse(raw)
    const result:Settings={}
    for(const key of ['snap','safe','rulers','grid','layout'] as const)
      if(typeof data?.[key]==='boolean')result[key]=data[key]
    if(validRulerUnit(data?.rulerUnit))result.rulerUnit=data.rulerUnit
    if(validRulerPpi(data?.rulerPpi))result.rulerPpi=data.rulerPpi
    if(data?.rulerMajor===0||rulerIntervals[result.rulerUnit??'px'].includes(data?.rulerMajor))result.rulerMajor=data.rulerMajor
    for(const key of ['columns','margin'] as const)
      if(Number.isFinite(data?.[key]))result[key]=data[key]
    for(const key of ['vertical','horizontal'] as const)
      if(Array.isArray(data?.[key]))result[key]=data[key].filter((n:unknown)=>typeof n==='number'&&n>0&&n<1).slice(0,maximum)
    return result
  }catch{return {}}
}

// Save relative guide coordinates in the active workspace's view preferences.
// Neither the document nor the exported artwork contains editor overlays.
export function useGuideSettings(defaultRulers:boolean,width:number,height:number,preferenceKey='canvas.overlays') {
  const [saved,save]=useLayoutValue(preferenceKey,restore)
  useLayoutReset(()=>save({}))
  return {
    layout:layoutGuides(saved,width,height),
    rulerUnit:saved.rulerUnit??'px',rulerMajor:saved.rulerMajor??0,rulerPpi:saved.rulerPpi??96,
    rulers:saved.rulers??defaultRulers,grid:saved.grid??false,safe:saved.safe??false,snap:saved.snap??true,
    vertical:saved.vertical??[],horizontal:saved.horizontal??[],
    update:(value:Settings)=>save({...saved,...value})
  }
}
export type Guides=ReturnType<typeof useGuideSettings>

export function RulerControls({guides:g,fr,resize,reveal}:{guides:Guides;fr:boolean;resize:()=>void;reveal:boolean}) {
  const t=(en:string,french:string)=>fr?french:en
  const name=(g.rulerUnit==='percent'?'%':g.rulerUnit)
  const details=useRef<HTMLDetailsElement>(null)
  const [expanded,expand]=useState(reveal)
  useEffect(()=>{if(reveal)expand(true)},[reveal])
  useEffect(()=>{if(reveal&&expanded)details.current?.querySelector('select')?.focus({preventScroll:true})},[reveal,expanded])
  const physical=!['px','percent'].includes(g.rulerUnit)
  return <details className="canvas-ruler-settings" ref={details} open={expanded} onToggle={e=>expand(e.currentTarget.open)}>
    <summary>{t('Ruler settings','Réglages des règles')}</summary>
    {expanded&&<>
    <label>{t('Units','Unités')}
      <select aria-label={t('Ruler units','Unités des règles')} value={g.rulerUnit}
        onChange={e=>{const unit=e.target.value;if(validRulerUnit(unit))g.update({rulerUnit:unit,rulerMajor:0,rulers:true})}}>
        <option value="px">{t('Pixels (px)','Pixels (px)')}</option>
        <option value="percent">{t('Percentage (%)','Pourcentage (%)')}</option>
        <option value="mm">{t('Millimetres (mm)','Millimètres (mm)')}</option>
        <option value="cm">{t('Centimetres (cm)','Centimètres (cm)')}</option>
        <option value="in">{t('Inches (in)','Pouces (in)')}</option>
      </select>
    </label>
    <label>{t('Major division','Division principale')}
      <select aria-label={t('Major division','Division principale')} value={g.rulerMajor}
        onChange={e=>g.update({rulerMajor:Number(e.target.value),rulers:true})}>
        <option value={0}>{t('Auto · follows zoom','Auto · selon le zoom')}</option>
        {rulerIntervals[g.rulerUnit].map(value=><option key={value} value={value}>{value} {name}</option>)}
      </select>
    </label>
    {physical&&<label>{t('Conversion resolution (ppi)','Résolution de conversion (ppp)')}
      <input key={g.rulerPpi} type="number" min={24} max={1200} step={1} defaultValue={g.rulerPpi}
        aria-label={t('Ruler pixels per inch','Pixels par pouce des règles')}
        onBlur={e=>{const value=Number(e.currentTarget.value);if(validRulerPpi(value))g.update({rulerPpi:value,rulers:true});else e.currentTarget.value=String(g.rulerPpi)}}
        onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}}}/>
    </label>}
    <small>{physical?t('Print units use this declared conversion, not screen DPI; output pixels stay unchanged.','Les unités d’impression utilisent cette conversion, pas la résolution écran ; les pixels exportés restent inchangés.'):
      g.rulerUnit==='percent'?t('Each axis uses its own full canvas dimension as 100%.','Chaque axe utilise sa dimension totale comme 100 %.'):
      t('Measurements are authored canvas pixels, even while zooming.','Les mesures utilisent les pixels du canevas, même avec le zoom.')}</small>
    <button type="button" onClick={resize}><Maximize/>{t('Change canvas size','Modifier la taille du canevas')}</button>
    </>}
  </details>
}

export function GuideLines({guides}:{guides:Guides}) {
  const {shown,x,y,divisions}=guides.layout
  return <div className="canvas-guides" aria-hidden>
    {shown&&<div className="canvas-layout" style={{inset:y*100+'% '+x*100+'%'}}>
      {divisions.map(n=><i key={n} style={{left:n*100+'%'}}/>)}
    </div>}
    {guides.horizontal.map(n=><i className="horizontal" key={'h'+n} style={{top:n*100+'%'}}/>)}
    {guides.vertical.map(n=><i className="vertical" key={'v'+n} style={{left:n*100+'%'}}/>)}
  </div>
}

export function GuideControls({guides:g,width,height,fr}:{guides:Guides;width:number;height:number;fr:boolean}) {
  const [open,show]=useState(false)
  const [axis,choose]=useState<Axis>('vertical')
  const [input,set]=useState('')
  const t=(en:string,french:string)=>fr?french:en
  const labels={horizontal:t('Horizontal','Horizontale'),vertical:t('Vertical','Verticale')}
  const size=(key:Axis)=>key==='vertical'?width:height
  const value=Number(input)
  const mark=(n:number,key:Axis)=>Math.round(n*size(key))
  const add=()=>{
    if(!valid)return
    g.update({[axis]:[...g[axis],value/size(axis)].sort((a,b)=>a-b)})
    set('')
  }
  const valid=Number.isInteger(value)&&value>0&&value<size(axis)&&g[axis].length<maximum&&!g[axis].some(n=>mark(n,axis)===value)
  return <>
    <button type="button" aria-expanded={open} onClick={()=>show(!open)}>{open?<Minus/>:<Plus/>}{t('Manage guides','Gérer les repères')}</button>
    {open&&<div className="canvas-guide-panel">
      <select aria-label={t('Guide direction','Direction du repère')} value={axis} onChange={e=>choose(e.target.value as Axis)}>
        <option value="vertical">{labels.vertical}</option>
        <option value="horizontal">{labels.horizontal}</option>
      </select>
      <div>
        <input type="number" min={1} max={size(axis)-1} step={1} placeholder={'1–'+(size(axis)-1)} value={input}
          aria-label={t('Guide position','Position du repère')} onChange={e=>set(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add()}}}/>
        px
        <button type="button" aria-label={t('Add guide','Ajouter un repère')} disabled={!valid} onClick={add}><Plus/></button>
      </div>
      {(['vertical','horizontal'] as const).map(key=>g[key].map((n,i)=>{
        const label=labels[key]+' · '+mark(n,key)+' px'
        return <div key={key+i}>{label}
          <button type="button" aria-label={t('Remove ','Supprimer ')+label}
            onClick={()=>g.update({[key]:g[key].filter((_,other)=>other!==i)})}><X/></button>
        </div>
      }))}
      <small>{t('Hold Alt while moving to ignore snapping.','Maintenez Alt pour ignorer le magnétisme.')}</small>
    </div>}
  </>
}
