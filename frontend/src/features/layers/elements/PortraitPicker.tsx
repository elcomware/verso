import { blockedLayerKey, requireLayers } from '../../creative/access'
import { usePolicy } from '../../../app/Policy'
import { useEffect, useMemo, useRef } from 'react'
import { portrait } from '../../composition/people'
import { formatInfo, id, type Format } from '../../projects/model'
import { drawElement } from './draw'
import type { Layer } from '../layers'

type Props = {
  fr:boolean; disabled:boolean; format:Format; number?:number
  insert:(layers:Layer[],name:string)=>void
}

const presets=[
  {head:0,hair:0,body:0,skin:'#aa5e38',cloth:'#1d5768',detail:'#f5bf74'},
  {head:1,hair:1,body:1,skin:'#e2a375',cloth:'#743354',detail:'#ffdfc1'},
  {head:2,hair:2,body:2,skin:'#78432a',cloth:'#bf533a',detail:'#fcc070'},
  {head:3,hair:3,body:3,skin:'#c58354',cloth:'#296052',detail:'#c8dfbd'},
  {head:2,hair:1,body:0,skin:'#532b21',cloth:'#48396b',detail:'#e9dafe'},
  {head:0,hair:2,body:1,skin:'#f1c5a0',cloth:'#2851a0',detail:'#ffeae1'},
  {head:1,hair:3,body:2,skin:'#78432a',cloth:'#be8c31',detail:'#4e331d'},
  {head:3,hair:0,body:3,skin:'#f7d4ba',cloth:'#7b3444',detail:'#ffbb88'},
]
function Sample({parts}:{parts:Layer[]}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const context=canvas.current!.getContext('2d')!
    context.clearRect(0,0,224,224)
    for(const part of parts) {
      context.save()
      drawElement(context,part.elementId!,224,224,part.ink!)
      context.restore()
    }
  },[parts])
  return <canvas ref={canvas} width={224} height={224} aria-hidden="true"/>
}

export default function PortraitPicker({fr,disabled,format,insert,number}:Props) {
  const rights=usePolicy()
  const samples=useMemo(()=>{
    const [width,height]=formatInfo(format)
    const edge=Math.min(width,height)*.49, w=edge/width, h=edge/height
    return presets.map(p=>portrait({...p,locale:fr?'fr':'en'},{x:(1-w)/2,y:(1-h)/2,w,h}))
  },[fr,format])
  const name=fr?'Personnage':'Portrait'
  return <div className="ve-grid ve-person">
    {samples.map((parts,i)=>(!number||number===i+1)&&<button type="button" key={i} data-access={blockedLayerKey(parts,rights)??'portrait.'+(i+1)} disabled={disabled}
      aria-label={name+' '+(i+1)} title={name+' '+(i+1)}
      onClick={()=>{
        const libraryItem='portrait.'+(i+1)
        if(rights.requireAccess(libraryItem)&&requireLayers(parts,rights))insert(parts.map(l=>({...l,id:id(),libraryItem})),name)
      }}>
      <Sample parts={parts}/>
    </button>)}
  </div>
}
