import type {Layer} from '../layers/layers.ts'

export type Entry={label:string;value:number;colour:string}
export type Chart={showLabels?:boolean;axisTicks?:boolean;axisMax?:number;labelSize?:number;kind:'chart';rows:Entry[];note:string;layout:'bars'|'columns';values:boolean;grid:boolean}
export const shapes=['terminal','process','decision','data','note'] as const
export type Block={labelSize?:number;kind:'block';shape:typeof shapes[number];label:string}
export const ports=['top','right','bottom','left'] as const
export type Port=typeof ports[number]
export type Connector={lineWidth?:number;lineStyle?:'solid'|'dashed'|'dotted';labelSize?:number;avoidShapes?:boolean;fromPort?:Port;toPort?:Port;kind:'connector';from:string;to:string;path:'elbow'|'direct';arrow:'end'|'both'|'none';label:string}
export type DataGraphic=Chart|Block|Connector
export const palette=['#194C40','#528674','#AD9954','#B96137','#47719D','#A57A91']
const text=(v:string,max:number)=>typeof v==='string'&&new TextEncoder().encode(v).length<=max
export function validRows(rows:Entry[]){
  return Array.isArray(rows)&&rows.length>=1&&rows.length<=12&&rows.every(r=>r&&text(r.label,160)&&r.label.trim()&&
    typeof r.colour==='string'&&/^#[0-9a-f]{6}$/i.test(r.colour)&&Number.isFinite(r.value)&&r.value>=0&&r.value<=1e9)
}
export function validGraphic(layer:Layer,layers:Layer[]){
  const g=layer.visual
  if(g===undefined)return true
  if(!g||layer.kind!=='box')return false
  if(g.kind!=='connector'&&('fromPort' in g||'toPort' in g||'avoidShapes' in g||'lineWidth' in g||'lineStyle' in g))return false
  if(g.kind!=='chart'&&('showLabels' in g||'axisTicks' in g||'axisMax' in g))return false
  switch(g.kind){
    case 'chart':return validRows(g.rows)&&text(g.note,500)&&['bars','columns'].includes(g.layout)&&
      typeof g.grid==='boolean'&&typeof g.values==='boolean'&&
      (g.showLabels===undefined||typeof g.showLabels==='boolean')&&(g.axisTicks===undefined||typeof g.axisTicks==='boolean')&&
      (g.axisMax===undefined||Number.isFinite(g.axisMax)&&g.axisMax>=Math.max(1,...g.rows.map(r=>r.value))&&g.axisMax<=1e9)&&
      (g.labelSize===undefined||Number.isFinite(g.labelSize)&&g.labelSize>=8&&g.labelSize<=64)
    case 'block':return shapes.includes(g.shape)&&text(g.label,240)&&
      (g.labelSize===undefined||Number.isFinite(g.labelSize)&&g.labelSize>=8&&g.labelSize<=64)
    case 'connector':return g.from!==g.to&&[g.from,g.to].every(endpoint=>layers.some(l=>l?.id===endpoint&&l?.visual?.kind==='block'))&&
      text(g.label,240)&&['elbow','direct'].includes(g.path)&&['end','both','none'].includes(g.arrow)&&
      (g.fromPort===undefined||ports.includes(g.fromPort))&&(g.toPort===undefined||ports.includes(g.toPort))&&(g.avoidShapes===undefined||typeof g.avoidShapes==='boolean')&&
      (g.lineWidth===undefined||Number.isFinite(g.lineWidth)&&g.lineWidth>=1&&g.lineWidth<=24)&&
      (g.lineStyle===undefined||['solid','dashed','dotted'].includes(g.lineStyle))&&
      (g.labelSize===undefined||Number.isFinite(g.labelSize)&&g.labelSize>=8&&g.labelSize<=64)
    default:return false
  }
}

// Deleting a node and its incident links must be one undoable change.
export function pruneLinks(layers:Layer[]){
  if(!layers.some(l=>l.visual?.kind==='connector'))return layers
  const ids=new Set(layers.filter(l=>l.visual?.kind==='block').map(l=>l.id))
  return layers.filter(({visual:g})=>g?.kind!=='connector'||(ids.has(g.from)&&ids.has(g.to)))
}

export function example(fr:boolean):Chart{
  const sites=fr?['Parcs','Écoles','Rues','Jardins']:['Parks','Schools','Streets','Gardens']
  return {kind:'chart',rows:sites.map((label,i)=>({label,colour:palette[i],value:480-120*i})),
    note:fr?'Données illustratives':'Illustrative data',layout:'bars',grid:false,values:true}
}
