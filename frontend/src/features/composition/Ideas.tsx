import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, LockKeyhole, RefreshCw } from 'lucide-react'
import { useTemplateColours } from '../brand/TemplateColours'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { accessLabel, blockedLayerKey, canReuseLayers, entitled, type Rights } from '../creative/access'
import { formats, interpret, styles, topics, type Brief, type Kind } from '../creative/ideaTopics'
import type { Project, Locale } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { fonts } from '../rendering/render'
import { PackMovie } from '../packs/PackMovie'
import { campaignVideo } from '../catalog/Campaigns'
import { libraryIdea, type Idea } from './libraryIdeas'
import './ideas.css'

const Editions = features.articles ? lazy(()=>import('./Editions')) : null
export type { Kind } from '../creative/ideaTopics'
type Props={reset?:()=>void;fixed?:Kind;query:string;locale:Locale;open:(p:Project)=>void;plan:()=>void}

const layersOf=(idea:Idea)=>idea.project.pages.flatMap(p=>p.layers??[])
function blocked(idea:Idea,rights:Rights){
  if(idea.photo&&!rights.enabled('photo.'+idea.photo.id))return 'photo.'+idea.photo.id
  return blockedLayerKey(layersOf(idea),rights)
}
function canOpen(idea:Idea,rights:Rights,video:boolean){
  return !blocked(idea,rights)&&rights.enabled('packs')&&rights.enabled('tool.templates')&&rights.can('assets.read')&&
    idea.project.pages.length<=rights.pages&&(!video||rights.enabled('video'))&&canReuseLayers(layersOf(idea),rights)
}

export default function Ideas({reset,fixed,query,locale,open,plan}:Props) {
  const rights=usePolicy(),index=Number(rights.fr)
  const {enabled,brand}=useTemplateColours(),palette=enabled?brand:null
  const t=(en:string,fr:string)=>rights.fr?fr:en
  const [req,update]=useState<Brief>({locale,kind:fixed??'carousel',topic:'studio',style:'editorial',artwork:'shapes'})
  const [edition,change]=useState(0)
  const [ready,display]=useState<Idea[]|null>(null)
  const [selected,choose]=useState(0)
  const [page,go]=useState(0)
  const [unmatched,hint]=useState(false)
  const [busy,wait]=useState(false),[issue,say]=useState('')
  const latest=useRef(rights);latest.current=rights
  const {topic,kind,style,artwork}=req
  const video=kind==='video',writing=kind==='article'||kind==='book'
  const supports=(k:Kind)=>k==='video'?features.video&&rights.enabled('video'):
    k==='book'||k==='article'?!!Editions&&rights.enabled(k==='book'?'books':'articles'):true
  useEffect(()=>{
    if(!query.trim()){hint(false);return}
    const timer=setTimeout(()=>{
      const match=interpret(query)
      if(match.kind&&(fixed||!supports(match.kind)))delete match.kind
      hint(!Object.keys(match).length)
      if(Object.keys(match).length)update(prev=>({...prev,...match}))
    },240)
    return ()=>clearTimeout(timer)
  },[query,fixed])
  const active=useRef(0)
  useEffect(()=>{
    display(null);choose(0);go(0);say('');wait(false)
    if(writing)return
    let live=true
    void fonts.then(()=>{
      if(!live)return
      const batch:Idea[]=[]
      for(let slot=0;slot<4;slot++){
        try {batch.push(libraryIdea(req,slot,edition,palette))}
        catch {/* Keep independent layouts available if one source is missing. */}
      }
      display(batch)
    },()=>{if(live)display([])})
    return ()=>{live=false;active.current++}
  },[req,edition,palette])
  const current=ready?.[selected],doc=current?.project
  function locked(idea:Idea){
    return [...new Set(layersOf(idea).map(l=>l.libraryPack))].filter(key=>key&&!entitled(key,rights))
  }
  async function launch(idea:Idea){
    if(busy||!canOpen(idea,latest.current,video))return
    const opening=active.current
    wait(true);say('')
    try{
      const copy=structuredClone(idea.project)
      // Only unlock an original after checking the exact packs used on this card.
      if(idea.photo){
        const src=await idea.photo.load()
        for(const p of copy.pages)for(const l of p.layers??[])if(l.kind==='image'){l.photo=src;l.libraryItem='photo.'+idea.photo.id}
      }
      if(opening!==active.current)return
      if(!canOpen(idea,latest.current,video))return plan()
      open(video?campaignVideo(copy):copy)
    }catch{if(opening===active.current)say(t('Could not open this design.','Impossible d’ouvrir cette création.'))}
    finally{if(opening===active.current)wait(false)}
  }
  return <section className="vi-ideas" aria-label={t('Design ideas','Idées de création')}>
    <div className="vi-controls" onChange={()=>{if(query)reset?.()}}>
      <label>{t('Topic','Sujet')}
        <select data-access="action.composition.topic" value={topic} onChange={e=>update({...req,topic:e.target.value as Brief['topic']})}>
          {Object.entries(topics).map(([key,value])=><option key={key} value={key}>{value.label[index]}</option>)}
        </select>
      </label>
      {!fixed&&<label>Format
        <select data-access="action.composition.format" value={kind} onChange={e=>update({...req,kind:e.target.value as Kind})}>
          {Object.entries(formats).filter(([k])=>supports(k as Kind)).map(([value,label])=><option key={value} value={value}>{label[index]}</option>)}
        </select>
      </label>}
      <label>Style
        <select data-access="action.composition.style" value={style} onChange={e=>update({...req,style:e.target.value as Brief['style']})}>
          {Object.entries(styles).map(([value,label])=><option key={value} value={value}>{label[index]}</option>)}
        </select>
      </label>
      {kind==='poster'&&<label>{t('Artwork','Illustration')}
        <select data-access="action.composition.artwork" value={artwork} onChange={e=>update({...req,artwork:e.target.value as Brief['artwork']})}>
          <option value="shapes">{t('Library graphics','Éléments graphiques')}</option>
          <option value="people">{t('Illustrated people','Personnages illustrés')}</option>
          <option value="photo">{t('Photography','Photographie')}</option>
        </select>
      </label>}
      <label>{t('Language','Langue')}
        <select value={req.locale} onChange={e=>update({...req,locale:e.target.value as Locale})}>
          <option value="en">English</option><option value="fr">Français</option>
        </select>
      </label>
      <button type="button" className="sb" onClick={()=>change(edition+1)}>
        <RefreshCw size={15}/>{t('More ideas','Autres idées')}
      </button>
    </div>
    {unmatched&&<p role="status">{t('No matching topic. Choose a topic, format or style above.',
      'Aucun résultat. Choisissez un sujet, un format ou un style ci-dessus.')}</p>}
    {writing && Editions ?
      <Suspense fallback={<span role="status">{t('Opening…','Ouverture…')}</span>}>
        <Editions req={req} edition={edition} plan={plan}/>
      </Suspense> : !ready?<p role="status">{t('Preparing layouts…','Préparation des compositions…')}</p>:
      !current||!doc?<p role="status">{t('Try another style or batch.','Essayez un autre style ou une autre série.')}</p>:<>
      <div className="vi-actions">
        <b aria-live="polite">{doc.name}</b>
        {doc.pages.length>1&&<div className="vi-step">
          <button className="sb" aria-label={t('Previous slide','Page précédente')} disabled={!page} onClick={()=>go(page-1)}><ChevronLeft size={16}/></button>
          <span>{page+1} / {doc.pages.length}</span>
          <button className="sb" aria-label={t('Next slide','Page suivante')} disabled={page>=doc.pages.length-1} onClick={()=>go(page+1)}><ChevronRight size={16}/></button>
        </div>}
        {canOpen(current,rights,video)?<button disabled={busy} className="sb dark" onClick={()=>void launch(current)}>{t('Open a copy','Ouvrir une copie')}</button>:
          !features.plans?<span>{t('Preview only','Aperçu uniquement')}</span>:<button className="sb" data-access={blocked(current,rights)} onClick={plan}><LockKeyhole size={14}/>{t('View plans','Voir les offres')}</button>}
      </div>
      {locked(current).map(key=><p key={key}>{key} · {accessLabel(key,rights)}</p>)}
      {issue&&<p role="alert">{issue}</p>}
      <div className="vi-options">
        {ready.map((idea,slot)=><button type="button" key={idea.project.id} data-access={blocked(idea,rights)} disabled={busy}
          aria-pressed={selected===slot} onClick={()=>{choose(slot);say('')}}>
          <Preview p={idea.project.pages[page]??idea.project.pages[0]} format={idea.project.format} lang={idea.project.locale} scale={.42}/>
          <span>{locked(idea).length>0&&<LockKeyhole size={14} aria-label={t('Locked','Verrouillé')}/>}<b>{idea.title[index]}</b>
            {[idea.palette.paper,idea.palette.ink,idea.palette.accent].map((color,i)=><i key={i} style={{background:color}}/>)}
          </span>
        </button>)}
      </div>
      {video?<div className="vi-movie"><PackMovie key={doc.id} design={doc}/></div>:
        doc.pages.length>1&&<div className="vi-strip" role="group" aria-label={t('Complete carousel','Carrousel complet')}>
        {doc.pages.map((p,i)=><button key={p.id} aria-label={t('View slide ','Voir la page ')+(i+1)}
          aria-pressed={i===page} onClick={()=>go(i)}>
          <Preview p={p} format={doc.format} lang={doc.locale} scale={.28}/>
        </button>)}
      </div>}
    </>}
  </section>
}
