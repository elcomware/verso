import { BookOpen, ChartNoAxesCombined, Film, GalleryHorizontalEnd, LayoutTemplate,
  Network, Newspaper, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Nav, View } from './types'

export const creationModes = [
  ['create', 'Templates', LayoutTemplate, 'Modèles'],
  ['quick', 'Carousel', GalleryHorizontalEnd, 'Carrousel'],
  ['info', 'Infographic', ChartNoAxesCombined, 'Infographie'],
  ['diagrams', 'Diagrams', Network, 'Diagrammes'],
  ['videos', 'Video', Film, 'Vidéo'],
  ['articles', 'Articles', Newspaper, 'Articles'],
  ['books', 'Books', BookOpen, 'Livres'],
] as const
export type Modes = ReadonlyArray<(typeof creationModes)[number]>

export function ModeLinks({ modes, go, section, fr }: {
  modes: Modes; go: Nav; section: View; fr: boolean
}) {
  return <nav className="new-modes" aria-label={fr?'Commencer par':'Start with'}>
    {modes.map(([id,label,Icon,french])=>(
      <button type="button" key={id} aria-current={section===id?'page':undefined} data-mode={id}
        onClick={()=>go(id)}>
        <span aria-hidden="true"><Icon/></span>{fr?french:label}
      </button>
    ))}
  </nav>
}

export function GalleryBar({ title, search, children }: {
  title: string; search?: { label:string; term:string; set:(term:string)=>void }; children?:ReactNode
}) {
  return <div className="sv-gallery-bar">
    <h2>{title}</h2>
    {search && <label className="sv-search">
      <Search size={16} aria-hidden="true"/>
      <input type="search" aria-label={search.label} placeholder={search.label}
        value={search.term} onChange={e=>search.set(e.target.value)}/>
    </label>}
    {children}
  </div>
}

export function GalleryReset({fr,clear}:{fr:boolean;clear:()=>void}) {
  return <div className="sv-gallery-empty" role="status">
    <span>{fr?'Aucun modèle trouvé.':'No matching templates.'}</span>
    <button type="button" className="sb" onClick={clear}>{fr?'Effacer la recherche':'Clear search'}</button>
  </div>
}
