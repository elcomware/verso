import { ActionIcon } from '../../ui/ActionIcon'
import {ChartColumn,Diamond,FileText,MoveRight,RectangleHorizontal,SquareDashed,Table2} from 'lucide-react'
import {usePolicy} from '../../app/Policy'
import {id,type Page} from '../projects/model'
import {stack,type Layer} from '../layers/layers'
import {example,shapes,type Block,type Connector} from './model'
import './graphic.css'

export function blockNames(fr:boolean){
  return fr?['Début / fin','Étape','Décision','Données','Note']:['Start / end','Process','Decision','Data','Note']
}
const symbols=[RectangleHorizontal,SquareDashed,Diamond,Table2,FileText]

function nextLink(page:Page,nodes:Layer[]){
  const edges=stack(page).filter(l=>l.visual?.kind==='connector').map(l=>l.visual as Connector)
  for(let i=nodes.length-1;i>0;i--){
    const from=nodes[i-1].id,to=nodes[i].id
    if(!edges.some(e=>e.from===from&&e.to===to))return {from,to}
  }
  for(const a of nodes)for(const b of nodes){
    if(a!==b&&!edges.some(e=>e.from===a.id&&e.to===b.id))return {from:a.id,to:b.id}
  }
}

export function GraphicTools({page,fr,insert,charts}:{page:Page;fr:boolean;insert:(l:Layer)=>void;charts:boolean}){
  const policy=usePolicy()
  const nodes=stack(page).filter(l=>l.visual?.kind==='block')
  const n=nodes.length
  const ports=nextLink(page,nodes)
  const base={kind:'box' as const,ink:'#194c40'}
  const add=(shape:Block['shape'],label:string)=>{
    if(!policy.requireAccess('create.diagram'))return
    const name=label+' '+(n+1)
    insert({...base,id:id(),name,x:.06+.325*(n%3),y:.18+.19*(Math.floor(n/3)%4),w:.23,h:shape==='decision'?.145:.1,
      ink:shape==='decision'?'#97541e':shape==='note'?'#f2e5bc':'#194c40',visual:{kind:'block',shape,label:name}})
  }
  return <div className="dg-gallery">
    <button type="button" data-access="tool.charts" onClick={()=>{
      if(policy.requireAccess('tool.charts'))insert({...base,id:id(),name:fr?'Graphique':'Chart',
        x:.09,y:.34,w:.82,h:.32,visual:example(fr)})
    }}><ChartColumn/>{fr?'Graphique de données':'Data chart'}</button>
    {!charts&&<>
      <strong>{fr?'Blocs de diagramme':'Diagram blocks'}</strong>
      {shapes.map((shape,i)=>{
        const Icon=symbols[i],label=blockNames(fr)[i]
        return <button type="button" key={shape} data-access="create.diagram" onClick={()=>add(shape,label)}><ActionIcon icon={Icon}/>{label}</button>
      })}
      <button type="button" disabled={!ports} data-access="create.diagram" onClick={()=>{
        if(ports&&policy.requireAccess('create.diagram'))insert({...base,id:id(),name:fr?'Connecteur':'Connector',
          x:.34,y:.23,w:.09,h:.02,visual:{kind:'connector',...ports,path:'elbow',arrow:'end',label:''}})
      }}><MoveRight/>{fr?'Connecteur':'Connector'}</button>
      {n<2&&<small>{fr?'Ajoutez deux blocs pour les relier.':'Add two blocks to connect them.'}</small>}
    </>}
  </div>
}
