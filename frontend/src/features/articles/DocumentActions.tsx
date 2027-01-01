import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Trash2, X } from 'lucide-react'
import { labels } from './ArticleElements'
import { folio, partNames } from './bookDesign.ts'
import type { Block } from './articleText.ts'
import { arrange, chapterPageRange, moveChapter, editGroup, groupLayers, groupSpan, matters, pagePositions, partRange, type Matter, type Sheet, type SheetInfo, type Update } from './documentPages.ts'

type Base = {fr:boolean;close:()=>void;apply:(update:Update|undefined)=>void}
function Actions({title,close,fr,children}:Pick<Base,'close'|'fr'>&{title:string; children:ReactNode}) {
  const node=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const el=node.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={node} className="wr-actions" aria-label={title}
    onKeyDown={e=>e.stopPropagation()}
    onCancel={e=>{e.preventDefault();e.stopPropagation();close()}}>
    <header><h3>{title}</h3><button type="button" aria-label={fr?'Fermer':'Close'} onClick={close}><X size={16}/></button></header>
    {children}
  </dialog>
}

export function ChapterActions({blocks,pages,id,fr,close,apply}:Base&{
  blocks:Block[]; pages:SheetInfo[]; id:string
}) {
  const t=(en:string,french:string)=>fr?french:en
  const heading=blocks.find(b=>b.id===id)
  const range=chapterPageRange(pages,id)
  const earlier=moveChapter(blocks,pages,id,-1),later=moveChapter(blocks,pages,id,1)
  const title=heading?.text.trim()||t('Untitled chapter','Chapitre sans titre')
  return <Actions title={t('Chapter order','Ordre du chapitre')} fr={fr} close={close}>
    <p><strong>{title}</strong>{range&&<> · {range.end-range.start+1} {range.end===range.start?t('page','page'):t('pages','pages')}</>}</p>
    <p>{t('Move this chapter together with its pages, sections and blocks. Page numbering and the table of contents follow the new order.',
      'Déplacez ce chapitre avec ses pages, sections et blocs. La pagination et le sommaire suivent le nouvel ordre.')}</p>
    <small>{!range?t('This chapter shares a page with other material. Begin it on its own page before moving it.',
      'Ce chapitre partage une page avec d’autres éléments. Commencez-le sur une nouvelle page avant de le déplacer.'):
      t('Only complete neighbouring chapters in the same part can be exchanged. You can undo the move.',
        'Seuls les chapitres voisins complets de la même partie peuvent être échangés. Le déplacement peut être annulé.')}</small>
    <footer>
      <button type="button" disabled={!earlier} onClick={()=>apply(earlier)}><ArrowUp size={15}/>{t('Move chapter earlier','Monter le chapitre')}</button>
      <button type="button" disabled={!later} onClick={()=>apply(later)}><ArrowDown size={15}/>{t('Move chapter later','Descendre le chapitre')}</button>
    </footer>
  </Actions>
}

function Boundaries({page,kind,active,fr,remove}:{
  page:SheetInfo;kind:'h2'|'h3';active:number;fr:boolean;remove:(id:string)=>void
}){
  const t=(a:string,b:string)=>fr?b:a
  const chapter=kind==='h2'
  const inherited=chapter?page.heading:page.subheading
  const entries=page.body.filter(v=>v.block.kind===kind)
  if(inherited&&!entries.includes(inherited))entries.unshift(inherited)
  const nearest=entries.filter(v=>v.index<=active).at(-1)||entries[0]
  const [id,choose]=useState(nearest?.block.id)
  if(!entries.length)return null
  const label=chapter?t('Chapter','Chapitre'):'Section'
  const title=entries[0].block.text||label
  return <div>
    {entries.length>1?<select aria-label={chapter?t('Chapter to remove','Chapitre à retirer'):t('Section to remove','Section à retirer')}
      value={id} onChange={e=>choose(e.target.value)}>
      {entries.map(({block:b},i)=><option key={b.id} value={b.id}>{i+1} · {(b.text||label).slice(0,72)}</option>)}
    </select>:<span title={title}>{title}</span>}
    <button type="button" onClick={()=>remove(id)}>
      {chapter?t('Remove chapter','Retirer le chapitre'):t('Remove section','Retirer la section')}</button>
  </div>
}

// These are editable page labels. Choosing one never rewrites a heading or
// replaces blocks on an imported page.
const titleChoices = {
  front:[
    ['Title page','Page de titre'], ['Copyright','Mentions légales'], ['Dedication','Dédicace'],
    ['Acknowledgements','Remerciements'], ['Foreword','Avant-propos'], ['Preface','Préface'],
    ['Introduction','Introduction'], ['List of figures','Liste des figures'], ['List of tables','Liste des tableaux'],
  ],
  back:[
    ['Afterword','Postface'], ['Appendix','Annexe'], ['Notes','Notes'], ['Glossary','Glossaire'],
    ['References','Références'], ['Bibliography','Bibliographie'], ['Index','Index'],
    ['Acknowledgements','Remerciements'], ['About the author','À propos de l’auteur'], ['Colophon','Colophon'],
  ],
}

export function PageActions({pages,current,active,book,fr,close,apply}:Base&{
  pages:SheetInfo[];current:number;active:number;book?:boolean
}) {
  const t=(a:string,b:string)=>fr?b:a
  const page=pages[current]
  const [part,locate]=useState(page.part)
  const [title,rename]=useState(page.body[0]?.block.print?.pageTitle||'')
  const [partName,name]=useState(page.division)
  const division=partName
  const [wholePart,setWholePart]=useState(false)
  const {start,end}=partRange(pages,current)
  const count=end-start+1
  const [to,move]=useState(current)
  const [deleting,remove]=useState(false)
  const rank=(key:Matter)=>matters.indexOf(key)
  const {low,high,others}=pagePositions(pages,current,part,division,!!book,wholePart)
  const before=others.filter(p=>rank(p.part)<rank(part)).length
  const mainPages=others.filter(p=>p.part==='body').length
  const last=pages.length===1
  const removeTitle=last?t('Clear page','Vider la page'):t('Delete page','Supprimer la page')
  const position=Math.min(high,Math.max(low,to))
  function choose(next:Matter) {
    locate(next)
    if(next!==part)name(next===page.part?page.division:'')
    setWholePart(false)
    // Changing matter always moves a single page, even if the previous
    // selection was a whole part. Compute the destination after that reset.
    move(next===page.part?current:pages.filter((p,i)=>i!==current&&rank(p.part)<=rank(next)).length)
  }
  const existing=[...new Set(others.filter(p=>p.part===part&&p.division).map(p=>p.division))]
  const update=(action:Parameters<typeof arrange>[2])=>apply(arrange(pages,current,action,!!book))
  return <Actions title={deleting?removeTitle+' '+page.folio+(fr?' ?':'?'):'Page '+page.folio} fr={fr} close={close}>
    {deleting?<><p>{page.title||t('Untitled page','Page sans titre')}</p>
      <p>{fr?'Les éléments de cette page seront également supprimés. Vous pourrez annuler cette action.':
        'This removes all blocks on this page. You can undo this change.'}</p>
      <footer><button type="button" onClick={()=>remove(false)}>{t('Cancel','Annuler')}</button>
        <button type="button" className="wr-confirm" onClick={()=>update({kind:last?'clear':'remove'})}>{removeTitle}</button>
      </footer></>:<>
      <form onSubmit={e=>{e.preventDefault();update({kind:'position',to:position,part,title,division:part==='body'?division:'',matterGroup:part!=='body'?division:undefined,wholePart})}}>
        {book&&<>
          <label>{t('Book matter','Emplacement dans le livre')}
            <select data-access="action.articles.book_matter" value={part} onChange={e=>choose(e.target.value as Matter)}>
              {matters.map(v=><option key={v} value={v}>{partNames[v][fr?1:0]}</option>)}
            </select>
          </label>
          <div className="wr-page-title">
            <div>
              <label htmlFor="wr-title">{t('Page title','Titre de page')}</label>
              {part!=='body'&&<select data-access="action.articles.standard_page_title" aria-label={t('Standard page title','Titre de page prédéfini')}
                value="" onChange={e=>rename(e.target.value)}>
                <option value="" disabled>{t('Use a standard title','Titre prédéfini')}</option>
                {titleChoices[part].map(([en,f])=><option key={en} value={t(en,f)}>{t(en,f)}</option>)}
              </select>}
            </div>
            <input id="wr-title" placeholder={page.title||t('Use the first heading','Reprendre le premier titre')}
              maxLength={100} value={title} onChange={e=>rename(e.target.value)}/>
          </div>
          {<>
            <label>{part==='body'?t('Part name','Nom de la partie'):t('Group name','Nom du groupe')}
              <input data-access="action.articles.part_name" list="wr-part-choice" maxLength={100} placeholder={part==='body'?t('Add a part or choose an existing one','Créer ou choisir une partie'):t('Add a group or choose an existing one','Créer ou choisir un groupe')}
                value={division} onChange={e=>name(e.target.value)}/>
            </label>
            <datalist id="wr-part-choice">{existing.map(v=><option key={v} value={v}/>)}</datalist>
            {count>1&&part===page.part&&<label className="wr-scope">
              <input type="checkbox" checked={wholePart} onChange={e=>{
                setWholePart(e.target.checked)
                move(e.target.checked?start:current)
              }}/>
              {part==='body'?(fr?'Modifier la partie pour les '+count+' pages':'Apply part changes to all '+count+' pages'):(fr?'Modifier le groupe pour les '+count+' pages':'Apply group changes to all '+count+' pages')}
            </label>}
            {division&&<button type="button" className="wr-text-action" onClick={()=>name('')}>
              {part==='body'?(wholePart?t('Remove part','Retirer la partie'):t('Remove page from part','Retirer la page de la partie')):(wholePart?t('Remove group','Retirer le groupe'):t('Remove page from group','Retirer la page du groupe'))}</button>}
          </>}
        </>}
        <div className="wr-page-position">
          <label htmlFor="wr-position">{wholePart?(part==='body'?t('Part position','Position de la partie'):t('Group position','Position du groupe')):t('Page position','Position de la page')}</label>
          <span className="wr-position">
            <select id="wr-position" value={position} onChange={e=>move(+e.target.value)}>
              {Array.from({length:high-low+1},(_,n)=>{
                const i=low+n
                const neighbor=others[i-1]
                const after=neighbor?.part===part && (neighbor.title||neighbor.subheading?.block.text||neighbor.heading?.block.text)
                const number=book?folio(part,i-before,mainPages):i+1
                return <option key={i} value={i}>
                  Page {number}{after?(fr?' · Après ':' · After ')+after.slice(0,36):''}
                </option>
              })}
            </select>
            <button type="button" aria-label={wholePart?(part==='body'?t('Move part up','Monter la partie'):t('Move group up','Monter le groupe')):t('Move page up','Monter la page')} onClick={()=>move(position-1)} disabled={position<=low}><ArrowUp size={15}/></button>
            <button type="button" aria-label={wholePart?(part==='body'?t('Move part down','Descendre la partie'):t('Move group down','Descendre le groupe')):t('Move page down','Descendre la page')} onClick={()=>move(position+1)} disabled={position>=high}><ArrowDown size={15}/></button>
          </span>
        </div>
        <footer>
          <button type="button" className="ar-danger" onClick={()=>remove(true)}>
            <Trash2 size={14}/>{removeTitle}</button>
          <button type="submit" className="ar-primary">{t('Apply','Appliquer')}</button>
        </footer>
      </form>
      {book&&part==='body'&&(page.heading||page.subheading)&&<div className="wr-boundaries">
        <strong>{t('Chapters and sections','Chapitres et sections')}</strong>
        {(['h2','h3'] as const).map(kind=><Boundaries key={kind} page={page} kind={kind} active={active}
          fr={fr} remove={id=>update({kind:'demote',id})}/>)}
        {(page.heading||page.subheading)&&<small>{t('Removing a heading keeps its text as a paragraph.','Le titre retiré devient un paragraphe.')}</small>}
      </div>}
    </>}
  </Actions>
}

export function GroupActions({blocks,sheet,index,depth,fr,close,apply}:Base&{
  blocks:Block[];sheet:Sheet;index:number;depth?:number
}) {
  const t=(a:string,b:string)=>fr?b:a
  const group=depth===undefined?undefined:blocks[index].groups?.[depth]
  const [name,rename]=useState(group?.name||'')
  const [start,from]=useState(index)
  const [end,to]=useState(sheet.find(v=>v.index===index+1)?.index||index)
  const options=sheet.map(({block:b,index:i},k)=><option key={b.id} value={i}>
    {k+1} · {(b.text||b.alt||labels[b.kind][fr?1:0]).slice(0,44)}
  </option>)
  const span=groupSpan(sheet,start,end)
  const full=span?.full
  const edit=(action:'remove'|'rename'|'up'|'down')=>editGroup(blocks,sheet,index,depth!,action,name)
  return <Actions title={group?t('Edit group','Modifier le groupe'):t('Group layers','Grouper les éléments')} fr={fr} close={close}>
    <form onSubmit={e=>{
      e.preventDefault()
      apply(group?edit('rename'):groupLayers(blocks,sheet,start,end,name))
    }}>
      <label>{t('Group name','Nom du groupe')}
        <input required maxLength={60} value={name} onChange={e=>rename(e.target.value)}/>
      </label>
      {group?<div className="wr-position">
        <button data-access="action.articles.move_up" type="button" disabled={!edit('up')} onClick={()=>apply(edit('up'))}><ArrowUp size={14}/>{t('Move up','Monter')}</button>
        <button data-access="action.articles.move_down" type="button" disabled={!edit('down')} onClick={()=>apply(edit('down'))}><ArrowDown size={14}/>{t('Move down','Descendre')}</button>
      </div>:<>
        <label>{t('From layer','Du premier élément')}
          <select data-access="action.articles.from_layer" value={start} onChange={e=>{from(+e.target.value);to(Math.max(end,+e.target.value))}}>{options}</select>
        </label>
        <label>{t('Through layer','Au dernier élément')}
          <select data-access="action.articles.through_layer" value={end} onChange={e=>{to(+e.target.value);from(Math.min(start,+e.target.value))}}>{options}</select>
        </label>
        {span?.expanded&&<small role="status">{fr?
          'Groupes entiers inclus, éléments '+(span.lo+1)+' à '+(span.hi+1)+'.':
          'Includes complete groups, layers '+(span.lo+1)+' to '+(span.hi+1)+'.'}</small>}
        {full&&<small role="alert">{t('Up to four group levels.','Quatre niveaux de groupes maximum.')}</small>}
      </>}
      <footer>
        {group?<button type="button" onClick={()=>apply(edit('remove'))}>{t('Ungroup','Dissocier')}</button>:
          <button type="button" onClick={close}>{t('Cancel','Annuler')}</button>}
        <button type="submit" className="ar-primary" disabled={!name.trim()||(!group&&full)}>{group?t('Apply','Appliquer'):t('Group','Grouper')}</button>
      </footer>
    </form>
  </Actions>
}
