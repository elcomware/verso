import { Search } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { categoryNames, type LibraryCategory } from './projectLibrary'

export type StarterFilter = {
  source: string
  term: string
  kind?: string
  clear: () => void
}

export function StarterBar({source, term, kind, clear, search, category, choose, categories}: StarterFilter & {
  search: (value:string) => void
  category: (value:string) => void
  choose: (source:string) => void
  categories: LibraryCategory[]
}) {
  const {fr,enabled} = usePolicy()
  const t=(en:string,french:string)=>fr?french:en
  const text=t('Search starters and templates','Rechercher parmi les modèles')
  return <div className="sx ws-controls starter-bar">
    <label className="sx sfield">
      <Search size={17}/>
      <input type="search" aria-label={text} placeholder={text} value={term} onChange={e=>search(e.target.value)}/>
    </label>
    <select aria-label={t('Starter format','Format du modèle')} value={kind??'all'} onChange={e=>category(e.target.value)}>
      <option value="all">{t('All formats','Tous les formats')}</option>
      {categories.map(k=><option key={k} value={k}>{categoryNames[k][Number(fr)]}</option>)}
    </select>
    <select aria-label={t('Starter collection','Collection de modèles')} value={source} onChange={e=>choose(e.target.value)}>
      <option value="all">{t('All collections','Toutes les collections')}</option>
      <option value="builtin">{t('Built-in starters','Modèles intégrés')}</option>
      {enabled('packs')&&<option value="installed">{t('Installed packs','Packs installés')}</option>}
      <option value="mine">{t('My templates','Mes modèles')}</option>
    </select>
    {(kind||term||source!=='all')&&<button className="sb" onClick={clear}>{t('Reset','Réinitialiser')}</button>}
  </div>
}
