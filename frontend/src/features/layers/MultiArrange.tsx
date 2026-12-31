import { useState } from 'react'
import {
  AlignCenterHorizontal,AlignCenterVertical,AlignEndHorizontal,AlignEndVertical,
  AlignStartHorizontal,AlignStartVertical,Copy,Group,Trash2,X,
} from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Num } from '../../ui/NumberField'
import type { Page } from '../projects/model'
import type { useCanvas } from '../canvas/Canvas'
import { layerBounds } from './layerGroupGeometry'
import { distributeLayers } from './layerFolders'
import { alignSelection,shiftSelection,type Axis,type Edge } from './selectionGeometry'
import { StackOrder } from './StackOrder'
import './multiArrange.css'

type Props={
  a:ReturnType<typeof useCanvas>;page:Page
  hide:()=>void;change:(patch:Partial<Page>)=>void
}
const alignment=[
  [AlignStartVertical,'Align left','Aligner à gauche','x',0],
  [AlignCenterVertical,'Centre horizontally','Centrer horizontalement','x',.5],
  [AlignEndVertical,'Align right','Aligner à droite','x',1],
  [AlignStartHorizontal,'Align top','Aligner en haut','y',0],
  [AlignCenterHorizontal,'Centre vertically','Centrer verticalement','y',.5],
  [AlignEndHorizontal,'Align bottom','Aligner en bas','y',1],
] as const
export function MultiArrange({a,page,hide,change}:Props){
  const policy=usePolicy()
  const [whole,setWhole]=useState(false)
  const [error,warn]=useState('')
  const t=(en:string,fr:string)=>a.fr?fr:en
  const {scene,multi}=a
  const box=layerBounds(multi)
  const locked=multi.some(it=>it.l.locked||it.l.hidden)||!policy.can('projects.write')
  const parent=multi[0]?.l.folderId
  const siblings=multi.every(it=>it.l.folderId===parent)
  const ids=new Set(multi.map(it=>it.l.id))
  const move=(axis:Axis,value:number)=>{
    const x=axis==='x'?value*scene.w/a.pixelWidth-box.x:0
    const y=axis==='y'?value*scene.h/a.pixelHeight-box.y:0
    change({layers:shiftSelection(scene,multi,x,y)})
  }
  const align=(axis:Axis,edge:Edge)=>{
    warn('')
    const layers=alignSelection(scene,multi,whole,axis,edge)
    if(layers.some((l,i)=>l!==scene.items[i].l))change({layers})
  }
  const distribute=(axis:Axis)=>{
    warn('')
    try{change({layers:distributeLayers(page,scene,ids,axis)})}
    catch{warn(t('These layers do not fit. Reduce their size or choose the other direction.',
      'Ces calques ne tiennent pas. Réduisez leur taille ou changez de direction.'))}
  }
  const title=t('Arrange selection','Disposition de la sélection')
  return <div className="pe-inspect vf-inspect multi-arrange" role="region" aria-label={title}>
    <div className="pe-heading">
      <b>{title}</b><small>{multi.length}</small><span/>
      <button type="button" className="pe-btn" onClick={hide} aria-label={t('Close inspector','Fermer les propriétés')}><X/></button>
    </div>
    <div className="multi-body">
      <small>{t('Ctrl or ⌘ selects individual layers. Add Shift to select a range.',
        'Ctrl ou ⌘ pour ajouter un calque. Ajoutez Maj pour sélectionner une plage.')}</small>
      {locked&&<small role="status">{t('Unlock and show selected layers to arrange them.','Affichez et déverrouillez les calques sélectionnés.')}</small>}
      {a.inFlow&&<small role="status">{t('Auto layout controls position.','La disposition automatique détermine la position.')}</small>}
      <fieldset disabled={locked||a.inFlow}>
        <label>{t('Align to','Aligner sur')}
          <select value={whole?'page':'selection'} onChange={e=>setWhole(e.target.value==='page')}>
            <option value="selection">{t('Selection','Sélection')}</option>
            <option value="page">Page</option>
          </select>
        </label>
        <div className="pe-align">
          {alignment.map(([Icon,en,fr,axis,edge])=>
            <button type="button" className="pe-btn" key={en} title={t(en,fr)} aria-label={t(en,fr)}
              onClick={()=>align(axis,edge)}><Icon/></button>)}
        </div>
        <div className="multi-buttons">
          <button type="button" disabled={multi.length<3} onClick={()=>distribute('x')}>{t('Distribute X','Répartir X')}</button>
          <button type="button" disabled={multi.length<3} onClick={()=>distribute('y')}>{t('Distribute Y','Répartir Y')}</button>
        </div>
        {error&&<small role="alert">{error}</small>}
        <strong>Position</strong>
        <div className="pe-pair">
          <Num text="X" min={0} max={a.pixelWidth} value={box.x*a.pixelWidth/scene.w} change={n=>move('x',n)}/>
          <Num text="Y" min={0} max={a.pixelHeight} value={box.y*a.pixelHeight/scene.h} change={n=>move('y',n)}/>
        </div>
      </fieldset>
      <fieldset disabled={locked}>
        <strong>{t('Layer order','Ordre des calques')}</strong>
        <StackOrder a={a}/>
        <button type="button" className="vf-adjust" data-access="layer.group" disabled={!siblings}
          onClick={()=>policy.requireAccess('layer.group')&&a.layerTools.groupPair(a.selection)}>
          <Group/>{t('Group selection','Grouper la sélection')}</button>
        {!siblings&&<small>{t('Group layers in the same parent.','Regroupez les calques de même parent.')}</small>}
        <div className="multi-buttons">
          <button type="button" data-access="layer.duplicate" onClick={a.duplicate}><Copy/>{t('Duplicate','Dupliquer')}</button>
          <button type="button" onClick={a.remove}><Trash2/>{t('Delete','Supprimer')}</button>
        </div>
      </fieldset>
      <button type="button" className="vf-adjust" onClick={a.reset}>{t('Clear selection','Désélectionner')}</button>
    </div>
  </div>
}
