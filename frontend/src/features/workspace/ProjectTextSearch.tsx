import { useEffect, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import type { Article } from '../articles/articlePlan'
import type { Project } from '../projects/model'
import { request } from '../projects/project'
import type { LibraryItem } from './projectLibrary'
import { RecentCover } from './ProjectCover'
import type { PreviewLookup } from '../projects/project'

import { normalized } from './projectDiscovery'
export { normalized } from './projectDiscovery'

async function textOf(item: LibraryItem, signal: AbortSignal) {
  const ref = item.document
  if (ref) {
    const response = await studioFetch('/api/articles/'+encodeURIComponent(ref.id),{cache:'no-store',signal})
    if (!response.ok) throw Error()
    const doc: Article = await response.json()
    if (doc.id!==ref.id || doc.revision!==item.revision) throw Error()
    return [doc.excerpt,...doc.blocks.flatMap(b=>[b.text,b.alt,b.caption,...(b.cells?.flat()??[])])]
  }
  const doc = await request<Project>('/'+encodeURIComponent(item.id),{signal})
  if (doc.id!==item.id || doc.revision!==item.revision) throw Error()
  return doc.pages.flatMap(p=>[...Object.values(p.en??{}),...Object.values(p.fr??{}),
    ...(p.layers??[]).flatMap(layer=>[layer.en,layer.fr])])
}

type Match = { item: LibraryItem; excerpt: string }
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
          const lines=await textOf(item,signal)
          if(signal.aborted)return
          const line=lines.find(s=>s && normalized(s).includes(query))?.trim()
          if(line){
            const start=Math.max(0,normalized(line).indexOf(query)-45)
            const excerpt=(start?'…':'')+line.slice(start,start+152)+(line.length>start+152?'…':'')
            show(old=>[...old,{item,excerpt}])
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
    {matches.map(({item,excerpt})=><button key={item.id} className="library-match" onClick={()=>open(item)}>
      <span className="recent-cover" aria-hidden="true"><RecentCover item={item} workspace={workspace} previewOf={previewOf}/></span>
      <strong>{item.name}</strong><span>{excerpt}</span><ArrowUpRight size={17}/>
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
