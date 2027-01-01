import { useEffect, useState, type ReactNode } from 'react'
import { Ellipsis, FolderOpen, LayoutGrid, List, ListFilter, SquareCheck } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { usePolicy } from '../../app/Policy'
import './mobileProjects.css'

// Only retain the last mobile view in this tab. Keep the query out of the URL,
// persistent storage and browser history. Back can recover it after editing.
type LibraryView = {
  workspace: string
  tab: string
  folder: string
  category: string
  format: string
  query: string
  layout: string
  sort: string
  page: number
  scroll: number
}
let previous: LibraryView | undefined
export function rememberProjects(view: LibraryView) { previous=view }
export function resumeProjects(workspace:string){
  return previous?.workspace===workspace ? previous : undefined
}
export function clearProjectReturn(){previous=undefined}

export function useMobileClock(active:boolean){
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    if(!active)return
    tick(Date.now())
    const timer=setInterval(()=>tick(Date.now()),60000)
    return ()=>clearInterval(timer)
  },[active])
  return now
}

type Props = {
  title:string
  tab:string
  change:(tab:string)=>void
  header: ReactNode
  filters:ReactNode
  sort:ReactNode
  filtered:boolean
  clear:()=>void
  layout:string
  swap:()=>void
  select:()=>void
  selecting:boolean
  open:()=>void
  filesOpen:boolean
  views:string[]
  labels:Record<string,string>
}

export function MobileProjects({title,tab,change,header,filters,sort,filtered,clear,layout,swap,select,selecting,open,filesOpen,views,labels}:Props) {
  const {fr}=usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const [panel,show]=useState<'menu'|'filter'>()
  const close=()=>show(undefined)
  const primary=['All projects','Favourites','Folders']
  const collection=tab==='Starters'||tab==='Shared with me'
  const menu=t('Project actions','Actions des projets')
  const filter=t('Search and filter projects','Rechercher et filtrer les projets')
  return <header className="mobile-projects">
    <div className="mobile-project-title">
      <h1>{title}</h1>
      <button className="mobile-project-file-menu" aria-label={t('Import / Open','Importer / Ouvrir')}
        title={t('Import / Open','Importer / Ouvrir')} aria-haspopup="dialog" aria-expanded={filesOpen}
        onClick={open}><FolderOpen size={18}/><span>{t('Import','Importer')}</span></button>
      <button aria-label={menu} onClick={()=>show('menu')}><Ellipsis size={21}/></button>
    </div>
    <div className="mobile-project-tabs">
      {primary.map(name=><button key={name} aria-pressed={name===tab} onClick={()=>change(name)}>
        {labels[name]??(name==='Favourites'?'Starred':name)}
      </button>)}
    </div>
    {!primary.includes(tab)&&<h2>{labels[tab]??tab}</h2>}
    {!collection && tab!=='Folders' && <div className="mobile-project-tools">
      {sort}
      <button aria-label={filter} data-filtered={filtered||undefined} onClick={()=>show('filter')}>
        <ListFilter size={20}/>
      </button>
      <button aria-label={layout==='grid'?t('list view','Vue en liste'):t('grid view','Vue en grille')} onClick={swap}>
        {layout==='grid'?<List size={20}/>:<LayoutGrid size={20}/>}
      </button>
    </div>}
    {panel==='menu'&&<Dialog width={400} title={menu} close={close} closeLabel={t('Close','Fermer')}>
      <div className="mobile-project-menu" onClick={e=>{if((e.target as HTMLElement).closest('button'))close()}}>
        {views.filter(name=>!primary.includes(name)).map(name=><button className="sb" key={name}
          onClick={()=>change(name)}>{labels[name]??name}</button>)}
        {!collection&&tab!=='Folders'&&<button className="sb" onClick={select}>
          <SquareCheck size={16}/>{selecting?t('Finish selecting','Terminer la sélection'):t('Select projects','Sélectionner des projets')}
        </button>}
        {header}
      </div>
    </Dialog>}
    {panel==='filter'&&<Dialog width={420} title={filter} close={close} closeLabel={t('Close','Fermer')}>
      <div className="mobile-project-filters ws-controls">
        {filters}
        <button className="sb" disabled={!filtered} onClick={clear}>{t('Clear filters','Effacer les filtres')}</button>
        <button className="sb dark" onClick={close}>{t('Show projects','Afficher les projets')}</button>
      </div>
    </Dialog>}
  </header>
}
