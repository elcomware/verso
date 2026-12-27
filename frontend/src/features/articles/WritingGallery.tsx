import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { GalleryBar } from '../../pro/CreationModes'
import { BookOpen, ChevronRight, FileText, Languages } from 'lucide-react'
import { bookStarters } from './bookStarters'
import { bookCoverSVG } from './bookCover'
import { usePolicy } from '../../Policy'
import { studioFetch } from '../../platform'
import { newArticle, type ArticleRow } from './articlePlan'
import { Board, type Props, type Pick, type Kind } from './Articles'

const endpoint = '/api/articles'
export function WritingGallery({kind,defaultLocale,header,...props}:Props & {
  kind:Kind;defaultLocale?:'en'|'fr';header:(blank?:{label:string;open:()=>void})=>ReactNode
}) {
  const {fr}=props
  const {can}=usePolicy()
  const book=kind==='book'
  const writable=can('articles.write')||can('jobs.write')
  const [pick,open]=useState<Pick>()
  const [rows,list]=useState<ArticleRow[]>([])
  const [failure,fail]=useState(false)
  const [query,find]=useState('')
  const [term,search]=useState('')
  const t=(en:string,f:string)=>fr?f:en
  const title=book?t('New book','Nouveau livre'):t('New article','Nouvel article')
  const [locale,language]=useState(defaultLocale??(fr?'fr':'en'))
  useEffect(()=>{
    if(pick)return
    let live=true
    fail(false)
    void studioFetch(endpoint,{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error()
      const docs:ArticleRow[]=await r.json()
      if(live)list(docs.filter(doc=>(doc.kind||'article')===kind))
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[pick,kind])
  const fronts=useMemo(()=>book?bookStarters.map(entry=>{
    const a=entry.make(newArticle('UTC',locale,'book'),locale==='fr')
    return a.layout?.cover?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
      bookCoverSVG(a.layout.cover,a.title,a.layout.author,a.layout.paper,'front')):''
  }):[],[book,locale])
  const starters=book?[t('Field guide','Guide pratique'), t('Collected essays','Recueil d’essais'),...bookStarters.map(s=>s.name[fr?1:0])]:
    [t('Feature story','Reportage'),t('How-to article','Tutoriel'),t('Interview','Entretien'),t('Project update','Point sur le projet')]
  const filtered=rows.filter(r=>r.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return <section className="ss-writing">
    {header(writable ? {label:title,open:()=>open({template:0})}:undefined)}
    {writable&&<>
      <GalleryBar title={book?t('Book templates','Modèles de livres'):t('Article templates','Modèles d’articles')}
        search={{label:t('Search templates','Rechercher un modèle'),term,set:search}}>
        <label className="sv-language">
          <Languages size={16}/>
          <select aria-label={t('Writing language','Langue de rédaction')} value={locale} onChange={e=>language(e.target.value as 'en'|'fr')}>
            <option value="en">English</option><option value="fr">Français</option>
          </select>
        </label>
      </GalleryBar>
      <div className="wr-templates" data-books={book}>
        {starters.map((name,n)=>{
          const i=n+1
          if(!name.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()))return null
          return <button type="button" key={i} aria-label={name} onClick={()=>open({template:i})}>
            <div className="wr-cover" data-art={!!fronts[i-3]} data-look={i} data-book={book} aria-hidden="true">
              {fronts[i-3]?<img alt="" src={fronts[i-3]}/>:<><small>{book?t('CHAPTER 01','CHAPITRE 01'):'JOURNAL'}</small>
              <b>{name}</b><i/><i/></>}
            </div>
            <strong>{name}<ChevronRight size={16}/></strong>
          </button>
        })}
        {!starters.some(s=>s.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase())) &&
          <p>{t('No matching templates.','Aucun modèle trouvé.')}</p>}
      </div>
    </>}
    <div className="wr-title">
      <h2>{book?t('Your books','Vos livres'):t('Your articles','Vos articles')}</h2>
      <input type="search" placeholder={t('Search titles','Rechercher un titre')} aria-label={t('Search titles','Rechercher un titre')}
        value={query} onChange={e=>find(e.target.value)} />
      <button className="sb" onClick={()=>open({})}>{t('Browse & import','Parcourir et importer')}</button>
    </div>
    {failure?<p role="alert">{t('Unable to open this workspace.','Impossible d’ouvrir cet espace.')}</p>:
      !filtered.length?<p>{query?t('No matching titles.','Aucun résultat.'):t('Saved drafts appear here.','Vos brouillons apparaîtront ici.')}</p>:
      filtered.map(row=><button type="button" className="wr-entry" key={row.id} onClick={()=>open({row:row.id})}>
        {book?<BookOpen/>:<FileText/>}<strong>{row.title||t('Untitled','Sans titre')}</strong>
        <small>{row.locale?.toUpperCase()} · r{row.revision}</small>
        <time>{new Date(row.updated).toLocaleDateString(fr?'fr-FR':'en-GB')}</time><ChevronRight/>
      </button>)}
    {pick&&<Board {...props} kind={kind} initial={pick} locale={locale} close={()=>open(undefined)}/>}
  </section>
}
