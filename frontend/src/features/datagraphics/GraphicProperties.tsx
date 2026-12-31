import {useState} from 'react'
import {Table2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {stack,type Layer} from '../layers/layers'
import type {Page} from '../projects/model'
import {blockNames} from './GraphicTools'
import {ChartData} from './ChartData'
import {shapes,type DataGraphic,type Connector,validGraphic} from './model'

export function graphicTitle(g:DataGraphic,fr:boolean){
  if(g.kind==='chart')return fr?'Graphique':'Chart'
  if(g.kind==='connector')return fr?'Ligne':'Line'
  return fr?'Forme':'Shape'
}

export function GraphicProperties({page,layer,fr,patch}:{
  page:Page;layer:Layer;fr:boolean;patch:(p:Partial<Layer>)=>void
}){
  const [editing,edit]=useState(false)
  const policy=usePolicy()
  const g=layer.visual!
  const access=g.kind==='chart'?'tool.charts':'create.diagram'
  const t=(en:string,french:string)=>fr?french:en
  const nodes=stack(page).filter(l=>l.visual?.kind==='block')
  function update(visual:DataGraphic){
    if(policy.requireAccess(access)&&validGraphic({...layer,visual},stack(page)))patch({visual})
  }
  return <fieldset className="dg-properties" data-access={access} disabled={layer.locked}>
    {g.kind==='chart'?<>
      <label>{t('Chart type','Type de graphique')}
        <select value={g.layout} onChange={e=>update({...g,layout:e.target.value==='bars'?'bars':'columns'})}>
          <option value="bars">{t('Horizontal bars','Barres horizontales')}</option>
          <option value="columns">{t('Columns','Colonnes')}</option>
        </select>
      </label>
      <button type="button" onClick={()=>policy.requireAccess(access)&&edit(true)}><Table2/>{t('Edit data','Modifier les données')}</button>
      <label><input type="checkbox" checked={g.values} onChange={e=>update({...g,values:e.target.checked})}/>{t('Show values','Afficher les valeurs')}</label>
      <label><input type="checkbox" checked={g.grid} onChange={e=>update({...g,grid:e.target.checked})}/>{t('Grid lines','Quadrillage')}</label>
      <small>{g.note}</small>
      {editing&&<ChartData chart={g} fr={fr} close={()=>edit(false)} apply={next=>{update(next);edit(false)}}/>}
    </>:<>
      <label>{t('Label','Libellé')}<input type="text" value={g.label} maxLength={80}
        onChange={e=>update({...g,label:e.target.value})}/></label>
      {g.kind==='block'?<label>{t('Shape','Forme')}<select value={g.shape}
        onChange={e=>update({...g,shape:shapes[e.target.selectedIndex]})}>
        {shapes.map((v,i)=><option key={v} value={v}>{blockNames(fr)[i]}</option>)}
      </select></label>:<>
{(['from','to'] as const).map(k=><label key={k}>{k==='from'?t('From','Départ'):t('To','Arrivée')}
          <select value={g[k]} onChange={e=>update({...g,[k]:e.target.value})}>
            {nodes.map((n,i)=><option key={n.id} value={n.id} disabled={n.id===g[k==='from'?'to':'from']}>
              {i+1} · {n.visual?.kind==='block'&&n.visual.label||n.name}</option>)}
          </select>
        </label>)}
        <label>{t('Routing','Tracé')}<select value={g.path}
          onChange={e=>update({...g,path:e.target.value==='elbow'?'elbow':'direct'})}>
          <option value="elbow">{t('Elbow','Coudé')}</option><option value="direct">{t('Straight','Direct')}</option>
        </select></label>
        <label>{t('Arrows','Flèches')}<select value={g.arrow}
          onChange={e=>update({...g,arrow:e.target.value as Connector['arrow']})}>
          <option value="end">{t('End','Fin')}</option><option value="both">{t('Both ends','Deux extrémités')}</option>
          <option value="none">{t('None','Aucune')}</option>
        </select></label>
      </>}
    </>}
  </fieldset>
}
