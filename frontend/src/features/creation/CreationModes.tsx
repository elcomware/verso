import { routeKey } from '../plans/catalogue'
import { CategoryIcon, formatCategory } from '../../ui/CategoryIcon'
import { BookOpen, ChartNoAxesCombined, FileImage, Film, GalleryHorizontalEnd, LayoutTemplate,
  Network, Newspaper, MonitorSmartphone, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { GalleryHelp } from './GalleryControls'
import type { Nav, View } from '../../app/types'

export const creationModes = [
  ['create', 'Templates', LayoutTemplate, 'Modèles'],
  ['posters', 'Posters', FileImage, 'Affiches'],
  ['quick', 'Carousel', GalleryHorizontalEnd, 'Carrousel'],
  ['info', 'Infographic', ChartNoAxesCombined, 'Infographie'],
  ['diagrams', 'Diagrams', Network, 'Diagrammes'],
  ['videos', 'Video', Film, 'Vidéo'],
  ['articles', 'Articles', Newspaper, 'Articles'],
  ['books', 'Books', BookOpen, 'Livres'],
  ['mockup', 'Mockups', MonitorSmartphone, 'Maquettes'],
] as const
export type Modes = ReadonlyArray<(typeof creationModes)[number]>

export function ModeLinks({ modes, go, section, fr }: {
  modes: Modes; go: Nav; section: View; fr: boolean
}) {
  return <nav className="new-modes" aria-label={fr?'Commencer par':'Start with'}>
    {modes.map(([id,label,,french])=>(
      <button type="button" key={id} aria-current={section===id?'page':undefined} data-mode={id} data-access={routeKey(id)}
        onClick={()=>go(id)}>
        <span aria-hidden="true"><CategoryIcon kind={formatCategory(id)}/></span>{fr?french:label}
      </button>
    ))}
  </nav>
}

export function GalleryBar({ title, search, children, help }: {
  title: string; help?:{label:string;text:string}; search?: { label:string; term:string; set:(term:string)=>void }; children?:ReactNode
}) {
  return <div className="sv-gallery-bar">
    {help?<div className="gallery-bar-title"><h2>{title}</h2><GalleryHelp label={help.label}>{help.text}</GalleryHelp></div>:<h2>{title}</h2>}
    {search && <label className="sv-search">
      <Search size={16} aria-hidden="true"/>
      <input type="search" aria-label={search.label} placeholder={search.label}
        value={search.term} onChange={e=>search.set(e.target.value)}/>
    </label>}
    {children}
  </div>
}

// The first option restores the full category. Native selects keep the
// current choice in view and work with keyboards and mobile pickers.
export function GalleryFilter<T extends string>({label,value,set,options,className=''}:{
  label:string; value:T; set:(value:T)=>void; options:readonly (readonly [T,string])[]; className?:string
}) {
  return <label className={'sv-language sv-gallery-filter '+className} data-active={value!==options[0]?.[0]}>
    <select aria-label={label} value={value} onChange={e=>set(e.target.value as T)}>
      {options.map(([id,text])=><option key={id} value={id}>{text}</option>)}
    </select>
  </label>
}

export function GalleryReset({fr,clear}:{fr:boolean;clear:()=>void}) {
  return <div className="sv-gallery-empty" role="status">
    <span>{fr?'Aucun modèle trouvé.':'No matching templates.'}</span>
    <button type="button" className="sb" onClick={clear}>{fr?'Effacer la recherche':'Clear search'}</button>
  </div>
}
