import { useEffect, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import type { Article } from '../articles/articlePlan'
import { featuredLocalArticleImage } from '../articles/featuredArticleImage'
import type { Project } from '../projects/model'
import { request } from '../projects/project'
import type { LibraryItem } from './projectLibrary'
import { RecentCover } from './ProjectCover'
import type { PreviewLookup } from '../projects/project'

import { matchedExcerpt } from './projectDiscovery'
export { normalized } from './projectDiscovery'

async function textOf(item: LibraryItem, signal: AbortSignal) {
  const ref = item.document
  if (ref) {
    const response = await studioFetch('/api/articles/'+encodeURIComponent(ref.id),{cache:'no-store',signal})
    if (!response.ok) throw Error()
    const doc: Article = await response.json()
    if (doc.id!==ref.id || doc.revision!==item.revision) throw Error()
    return {lines:[{text:doc.excerpt,location:'excerpt' as const,index:0},...doc.blocks.flatMap((b,index)=>[b.text,b.alt,b.caption,...(b.cells?.flat()??[])].map(text=>({text,location:'block' as const,index:index+1})))],
      cover:ref.cover??featuredLocalArticleImage(doc)?.src}
  }
  const doc = await request<Project>('/'+encodeURIComponent(item.id),{signal})
  if (doc.id!==item.id || doc.revision!==item.revision) throw Error()
  return {lines:doc.pages.flatMap((p,index)=>[...Object.values(p.en??{}),...Object.values(p.fr??{}),
    ...(p.layers??[]).flatMap(layer=>[layer.en,layer.fr])].map(text=>({text,location:'page' as const,index:index+1}))),cover:undefined}
}

type Match = { item: LibraryItem; excerpt: NonNullable<ReturnType<typeof matchedExcerpt>>; location:'excerpt'|'block'|'page'; index:number }
type Props = {
  items: LibraryItem[]
  workspace: string
  previewOf?: PreviewLookup
  query: string
  open: (v: LibraryItem) => void
  fr: boolean
  onClear?: () => void
}

// This opt-in scan stays local. It reads one saved record at a time and
// retains just a short passage. Changing context unmounts and cancels it.
export function ProjectTextSearch({items,workspace,previewOf,query,open,fr,onClear}:Props) {
  const t=(en:string,french:string)=>fr?french:en
  const [limit,more]=useState(0)
  const [done,setDone]=useState(0)
  const [missed,skip]=useState(0)
  const [matches,show]=useState<Match[]>([])
  useEffect(()=>{
    if(!limit)return
    const controller=new AbortController()
    const {signal}=controller
    async function scan(){
      for(let i=done;i<limit&&!signal.aborted;i++){
        const item=items[i]
        try{
          const {lines,cover}=await textOf(item,signal)
          if(signal.aborted)return
          for(const line of lines){
            const excerpt=line.text&&matchedExcerpt(line.text,query)
            if(excerpt){
              // Preserve only actual matched artwork from this already-read document;
              // do not load or retain imagery for unrelated search items.
              const result=item.document&&cover?{...item,document:{...item.document,cover}}:item
              show(old=>[...old,{item:result,excerpt,location:line.location,index:line.index}])
              break
            }
          }
        }catch{if(signal.aborted)return;skip(n=>n+1)}
        setDone(i+1)
      }
    }
    void scan()
    return ()=>controller.abort()
  },[limit])
  if(!items.length)return null
  return <section className="library-text-search" data-recovery={onClear?true:undefined}>
    {limit>0 && <h2>{t('Matches in project text','Résultats dans le texte des projets')}</h2>}
    {matches.map(({item,excerpt,location,index})=><button key={item.id} className="library-match" onClick={()=>open(item)}>
      <span className="recent-cover" aria-hidden="true"><RecentCover item={item} workspace={workspace} previewOf={previewOf} browse/></span>
      <strong>{item.name}</strong><span><small>{location==='page'?t('Page','Page')+' '+index:location==='block'?t('Block','Bloc')+' '+index:t('Excerpt','Extrait')}</small><br/>{excerpt.before}<mark>{excerpt.match}</mark>{excerpt.after}</span><ArrowUpRight size={17}/>
    </button>)}
    <div className="sx">
      {onClear&&<button className="sb" onClick={onClear}>{t('Clear filters','Effacer les filtres')}</button>}
      {limit>0 && <small role="status">
        {done} / {items.length} {t('checked','vérifiés')} · {matches.length} {t('matches','résultats')}
        {missed>0 && ' · '+missed+' '+t('unavailable','indisponibles')}
      </small>}
      {done<items.length && <button className="sb" disabled={done<limit}
        onClick={()=>more(Math.min(done+24,items.length))}><Search size={15}/>
        {limit?t('Search more projects','Poursuivre la recherche'):t('Search project text','Rechercher dans les textes')}
      </button>}
    </div>
  </section>
}
