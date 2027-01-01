import { InspectorFold } from '../editor/InspectorFold'
import { useEffect, useId, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Circle, Move, Settings2, Image as Photo, Minus, RectangleHorizontal, Type } from 'lucide-react'
import { maxCoverElements, type BookCover, type CoverElement, type CoverPanel } from './bookCover'
import { localPhoto } from './ArticleElements'
import { StepControl } from '../../ui/StepControl'
import { stepValue } from '../../ui/stepValue'
import { coverNumberDraft } from './coverNumber'

type Kind=CoverElement['kind']
export function coverKinds(fr:boolean){
  return {text:fr?'Texte':'Text',photo:'Photo',box:'Rectangle',ellipse:'Ellipse',rule:fr?'Ligne':'Line'}
}

export function AddCoverElement({cover,face,fr,add}:{cover:BookCover;face:CoverPanel;fr:boolean;add:(el:CoverElement)=>void}) {
  const t=(en:string,f:string)=>fr?f:en
  const names=coverKinds(fr)
  const all=cover.elements||[]
  const photoLimit=all.filter(l=>l.kind==='photo').length>=2
  const full=all.length>=maxCoverElements
  const photo=useRef<HTMLInputElement>(null)
  const [pending,wait]=useState(false), [error,fail]=useState(false)
  const mounted=useRef(false)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  const current=useRef(add)
  current.current=add
  const place=(kind:Kind,src?:string)=>{
    const text=kind==='text'
    const spine=face==='spine'
    const tone=face==='front'?cover.ink:face==='back'?cover.backInk:cover.spineInk
    const w=spine?(kind==='rule'?1:16):kind==='photo'?62:kind==='box'?38:kind==='ellipse'?18:82
    const h=spine?72:kind==='photo'?34:kind==='rule'?3:kind==='ellipse'?13:10
    const shift=all.filter(l=>l.panel===face).length%5
    const y=spine?14:kind==='photo'?42:face==='front'?(cover.template==='atlas'||cover.template==='folio'?37:46):63
    current.current({panel:face,kind,x:spine?(kind==='rule'?64:68):Math.round((100-w)/2),y:y+shift*3,
      w,h,ink:text||cover[face]===cover.accent?tone:cover.accent,size:kind==='rule'?24:26,
      text:text?t('New text','Nouveau texte'):'',...(src?{src}:{})})
  }
  return <div className="bc-insert" role="group" aria-label={t('Add to cover','Ajouter sur la couverture')}>
    {([['text',Type],['photo',Photo],['box',RectangleHorizontal],['ellipse',Circle],['rule',Minus]] as const).map(([key,Icon])=>
      <button key={key} type="button" title={(fr?'Ajouter · ':'Add ')+names[key]}
        disabled={full||pending||(key==='photo'&&photoLimit)}
        onClick={()=>{fail(false);if(key==='photo')photo.current?.click();else place(key)}}>
        <Icon size={15}/>{names[key]}</button>)}
    <input data-access="action.articles.cover_photo_file" ref={photo} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label={t('Cover photo file','Photo de couverture')}
      onChange={async e=>{
        const file=e.target.files?.[0]
        if(!file)return
        e.target.value=''
        wait(true)
        try {
          const src=await localPhoto(file)
          if(mounted.current)place('photo',src)
        }catch{fail(true)}finally{wait(false)}
      }}/>
    {error&&<small role="alert">{t('Choose a JPEG, PNG or WebP under 16 MB.','Choisissez un JPEG, PNG ou WebP de moins de 16 Mo.')}</small>}
    {pending&&<small role="status">{t('Preparing photo…','Préparation de la photo…')}</small>}
    {(full||photoLimit)&&<small>{full?t('24 elements maximum','24 éléments maximum'):t('Two photos maximum','Deux photos maximum')}</small>}
  </div>
}

type EditorProps={
  all:CoverElement[]; i:number; fr:boolean; select:(i:number)=>void
  update:(i:number,changes:Partial<CoverElement>)=>void
  move:(i:number,to:number)=>void
}

export function Percent({n,name,update,min,max,fr}:{n:number;name:string;update:(n:number)=>void;min:number;max:number;fr:boolean}){
  const [draft,setDraft]=useState<string>()
  const id=useId()
  useEffect(()=>setDraft(undefined),[n])
  const effective=coverNumberDraft(draft,n,min,max)
  const apply=(next:number)=>{
    if(next!==n)update(next)
    setDraft(undefined)
  }
  return <div className="bc-field bc-number">
    <label htmlFor={id}>{name}</label>
    <StepControl name={name} fr={fr} value={effective} min={min} max={max} change={apply}>
      <input id={id} type="number" min={min} max={max} step={1} value={draft??n}
        onChange={e=>setDraft(e.currentTarget.value)}
        onBlur={()=>apply(effective)}
        onKeyDown={e=>{
          if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur()}
          else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setDraft(undefined)}
          else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
            e.preventDefault();e.stopPropagation()
            apply(stepValue(effective,e.key==='ArrowUp'?1:-1,1,min,max,e.shiftKey))
          }
        }}/>
    </StepControl>
  </div>
}

export function CoverLayers({all,i,fr,select,update,move}:EditorProps){
  const t=(en:string,f:string)=>fr?f:en
  const names=coverKinds(fr)
  const sides={front:t('Front','Avant'),back:t('Back','Arrière'),spine:t('Spine','Dos')}
  const layer=all[i]
  const limit=layer?.kind==='text'?t('Text size','Corps du texte'):t('Stroke width','Épaisseur')
  const patch=(change:Partial<CoverElement>)=>update(i,change)
  const lower=all.slice(0,Math.max(0,i)).map(el=>el.panel).lastIndexOf(layer?.panel)
  const higher=all.findIndex((el,index)=>index>i&&el.panel===layer?.panel)
  return <div className="bc-layers">
    <label className="bc-field"><span>{t('Added elements','Éléments ajoutés')}</span>
      <select value={layer?i:''} onChange={e=>select(e.target.value===''?-1:+e.target.value)}>
        <option value="">{t('Select an element','Sélectionner un élément')}</option>
        {all.map((el,k)=><option value={k} key={k}>{sides[el.panel]} · {k+1} {el.text.trim().slice(0,32)||names[el.kind]}</option>)}
      </select>
    </label>
    {layer&&<>
      <InspectorFold icon={Settings2} title={t('Element settings','Réglages de l’élément')} summary={names[layer.kind]} className="bc-element-settings">
        {(layer.kind==='text'||layer.kind==='photo')&&<label className="bc-field">
          <span>{layer.kind==='photo'?t('Photo description','Description de la photo'):t('Element text','Texte de l’élément')}</span>
          <textarea rows={2} maxLength={320} value={layer.text}
            onChange={e=>patch({text:e.target.value.replace(/\p{Cc}/gu,k=>k==='\n'?k:'')})}/>
        </label>}
        <div className="bc-row">
          <label className="bc-field"><span>{t('Panel','Face')}</span>
            <select value={layer.panel} onChange={e=>patch({panel:e.target.value as CoverPanel})}>
              {Object.entries(sides).map(([key,s])=><option key={key} value={key}>{s}</option>)}
            </select>
          </label>
          {layer.kind!=='photo'&&<label className="bc-colour">
            <input data-access="action.articles.element_colour" type="color" value={layer.ink} aria-label={t('Element colour','Couleur de l’élément')}
              onChange={e=>patch({ink:e.target.value})}/><span>{t('Colour','Couleur')}<small>{layer.ink}</small></span>
          </label>}
        </div>
        {(layer.kind==='text'||layer.kind==='rule')&&<label className="bc-field"><span>{limit} · {layer.kind==='text'?layer.size:layer.size/10}</span>
          <input type="range" min={8} max={120} value={layer.size} onChange={e=>patch({size:e.target.valueAsNumber})}/>
        </label>}
      </InspectorFold>
      <InspectorFold icon={Move} title={t('Position & size','Position et taille')} summary={layer.w+' × '+layer.h+'%'}>
        <div className="bc-row">
          <Percent fr={fr} name="X (%)" n={layer.x} min={0} max={100-layer.w} update={x=>patch({x})}/>
          <Percent fr={fr} name="Y (%)" n={layer.y} min={0} max={100-layer.h} update={y=>patch({y})}/>
          <Percent fr={fr} name={t('Width (%)','Largeur (%)')} n={layer.w} min={1} max={100} update={w=>patch({w,x:Math.min(layer.x,100-w)})}/>
          <Percent fr={fr} name={t('Height (%)','Hauteur (%)')} n={layer.h} min={1} max={100} update={h=>patch({h,y:Math.min(layer.y,100-h)})}/>
        </div>
        <div className="bc-order">
          <button data-access="action.articles.lower" type="button" disabled={lower===-1} onClick={()=>move(i,lower)}><ArrowDown size={14}/>{t('Lower','Baisser')}</button>
          <button data-access="action.articles.raise" type="button" disabled={higher===-1} onClick={()=>move(i,higher)}><ArrowUp size={14}/>{t('Raise','Monter')}</button>
        </div>
      </InspectorFold>
    </>}
  </div>
}
