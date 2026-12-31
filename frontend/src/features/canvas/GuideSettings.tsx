import { useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { useLayoutReset, useLayoutValue } from '../editor/workspaceLayout'
import {layoutGuides, type LayoutPreferences} from './layoutGuides'
import './guideSettings.css'

type Axis='vertical'|'horizontal'
type Settings=LayoutPreferences & {
  rulers?:boolean; grid?:boolean; safe?:boolean; snap?:boolean
  vertical?:number[]; horizontal?:number[]
}
const maximum=24
function restore(raw:string):Settings{
  try{
    const data=JSON.parse(raw)
    const result:Settings={}
    for(const key of ['snap','safe','rulers','grid','layout'] as const)
      if(typeof data?.[key]==='boolean')result[key]=data[key]
    for(const key of ['columns','margin'] as const)
      if(Number.isFinite(data?.[key]))result[key]=data[key]
    for(const key of ['vertical','horizontal'] as const)
      if(Array.isArray(data?.[key]))result[key]=data[key].filter((n:unknown)=>typeof n==='number'&&n>0&&n<1).slice(0,maximum)
    return result
  }catch{return {}}
}

// Save relative guide coordinates in the active workspace's view preferences.
// Neither the document nor the exported artwork contains editor overlays.
export function useGuideSettings(defaultRulers:boolean,width:number,height:number) {
  const [saved,save]=useLayoutValue('canvas.overlays',restore)
  useLayoutReset(()=>save({}))
  return {
    layout:layoutGuides(saved,width,height),
    rulers:saved.rulers??defaultRulers,grid:saved.grid??false,safe:saved.safe??false,snap:saved.snap??true,
    vertical:saved.vertical??[],horizontal:saved.horizontal??[],
    update:(value:Settings)=>save({...saved,...value})
  }
}
export type Guides=ReturnType<typeof useGuideSettings>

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
