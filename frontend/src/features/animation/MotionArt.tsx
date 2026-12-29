import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { FileUp, PencilLine, RotateCcw } from 'lucide-react'
import type { Layer } from '../layers/layers'
import { formatInfo, type Project } from '../projects/model'
import { validObjectMotion, type ObjectMotion } from './objectMotion'
import { importStrokes, strokeFileLimit } from './importStrokes'
import { appendMaskPath, freehandPath, type MaskPoint } from './maskStroke'

type Props = {l:Layer;fr:boolean;edit:(value:Partial<ObjectMotion>)=>void}

export function ImportStrokes({l,fr,edit}:Props) {
  const input = useRef<HTMLInputElement>(null)
  const version = useRef(0)
  const [notice,set] = useState('')
  const t=(en:string,french:string)=>fr?french:en
  useEffect(()=>()=>{version.current++},[l])
  async function read(file: File) {
    const token=++version.current
    if(file.size>strokeFileLimit) return set(t('Choose an SVG up to 512 KB.','Choisissez un SVG de 512 Ko maximum.'))
    try {
      const content=await file.text()
      if(token!==version.current)return
      const strokes=importStrokes(content)
      const next:Partial<ObjectMotion>={
        interactionType:'draw_trace',strokeOrder:undefined,reversePaths:undefined,
        paths:l.kind==='text'?undefined:strokes,glyphPaths:l.kind==='text'?strokes:undefined,
      }
      if(!validObjectMotion({...l.motion,...next},l.kind))throw new Error()
      edit(next)
      set(t('Imported strokes','Traits importés')+' · '+strokes.length)
    } catch {
      if(token===version.current)set(t('Use a path-only SVG with a viewBox and up to 256 paths.',
        'Utilisez un SVG avec viewBox et 256 tracés au maximum.'))
    }
  }
  return <div className="om-import">
    <input hidden type="file" accept=".svg,image/svg+xml" ref={input} onChange={e=>{
      const file=e.target.files?.[0]
      e.target.value=''
      if(file)void read(file)
    }}/>
    <button type="button" data-access="motion.import" className="vf-adjust" onClick={()=>{set('');input.current?.click()}}>
      <FileUp/>{t('Import stroke paths','Importer les tracés')}
    </button>
    {notice && <p className="om-note" role="status">{notice}</p>}
  </div>
}

export function MaskPad({ l,fr,edit,project }:Props & {project:Project}) {
  const current=l.motion?.revealMaskPath ?? ''
  const gesture=useRef<{id:number; points:MaskPoint[]} | undefined>(undefined)
  const [draft,show]=useState('')
  const [full,warn]=useState(false)
  const t=(en:string,french:string)=>fr?french:en
  const [pw,ph]=formatInfo(project.format)
  const w=1080*(l.w??.5), h=1080*ph/pw*(l.h??.5)
  const stroke=l.motion?.revealBrushWidth??50
  const ratio=Math.max(.65,Math.min(2.5,w/h))
  const x=(l.cropX??.5)*100, y=(l.cropY??.5)*100
  const origin=x+'% '+y+'%'
  function add(e:PointerEvent<HTMLDivElement>) {
    const drag=gesture.current
    if(!drag || drag.id!==e.pointerId)return
    const rect=e.currentTarget.getBoundingClientRect()
    const limit=(v:number)=>Math.round(Math.max(0,Math.min(1000,v)))
    const p={x:limit((e.clientX-rect.left)*1000/rect.width),y:limit((e.clientY-rect.top)*1000/rect.height)}
    const prev=drag.points.at(-1)
    if(prev && prev.x===p.x && prev.y===p.y)return
    if(drag.points.length>=2048)drag.points=drag.points.filter((_,i)=>!(i%2))
    drag.points.push(p)
    show(freehandPath(drag.points))
  }
  function clear(){ gesture.current=undefined; show('') }
  const label=t('Draw a reveal mask','Tracer un masque')
  return <div className="om-mask">
    <span><PencilLine/>{label}</span>
    <div className="om-board" data-access="motion.mask" aria-label={label} role="img" style={{aspectRatio:ratio}}
      onPointerDown={e=>{
        if (!e.isPrimary || e.button!==0 || l.locked)return
        e.currentTarget.setPointerCapture(e.pointerId)
        gesture.current={id:e.pointerId,points:[]}
        warn(false)
        add(e)
      }}
      onPointerMove={add}
      onPointerCancel={clear}
      onLostPointerCapture={clear}
      onPointerUp={e=>{
        if(gesture.current?.id!==e.pointerId)return
        add(e)
        const points=gesture.current.points
        if(points.length>1) {
          const d=appendMaskPath(current,points)
          if(d && validObjectMotion({...l.motion,revealMaskPath:d},l.kind))edit({revealMaskPath:d})
          else warn(true)
        }
        clear()
      }}>
      {l.photo && <div style={{transform:'scale('+(l.flipX?-1:1)+','+(l.flipY?-1:1)+')'}}>
        <img alt="" src={l.photo} draggable={false} style={{objectFit:l.photoFit==='fit'?'contain':'cover',
          objectPosition:origin,transformOrigin:origin,transform:'scale('+(l.zoom??1)+')'}}/>
      </div>}
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
        {[current,draft].map((d,i)=>d && <g key={i}>
          <path d={d} strokeWidth={stroke*1000/Math.sqrt(w*h)} opacity=".42"/>
          <path d={d} strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
        </g>)}
      </svg>
    </div>
    <p className="om-note" role="status">{full?t('Path limit reached. Undo a stroke or clear the mask.',
      'Limite atteinte. Annulez un trait ou effacez le masque.'):
      t('Drag to add strokes. Undo removes the last edit.','Glissez pour tracer. Annuler retire la dernière modification.')}</p>
    {current && <button type="button" className="vf-adjust" data-access="motion.mask" onClick={()=>{edit({revealMaskPath:undefined});warn(false)}}>
      <RotateCcw/>{t('Clear mask','Effacer le masque')}
    </button>}
  </div>
}
