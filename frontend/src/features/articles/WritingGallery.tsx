import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { GalleryBar, GalleryFilter, GalleryReset } from '../creation/CreationModes'
import { BookOpen, ChevronRight, FileText, FolderOpen, Languages, RotateCcw } from 'lucide-react'
import { bookStarters } from './bookStarters'
import { bookCoverSVG } from './bookCover'
import { usePolicy } from '../../app/Policy'
import { studioFetch } from '../../adapters/platform'
import { newArticle, type ArticleRow } from './articlePlan'
import { Board, type Props, type Pick, type Kind } from './Articles'

const endpoint = '/api/articles'
export function WritingGallery({kind,defaultLocale,header,hideGallery,...props}:Props & {
  hideGallery?:boolean;kind:Kind;defaultLocale?:'en'|'fr';header:(blank?:{label:string;open:()=>void})=>ReactNode
}) {
  const {fr}=props
  const {can}=usePolicy()
  const book=kind==='book'
  const writable=can('articles.write')||can('jobs.write')
  const [pick,open]=useState<Pick>()
  const [rows,list]=useState<ArticleRow[]>([])
  const [failure,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const [query,find]=useState('')
  const [term,search]=useState('')
  const [category,filter]=useState('all')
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
  },[pick,kind,attempt])
  const fronts=useMemo(()=>book?bookStarters.map(entry=>{
    const a=entry.make(newArticle('UTC',locale,'book'),locale==='fr')
    return a.layout?.cover?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
      bookCoverSVG(a.layout.cover,a.title,a.layout.author,a.layout.paper,'front')):''
  }):[],[book,locale])
  const starters=book ? [
    {name:t('Field guide','Guide pratique'), group:'guides'},
    {name:t('Collected essays','Recueil d’essais'), group:'editions'},
    ...bookStarters.map(s=>({name:s.name[fr?1:0], group:s.category})),
  ] : [
    {name:t('Feature story','Reportage'), group:'stories'},
    {name:t('How-to article','Tutoriel'), group:'guides'},
    {name:t('Interview','Entretien'), group:'stories'},
    {name:t('Project update','Point sur le projet'), group:'updates'},
  ]
  const groups: [string,string][] = book
    ? [['guides',t('Guides','Guides')], ['policies',t('Policies','Règlements')], ['editions',t('Collections','Recueils')]]
    : [['stories',t('Stories','Récits')], ['guides',t('Guides','Guides')], ['updates',t('Updates','Actualités')]]
  // Retain the original starter number when only part of the gallery is shown.
  const visible=starters.map((item,n)=>({...item,n})).filter(({name,group})=>
    (category==='all' || group===category) &&
    name.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()))
  const filtered=rows.filter(r=>r.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  if(hideGallery)return <>{header(writable ? {label:title,open:()=>open({template:0})}:undefined)}{pick&&<Board {...props} kind={kind} initial={pick} locale={locale} close={()=>open(undefined)}/>}</>
  return <section className="ss-writing">
    {header(writable ? {label:title,open:()=>open({template:0})}:undefined)}
    {writable&&<>
      <GalleryBar title={book?t('Book templates','Modèles de livres'):t('Article templates','Modèles d’articles')}
        search={{label:t('Search templates','Rechercher un modèle'),term,set:search}}>
        <GalleryFilter label={t('Category','Catégorie')} value={category} set={filter}
          options={ [['all',t('All categories','Toutes les catégories')],...groups] }/>
        <label className="sv-language">
          <Languages size={16}/>
          <select aria-label={t('Writing language','Langue de rédaction')} value={locale} onChange={e=>language(e.target.value as 'en'|'fr')}>
            <option value="en">English</option><option value="fr">Français</option>
          </select>
        </label>
      </GalleryBar>
      <div className="wr-templates" data-books={book}>
        {visible.map(({name,n})=>{
          const i=n+1
          return <button type="button" key={i} aria-label={name} onClick={()=>open({template:i})}>
            <div className="wr-cover" data-art={!!fronts[i-3]} data-look={i} data-book={book} aria-hidden="true">
              {fronts[i-3]?<img alt="" src={fronts[i-3]}/>:<><small>{book?t('CHAPTER 01','CHAPITRE 01'):'JOURNAL'}</small>
              <b>{name}</b><i/><i/></>}
            </div>
            <strong>{name}<ChevronRight size={16}/></strong>
          </button>
        })}
        {!visible.length &&
          <GalleryReset fr={fr} clear={()=>{search('');filter('all')}}/>}
      </div>
    </>}
    <div className="wr-title">
      <h2>{book?t('Your books','Vos livres'):t('Your articles','Vos articles')}</h2>
      {(rows.length>0||query)&&<input type="search" placeholder={t('Search titles','Rechercher un titre')} aria-label={t('Search titles','Rechercher un titre')}
        value={query} onChange={e=>find(e.target.value)} />}
      <button className="sb" onClick={()=>open({})}><FolderOpen size={15}/>{writable?t('Browse & import','Parcourir et importer'):t('Browse','Parcourir')}</button>
    </div>
    {failure?<div className="wr-note" role="alert">
      {t('Unable to open this workspace.','Impossible d’ouvrir cet espace.')}
      <button className="sb" onClick={()=>retry(n=>n+1)}><RotateCcw size={14}/>{t('Retry','Réessayer')}</button>
    </div>:
      !filtered.length?<div className="wr-note" role="status">
        {query?<>{t('No matching titles.','Aucun résultat.')}
          <button className="sb" onClick={()=>find('')}>{t('Clear search','Effacer la recherche')}</button></>:
          writable?t('Choose a template above or import a draft. Saved work appears here.',
            'Choisissez un modèle ou importez un brouillon. Vos textes enregistrés apparaîtront ici.'):
            t('No saved documents in this workspace.','Aucun document dans cet espace.')}
      </div>:
      filtered.map(row=><button type="button" className="wr-entry" key={row.id} onClick={()=>open({row:row.id})}>
        {book?<BookOpen/>:<FileText/>}<strong>{row.title||t('Untitled','Sans titre')}</strong>
        <small>{row.locale?.toUpperCase()} · r{row.revision}</small>
        <time>{new Date(row.updated).toLocaleDateString(fr?'fr-FR':'en-GB')}</time><ChevronRight/>
      </button>)}
    {pick&&<Board {...props} kind={kind} initial={pick} locale={locale} close={()=>open(undefined)}/>}
  </section>
}
