import { usePolicy } from '../../../app/Policy'
import {placed,usePlacement} from '../../editor/placement'
import { useId, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { id, type Format, type Page } from '../../projects/model'
import type { Layer } from '../layers'
import { contour, pigment, pigments, type ElementPalette } from './elementPalette'
import { elementGroups, previewPaper, elementColors, elementFrame, elementTone, filterElements, type ElementAsset } from './elements'
import { elements } from './catalog'
import PortraitPicker from './PortraitPicker'
import './elements.css'

type Props = {
  page: Page
  format: Format
  fr: boolean
  disabled: boolean
  drawable?: boolean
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

export default function Elements({ page, format, fr, disabled, insert, drawable }: Props) {
  const rights=usePolicy()
  const [query, search] = useState('')
  const [group, filter] = useState(drawable?'Drawable':'')
  const [offset, move] = useState(0)
  const {ink,paper}=elementColors(page)
  const matches = filterElements(elements, group, query)
  const t = (en: string, french: string) => fr ? french : en
  const inkFor=(item:ElementAsset)=>pigments[item.id]?contour:ink
  const people=group==='People'
  const wantsPortrait=/^(?:person(?:nes?|nages?|s)?|portraits?|people|avatars?)(?: [1-8])?$/i.test(query.trim())
  const portraits=(people&&!query.trim())||((people||!group)&&wantsPortrait)
  const outside=group&&!matches.length&&!portraits&&query.trim()&&filterElements(elements,'',query).length>0
  const drag=usePlacement()
  function place(item: ElementAsset,point?:{x:number;y:number}) {
    if(!rights.requireAccess('object.'+item.id))return
    const name = t(item.en, item.fr)
    insert([placed({ id: id(), kind: 'element', name, elementId: item.id, ink:inkFor(item),
      ...elementFrame(item, format) },point)], name)
  }
  return <div className="ve-elements">
    <div className="ve-search">
      <input type="search" aria-label={t('Search elements', 'Rechercher un élément')}
        placeholder={t('Search elements', 'Rechercher un élément')} value={query}
        onChange={e => { search(e.target.value); move(0) }}/>
      <select data-access="action.layers.category" aria-label={t('Category', 'Catégorie')} value={group}
        onChange={e => { filter(e.target.value); search(''); move(0) }}>
        <option value="">{t('All elements', 'Tous les éléments')}</option>
        {Object.entries(elementGroups).map(([key, [en, french]]) =>
          <option key={key} value={key}>{t(en, french)}</option>)}
      </select>
    </div>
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
      {matches.slice(offset, offset + size).map(item =>
        <button type="button" key={item.id} data-access={'object.'+item.id} disabled={disabled} {...drag(point=>place(item,point))} onClick={() => place(item)}>
          <Preview item={item} ink={inkFor(item)} paper={paper}/>
          {t(item.en, item.fr)}
        </button>)}
    </div>
    {portraits&&<>
      <strong>{t('Portraits with editable parts','Portraits à personnaliser')}</strong>
      <PortraitPicker fr={fr} disabled={disabled} format={format} insert={insert}
        number={Number(query.trim().match(/[1-8]$/)?.[0])||undefined}/>
    </>}
  </div>
}
