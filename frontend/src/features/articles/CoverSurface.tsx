import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { coverSize, frontGrid, type BookCover, type CoverElement, type CoverPanel, type CoverPaper } from './bookCover'

export type CoverText = 'title'|'subtitle'|'byline'|'blurb'|'publisher'|'spineTitle'
type Props = {
  c:BookCover
  paper:CoverPaper
  face:'spread'|'front'|'back'
  preview:string
  alt:string
  onPanel:(p:CoverPanel|'design')=>void
  onEdit:(key:CoverText,v:string)=>void
  onChange:(i:number,v:Partial<CoverElement>)=>void
  onSelect:(i:number)=>void
  onRemove:(i:number)=>void
  onStyle:()=>void
  selected:number
  title:string
  author:string
  fr:boolean
}

type Motion={i:number;x:number;y:number;dx:number;dy:number;w:number;h:number}
export const clamp=(n:number,max:number,min=0)=>Math.max(min,Math.min(max,Math.round(n)))
function box(x:number,y:number,w:number,h:number):CSSProperties {
  return {left:x+'%',top:y+'%',width:w+'%',height:h+'%'}
}

export function CoverSurface({c,paper,face,preview,alt,onPanel,onEdit,onChange,onSelect,onRemove,onStyle,selected,title,author,fr}:Props){
  const {trim,width,height}=coverSize(paper,c.spineMM)
  const spread=face==='spread'
  const ratio=(spread?width:trim)/height
  const t=(en:string,f:string)=>fr?f:en
  const [editing,edit]=useState<{panel:CoverPanel;key:CoverText|number;before:string}|null>(null)
  const drag=useRef<Motion|null>(null)
  const layers=c.elements||[]
  const move=(event:PointerEvent<HTMLButtonElement>,cancel=false)=>{
    const m=drag.current
    if(!m||!event.currentTarget.hasPointerCapture(event.pointerId))return
    const l=layers[m.i], spine=l.panel==='spine'
    const x=(event.clientX-m.x)/m.w*100,y=(event.clientY-m.y)/m.h*100
    m.dx=clamp(l.x+(spine?y:x),100-l.w)-l.x
    m.dy=clamp(l.y+(spine?-x:y),100-l.h)-l.y
    // Keep all motion local until release. A single drop creates one edit.
    if(event.type==='pointermove'){
      const px=(spine?-m.dy:m.dx)*m.w/100,py=(spine?m.dx:m.dy)*m.h/100
      event.currentTarget.style.transform='translate('+px+'px,'+py+'px)'
      return
    }
    drag.current=null
    event.currentTarget.style.removeProperty('transform')
    if(!cancel&&(m.dx||m.dy))onChange(m.i,{x:l.x+m.dx,y:l.y+m.dy})
  }
  const titleText=c.title||title, byline=c.byline||author
  const {place,region,sub,artHeight,artY}=frontGrid(c)
  const pane=(part:CoverPanel,start:number,mm:number,label:string)=>{
    if(!spread&&part!==face)return null
    const spine=part==='spine'
    const field=(key:CoverText,name:string,style:CSSProperties)=>
      <button type="button" className="bc-hit" aria-label={name} title={name}
        data-cover-field={key} style={style} onClick={()=>{
          onPanel(part)
          edit({panel:part,key,before:c[key]})
        }}/>
    const active=editing?.panel===part?editing:null
    const index=active?.key
    const text=typeof index==='number'?layers[index]?.text:index?
      (c[index] || ({title:titleText,byline,spineTitle:titleText,publisher:byline,subtitle:'',blurb:''}[index])):''
    function setText(v:string){
      if(typeof index==='number')onChange(index,{text:Array.from(v.replace(/[\p{Cc}]/gu,k=>k==='\n'?k:'')).slice(0,320).join('')})
      else if(index)onEdit(index,v)
    }
    return <div className="bc-face" key={part} data-panel={part} style={spread?box(start/width*100,0,mm/width*100,100):box(0,0,100,100)}>
      <button type="button" className="bc-hit bc-paper" aria-label={label} title={label}
        style={box(0,0,100,100)} onClick={()=>onPanel(part)}/>
      {part==='front'&&<>
        {c.graphic!=='none'&&<button type="button" className="bc-hit" style={box(2,artY*100,96,artHeight*100)}
          title={t('Change illustration','Modifier l’illustration')} aria-label={t('Change illustration','Modifier l’illustration')} onClick={onStyle}/>}
        {field('title',t('Edit front title','Modifier le titre'),box(7,place*100,86,(region-sub)*100))}
        {!!sub&&field('subtitle',t('Edit subtitle','Modifier le sous-titre'),box(7,(place+region-sub+.012)*100,86,sub*100))}
        {field('byline',t('Edit byline','Modifier la signature'),box(7,88.5,86,8))}
      </>}
      {part==='back'&&<>
        {field('title',t('Edit shared title','Modifier le titre commun'),box(9,8,82,16.5))}
        {field('blurb',t('Edit back text','Modifier la quatrième de couverture'),box(9,30,82,46))}
        {field('publisher',t('Edit publisher','Modifier l’éditeur'),box(9,83,82,10))}
      </>}
      {spine&&field('spineTitle',t('Edit spine title','Modifier le titre au dos'),box(0,7,100,58))}
      {layers.map((l,i)=>{
        if(l.panel!==part)return null
        const name=({text:t('Text','Texte'),photo:t('Photo','Photo'),box:t('Rectangle','Rectangle'),ellipse:t('Ellipse','Ellipse'),rule:t('Line','Ligne')})[l.kind]+' '+(i+1)
        return <button key={i} type="button" aria-label={name} aria-pressed={selected===i} className="bc-hit bc-object" data-index={i}
          title={name+' · '+t('Drag or use arrow keys','Glisser ou utiliser les flèches')}
          style={spine?box(100-l.y-l.h,l.x,l.h,l.w):box(l.x,l.y,l.w,l.h)}
          onClick={()=>onSelect(i)}
          onDoubleClick={()=>{if(l.kind==='text')edit({panel:part,key:i,before:l.text})}}
          onPointerDown={e=>{
            if(e.button!==0||!e.isPrimary)return
            e.currentTarget.setPointerCapture(e.pointerId)
            const b=e.currentTarget.parentElement!.getBoundingClientRect()
            drag.current={i,x:e.clientX,y:e.clientY,dx:0,dy:0,w:b.width,h:b.height}
            onSelect(i)
          }}
          onPointerMove={e=>move(e)}
          onPointerUp={e=>move(e)}
          onPointerCancel={e=>move(e,true)}
          onLostPointerCapture={e=>{drag.current=null;e.currentTarget.style.removeProperty('transform')}}
          onKeyDown={e=>{
            if(e.key==='Escape'){
              if(drag.current){drag.current=null;e.currentTarget.style.removeProperty('transform');e.stopPropagation()}
              return
            }
            const step=e.shiftKey?5:1
            if(e.key==='Delete'){e.preventDefault();onRemove(i);return}
            if(e.key==='Enter'&&l.kind==='text'){
              e.preventDefault();onSelect(i);edit({panel:part,key:i,before:l.text});return
            }
            const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0
            const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
            if(!dx&&!dy)return
            e.preventDefault()
            onSelect(i)
            onChange(i,{x:clamp(l.x+(spine?dy:dx),100-l.w),y:clamp(l.y+(spine?-dx:dy),100-l.h)})
          }}/>
      })}
      {active&&<textarea key={String(index)} aria-label={t('Edit on cover','Modifier sur la couverture')}
        className="bc-direct" rows={index==='blurb'?6:2} defaultValue={text} autoFocus
        style={{top:(typeof index==='number'?Math.min(66,layers[index].y):index==='byline'||index==='publisher'?70:index==='title'?(part==='front'?place*100:9):index==='subtitle'?(place+region-sub)*100:32)+'%'}}
        onFocus={e=>e.target.select()}
        onBlur={()=>edit(null)}
        onChange={e=>setText(e.currentTarget.value)}
        onKeyDown={e=>{
          e.stopPropagation()
          if(e.nativeEvent.isComposing)return
          if(e.key==='Escape'){e.preventDefault();setText(active.before);edit(null)}
          else if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.currentTarget.blur()}
        }}/>}
    </div>
  }
  return <div className="bc-artboard" data-face={face}>
    <div className="bc-board" style={{aspectRatio:ratio,width:'min(100%, max('+Math.round(240*ratio)+'px, calc((100dvh - 386px) * '+ratio+')))'}}>
      <img src={preview} alt={alt} draggable={false}/>
      {pane('back',0,trim,t('Select back cover','Choisir la face arrière'))}
      {pane('spine',trim,c.spineMM,t('Select spine','Choisir le dos'))}
      {pane('front',trim+c.spineMM,trim,t('Select front cover','Choisir la face avant'))}
    </div>
  </div>
}
