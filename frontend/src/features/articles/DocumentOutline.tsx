import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown, ArrowUp, Bookmark, ChevronDown, ChevronRight, ChevronUp, ChevronsDownUp,
  ChevronsUpDown, Files, ListTree, Plus, Search, Text, X,
} from 'lucide-react'
import { plain } from '../../editor/SidePanels'
import { labels } from './ArticleElements'
import { partNames, type bookStructure } from './bookDesign.ts'
import type { Block } from './articleText.ts'

type Structure = ReturnType<typeof bookStructure>
type Sheet = {index:number; block:Block}[]
type Branch = {key:string; title:string; i:number; children:Branch[]; part?:boolean}
type Props = {
  blocks:Block[]; structure:Structure; sheets:Sheet[]; active:number
  fr:boolean; book?:boolean; limit:number; contents?:()=>void
  jump:(index:number,page?:boolean)=>void; move:(to:number)=>void; chapter:()=>void; page:()=>void
}

// Stable IDs, rather than array indices, preserve which chapters are folded
// after an insertion or a move. Build only one path per block.
function outline(blocks:Block[],structure:Structure,fr:boolean,book?:boolean) {
  const roots:Branch[]=[], branches:string[]=[], ancestors:string[][]=[]
  let part:Branch|undefined, chapter:Branch|undefined, section:Branch|undefined
  blocks.forEach((b,i)=>{
    const info=structure[i]
    if(book&&(!part||info.starts)) {
      part={key:'part-'+b.id,title:partNames[info.part][fr?1:0],i,part:true,children:[]}
      roots.push(part)
      branches.push(part.key)
      chapter=section=undefined
    }
    const title=b.text.trim()||b.alt||labels[b.kind][fr?1:0]
    const row={key:b.id,title,i,children:[]}
    if(b.kind==='h2')chapter=section=undefined
    if(b.kind==='h3')section=undefined
    ancestors.push([part,chapter,section].flatMap(n=>n?[n.key]:[]))
    const group=section||chapter||part
    if(group)group.children.push(row)
    else roots.push(row)
    if(b.kind==='h2')chapter=row
    if(b.kind==='h3')section=row
    if(b.kind==='h2'||b.kind==='h3')branches.push(b.id)
  })
  return {roots,branches,ancestors}
}
function reveal(container:HTMLElement|null) {
  if(!container)return
  const selected=container.querySelector<HTMLElement>('[aria-pressed=true]')
  if(!selected)return
  const view=container.getBoundingClientRect(), row=selected.getBoundingClientRect()
  if(row.bottom>view.bottom) container.scrollTop+=row.bottom-view.bottom
  else if(row.top<view.top) container.scrollTop-=view.top-row.top
}

export function DocumentOutline({blocks,structure,sheets,active,fr,book,limit,contents,jump,move,chapter,page}:Props) {
  const t=(en:string,f:string)=>fr?f:en
  const [search,find]=useState('')
  const pages=useRef<HTMLDivElement>(null)
  const tree=useRef<HTMLElement>(null)
  const model=useMemo(()=>outline(blocks,structure,fr,book),[blocks,structure,fr,book])
  const [folded,fold]=useState(()=>new Set(
    blocks.length<9 ? [] : model.branches.filter(id=>!id.startsWith('part-')&&!model.ancestors[active]?.includes(id))))
  const [pagesOpen,showPages]=useState(true)
  const current=Math.max(0,sheets.findIndex(s=>s.some(v=>v.index===active)))
  const term=plain(search.trim())
  const results=term?blocks.flatMap((b,i)=>{
    const title=b.text.trim()||b.alt||labels[b.kind][fr?1:0]
    if(!plain([title,b.alt,b.print?.bookmark,structure[i]?.label,labels[b.kind][fr?1:0]].join(' ')).includes(term))return []
    return [{key:b.id,title,i,children:[]}]
  }):model.roots
  function toggle(key:string) {
    fold(previous=>{
      const next=new Set(previous)
      if(next.has(key))next.delete(key)
      else next.add(key)
      return next
    })
  }
  const selected=blocks[active]?.id
  const path=[...(model.ancestors[active]||[]),selected].filter(Boolean).join('/')
  useLayoutEffect(()=>{
    if(path)fold(previous=>{
      if(!path.split('/').some(id=>previous.has(id)))return previous
      const next=new Set(previous)
      path.split('/').forEach(id=>next.delete(id))
      return next
    })
  },[selected,path])
  useLayoutEffect(()=>{reveal(tree.current)},[active,selected,term,folded])
  useLayoutEffect(()=>{reveal(pages.current)},[current,pagesOpen])
  // The two lists can change size independently when an inspector opens,
  // the page list folds, or the workspace switches to its compact layout.
  useLayoutEffect(()=>{
    const resize=new ResizeObserver(entries=>{
      for(const entry of entries)reveal(entry.target as HTMLElement)
      // In compact layouts the navigator sits above the paper. Keep
      // the selected passage in the strip of paper below the panel.
      if(!tree.current?.clientHeight||!matchMedia('(max-width:1100px)').matches)return
      const panel=tree.current.closest<HTMLElement>('#wr-tree')
      const surface=panel?.closest<HTMLElement>('.ar-scroll')
      const block=surface?.querySelector<HTMLElement>('.ab-block[data-active=true]')
      if(panel&&surface&&block){
        const top=block.getBoundingClientRect().top
        const bottom=panel.getBoundingClientRect().bottom
        if(top<bottom||top>surface.getBoundingClientRect().bottom-32)
          surface.scrollTop+=top-bottom-36
      }
    })
    if(pages.current)resize.observe(pages.current)
    if(tree.current)resize.observe(tree.current)
    return ()=>resize.disconnect()
  },[pagesOpen,book,sheets.length>1])
  const gotoPage=(n:number)=>{
    const first=sheets[n]?.[0]
    if(first)jump(first.index,true)
    else if(n===sheets.length-1)jump(blocks.length)
  }
  const rows=(nodes:Branch[],depth=0):ReactNode=>nodes.map(({i,key,title,children,part})=>{
    const expanded=!folded.has(key)
    const b=blocks[i],info=structure[i]
    const activeParent=!expanded&&model.ancestors[active]?.includes(key)
    const name=title.slice(0,120)
    const HeadingIcon=expanded?ChevronDown:ChevronRight
    const open=t('Expand ','Développer '), close=t('Collapse ','Réduire ')
    return <div className="wr-node" key={key}>
      <div className="wr-node-row" data-part={part} data-heading={b.kind==='h2'||b.kind==='h3'}
        data-parent={activeParent} style={{paddingInlineStart:depth*13+4}}>
        {part?<button type="button" className="wr-part-toggle" aria-expanded={expanded} onClick={()=>toggle(key)}>
          <HeadingIcon size={14}/><span>{name}</span><small>{children.length}</small>
        </button>:<>
          {children.length?<button type="button" className="wr-fold" aria-label={(expanded?close:open)+name}
            aria-expanded={expanded} onClick={()=>toggle(key)}><HeadingIcon size={14}/></button>:
            <span className="wr-indent" aria-hidden="true">{b.print?.bookmark?<Bookmark size={13}/>:<Text size={11}/>}</span>}
          <button type="button" className="wr-node-link" aria-pressed={active===i} data-kind={b.kind}
            onClick={()=>jump(i)} title={name}>
            {info?.label&&<small>{info.label}</small>}
            <span>{name}</span>
          </button>
        </>}
      </div>
      {expanded&&children.length>0&&rows(children,depth+1)}
    </div>
  })
  const anyOpen=model.branches.some(id=>!folded.has(id))
  return <div className="wr-index">
    {(book||sheets.length>1)&&<section className="wr-pages">
      <header>
        <button type="button" aria-expanded={pagesOpen} className="wr-pages-title" onClick={()=>showPages(!pagesOpen)}>
          <Files size={15}/>Pages <small>{current+1} / {sheets.length}</small>
        </button>
        <button type="button" aria-label={t('Previous page','Page précédente')} disabled={current===0}
          onClick={()=>gotoPage(current-1)}><ChevronUp size={15}/></button>
        <button type="button" aria-label={t('Next page','Page suivante')} disabled={current+1>=sheets.length}
          onClick={()=>gotoPage(current+1)}><ChevronDown size={15}/></button>
        <button type="button" aria-label={t('Add page','Ajouter une page')} disabled={blocks.length>limit-2}
          onClick={page}><Plus size={15}/></button>
      </header>
      {pagesOpen&&<div className="wr-page-list" ref={pages}>
        {sheets.map((sheet,i)=>{
          const b=sheet.find(v=>v.block.kind==='h2'||v.block.kind==='h3')?.block ||
            sheet.find(v=>v.block.text||v.block.alt)?.block
          const title=(b?.text?.trim()||b?.alt||t('Untitled page','Page sans titre')).slice(0,120)
          return <button key={i} type="button" aria-pressed={current===i} title={title}
            aria-label={'Page '+(i+1)+' · '+title} onClick={()=>gotoPage(i)}>
            <small>{i+1}</small><span>{title}</span>
          </button>
        })}
      </div>}
    </section>}
    <div className="wr-structure-head">
      <strong><ListTree size={15}/>{book?t('Structure','Structure'):t('Outline','Plan')}</strong>
      {book&&<button type="button" disabled={blocks.length>limit-3} onClick={()=>{find('');chapter()}}>
        <Plus size={14}/>{t('Add chapter','Ajouter un chapitre')}
      </button>}
    </div>
    <div className="wr-index-search">
      <div className="wr-search"><Search size={14}/><input type="search" aria-label={t('Search blocks','Rechercher un bloc')}
        placeholder={t('Search blocks','Rechercher un bloc')} value={search} onChange={e=>find(e.target.value)}/></div>
      {!term&&model.branches.length>0&&<button type="button" aria-label={anyOpen?t('Collapse all','Tout réduire'):t('Expand all','Tout développer')}
        title={anyOpen?t('Collapse all','Tout réduire'):t('Expand all','Tout développer')}
        onClick={()=>fold(new Set(anyOpen?model.branches:[]))}>
        {anyOpen?<ChevronsDownUp size={15}/>:<ChevronsUpDown size={15}/>}
      </button>}
    </div>
    <nav ref={tree} aria-label={t('Document outline','Plan du document')}>
      {term&&!results.length&&<div className="wr-empty" role="status">
        {t('No matching blocks.','Aucun bloc trouvé.')}
        <button type="button" onClick={()=>find('')}><X size={14}/>{t('Clear search','Effacer la recherche')}</button>
      </div>}
      {contents&&!term&&<button type="button" className="wr-toc" onClick={contents}>
        <ListTree size={14}/>{t('Table of contents','Sommaire')}
      </button>}
      {rows(results)}
    </nav>
    {blocks.length>0&&<div className="wr-shift">
      <button type="button" aria-label={t('Move selection up','Monter la sélection')}
        disabled={active===0} onClick={()=>move(active-1)}><ArrowUp size={15}/></button>
      <button type="button" aria-label={t('Move selection down','Descendre la sélection')}
        disabled={active+1===blocks.length} onClick={()=>move(active+1)}><ArrowDown size={15}/></button>
      <small>{t('Block','Bloc')} {active+1} / {blocks.length}</small>
    </div>}
  </div>
}
