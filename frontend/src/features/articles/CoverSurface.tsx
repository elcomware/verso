import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { bookCoverSVG, coverSize, type BookCover, type CoverElement, type CoverPanel, type CoverPaper } from './bookCover'
import { coverLayout, type Piece, type Bounds } from './coverLayout'
import { availableParts, partNames } from './CoverParts'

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
  current?:Piece
  choose:(key:Piece)=>void
  set:(key:Piece,v?:Bounds)=>void
  title:string
  author:string
  fr:boolean
}
type Item=Piece|number
type Motion={key:Item;x:number;y:number;w:number;h:number;moving?:boolean;node?:Element|null}
export const clamp=(n:number,max:number,min=0)=>Math.max(min,Math.min(max,Math.round(n)))
function box(x:number,y:number,w:number,h:number):CSSProperties {
  return {left:x+'%',top:y+'%',width:w+'%',height:h+'%'}
}

export function CoverSurface({c,paper,face,preview,alt,onPanel,onEdit,onChange,onSelect,onRemove,onStyle,
  selected,title,author,fr,current,choose,set}:Props){
  const {trim,width,height}=coverSize(paper,c.spineMM)
  const spread=face==='spread'
  const ratio=(spread?width:trim)/height
  const t=(en:string,f:string)=>fr?f:en
  const [editing,edit]=useState<{panel:CoverPanel;key:CoverText|number;before:string;y:number}|null>(null)
  const drag=useRef<Motion|null>(null)
  const stage=useRef<HTMLDivElement>(null)
  const suppress=useRef(false)
  const layers=c.elements||[]
  const titleText=c.title||title, byline=c.byline||author
  const layout=coverLayout(c,byline)
  const names=partNames(fr)
  function stop(el:HTMLButtonElement){
    drag.current=null
    el.style.removeProperty('transform')
    stage.current?.replaceChildren()
  }
  const pane=(part:CoverPanel,start:number,mm:number,label:string)=>{
    if(!spread&&part!==face)return null
    const spine=part==='spine'
    function hit(key:Item,name:string,field?:CoverText) {
      const extra=typeof key==='number'
      const b=extra?layers[key]:layout[key]
      const active=extra?selected===key:current===key
      const select=()=>extra?onSelect(key):choose(key)
      const commit=(x:number,y:number)=>extra?onChange(key,{x,y}):set(key,{...b,x,y})
      const open=()=>{
        if(extra){
          if(layers[key].kind==='text')edit({panel:part,key,before:layers[key].text,y:b.y})
        }else if(field)edit({panel:part,key:field,before:c[field],y:b.y})
        else if(key==='graphic')onStyle()
      }
      const move=(e:PointerEvent<HTMLButtonElement>)=>{
        const m=drag.current
        if(!m||m.key!==key||!e.currentTarget.hasPointerCapture(e.pointerId))return
        const x=(e.clientX-m.x)/m.w*100,y=(e.clientY-m.y)/m.h*100
        const dx=clamp(b.x+(spine?y:x),100-b.w)-b.x
        const dy=clamp(b.y+(spine?-x:y),100-b.h)-b.y
        if(!m.moving&&Math.hypot(e.clientX-m.x,e.clientY-m.y)>3) {
          suppress.current=true
          m.moving=true
          // The transient copy comes only from our validated SVG renderer.
          // Move a single transform, never rebuild the book on pointermove.
          const xml=bookCoverSVG(c,title,author,paper,face)
          const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement
          if(svg.localName==='svg'){
            stage.current?.replaceChildren(svg)
            m.node=svg.querySelector('[data-piece="'+key+'"]')
          }
        }
        if(e.type==='pointerup'){
          stop(e.currentTarget)
          if(m.moving&&(dx||dy))commit(b.x+dx,b.y+dy)
        }else if(m.moving){
          const px=(spine?-dy:dx)*m.w/100,py=(spine?dx:dy)*m.h/100
          e.currentTarget.style.transform='translate('+px+'px,'+py+'px)'
          m.node?.setAttribute('transform','translate('+(spine?height/trim*6:6)*dx+' '+(spine?c.spineMM:height)/trim*6*dy+')')
        }
      }
      return <button key={key} type="button" aria-label={name} aria-pressed={active}
        className={'bc-hit '+(extra?'bc-object':'bc-part')} data-index={extra?key:undefined}
        data-cover-field={field} data-part={extra?undefined:key}
        title={name+' · '+t('Drag or use arrow keys','Glisser ou utiliser les flèches')}
        style={spine?box(100-b.y-b.h,b.x,b.h,b.w):box(b.x,b.y,b.w,b.h)}
        onClick={e=>{
          if(e.detail&&suppress.current)return
          select()
          if(!extra)open()
        }}
        onDoubleClick={()=>{if(extra)open()}}
        onPointerDown={e=>{
          if(e.button!==0||!e.isPrimary||drag.current)return
          suppress.current=false
          e.currentTarget.setPointerCapture(e.pointerId)
          const r=e.currentTarget.parentElement!.getBoundingClientRect()
          drag.current={key,x:e.clientX,y:e.clientY,w:r.width,h:r.height}
          select()
        }}
        onPointerMove={move} onPointerUp={move}
        onPointerCancel={e=>stop(e.currentTarget)}
        onLostPointerCapture={e=>stop(e.currentTarget)}
        onKeyDown={e=>{
          if(e.key==='Escape'&&drag.current){stop(e.currentTarget);e.stopPropagation();return}
          if(extra&&e.key==='Delete'){e.preventDefault();onRemove(key);return}
          if(extra&&e.key==='Enter'){e.preventDefault();select();open();return}
          const step=e.shiftKey?5:1
          const dx=e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0
          const dy=e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0
          if(!dx&&!dy)return
          e.preventDefault()
          select()
          const x=clamp(b.x+(spine?dy:dx),100-b.w),y=clamp(b.y+(spine?-dx:dy),100-b.h)
          if(x!==b.x||y!==b.y)commit(x,y)
        }}/>
    }
    const active=editing?.panel===part?editing:null
    const index=active?.key
    const text=typeof index==='number'?layers[index]?.text:index?
      (c[index] || ({title:titleText,byline,spineTitle:titleText,publisher:byline,subtitle:'',blurb:''}[index])):''
    function setText(v:string){
      if(typeof index==='number')onChange(index,{text:Array.from(v.replace(/[\p{Cc}]/gu,k=>k==='\n'?k:'')).slice(0,320).join('')})
      else if(index)onEdit(index,v)
    }
    const actions:Partial<Record<Piece,[string,CoverText?]>>={
      title:[t('Edit front title','Modifier le titre'),'title'],
      subtitle:[t('Edit subtitle','Modifier le sous-titre'),'subtitle'],
      byline:[t('Edit byline','Modifier la signature'),'byline'],
      graphic:[t('Change illustration','Modifier l’illustration')],
      backTitle:[t('Edit shared title','Modifier le titre commun'),'title'],
      blurb:[t('Edit back text','Modifier la quatrième de couverture'),'blurb'],
      publisher:[t('Edit publisher','Modifier l’éditeur'),'publisher'],
      spineTitle:[t('Edit spine title','Modifier le titre au dos'),'spineTitle'],
      spineAuthor:[t('Edit spine author','Modifier l’auteur au dos'),'byline'],
    }
    return <div className="bc-face" key={part} data-panel={part} style={spread?box(start/width*100,0,mm/width*100,100):box(0,0,100,100)}>
      <button type="button" className="bc-hit bc-paper" aria-label={label} title={label}
        style={box(0,0,100,100)} onClick={()=>onPanel(part)}/>
      {availableParts(c,byline,part).map(key=>hit(key,...(actions[key]??[names[key]])))}
      {layers.map((l,i)=>{
        if(l.panel!==part)return null
        const name=({text:t('Text','Texte'),photo:t('Photo','Photo'),box:'Rectangle',ellipse:'Ellipse',rule:t('Line','Ligne')})[l.kind]
        return hit(i,name+' '+(i+1))
      })}
      {active&&<textarea key={String(index)} aria-label={t('Edit on cover','Modifier sur la couverture')}
        className="bc-direct" rows={index==='blurb'?6:2} defaultValue={text} autoFocus
        style={{top:Math.min(index==='blurb'?40:66,spine?25:active.y)+'%'}}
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
    <div className="bc-board" style={{aspectRatio:ratio,width:'min(100%, max('+Math.round(240*ratio)+'px, calc(var(--bc-available-height, calc(100dvh - 253px)) * '+ratio+')))'}}>
      <img src={preview} alt={alt} draggable={false}/>
      <div className="bc-moving" aria-hidden="true" ref={stage}/>
      {pane('back',0,trim,t('Select back cover','Choisir la face arrière'))}
      {pane('spine',trim,c.spineMM,t('Select spine','Choisir le dos'))}
      {pane('front',trim+c.spineMM,trim,t('Select front cover','Choisir la face avant'))}
    </div>
  </div>
}
