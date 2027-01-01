import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { ListTree, RefreshCw } from 'lucide-react'
import { type Article } from './articlePlan'
import { bookStructure, defaultContents, defaultLayout, type BookLayout, type ContentsOptions } from './bookDesign'
import { contentsTitles, matterGroupStarts } from './bookPages'
import { bookCoverSVG, coverSize } from './bookCover'
import './bookContents.css'

type Props = {
  book: Article
  fr: boolean
  inspector?: HTMLDivElement | null
  outline?: HTMLDivElement | null
  choose: (index: number) => void
  update: (next: BookLayout) => void
}

export function BookContents({book,fr,inspector,outline,choose,update}:Props) {
  const t=(en:string,french:string)=>fr?french:en
  const layout=book.layout||defaultLayout
  const value=layout.contents||defaultContents
  const focus=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{focus.current?.focus()},[])
  const lines=bookStructure(book.blocks,book.locale==='fr',layout)
  const groupStarts=matterGroupStarts(book.blocks,lines,value)
  const entries=book.blocks.flatMap((b,i)=>contentsTitles(b,i,lines,value,groupStarts).map(title=>({i,title,folio:lines[i].folio})))
  const issue=!entries.length||book.blocks.some(b=>b.kind==='h2'&&!b.text.trim())
  const picture=useMemo(()=>layout.cover?
    'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(bookCoverSVG(layout.cover,book.title,layout.author,layout.paper,'front')):
    book.blocks.find(b=>b.kind==='image'&&b.src)?.src,[layout.cover,book.title,layout.author,layout.paper,book.blocks])
  const paper=coverSize(layout.paper||'A4',0)
  const title=value.title.trim()||((book.locale||t('en','fr'))==='fr'?'Sommaire':'Contents')
  function change(values:Partial<ContentsOptions>) {
    update({...layout,contents:{...value,...values}})
  }
  const choice=(key:'include'|'list'|'font'|'leader',label:string,options:Record<string,string>)=>
    <label>{label}<select aria-label={label} value={value[key]} onChange={e=>change({[key]:e.target.value})}>
      {Object.entries(options).map(([id,text])=><option key={id} value={id}>{text}</option>)}
    </select></label>
  const checkbox=(key:'front'|'numbers'|'links'|'matterGroups',label:string)=>
    <label><input type="checkbox" checked={!!value[key]} onChange={e=>change({[key]:e.target.checked})}/>{label}</label>
  return <>
    {outline&&createPortal(<nav className="wr-contents-navigation" aria-label={t('Contents navigation','Navigation du sommaire')}>
      <div aria-current="page"><ListTree size={15} aria-hidden/><strong>{t('Contents','Sommaire')}</strong></div>
      <small>{t('Open in manuscript','Ouvrir dans le manuscrit')}</small>
      {entries.length ? entries.map(({i,title,folio},index)=>
        <button key={i+'-'+index} type="button" aria-label={t('Open ','Ouvrir ')+title} onClick={()=>choose(i)}>
          <span>{title}</span>{value.numbers&&<small>{folio}</small>}
        </button>):
        <p role="status">{t('No chapter titles yet.','Aucun titre de chapitre.')}</p>}
    </nav>,outline)}
    {inspector&&createPortal(<div className="wr-index-settings">
      <strong>{t('Navigation','Navigation')}</strong>
      <label>{t('Contents title','Titre du sommaire')}
        <input value={value.title} maxLength={100} placeholder={title}
          onChange={e=>change({title:e.target.value.replace(/\p{Cc}/gu,'')})}/>
      </label>
      {choice('include',t('Include','Inclure'),{
        pages:t('Chapter and page titles','Titres des chapitres et pages'),
        chapters:t('Chapter titles','Titres de chapitre'),
        sections:t('Include subheadings','Inclure les sous-titres'),
      })}
      {checkbox('numbers',t('Show page numbers','Afficher les numéros de page'))}
      {checkbox('links',t('Link chapter titles','Lier les titres de chapitre'))}
      {checkbox('front',t('Include front matter','Inclure les pages liminaires'))}
      {checkbox('matterGroups',t('Include named matter groups','Inclure les groupes des pages liminaires et annexes'))}
      {value.matterGroups&&<small>{t('Group names become contents links, not body text. EPUB follows the selected headings without fixed folios.','Les groupes deviennent des liens du sommaire, pas du texte du livre. L’EPUB suit les titres choisis sans folios fixes.')}</small>}
      {!layout.toc&&<button type="button" disabled={issue} onClick={()=>update({...layout,toc:true})}>
        <RefreshCw size={14}/>{t('Include contents in book','Inclure le sommaire dans le livre')}
      </button>}
      <small role="status">{issue?t('Add a title to each chapter.','Ajoutez un titre à chaque chapitre.'):
        layout.toc?t('Contents up to date. Page numbers follow editorial page breaks.','Sommaire à jour. La numérotation suit les sauts de page du livre.'):
        t('Include this contents page in the book when ready.','Incluez cette page de sommaire dans le livre lorsqu’elle est prête.')}</small>
      <strong>{t('Appearance','Apparence')}</strong>
      {choice('list',t('List style','Style de liste'),{plain:t('Plain','Simple'),numbered:t('Numbered list','Liste numérotée')})}
      {choice('font',t('Text style','Style du texte'),{serif:t('Serif','Avec empattements'),sans:t('Sans serif','Sans empattements')})}
      {choice('leader',t('Leader','Points de suite'),{none:t('None','Aucun'),dots:t('Dots','Points'),rule:t('Line','Trait')})}
    </div>,inspector)}
    <section tabIndex={-1} ref={focus} className="wr-index" style={{'--contents-sheet-ratio':paper.trim+'/'+paper.height} as CSSProperties} aria-label={t('Contents spread','Double page du sommaire')}>
      <div className="wr-index-left">
        {picture?<img alt={book.title} src={picture}/>:<strong>{book.title}</strong>}
      </div>
      <div className="wr-contents" data-font={value.font} data-leader={value.leader}>
        <small>{book.title}</small>
        <h2>{title}</h2>
        {entries.map(({i,title,folio},index)=>{
          const label=<>
            {value.list==='numbered'&&<em>{String(index+1).padStart(2,'0')}</em>}
            <span>{title}</span>
            {value.numbers&&<><i/><b>{folio}</b></>}
          </>
          return value.links?
            <button type="button" key={i+'-'+index} onClick={()=>choose(i)}>{label}</button>:
            <div key={i+'-'+index}>{label}</div>
        })}
      </div>
    </section>
  </>
}
