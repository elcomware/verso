import { useId, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { id, type Format, type Page } from '../../projects/model'
import { contrast } from '../../brand/brand'
import type { Layer } from '../layers'
import { categories, elementColors, elementFrame, elementTone, filterElements, type ElementAsset } from './elements'
import { elements } from './catalog'
import PortraitPicker from './PortraitPicker'
import './elements.css'

type Props = {
  page: Page
  format: Format
  fr: boolean
  disabled: boolean
  insert: (layers: Layer[], label: string) => void
}

const size = 8

function Preview({ item, ink, paper }: { item: ElementAsset; ink: string; paper: string }) {
  const prefix = useId()
  return <svg aria-hidden="true" viewBox={`0 0 ${item.width} ${item.height}`}
    style={{ background: paper }} strokeLinecap="round" strokeLinejoin="round">
    <defs>
      {item.paths.map(({ gradient }, i) => {
        if (!gradient) return null
        const [x1, y1, x2, y2, from, to] = gradient
        return <linearGradient key={i} id={`${prefix}-${i}`} gradientUnits="userSpaceOnUse"
          x1={x1} y1={y1} x2={x2} y2={y2}>
          <stop offset="0" stopColor={elementTone(ink, from)}/>
          <stop offset="1" stopColor={elementTone(ink, to)}/>
        </linearGradient>
      })}
    </defs>
    {item.paths.map(({ d, stroke, dash, opacity, tone, gradient }, i) => {
      const paint = gradient ? `url(#${prefix}-${i})` : elementTone(ink, tone)
      return <path key={i} d={d} fill={stroke ? 'none' : paint} opacity={opacity}
        stroke={stroke ? paint : 'none'} strokeWidth={stroke} strokeDasharray={dash?.join(' ')}/>
    })}
  </svg>
}

export default function Elements({ page, format, fr, disabled, insert }: Props) {
  const [query, search] = useState('')
  const [group, filter] = useState('')
  const [offset, move] = useState(0)
  const [{ ink, paper }, colors] = useState(() => elementColors(page))
  const [transparent, setTransparent] = useState(true)
  const matches = filterElements(elements, group, query)
  const previewPaper = transparent ? elementColors(page).paper : paper
  const lowContrast = !transparent && contrast(ink, paper) < 1.5
  const t = (en: string, french: string) => fr ? french : en
  function place(item: ElementAsset) {
    const name = t(item.en, item.fr)
    insert([{ id: id(), kind: 'element', name, elementId: item.id, ink,
      elementPaper: transparent ? undefined : paper, ...elementFrame(item, format) }], name)
  }
  return <div className="ve-elements">
    <label>{t('Category', 'Catégorie')}
      <select value={group} onChange={e => { filter(e.target.value); move(0) }}>
        <option value="People">{t('People','Personnages')}</option>
        <option value="">{t('All elements', 'Tous les éléments')}</option>
        {Object.entries(categories).map(([key, [en, french]]) =>
          <option key={key} value={key}>{t(en, french)}</option>)}
      </select>
    </label>
    {group==='People'?<PortraitPicker fr={fr} disabled={disabled} format={format} insert={insert}/>:<>
    <input type="search" aria-label={t('Search elements', 'Rechercher un élément')}
      placeholder={t('Search elements', 'Rechercher un élément')} value={query}
      onChange={e => { search(e.target.value); move(0) }}/>
    <div className="ve-palette">
      <label><input type="color" value={ink} onChange={e => colors({ ink: e.target.value, paper })}/>
        {t('Ink', 'Encre')}</label>
      <label><input type="color" disabled={transparent} value={paper} onChange={e => colors({ ink, paper: e.target.value })}/>
        {t('Paper', 'Fond')}</label>
    </div>
    {lowContrast && <small role="status">{t('Choose contrasting colours.', 'Choisissez des couleurs contrastées.')}</small>}
    <label className="ve-transparent"><input type="checkbox" checked={transparent}
      onChange={e => setTransparent(e.target.checked)}/>{t('Transparent background', 'Fond transparent')}</label>
    <div className="ve-nav">
      <button type="button" aria-label={t('Previous elements', 'Éléments précédents')}
        disabled={!offset} onClick={() => move(offset - size)}><ChevronLeft size={16}/></button>
      <span role="status">{matches.length ? (offset + 1) + '–' + Math.min(offset + size, matches.length) + ' / ' + matches.length
        : t('No matches', 'Aucun résultat')}</span>
      <button type="button" aria-label={t('Next elements', 'Éléments suivants')}
        disabled={offset + size >= matches.length} onClick={() => move(offset + size)}><ChevronRight size={16}/></button>
    </div>
    <div className="ve-grid">
      {matches.slice(offset, offset + size).map(item =>
        <button type="button" key={item.id} disabled={disabled || lowContrast} onClick={() => place(item)}>
          <Preview item={item} ink={ink} paper={previewPaper}/>
          {t(item.en, item.fr)}
        </button>)}
    </div>
    <small>{t('Add a vector, then adjust its colours in Appearance.',
      'Ajoutez un élément vectoriel, puis modifiez ses couleurs dans Aspect.')}</small>
    </>}
  </div>
}
