import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Languages } from 'lucide-react'
import { GalleryFilter } from '../creation/CreationModes'
import { StarterGallery } from '../creation/StarterGallery'
import { usePolicy } from '../../app/Policy'
import { Board, type Props, type Pick, type Kind } from './Articles'
import { BookPreview } from './BookPreview'
import { articleBook } from './articleBook'
import { bookCoverSVG } from './bookCover'
import { writingDraft, writingStarters } from './writingStarters'
import type { Article } from './articlePlan'
import './writingGallery.css'

type Template = { n:number; name:string; group:string; draft:Article }

export function Thumbnail({item}:{item:Template}) {
  const {draft, name, n}=item
  const layout=draft.layout
  const cover=useMemo(()=>layout?.cover?'data:image/svg+xml;charset=utf-8,'+
    encodeURIComponent(bookCoverSVG(layout.cover,draft.title,layout.author,layout.paper,'front')):'',[draft,layout])
  if(cover)return <img className="wr-jacket" src={cover} alt={draft.title}/>
  const lead=draft.blocks[0]
  return <div className="wr-sample" data-style={n} lang={draft.locale}>
    <div>
      <div className="wr-kicker">{name}</div>
      <div className="wr-heading">{draft.title}</div>
      <div className="wr-deck">{draft.excerpt}</div>
      <div className="wr-lead" data-kind={lead.kind}>{lead.text}</div>
    </div>
  </div>
}

export function ReadingCopy({draft,fr}:{draft:Article;fr:boolean}) {
  return <div className="wr-reading">
    {draft.kind==='book'?<BookPreview a={draft} fr={fr}/>:
      <iframe title={fr?'Aperçu de l’article':'Article preview'} sandbox="" srcDoc={articleBook(draft,fr)}/>}
  </div>
}

export function WritingGallery({kind,defaultLocale,header,hideGallery,...props}:Props & {
  hideGallery?:boolean;kind:Kind;defaultLocale?:'en'|'fr';header:(blank?:{label:string;open:()=>void})=>ReactNode
}) {
  const {fr}=props
  const {can}=usePolicy()
  const book=kind==='book'
  const writable=can('articles.write')||can('jobs.write')
  const [pick,open]=useState<Pick>()
  const [term,search]=useState('')
  const [category,filter]=useState('all')
  const [locale,language]=useState(defaultLocale??(fr?'fr':'en'))
  const t=(en:string,f:string)=>fr?f:en
  const title=book?t('New book','Nouveau livre'):t('New article','Nouvel article')
  const groups: [string,string][] = book
    ? [['guides','Guides'], ['policies',t('Policies','Règlements')], ['editions',t('Collections','Recueils')]]
    : [['stories',t('Stories','Récits')], ['guides','Guides'], ['updates',t('Updates','Actualités')]]
  // Scope browsing to the bundled templates. Saved documents belong to My projects.
  const starters=useMemo(()=>hideGallery?[]:writingStarters[kind].map((item,n)=>({
    name:item.name[fr?1:0],group:item.category,n:n+1,draft:writingDraft(kind,'UTC',locale,n+1),
  })),[hideGallery,kind,fr,locale])
  const query=term.trim().toLocaleLowerCase()
  const visible=starters.filter(({name,group,draft})=>(category==='all'||group===category)&&
    (name+' '+draft.title).toLocaleLowerCase().includes(query))

  return <section className="ss-writing">
    {header(writable ? {label:title,open:()=>open({template:0})}:undefined)}
    {!hideGallery&&<StarterGallery
      title={book?t('Book templates','Modèles de livres'):t('Article templates','Modèles d’articles')}
      search={{label:t('Search templates','Rechercher un modèle'),term,set:search}}
      filters={<>
        <GalleryFilter label={t('Category','Catégorie')} value={category} set={filter}
          options={[['all',t('All categories','Toutes les catégories')],...groups]}/>
        <label className="sv-language">
          <Languages size={16}/>
          <select aria-label={t('Writing language','Langue de rédaction')} value={locale}
            onChange={e=>language(e.target.value as 'en'|'fr')}>
            <option value="en">English</option><option value="fr">Français</option>
          </select>
        </label>
      </>}
      clear={()=>{search('');filter('all')}}
      items={visible}
      identify={item=>String(item.n)}
      access={item=>'template.'+kind+'.'+item.n}
      name={item=>item.name}
      summary={({draft})=>draft.title}
      thumbnail={item=><Thumbnail item={item}/>}
      preview={(item,expanded)=>expanded
        ? <ReadingCopy key={item.draft.id} draft={item.draft} fr={fr}/>
        : <Thumbnail item={item}/>}
      details={({draft})=><small>
        {locale==='fr'?'Français':'English'} · {draft.layout&&draft.layout.paper+' · '}
        {draft.blocks.filter(b=>b.kind!=='pagebreak').length} {t('editable blocks','blocs modifiables')}
      </small>}
      actions={({n},close)=>writable?
        <button className="sb dark" type="button" data-access={'template.'+kind+'.'+n} onClick={()=>{close();open({template:n})}}>
          {t('Use template','Utiliser le modèle')} <ArrowRight size={16}/>
        </button>:<small>{t('Preview only','Aperçu uniquement')}</small>}
    />}
    {pick&&writable&&<Board {...props} kind={kind} initial={pick} locale={locale} close={()=>open(undefined)}/>}
  </section>
}
