import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, LockKeyhole, RefreshCw } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { packs, canUse } from '../catalog/guidedProjects'
import type { Project, Locale } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { fonts } from '../rendering/render'
import { formats, styles, readBrief, names } from './brief'
import { proofContrast, coverSignature } from './quality'
import { photograph } from '../packs/photography'
import { propose, type Request } from './generate'
import type { Artwork, Style } from './recipe'
import { features } from '../../app/release'
import { PackMovie } from '../packs/PackMovie'
import { campaignVideo } from '../catalog/Campaigns'
import './ideas.css'

const Editions = features.articles ? lazy(()=>import('./Editions')) : null
export type Kind=Artwork|'video'|'article'|'book'

type Props = { reset?:()=>void; fixed?:Kind; query:string; locale:Locale; open:(p:Project)=>void; plan:()=>void }
const layouts:Record<Artwork,string[][]> = {
  carousel:[['Passage','Passage'],['Cadence','Cadence'],['Traverse','Traversée'],['Continuum','Continuum']],
  poster:[['Imprint','Empreinte'],['Form','Forme'],['Spectrum','Spectre'],['Balance','Équilibre']],
  diagram:[['Path','Parcours'],['Structure','Structure'],['Connections','Connexions'],['Sequence','Séquence']],
  infographic:[['Outline','Repères'],['Rhythm','Rythme'],['Progression','Progression'],['Focus','Éclairage']],
}
type Proposal = NonNullable<ReturnType<typeof propose>>

export default function Ideas({reset,fixed,query,locale,open,plan}:Props) {
  const rights=usePolicy()
  const t=(en:string,fr:string)=>rights.fr?fr:en
  const index=rights.fr?1:0
  const [format,setFormat]=useState<Kind>(fixed??'carousel')
  function selectFormat(f:Kind){
    setFormat(f)
    update({kind:f==='video'?'carousel':f==='book'||f==='article'?'poster':f})
  }
  const [req,configure]=useState<Request>(()=>({
    item:packs.find(p=>p.name==='Field report')??packs[0],locale,style:'editorial',kind:fixed==='poster'||fixed==='infographic'||fixed==='diagram'?fixed:'carousel',
  }))
  const [edition,change]=useState(()=>Math.floor(Math.random()*0x1000000))
  const [artwork,setArtwork]=useState('shapes')
  const previous=useRef<{brief:string;covers:Set<string>}>({brief:'',covers:new Set()})
  const [ready,display]=useState<Proposal[] | null>(null)
  const [selected,choose]=useState(0)
  const [page,go]=useState(0)
  const [unmatched,hint]=useState(false)
  function update(changes:Partial<Request>){
    configure(prev=>({...prev,...changes}))
    change(n=>n+1)
    hint(false)
  }
  useEffect(()=>{
    if(!query.trim()){hint(false);return}
    const timer=setTimeout(()=>{
      const {item,kind,style}=readBrief(query,packs)
      const words=query.toLowerCase()
      const match:Kind|undefined=kind ?? (features.video&&rights.enabled('video')&&/vid[eé]o|reel/.test(words)?'video':
        Editions&&rights.enabled('books')&&/\b(books?|livres?)\b/.test(words)?'book':
        Editions&&rights.enabled('articles')&&/\barticles?\b/.test(words)?'article':undefined)
      if(match&&!fixed) selectFormat(match)
      if((fixed??match??format)==='poster'){
        if(/photo/.test(words))setArtwork('photo')
        else if(/portraits?|persons?|people|personnages?/.test(words))setArtwork('people')
        else if(match==='poster')setArtwork('shapes')
      }
      hint(!(item || match || style || (fixed??format)==='poster'&&/photo|portrait|person|people/.test(words)))
      if(item || kind || style) {
        configure(prev=>({...prev,item:item??prev.item,style:style??prev.style}))
        change(n=>n+1)
      }
    },260)
    return ()=>clearTimeout(timer)
  },[query])
  useEffect(()=>{
    if(format==='article'||format==='book'){display(null);return}
    let live=true, frame=0
    display(null)
    choose(0)
    go(0)
    // Yield when the time slice runs out. A control change cancels the old batch.
    const brief=JSON.stringify([format,req.item.name,req.style,req.locale,artwork])
    const next:Proposal[]=[]
    const covers=new Set<string>()
    const surface=document.createElement('canvas')
    surface.getContext('2d',{willReadFrequently:true})
    let slot=0, deadline=0
    const build=async()=>{
      if(!live)return
      if(!deadline)deadline=performance.now()+7
      try {
        const alternate=(edition+slot)%2===0
        const photo=format==='poster'&&artwork==='photo'?
          {src:await photograph(req.item.name,alternate),alternate}:undefined
        if(!live)return
        // Re-roll the palette and type within this layout. A new brief may
        // legitimately reuse a cover (for example, a language change).
        for(let trial=0;trial<3&&live;trial++){
          const option=propose(req,edition,slot,artwork==='people',photo,trial)
          if(!option)continue
          const key=coverSignature(option.project)
          if(covers.has(key)||(previous.current.brief===brief&&previous.current.covers.has(key)))continue
          if(await proofContrast(option.project,surface,()=>!live)){
            covers.add(key)
            next.push(option)
            break
          }
        }
      } catch { /* A broken starter must not hide the other layouts. */ }
      if(!live)return
      if(++slot<4){
        if(performance.now()<deadline)void build()
        else {
          deadline=0
          frame=requestAnimationFrame(build)
        }
      }else {
        surface.width=surface.height=0
        previous.current={brief,covers}
        display(next)
      }
    }
    void fonts.then(build,()=>{ if(live)display([]) })
    return ()=>{live=false;cancelAnimationFrame(frame);surface.width=surface.height=0}
  },[req,edition,format,artwork])
  const {item,kind,style}=req
  const video=format==='video'
  const options={...formats,...(features.video&&rights.enabled('video')?{video:['Video','Vidéo']}:{}),
    ...(Editions&&rights.enabled('articles')?{article:['Article','Article']}:{}),
    ...(Editions&&rights.enabled('books')?{book:['Book','Livre']}:{})}
  const current=ready?.[selected]?.project
  const allowed=canUse(item,rights.plan,rights.matrix) && rights.enabled('tool.graphics') &&
    rights.enabled('tool.templates') && rights.can('projects.write') &&
    current && current.pages.length<=rights.pages &&
    current.pages.every(p=>p.style===12||rights.enabled('background.'+p.style))
  const title=t('Design ideas','Idées de création')
  return <section className="vi-ideas" aria-label={title}>
    <div className="vi-controls" onChange={()=>{if(query)reset?.()}}>
      <label>{t('Industry','Secteur')}
        <select value={item.name} onChange={e=>update({item:packs.find(p=>p.name===e.target.value)!})}>
          {packs.map(p=><option key={p.name} value={p.name}>{names[p.name][index]}</option>)}
        </select>
      </label>
      {!fixed&&<label>{t('Format','Format')}
        <select value={format} onChange={e=>selectFormat(e.target.value as Kind)}>
          {Object.entries(options).map(([value,label])=><option key={value} value={value}>{label[index]}</option>)}
        </select>
      </label>}
      <label>{t('Style','Style')}
        <select value={style} onChange={e=>update({style:e.target.value as Style})}>
          {Object.entries(styles).map(([value,label])=><option key={value} value={value}>{label[index]}</option>)}
        </select>
      </label>
      {format==='poster'&&<label>{t('Artwork','Illustration')}
        <select value={artwork} onChange={e=>setArtwork(e.target.value)}>
          <option value="shapes">{t('Abstract','Abstrait')}</option>
          <option value="people">{t('Illustrated people','Personnages illustrés')}</option>
          <option value="photo">{t('Photography','Photographie')}</option>
        </select>
      </label>}
      <label>{t('Language','Langue')}
        <select value={req.locale} onChange={e=>configure({...req,locale:e.target.value as Locale})}>
          <option value="en">English</option><option value="fr">Français</option>
        </select>
      </label>
      <button type="button" className="sb" onClick={()=>change(edition+1)}>
        <RefreshCw size={15}/>{t('More ideas','Autres idées')}
      </button>
    </div>
    {unmatched&&<p role="status">{t('No match for this brief. Choose an industry, format or style above.',
      'Aucun résultat. Choisissez un secteur, un format ou un style ci-dessus.')}</p>}
    {(format==='article'||format==='book') && Editions ?
      <Suspense fallback={<span role="status">{t('Opening…','Ouverture…')}</span>}>
        <Editions req={req} edition={edition} book={format==='book'} plan={plan}/>
      </Suspense> : !ready?<p role="status">{t('Preparing layouts…','Préparation des compositions…')}</p>:
      !current?<p role="status">{t('Try another style or batch.','Essayez un autre style ou une autre série.')}</p>:<>
      <div className="vi-actions">
        <b aria-live="polite">{names[item.name][index]} · {video?options.video?.[index]:formats[kind][index]}</b>
        {current.pages.length>1&&<div className="vi-step">
          <button className="sb" aria-label={t('Previous slide','Page précédente')} disabled={!page} onClick={()=>go(page-1)}><ChevronLeft size={16}/></button>
          <span>{page+1} / {current.pages.length}</span>
          <button className="sb" aria-label={t('Next slide','Page suivante')} disabled={page>=current.pages.length-1} onClick={()=>go(page+1)}><ChevronRight size={16}/></button>
        </div>}
        {allowed?<button className="sb dark" onClick={()=>open(video?campaignVideo(current):current)}>{t('Open a copy','Ouvrir une copie')}</button>:
          !features.plans?<span>{t('Preview only','Aperçu uniquement')}</span>:<button className="sb" onClick={plan}><LockKeyhole size={14}/>{t('View plans','Voir les offres')}</button>}
      </div>
      <div className="vi-options">
        {ready.map(({r,project},slot)=><button type="button" key={project.id}
          aria-pressed={selected===slot} onClick={()=>choose(slot)}>
          <Preview p={project.pages[page]??project.pages[0]} format={project.format} lang={project.locale} scale={.42}/>
          <span><b>{layouts[r.kind][r.layout][index]}</b>
            {[r.paper,r.ink,r.accent,r.secondary].map((color,i)=><i key={i} style={{background:color}}/>)}
          </span>
        </button>)}
      </div>
      {video?<div className="vi-movie"><PackMovie key={current.id} design={current}/></div>:
        current.pages.length>1&&<div className="vi-strip" role="group" aria-label={t('Complete carousel','Carrousel complet')}>
        {current.pages.map((p,i)=><button key={p.id} aria-label={t('View slide ','Voir la page ')+(i+1)}
          aria-pressed={i===page} onClick={()=>go(i)}>
          <Preview p={p} format={current.format} lang={current.locale} scale={.28}/>
        </button>)}
      </div>}
    </>}
  </section>
}
