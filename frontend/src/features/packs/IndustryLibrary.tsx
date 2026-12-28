import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, LockKeyhole } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { packs, canUse, type Collection } from '../catalog/guidedProjects'
import type { Locale, Project } from '../projects/model'
import { findStyle, matchesWords } from './packDiscovery'
import { photograph } from './photography'
import { motifs } from './motifs/library'
import { sections } from './sections'
import { stories } from './posts/stories'
import { editorialPost, featuredPost } from './posts/editorialPost'
import { fonts, paint } from '../rendering/render'
import { ResourceDialog } from './SectorResources'
import './industryLibrary.css'

// Compose only cards that enter the scroll area. Limit concurrent large photo
// decodes, then keep a small thumbnail instead of a canvas for every card.
const jobs: Array<() => Promise<void>> = []
let activeJobs=0
function pump(){
  if(activeJobs>=2)return
  const job=jobs.shift()
  if(!job)return
  activeJobs++
  void job().finally(()=>{activeJobs--;pump()})
}
function Plate({ item, locale }: { item: Collection; locale: Locale }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [src, set] = useState('')
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    let url = ''
    const render = async () => {
      if(!active)return
      const canvas=document.createElement('canvas')
      try {
        const {second,dark,graphicFirst}=featuredPost(item.name)
        await fonts
        if(!active)return
        const photo=graphicFirst?'':await photograph(item.name,second)
        if(!active)return
        const project=editorialPost(item,'portrait',locale,dark,photo,second)
        await paint(canvas,project.pages[0],project.format,locale,.40)
        if(!active)return
        const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/jpeg',.93))
        if(!active)return
        if(!blob)throw Error('Preview unavailable')
        url=URL.createObjectURL(blob)
        set(url)
      } catch {
        if(active)fail(true)
      } finally { canvas.width=0 }
    }
    const load=()=>{jobs.push(render);pump()}
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        observer?.disconnect()
        load()
      }
    }, {rootMargin:'120px'}) : null
    if (observer) observer.observe(anchor.current!)
    else load()
    return () => {
      active=false
      observer?.disconnect()
      if(url)URL.revokeObjectURL(url)
    }
  }, [item,locale])
  return <span ref={anchor} className="il-photo" style={{background:sections[item.name].colours[0]}}>
    {src ? <img src={src} decoding="async" alt=""/> : failed && (locale==='fr'?'Aperçu indisponible':'Preview unavailable')}
  </span>
}

type Props = {
  query:string
  clear:()=>void
  open:(project:Project)=>void
  plan:()=>void
  locale:Locale
}

const industries=Object.fromEntries(motifs.map(m=>[m.name,m.labels]))
const pageSize = 8
export default function IndustryLibrary({query,clear,open,plan,locale}:Props) {
  const rights = usePolicy()
  const {fr} = rights
  const [limit, restrict] = useState(false)
  const [page, turn] = useState(0)
  const [item, select] = useState<Collection>()
  const allowed = (pack:Collection) => canUse(pack, rights.plan, rights.matrix)
  const results = packs.filter(p => {
    if(limit&&!allowed(p))return false
    const copy=stories[sections[p.name].image]
    return findStyle(p,query)||matchesWords(query,...industries[p.name],...copy.en,...copy.fr)
  })
  useEffect(() => turn(0), [query,limit])
  const pages = Math.ceil(results.length / pageSize)
  const start = Math.min(page,Math.max(0,pages-1))*pageSize
  const end = Math.min(start + pageSize, results.length)
  const t = (en:string,french:string) => fr ? french : en
  return <section className="il-library">
    <div className="il-tools">
      <label><input type="checkbox" checked={limit} onChange={e=>restrict(e.target.checked)}/>
        {t('Included in my plan','Inclus dans mon offre')}</label>
      <span aria-live="polite">{results.length ? (start+1)+'–'+end : '0'} / {results.length}</span>
      <button className="sb" aria-label={t('Previous industries','Secteurs précédents')} disabled={!start}
        onClick={()=>turn(start/pageSize-1)}><ChevronLeft size={16}/></button>
      <button className="sb" aria-label={t('More industries','Autres secteurs')} disabled={end===results.length}
        onClick={()=>turn(page+1)}><ChevronRight size={16}/></button>
    </div>
    <div className="il-grid">
      {results.slice(start,end).map(p=><button key={p.name} type="button" className="il-card" onClick={()=>select(p)}>
        <Plate key={locale} item={p} locale={locale}/>
        <span className="il-info">
          <b>{industries[p.name][fr?1:0]}</b>
          {!allowed(p)&&<LockKeyhole aria-label={t('Preview only','Aperçu uniquement')} size={14}/>}
          <small>{p.brand}</small>
          <span className="il-colours">{sections[p.name].colours.map((colour,i)=>
            <i key={i} style={{background:colour}}/>)}</span>
        </span>
      </button>)}
    </div>
    {!results.length&&<div className="il-reset">{t('No matching industries','Aucun secteur trouvé')}
      <button className="sb" onClick={()=>{clear();restrict(false)}}>{t('Reset filters','Effacer les filtres')}</button></div>}
    {item&&<ResourceDialog item={item} locale={locale} open={open} plan={plan} close={()=>select(undefined)}/>}
  </section>
}
