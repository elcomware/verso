import { useEffect, useMemo, useState } from 'react'
import { browserDrafts, studioFetch } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import {bookCoverSVG,isBookCover} from '../articles/bookCover'
import type { ArticleKind, ArticleRow } from '../articles/articlePlan'
import type { ProjectContentType, Summary } from '../projects/model'

export type LibraryCategory = ProjectContentType | ArticleKind
export type LibraryItem = Omit<Summary,'contentType'> & {
  contentType: LibraryCategory
  author?: string
  document?: {id:string;kind:ArticleKind;status:ArticleRow['status'];locale?:string;excerpt:string;cover?:string}
}
export const categoryNames:Record<LibraryCategory,readonly [string,string]> = {
  poster:['Posters','Affiches'], carousel:['Carousels','Carrousels'],
  infographic:['Infographics','Infographies'], diagram:['Diagrams','Diagrammes'],
  video:['Videos','Vidéos'], article:['Articles','Articles'], book:['Books','Livres'],
  mockup:['Mockups','Maquettes'],
}

export function categoryName(kind:LibraryCategory,fr:boolean) {
  return categoryNames[kind][Number(fr)].replace(/s$/,'')
}

// Home and Planner already read this endpoint for the release schedule.
// Share only the in-flight request within this workspace and access scope.
// A settled request (including any cover images) must never become a cache.
function documentSource() {
  let pending: Promise<ArticleRow[]> | undefined
  let controller: AbortController | undefined
  const read=()=>{
    if(!pending){
      const request=new AbortController()
      controller=request
      pending=studioFetch('/api/articles',{cache:'no-store',signal:request.signal})
        .then(async response=>{
          if(!response.ok)throw Error('documents')
          const rows:ArticleRow[]=await response.json()
          if(!Array.isArray(rows))throw Error('documents')
          return rows
        }).finally(()=>{if(controller===request)pending=undefined})
    }
    return pending
  }
  return {read,abort:()=>{controller?.abort();pending=undefined}}
}

type Documents = {
  source: ReturnType<typeof documentSource>
  items: LibraryItem[]
  state: 'ready'|'failed'
  version: number
}

export function useDocuments(workspace: string, requested:boolean, stars:string[]) {
  const { enabled, can, fr }=usePolicy()
  const read=!browserDrafts && can('projects.read')
  const articles=read && enabled('articles'), books=read && enabled('books')
  const source=useMemo(documentSource,[workspace,articles,books])
  const [result,set]=useState<Documents>()
  const [version,reload]=useState(0)
  const refresh=()=>{source.abort();reload(i=>i+1)}
  // Do not retain the library on Home. Only the names of actual favourites
  // are needed there, and no extra list request is made for an empty sidebar.
  const favourites=requested?'':stars.filter(id=>id.startsWith('document:')).join(',')
  const active=(requested||!!favourites)&&(articles||books)
  useEffect(()=>source.abort,[source])
  useEffect(()=>{
    if(!active){set(undefined);return}
    let live=true
    async function list() {
      const pinned=new Set(favourites.split(','))
      // Closing global search needs no new request. Drop unpinned entries
      // and clear excerpts as soon as the library is no longer visible.
      if(!requested&&result?.source===source&&result.state==='ready'&&result.version===version){
        const items=result.items.filter(v=>pinned.has(v.id))
          .map(v=>({...v,document:v.document&&{...v.document,excerpt:'',cover:undefined}}))
        set({...result,items})
        return
      }
      const rows=await source.read()
      if(!live)return
      // Folder membership spans two stores. Keep the namespaces distinct
      // and retain no manuscript or cover images in the list.
      const items=rows.flatMap<LibraryItem>(row=>{
        if(!requested&&!pinned.has('document:'+row.id))return []
        const kind=row.kind||'article'
        if(kind==='book'?!books:kind!=='article'||!articles)return []
        return [{
          id:'document:'+row.id, contentType:kind,
          author:row.layout?.author?.trim(),
          name:row.title.trim()||(fr?'Sans titre':'Untitled'), revision:row.revision, updated:row.updated,
          document:{id:row.id,kind,status:row.status,locale:row.locale,excerpt:requested?row.excerpt:'',cover:requested&&kind==='book'&&row.layout&&isBookCover(row.layout.cover)?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(bookCoverSVG(row.layout.cover,row.title,row.layout.author,row.layout.paper,'front')):undefined},
        }]
      })
      set({source,version,items,state:'ready'})
    }
    void list().catch(()=>{if(live)set({source,version,items:[],state:'failed'})})
    window.addEventListener('studio:articleschanged',refresh)
    return ()=>{live=false;window.removeEventListener('studio:articleschanged',refresh)}
  },[source,active,articles,books,fr,version,requested,favourites])
  // Ignore old rows synchronously, even while the replacement read is pending.
  const current=active&&result?.source===source?result:undefined
  const state=current?.state??(active?'loading':'ready')
  return {items:current?.items??[],articles,books,state,refresh,read:source.read}
}
