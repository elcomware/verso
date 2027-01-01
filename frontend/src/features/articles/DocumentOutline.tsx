import {ProjectNotes} from './EditorialDetails'
import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  ArrowDown, ArrowUp, BookPlus, ChevronDown, ChevronRight, ChevronUp, ChevronsDownUp,
  ChevronsUpDown, FilePlus2, Folder, Group, Heading3, ListTree, MoreHorizontal, Plus, Search, X,
} from 'lucide-react'
import { OutlineSplitter, plain } from '../editor/SidePanels'
import { useOutlineSections } from '../editor/OutlineBar'
import { labels } from './ArticleElements'
import { blockIcons } from './BlockProperties'
import { partNames, type bookStructure } from './bookDesign.ts'
import type { Block } from './articleText.ts'
import { arrange, pageInfo, type Sheet, type Update } from './documentPages.ts'
import { ChapterActions, GroupActions, PageActions } from './DocumentActions'
import './documentOutline.css'

type Structure = ReturnType<typeof bookStructure>
type Leaf = {folio?:string;kind?:Block['kind'];label?:string}
type Branch = Leaf & {key:string; title:string; i:number; children:Branch[]; type?:string; depth?:number}
type Props = {
  blocks:Block[]; structure:Structure; sheets:Sheet[]; active:number
  fr:boolean; book?:boolean; readOnly?:boolean; pagesLabel?:string; limit:number; contents?:()=>void
  jump:(index:number,page?:boolean)=>void; move:(to:number)=>void; update:(edit:Update)=>void
  article?:{opening:()=>void; addSection:()=>void; intro:boolean}
  notes?:{value:string;change?:(value:string)=>void}
}
function branches() {
  const roots:Branch[]=[],path:Branch[]=[],keys:string[]=[],parents:Record<number,string[]>={}
  let last:string[]=[]
  function insert(parts:{id:string;title:string;type:string}[],i:number,title:string,key:string,leaf:Leaf){
    let depth=0
    while(depth<parts.length&&last[depth]===parts[depth].id)depth++
    path.length=depth
    for(let k=depth;k<parts.length;k++){
      const part=parts[k]
      const branch={key:part.type+'-'+part.id+'-'+key,title:part.title,type:part.type,i,children:[],depth:k}
      ;(path.at(-1)?.children||roots).push(branch)
      path.push(branch)
      keys.push(branch.key)
    }
    ;(path.at(-1)?.children||roots).push({key,i,title,children:[],...leaf})
    parents[i]=path.map(v=>v.key)
    last=parts.map(v=>v.id)
  }
  return {roots,keys,parents,insert}
}

type OutlineCommands={
  toggle:(key:string)=>void; jump:(i:number)=>void; gotoPage:(i:number)=>void
  group:(i:number,depth?:number)=>void; page:(i:number)=>void; chapter:(i:number)=>void
}
type TreeProps={
  model:ReturnType<typeof branches>; fr:boolean; page:boolean; selected:number; readOnly:boolean
  folded:Set<string>; actions:RefObject<OutlineCommands>
}

// Compare only visible metadata. Editing a paragraph in a large book usually
// changes one layer title and none of the page labels or their ancestry.
function sameTree(a:Branch[],b:Branch[]):boolean {
  return a.length===b.length && a.every((v,i)=>{
    const w=b[i]
    return v.key===w.key && v.i===w.i && v.title===w.title && v.type===w.type &&
      v.depth===w.depth && v.folio===w.folio && v.kind===w.kind && v.label===w.label &&
      sameTree(v.children,w.children)
  })
}

const OutlineTree=memo(function OutlineTree({model,fr,page,selected,folded,actions,readOnly}:TreeProps){
  const t=(en:string,f:string)=>fr?f:en
  const parents=model.parents[selected]||[]
  const rows=(nodes:Branch[],page:boolean,indent=0):ReactNode=>nodes.map(({i,key,title,children,type,depth,folio,kind,label:marker})=>{
    const expanded=!folded.has(key)
    const Caret=expanded?ChevronDown:ChevronRight
    const label=type==='chapter'?t('Chapter','Chapitre'):type==='section'?'Section':''
    const name=label?label+' · '+title:title
    const layer=type==='group'
    const Icon=blockIcons[kind??'paragraph']
    const parent=!expanded&&parents.includes(key)
    return <div className="wr-node" key={key}>
      <div className="wr-node-row" data-type={type} data-parent={parent} style={{paddingInlineStart:indent*10+5}}>
        {type?<><button type="button" className="wr-part-toggle" aria-expanded={expanded} title={name}
          aria-label={(expanded?t('Collapse ','Réduire '):t('Expand ','Développer '))+name}
          onClick={()=>actions.current.toggle(key)}><Caret size={13}/>{(layer||type==='matter-group')&&<Folder size={13}/>}
          <span>{name}</span>
        </button>{layer&&!readOnly&&<button type="button" className="wr-branch-action" aria-label={t('Edit group ','Modifier le groupe ')+name}
          onClick={()=>actions.current.group(i,depth)}><MoreHorizontal size={14}/></button>}
        {page&&type==='chapter'&&!readOnly&&<button type="button" className="wr-branch-action"
          aria-label={t('Chapter options ','Options du chapitre ')+title} title={t('Chapter options','Options du chapitre')}
          onClick={()=>actions.current.chapter(i)}><MoreHorizontal size={14}/></button>}</>:
        page?<><button className="wr-page-link" type="button" aria-pressed={selected===i} title={title}
          aria-label={'Page '+folio+' · '+title} onClick={()=>actions.current.gotoPage(i)}>
          <small>{folio}</small><span>{title}</span>
        </button>{!readOnly&&<button className="wr-branch-action" title={t('Page options','Options de page')}
          aria-label={t('Page options ','Options de page ')+folio} type="button"
          onClick={()=>actions.current.page(i)}><MoreHorizontal size={15}/></button>}</>:
        <button type="button" className="wr-node-link" aria-pressed={selected===i} data-kind={kind}
          onClick={()=>actions.current.jump(i)} title={name}>
          <Icon size={14}/>
          {marker&&<small>{marker}</small>}
          <span>{name}</span>
        </button>}
      </div>
      {expanded&&children.length>0&&rows(children,page,indent+1)}
    </div>
  })
  return rows(model.roots,page)
},(a,b)=>a.fr===b.fr&&a.readOnly===b.readOnly&&a.page===b.page&&a.selected===b.selected&&a.folded===b.folded&&
  a.actions===b.actions&&sameTree(a.model.roots,b.model.roots))

function reveal(container:HTMLElement|null) {
  if(!container)return
  const selected=container.querySelector<HTMLElement>('[aria-pressed=true]')
  if(!selected)return
  const view=container.getBoundingClientRect(),row=selected.getBoundingClientRect()
  if(row.bottom>view.bottom)container.scrollTop+=row.bottom-view.bottom
  else if(row.top<view.top)container.scrollTop-=view.top-row.top
}

export function DocumentOutline({blocks,structure,sheets,active,fr,book,limit,contents,jump,move,update,readOnly=false,pagesLabel='Pages',article,notes}:Props) {
  const t=(en:string,f:string)=>fr?f:en
  // Start an existing, structured article with its authoring outline. A new
  // blank article keeps the familiar Pages/blocks workflow; typing a first
  // heading never changes the user's selected navigation mode.
  const [headingView,setHeadingView]=useState(()=>!!article&&blocks.some(b=>(b.kind==='h2'||b.kind==='h3')&&b.text.trim()))
  const [headingSearch,searchHeadings]=useState('')
  const articleMode=!!article&&headingView
  const [search,find]=useState('')
  const [pageSearch,searchPages]=useState('')
  const [findingPages,showPageSearch]=useState(false)
  const searchButton=useRef<HTMLButtonElement>(null)
  const pages=useRef<HTMLDivElement>(null),tree=useRef<HTMLElement>(null),headingList=useRef<HTMLElement>(null)
  const [folded,fold]=useState(new Set<string>())
  const sections=useOutlineSections(false,'layers')
  const {pages:{expanded:pagesOpen,onExpand:showPages},layers:{expanded:layersOpen,onExpand:showLayers}}=sections
  const [action,open]=useState<{kind:'page'}|{kind:'group';index:number;depth?:number}|{kind:'chapter';id:string}>()
  const model=useMemo(()=>pageInfo(sheets,structure),[sheets,structure])
  const current=Math.max(0,sheets.findIndex(s=>s.some(v=>v.index===active)))
  const {body:sheet,folio,part}=model[current]
  const nameOf=(b:Block)=>(b.text.trim()||b.alt||labels[b.kind][fr?1:0]).slice(0,120)
  const term=plain(search.trim()),needle=plain(pageSearch.trim())
  const searching=pagesOpen&&findingPages
  const searchLabel=fr?'Rechercher dans '+pagesLabel:'Search '+pagesLabel.toLowerCase()
  const closeSearch=()=>{
    searchPages('')
    showPageSearch(false)
    requestAnimationFrame(()=>searchButton.current?.focus({preventScroll:true}))
  }
  function matches(b:Block,i:number,query:string) {
    return plain([b.text,b.alt,b.caption,b.transcript,b.print?.bookmark,b.cells?.flat().join(' '),
      structure[i]?.label,labels[b.kind][fr?1:0]].join(' ')).includes(query)
  }
  const index=useMemo(()=>{
    const list=branches()
    model.forEach(({key,part,title,heading,subheading,division,folio,body},i)=>{
      const path:{id:string;type:string;title:string}[]=book?[{id:part,type:'matter',title:partNames[part][fr?1:0]}]:[]
      if(book&&division)path.push({id:division,type:part==='body'?'division':'matter-group',title:part==='body'?t('Part','Partie')+' · '+division:division})
      if(book&&part==='body'){
        if(heading)path.push({id:heading.block.id,type:'chapter',title:nameOf(heading.block)})
        if(subheading)path.push({id:subheading.block.id,type:'section',title:nameOf(subheading.block)})
      }
      if(needle){
        const names=['Page '+folio,title,...path.map(v=>v.title)].join(' ')
        if(!plain(names).includes(needle)&&!body.some(v=>matches(v.block,v.index,needle)))return
      }
      // Flatten matches so a folded chapter cannot conceal a result.
      list.insert(needle?[]:path,i,title||t('Untitled page','Page sans titre'),key,{folio})
    })
    return list
  },[model,fr,book,needle,structure])
  const layers=useMemo(()=>{
    const list=branches()
    if(term)blocks.forEach((b,i)=>{
      const title=nameOf(b)
      if(matches(b,i,term))
        list.insert([],i,title,b.id,{kind:b.kind,label:structure[i]?.label})
    })
    else sheet.forEach(({block:b,index:i})=>{
      const groups=(b.groups||[]).map(v=>({type:'group',id:v.id,title:v.name}))
      list.insert(groups,i,nameOf(b),b.id,{kind:b.kind,label:structure[i]?.label})
    })
    return list
  },[sheet,term,blocks,structure,fr])
  function toggle(key:string) {
    fold(previous=>{
      const next=new Set(previous)
      if(next.has(key))next.delete(key)
      else next.add(key)
      return next
    })
  }
  const selected=blocks[active]?.id
  const path=JSON.stringify([...(index.parents[current]||[]),...(layers.parents[active]||[])])
  useLayoutEffect(()=>{
    const ids=JSON.parse(path) as string[]
    fold(previous=>{
      if(!ids.some(id=>previous.has(id)))return previous
      const next=new Set(previous)
      ids.forEach(id=>next.delete(id))
      return next
    })
  },[selected,path])
  useLayoutEffect(()=>{reveal(tree.current);reveal(pages.current);reveal(headingList.current)},[active,selected,term,needle,folded,current,pagesOpen,layersOpen,articleMode,article?.intro,headingSearch])
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(entries=>{
      for(const entry of entries)reveal(entry.target as HTMLElement)
      if(!tree.current?.clientHeight||!matchMedia('(max-width:1100px)').matches)return
      const panel=tree.current.closest<HTMLElement>('#wr-tree')
      const surface=panel?.closest<HTMLElement>('.ar-scroll')
      const block=surface?.querySelector<HTMLElement>('.ab-block[data-active=true]')
      if(panel&&surface&&block){
        const top=block.getBoundingClientRect().top
        const bottom=panel.getBoundingClientRect().bottom
        if(top<bottom||top>surface.getBoundingClientRect().bottom-32)surface.scrollTop+=top-bottom-36
      }
    })
    if(pages.current)observer.observe(pages.current)
    if(tree.current)observer.observe(tree.current)
    return ()=>observer.disconnect()
  },[pagesOpen,layersOpen,book,articleMode])
  const gotoPage=(n:number)=>{
    const first=sheets[n]?.[0]
    if(first)jump(first.index,true)
    else if(n===sheets.length-1)jump(blocks.length)
  }
  const apply=(result:Update|undefined)=>{
    if(result){open(undefined);find('');searchPages('');showPageSearch(false);update(result)}
  }
  const add=(heading?:'h2'|'h3')=>apply(arrange(model,current,{kind:'add',heading},!!book))
  const [pageTarget,setPageTarget]=useState(0)
  const commands:OutlineCommands={
    toggle,jump,gotoPage,
    group:(index,depth)=>open({kind:'group',index,depth}),
    page:i=>{open({kind:'page'});setPageTarget(i)},
    chapter:i=>{const id=model[i]?.heading?.block.id;if(id)open({kind:'chapter',id})},
  }
  const actions=useRef(commands)
  useLayoutEffect(()=>{actions.current=commands})
  const accessible=(label:string)=>({'aria-label':label,title:label})
  function foldControl(keys:string[],collapse:string,expand:string) {
    if(!keys.length)return null
    const anyOpen=keys.some(id=>!folded.has(id))
    return <button type="button" {...accessible(anyOpen?collapse:expand)} onClick={()=>fold(previous=>{
      const next=new Set(previous)
      for(const key of keys){
        if(anyOpen)next.add(key)
        else next.delete(key)
      }
      return next
    })}>
      {anyOpen?<ChevronsDownUp size={15}/>:<ChevronsUpDown size={15}/>}
    </button>
  }
  const mode=article&&<div className="wr-article-mode" role="group" aria-label={t('Article navigation','Navigation de l’article')}>
    <button type="button" aria-pressed={articleMode} onClick={()=>setHeadingView(true)}>{t('Outline','Plan')}</button>
    <button type="button" aria-pressed={!articleMode} onClick={()=>setHeadingView(false)}>{t('Pages & blocks','Pages et blocs')}</button>
  </div>
  if(articleMode&&article){
    const term=plain(headingSearch.trim())
    const headings=blocks.flatMap((block,index)=>block.kind==='h2'||block.kind==='h3'?[{
      index,block,level:block.kind==='h2'?2:3,
      title:block.text.trim()||t('Untitled section','Section sans titre'),
    }]:[])
    const current=article.intro?undefined:headings.filter(h=>h.index<=active).at(-1)
    const matches=headings.filter(h=>!term||plain(h.title).includes(term))
    const opening=t('Opening','Ouverture')
    return <div className="wr-index" data-article-nav data-view="headings">
      {mode}
      <div className="wr-article-outline">
        <label className="wr-heading-search">
          <Search size={15}/>
          <input type="search" aria-label={t('Search article headings','Rechercher les titres de l’article')}
            value={headingSearch} placeholder={t('Find a heading','Rechercher un titre')}
            onChange={e=>searchHeadings(e.target.value)} onKeyDown={e=>{
              if(e.key==='Escape'){e.preventDefault();e.stopPropagation();searchHeadings('')}
              if(e.key==='Enter'&&matches.length){e.preventDefault();jump(matches[0].index)}
            }}/>
          {term&&<button type="button" {...accessible(t('Clear heading search','Effacer la recherche des titres'))}
            onClick={()=>searchHeadings('')}><X size={14}/></button>}
        </label>
        <nav ref={headingList} className="wr-heading-list" aria-label={t('Article headings','Titres de l’article')}>
          {!term&&<button type="button" aria-label={opening} aria-pressed={!current} onClick={article.opening}>
            <small>H1</small><span>{opening}</span>
          </button>}
          {matches.map(({block,index,level,title})=><button type="button" key={block.id}
            data-level={level} data-heading={title} aria-label={'H'+level+' '+title} title={title}
            aria-pressed={current?.block.id===block.id} onClick={()=>jump(index)}>
            <small>H{level}</small><span>{title}</span>
          </button>)}
          {!matches.length&&<p role="status">{term?t('No matching headings.','Aucun titre trouvé.'):
            t('Add a section heading to navigate your article.','Ajoutez un titre de section pour parcourir votre article.')}</p>}
        </nav>
        {!readOnly&&<footer>
          <button type="button" data-access="block.h2" disabled={blocks.length>=limit}
            onClick={article.addSection}><Plus size={15}/>{t('Add section','Ajouter une section')}</button>
        </footer>}
      </div>
      {notes&&<ProjectNotes value={notes.value} fr={fr} change={notes.change}/>}
    </div>
  }
  return <div className="wr-index" data-article-nav={article?true:undefined} data-open={pagesOpen} data-layers={layersOpen}>
    {mode}
    <section className="wr-pages">
      <header data-searching={searching}>
        <button type="button" aria-expanded={pagesOpen} className="wr-pages-title"
          title={(pagesOpen?t('Collapse ','Réduire '):t('Expand ','Développer '))+pagesLabel} onClick={()=>showPages(!pagesOpen)}>
          {pagesOpen?<ChevronDown size={15}/>:<ChevronRight size={15}/>}{!searching&&<>{pagesLabel} <small>{book?sheets.length:folio+' / '+sheets.length}</small></>}
        </button>
        {searching?<div className="wr-page-search">
          <input type="search" autoFocus autoComplete="off" aria-label={searchLabel} placeholder={t('Search','Rechercher')}
            value={pageSearch} onChange={event=>searchPages(event.target.value)}
            onKeyDown={event=>{
              if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeSearch()}
              if(event.key==='Enter'&&index.roots.length){event.preventDefault();gotoPage(index.roots[0].i)}
            }}/>
          <button type="button" {...accessible(t('Close search','Fermer la recherche'))} onClick={closeSearch}><X size={14}/></button>
        </div>:<>
        <button type="button" ref={searchButton} {...accessible(searchLabel)} data-active={!!needle}
          onClick={()=>{showPages(true);showPageSearch(true)}}><Search size={15}/></button>
        <button type="button" {...accessible(t('Previous page','Page précédente'))} disabled={current===0}
          onClick={()=>gotoPage(current-1)}><ChevronUp size={15}/></button>
        <button type="button" {...accessible(t('Next page','Page suivante'))} disabled={current+1>=sheets.length}
          onClick={()=>gotoPage(current+1)}><ChevronDown size={15}/></button>
        {pagesOpen&&foldControl(index.keys,t('Collapse all','Tout réduire'),t('Expand all','Tout développer'))}
        </>}
        {!readOnly&&<div className="wr-add-pages">
          <button type="button" {...accessible(t('Add page','Ajouter une page'))} disabled={blocks.length>limit-2}
            onClick={()=>add()}><FilePlus2 size={16}/></button>
          {book&&part==='body'&&<>
            <button type="button" {...accessible(t('Add chapter','Ajouter un chapitre'))} disabled={blocks.length>limit-3}
              onClick={()=>add('h2')}><BookPlus size={16}/></button>
            <button type="button" {...accessible(t('Add section','Ajouter une section'))} disabled={blocks.length>limit-3}
              onClick={()=>add('h3')}><Heading3 size={16}/><Plus size={9}/></button>
          </>}
        </div>}
      </header>
      {pagesOpen&&<div className="wr-page-list" ref={pages}>
        {!index.roots.length&&<button className="wr-toc" type="button" onClick={closeSearch}>
          {t('No matches · Clear search','Aucun résultat · Effacer')}</button>}
        {contents&&!needle&&<button type="button" className="wr-toc" onClick={contents}>
          <ListTree size={14}/>{t('Table of contents','Sommaire')}</button>}
        <OutlineTree readOnly={readOnly} model={index} fr={fr} page selected={current} folded={folded} actions={actions}/>
      </div>}
    </section>
    <OutlineSplitter sections={sections} fr={fr} kind="document"/>
    <div className="wr-layout-head">
      <button type="button" className="wr-layers-title" aria-expanded={layersOpen}
        title={layersOpen?t('Collapse Layers','Réduire les calques'):t('Expand Layers','Développer les calques')}
        onClick={()=>showLayers(!layersOpen)}>
        {layersOpen?<ChevronDown size={15}/>:<ChevronRight size={15}/>}{t('Layers','Calques')} <small>{term?layers.roots.length:sheet.length}</small>
      </button>
      <div className="wr-search">
        <Search size={13}/><input type="search" {...accessible(t('Search blocks','Rechercher un bloc'))}
          placeholder={t('Search','Rechercher')} value={search} onFocus={()=>showLayers(true)} onChange={e=>{showLayers(true);find(e.target.value)}}/>
      </div>
      {layersOpen&&foldControl(layers.keys,t('Collapse groups','Réduire les groupes'),t('Expand groups','Développer les groupes'))}
      {!readOnly&&<button type="button" {...accessible(t('Group layers','Grouper les éléments'))} disabled={!sheet.some(v=>v.index===active)}
        onClick={()=>open({kind:'group',index:active})}><Group size={15}/></button>}
    </div>
    {layersOpen&&<nav ref={tree} aria-label={t('Document outline','Plan du document')}>
      {!layers.roots.length&&<div className="wr-empty" role="status">
        {term?t('No matching blocks.','Aucun bloc trouvé.'):t('This page is empty.','La page est vide.')}
        {term&&<button type="button" onClick={()=>find('')}><X size={14}/>{t('Clear search','Effacer la recherche')}</button>}
      </div>}
      <OutlineTree readOnly={readOnly} model={layers} fr={fr} page={false} selected={active} folded={folded} actions={actions}/>
    </nav>}
    {!readOnly&&layersOpen&&blocks.length>0&&<div className="wr-shift">
      <button type="button" {...accessible(t('Move selection up','Monter la sélection'))}
        disabled={!sheet.some(v=>v.index===active-1)} onClick={()=>move(active-1)}><ArrowUp size={15}/></button>
      <button type="button" {...accessible(t('Move selection down','Descendre la sélection'))}
        disabled={!sheet.some(v=>v.index===active+1)} onClick={()=>move(active+1)}><ArrowDown size={15}/></button>
      <small>{t('Layer','Élément')} {Math.max(0,sheet.findIndex(v=>v.index===active)+1)} / {sheet.length}</small>
    </div>}
    {notes&&<ProjectNotes value={notes.value} fr={fr} change={notes.change}/>}
    {!readOnly&&action?.kind==='page'&&<PageActions pages={model} current={pageTarget} active={active} book={book} fr={fr} close={()=>open(undefined)} apply={apply}/>}
    {!readOnly&&action?.kind==='chapter'&&<ChapterActions blocks={blocks} pages={model} id={action.id} fr={fr} close={()=>open(undefined)} apply={apply}/>}
    {!readOnly&&action?.kind==='group'&&<GroupActions blocks={blocks} index={action.index} depth={action.depth} sheet={sheet} fr={fr} close={()=>open(undefined)} apply={apply}/>}
  </div>
}
