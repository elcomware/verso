import { usePolicy } from '../../../app/Policy'
import {placed,usePlacement} from '../../editor/placement'
import { useId, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { id, type Format, type Page } from '../../projects/model'
import type { Layer } from '../layers'
import { contour, pigment, pigments, type ElementPalette } from './elementPalette'
import { elementGroups, previewPaper, elementColors, elementFrame, elementTone, filterElements, elementOverview, type ElementAsset } from './elements'
import { elements } from './catalog'
import PortraitPicker from './PortraitPicker'
import './elements.css'

type Props = {
  page: Page
  format: Format
  fr: boolean
  disabled: boolean
  drawable?: boolean
  overview?:boolean
  insert: (layers: Layer[], label: string) => void
}

const size = 8

export function Preview({ item, ink, paper, palette }: { item: ElementAsset; ink: string; paper?: string; palette?:ElementPalette }) {
  const prefix = useId()
  const paths = item.fills ? [...item.fills,...item.paths] : item.paths
  return <svg aria-hidden="true" viewBox={`0 0 ${item.width} ${item.height}`}
    style={{ background: previewPaper(ink,paper) }} strokeLinecap="round" strokeLinejoin="round">
    <defs>
      {paths.map(({ gradient }, i) => {
        if (!gradient) return null
        const [x1, y1, x2, y2, from, to] = gradient
        return <linearGradient key={i} id={`${prefix}-${i}`} gradientUnits="userSpaceOnUse"
          x1={x1} y1={y1} x2={x2} y2={y2}>
          <stop offset="0" stopColor={elementTone(ink, from)}/>
          <stop offset="1" stopColor={elementTone(ink, to)}/>
        </linearGradient>
      })}
    </defs>
    {paths.map(({ d, stroke, dash, opacity, tone, gradient, fillPaint, linePaint }, i) => {
      const paint = gradient ? `url(#${prefix}-${i})` : elementTone(ink, tone)
      return <path key={i} d={d} fill={fillPaint ? pigment(fillPaint,ink,palette) : stroke ? 'none' : paint} opacity={opacity}
        stroke={linePaint ? pigment(linePaint,ink,palette) : stroke ? paint : 'none'} strokeWidth={stroke} strokeDasharray={dash?.join(' ')}/>
    })}
  </svg>
}

export default function Elements({ page, format, fr, disabled, insert, drawable, overview=false }: Props) {
  const rights=usePolicy()
  const [query, search] = useState('')
  const [group, filter] = useState(drawable?'Drawable':'')
  const [offset, move] = useState(0)
  const [all,browseAll]=useState(false)
  const {ink,paper}=elementColors(page)
  const matches = filterElements(elements, group, query)
  const t = (en: string, french: string) => fr ? french : en
  const inkFor=(item:ElementAsset)=>pigments[item.id]?contour:ink
  const people=group==='People'
  const wantsPortrait=/^(?:person(?:nes?|nages?|s)?|portraits?|people|avatars?)(?: [1-8])?$/i.test(query.trim())
  const portraits=(people&&!query.trim())||((people||!group)&&wantsPortrait)
  const outside=group&&!matches.length&&!portraits&&query.trim()&&filterElements(elements,'',query).length>0
  const drag=usePlacement()
  const overviewVisible=overview&&!drawable&&!all&&!group&&!query.trim()
  const picks=overviewVisible?elementOverview(elements):undefined
  function place(item: ElementAsset,point?:{x:number;y:number}) {
    if(!rights.requireAccess('object.'+item.id))return
    const name = t(item.en, item.fr)
    insert([placed({ id: id(), kind: 'element', name, elementId: item.id, ink:inkFor(item),
      ...elementFrame(item, format) },point)], name)
  }
  const tile=(item:ElementAsset,iconOnly=false)=><button type="button" key={item.id} data-access={'object.'+item.id}
    aria-label={t(item.en,item.fr)} title={t(item.en,item.fr)} disabled={disabled}
    {...drag(point=>place(item,point))} onClick={()=>place(item)}>
    <Preview item={item} ink={inkFor(item)} paper={paper}/>
    {!iconOnly&&t(item.en,item.fr)}
  </button>
  const chooseGroup=(value:string)=>{filter(value);search('');move(0);browseAll(value==='')}
  const groupLabel=(key:keyof typeof elementGroups)=>t(elementGroups[key][0],elementGroups[key][1])
  return <div className="ve-elements">
    <div className="ve-search">
      <input type="search" aria-label={t('Search elements', 'Rechercher un élément')}
        placeholder={t('Search elements', 'Rechercher un élément')} value={query}
        onChange={e => { search(e.target.value); move(0) }}/>
      <select data-access="action.layers.category" aria-label={t('Category', 'Catégorie')} value={group}
        onChange={e=>chooseGroup(e.target.value)}>
        <option value="">{t('All elements', 'Tous les éléments')}</option>
        {Object.entries(elementGroups).map(([key, [en, french]]) =>
          <option key={key} value={key}>{t(en, french)}</option>)}
      </select>
    </div>
    {overview&&!overviewVisible&&<button className="ve-overview-back" type="button" onClick={()=>{browseAll(false);filter('');search('');move(0)}}>
      <ChevronLeft size={14}/>{t('Browse categories','Parcourir les catégories')}
    </button>}
    {picks?<div className="ve-overview">
      <section aria-label={groupLabel('Geometry')}>
        <button className="ve-category" type="button" onClick={()=>chooseGroup('Geometry')}>{groupLabel('Geometry')}<ChevronRight size={15}/></button>
        <div className="ve-grid ve-quick-shapes">{picks.shapes.map(a=>tile(a,true))}</div>
      </section>
      <section aria-label={groupLabel('Illustrations')}>
        <button className="ve-category" type="button" onClick={()=>chooseGroup('Illustrations')}>{groupLabel('Illustrations')}<ChevronRight size={15}/></button>
        <div className="ve-grid ve-quick-illustrations">{picks.illustrations.map(a=>tile(a))}</div>
      </section>
      {(['Icons','Connectors','Callouts','Markers','Rules','Flowchart','People','Drawable'] as const).map(key=>
        <button key={key} className="ve-category" type="button" onClick={()=>chooseGroup(key)}>
          {key==='Connectors'?t('Lines & connectors','Lignes et connecteurs'):groupLabel(key)}<ChevronRight size={15}/>
        </button>)}
      <button className="ve-category" type="button" onClick={()=>chooseGroup('')}>{t('Browse all elements','Tous les éléments')}<ChevronRight size={15}/></button>
    </div>:<>
    {matches.length>size&&<div className="ve-nav">
      <button type="button" aria-label={t('Previous elements', 'Éléments précédents')}
        disabled={!offset} onClick={() => move(offset - size)}><ChevronLeft size={16}/></button>
      <span role="status">{offset + 1}–{Math.min(offset + size, matches.length)} / {matches.length}</span>
      <button type="button" aria-label={t('Next elements', 'Éléments suivants')}
        disabled={offset + size >= matches.length} onClick={() => move(offset + size)}><ChevronRight size={16}/></button>
    </div>}
    {matches.length===0&&!portraits&&<div className="ve-empty">
      <span role="status">{t('No matches','Aucun résultat')}</span>
      {outside?<button type="button" onClick={()=>{filter('');move(0)}}>
        {t('Search all categories','Chercher dans toutes les catégories')}
      </button>:<button type="button" onClick={()=>{search('');filter('Drawable');move(0)}}>
        {t('Show hand-drawn artwork','Voir les dessins à la main')}
      </button>}
    </div>}
    {people&&matches.length>0&&<strong>{t('One-layer illustrations','Illustrations en un calque')}</strong>}
    <div className="ve-grid">
      {matches.slice(offset, offset + size).map(item=>tile(item))}
    </div>
    {portraits&&<>
      <strong>{t('Portraits with editable parts','Portraits à personnaliser')}</strong>
      <PortraitPicker fr={fr} disabled={disabled} format={format} insert={insert}
        number={Number(query.trim().match(/[1-8]$/)?.[0])||undefined}/>
    </>}
    </>}
  </div>
}
