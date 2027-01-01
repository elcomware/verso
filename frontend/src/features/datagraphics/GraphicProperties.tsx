import {useState} from 'react'
import {Num} from '../../ui/NumberField'
import type {DiagramDirection} from './diagramLayout'
import {ArrowDownLeft,ArrowUpRight,Table2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {stack,type Layer} from '../layers/layers'
import type {Page} from '../projects/model'
import {blockNames} from './GraphicTools'
import {ChartData} from './ChartData'
import {shapes,ports,type Port,type DataGraphic,type Connector,validGraphic} from './model'

export function graphicTitle(g:DataGraphic,fr:boolean){
  if(g.kind==='chart')return fr?'Graphique':'Chart'
  if(g.kind==='connector')return fr?'Ligne':'Line'
  return fr?'Forme':'Shape'
}

export function GraphicProperties({page,layer,fr,patch,select,arrange}:{
  page:Page;layer:Layer;fr:boolean;patch:(p:Partial<Layer>)=>void;select:(id:string)=>void
  arrange:(direction:DiagramDirection,gap:number)=>'applied'|'protected'|'single'|'space'
}){
  const [editing,edit]=useState<{colour?:number}>()
  const [direction,setDirection]=useState<DiagramDirection>('vertical')
  const [gap,setGap]=useState(32)
  const [notice,setNotice]=useState<'applied'|'protected'|'single'|'space'>()
  const policy=usePolicy()
  const g=layer.visual!
  const access=g.kind==='chart'?'tool.charts':'create.diagram'
  const t=(en:string,french:string)=>fr?french:en
  const layers=stack(page)
  const nodes=layers.filter(l=>l.visual?.kind==='block')
  // Relationships come from typed endpoints, never matching graphic labels
  // or guessing positions. Selecting one opens its genuine line inspector.
  const relationships=layers.flatMap(l=>{
    const v=l.visual
    if(v?.kind!=='connector'||(v.from!==layer.id&&v.to!==layer.id))return []
    const incoming=v.to===layer.id
    const other=nodes.find(node=>node.id===(incoming?v.from:v.to))
    return other?[{layer:l,edge:v,incoming,other}]:[]
  }).sort((a,b)=>Number(b.incoming)-Number(a.incoming))
  const openData=(colour?:number)=>{if(policy.requireAccess(access))edit({colour})}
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
      <button type="button" onClick={()=>openData()}><Table2/>{t('Edit data','Modifier les données')}</button>
      <label><input type="checkbox" checked={g.values} onChange={e=>update({...g,values:e.target.checked})}/>{t('Show values','Afficher les valeurs')}</label>
      <label><input type="checkbox" checked={g.grid} onChange={e=>update({...g,grid:e.target.checked})}/>{t('Grid lines','Quadrillage')}</label>
      <div className="dg-series" aria-label={t('Chart series','Série du graphique')} role="group">
        <strong>{t('Series','Série')}</strong>
        <div><span>{t('Categories','Catégories')}</span><b>{g.rows.length}</b></div>
        <div><span>{t('Total values','Total des valeurs')}</span><b>{g.rows.reduce((sum,r)=>sum+r.value,0).toLocaleString(fr?'fr':'en')}</b></div>
        <strong>{t('Category colours','Couleurs des catégories')}</strong>
        <div className="dg-series-colours">
          {g.rows.map((row,i)=><button key={i} type="button" title={row.label}
            aria-label={t('Edit colour for ','Modifier la couleur de ')+row.label}
            onClick={()=>openData(i)}><span aria-hidden="true" style={{backgroundColor:row.colour}}/></button>)}
        </div>
      </div>
      <details className="dg-detail">
        <summary>{t('Labels','Libellés')}</summary>
        <div className="dg-detail-body"><label><input type="checkbox" checked={g.showLabels!==false} onChange={e=>update({...g,showLabels:e.target.checked?undefined:false})}/>{t('Show category labels','Afficher les libellés')}</label>
        <label>{t('Label size (px)','Taille des libellés (px)')}<input type="number" min="8" max="64" value={g.labelSize??28}
          onChange={e=>update({...g,labelSize:e.target.valueAsNumber})}/></label>
        <small>{t('Labels fit within the chart bounds.','Les libellés s’adaptent aux limites du graphique.')}</small></div>
      </details>
      <details className="dg-detail">
        <summary>{t('Axes','Axes')}</summary>
        <div className="dg-detail-body"><label><input type="checkbox" checked={!!g.axisTicks} onChange={e=>update({...g,axisTicks:e.target.checked||undefined})}/>{t('Show axis values','Afficher les valeurs des axes')}</label>
        <label><input type="checkbox" checked={g.axisMax!==undefined} onChange={e=>update({...g,axisMax:e.target.checked?Math.max(1,...g.rows.map(r=>r.value)):undefined})}/>{t('Use fixed maximum','Maximum fixe')}</label>
        {g.axisMax!==undefined&&<label>{t('Axis maximum','Maximum de l’axe')}<input type="number" min={Math.max(1,...g.rows.map(r=>r.value))} max="1000000000" step="any" value={g.axisMax}
          onChange={e=>update({...g,axisMax:e.target.valueAsNumber})}/></label>}</div>
      </details>
      {g.note&&<small className="dg-source"><b>{t('Source note','Source')}</b> · {g.note}</small>}
      {editing&&<ChartData chart={g} fr={fr} focusColour={editing.colour} close={()=>edit(undefined)} apply={next=>{update(next);edit(undefined)}}/>}
    </>:<>
      <label>{t('Label','Libellé')}<input type="text" value={g.label} maxLength={80}
        onChange={e=>update({...g,label:e.target.value})}/></label>
      {g.kind==='block'?<><label>{t('Shape','Forme')}<select value={g.shape}
        onChange={e=>update({...g,shape:shapes[e.target.selectedIndex]})}>
        {shapes.map((v,i)=><option key={v} value={v}>{blockNames(fr)[i]}</option>)}
      </select></label>
        <Num text={t('Block label size (px)','Taille du libellé (px)')} min={8} max={64}
          value={g.labelSize??32} change={labelSize=>update({...g,labelSize})}/>
        <details className="dg-detail">
          <summary>{t('Auto-layout','Disposition automatique')}</summary>
          <div className="dg-detail-body">
            <label>{t('Direction','Direction')}<select value={direction} onChange={e=>{setDirection(e.target.value==='horizontal'?'horizontal':'vertical');setNotice(undefined)}}>
              <option value="vertical">{t('Top to bottom','Haut vers bas')}</option>
              <option value="horizontal">{t('Left to right','Gauche vers droite')}</option>
            </select></label>
            <label>{t('Spacing','Espacement')}<select value={gap} onChange={e=>{setGap(Number(e.target.value));setNotice(undefined)}}>
              {[16,32,64].map(n=><option key={n} value={n}>{n} px</option>)}
            </select></label>
            <small>{t('Arrange connected blocks inside their current area. Size, labels and links stay unchanged.','Disposer les blocs liés dans leur zone actuelle. Taille, libellés et liens sont conservés.')}</small>
            <button type="button" disabled={!relationships.length} onClick={()=>setNotice(arrange(direction,gap))}>{t('Arrange connected blocks','Disposer les blocs liés')}</button>
            {notice&&<small role="status">{
              notice==='applied'?t('Layout applied. Use Undo to restore positions.','Disposition appliquée. Utilisez Annuler pour restaurer les positions.'):
              notice==='protected'?t('Unlock and ungroup the connected blocks and lines first.','Déverrouillez et dissociez les blocs et lignes liés.'):
              notice==='space'?t('Not enough room. Choose closer spacing or spread the blocks apart first.','Espace insuffisant. Resserrez l’espacement ou éloignez d’abord les blocs.'):
              t('Connect at least two blocks.','Reliez au moins deux blocs.')
            }</small>}
          </div>
        </details>
        <div className="dg-connections" role="group" aria-label={t('Connections','Connexions')}>
          <strong>{t('Connections','Connexions')} · {relationships.length}</strong>
          {!relationships.length&&<small>{t('No connected lines yet. Add a connector to link blocks.','Aucune liaison. Ajoutez un connecteur pour relier les blocs.')}</small>}
          {relationships.map(({layer:edgeLayer,edge,incoming,other})=>{
            const nodeLabel=other.visual?.kind==='block'&&other.visual.label||other.name||t('Block','Bloc')
            const name=edgeLayer.name||edge.label||t('Connector','Connecteur')
            return <button key={edgeLayer.id} type="button" disabled={edgeLayer.hidden}
              aria-label={t('Open connection: ','Ouvrir la connexion : ')+name}
              onClick={()=>select(edgeLayer.id)}>
              {incoming?<ArrowDownLeft/>:<ArrowUpRight/>}
              <span><small>{incoming?t('From','De'):t('To','Vers')}{edge.label?' · '+edge.label:''}</small>
                <b>{nodeLabel}</b></span>
              {edgeLayer.hidden&&<small>{t('Hidden','Masqué')}</small>}
            </button>
          })}
        </div>
      </>:<>
{(['from','to'] as const).map(k=><label key={k}>{k==='from'?t('From','Départ'):t('To','Arrivée')}
          <select value={g[k]} onChange={e=>update({...g,[k]:e.target.value})}>
            {nodes.map((n,i)=><option key={n.id} value={n.id} disabled={n.id===g[k==='from'?'to':'from']}>
              {i+1} · {n.visual?.kind==='block'&&n.visual.label||n.name}</option>)}
          </select>
        </label>)}
        {(['fromPort','toPort'] as const).map(key=><label key={key}>{key==='fromPort'?t('Start side','Côté de départ'):t('End side','Côté d’arrivée')}
          <select value={g[key]??''} onChange={e=>update({...g,[key]:e.target.value?e.target.value as Port:undefined})}>
            <option value="">{t('Automatic','Automatique')}</option>
            {ports.map((port,i)=><option key={port} value={port}>{[t('Top','Haut'),t('Right','Droite'),t('Bottom','Bas'),t('Left','Gauche')][i]}</option>)}
          </select>
        </label>)}
        <label>{t('Routing','Tracé')}<select value={g.path}
          onChange={e=>update({...g,path:e.target.value==='elbow'?'elbow':'direct'})}>
          <option value="elbow">{t('Elbow','Coudé')}</option><option value="direct">{t('Straight','Direct')}</option>
        </select></label>
        {g.path==='elbow'&&<label><input type="checkbox" checked={!!g.avoidShapes}
          onChange={e=>update({...g,avoidShapes:e.target.checked||undefined})}/>{t('Route around blocks when possible','Contourner les blocs si possible')}</label>}
        <label>{t('Arrows','Flèches')}<select value={g.arrow}
          onChange={e=>update({...g,arrow:e.target.value as Connector['arrow']})}>
          <option value="end">{t('End','Fin')}</option><option value="both">{t('Both ends','Deux extrémités')}</option>
          <option value="none">{t('None','Aucune')}</option>
        </select></label>
        <label>{t('Line width (px)','Épaisseur (px)')}<input type="number" min="1" max="24" step="1" value={g.lineWidth??4}
          onChange={e=>update({...g,lineWidth:e.target.valueAsNumber})}/></label>
        <label>{t('Line style','Style de ligne')}<select value={g.lineStyle??'solid'} onChange={e=>update({...g,lineStyle:e.target.value as Connector['lineStyle']})}>
          <option value="solid">{t('Solid','Continu')}</option><option value="dashed">{t('Dashed','Tirets')}</option><option value="dotted">{t('Dotted','Pointillés')}</option>
        </select></label>
        <label>{t('Label size (px)','Taille du libellé (px)')}<input type="number" min="8" max="64" step="1" value={g.labelSize??22}
          onChange={e=>update({...g,labelSize:e.target.valueAsNumber})}/></label>
      </>}
    </>}
  </fieldset>
}
