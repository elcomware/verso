import { PreviewActions } from '../plans/PreviewActions'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, RefreshCw } from 'lucide-react'
import { useTemplateColours } from '../brand/TemplateColours'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { canReuseLayers, layerAccessKeys, type Rights } from '../creative/access'
import { formats, interpret, styles, topics, type Brief, type Kind, type Topic } from '../creative/ideaTopics'
import type { Project, Locale } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { fonts } from '../rendering/render'
import { PackMovie } from '../packs/PackMovie'
import { campaignVideo } from '../catalog/Campaigns'
import { distinctIdeaBatch } from './ideaBatch'
import { readableLayout } from './layoutQuality'
import { compose } from '../rendering/scene'
import { GallerySplit, GalleryPreview } from '../creation/GalleryControls'
import { libraryIdea, type Idea } from './libraryIdeas'
import { carousels } from '../creative/collections'
import { CarouselText } from './CarouselText'
import { families, storyText, withStoryText, type Layout } from './carouselSuggestions'
import './ideas.css'

const Editions = features.articles ? lazy(()=>import('./Editions')) : null
export type { Kind } from '../creative/ideaTopics'
type Props={reset?:()=>void;fixed?:Kind;query:string;locale:Locale;open:(p:Project)=>void;plan:()=>void}

const layersOf=(idea:Idea)=>idea.project.pages.flatMap(p=>p.layers??[])
function canOpen(idea:Idea,rights:Rights,required:string[]){
  return required.every(key=>rights.enabled(key))&&rights.can('assets.read')&&
    idea.project.pages.length<=rights.pages&&canReuseLayers(layersOf(idea),rights)
}

export default function Ideas({reset,fixed,query,locale,open,plan}:Props) {
  const rights=usePolicy(),index=Number(rights.fr)
  const {enabled,brand}=useTemplateColours(),palette=enabled?brand:null
  const t=(en:string,fr:string)=>rights.fr?fr:en
  const [req,update]=useState<Brief>({locale,kind:fixed??'carousel',topic:'studio',style:'editorial',artwork:'shapes'})
  const [edition,change]=useState(0)
  const [layout,setLayout]=useState<Layout>('mix')
  const [editing,edit]=useState(false)
  const [copies,setCopies]=useState<Partial<Record<Brief['topic'],Topic>>>({})
  const [ready,display]=useState<{idea:Idea;score:number}[]|null>(null)
  const [selected,choose]=useState(0)
  const [page,go]=useState(0)
  const [unmatched,hint]=useState(false)
  const [busy,wait]=useState(false),[issue,say]=useState('')
  const latest=useRef(rights);latest.current=rights
  const {topic,kind,style,artwork}=req
  const carousel=kind==='carousel',custom=carousel?copies[topic]:undefined
  const family=carousel&&layout!=='mix'&&layout!=='illustrated'?layout:null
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
  useEffect(()=>{go(0);choose(0);edit(false)},[kind,topic])
  useEffect(()=>{
    display(null);say('');wait(false)
    if(writing)return
    let live=true
    void fonts.then(()=>{
      if(!live)return
      // Bounded real library materialisation. Stable geometry, asset identity
      // and typography, not freshly generated UUIDs, establish distinctness.
      // Both language proofs are assessed; an imperfect layout remains an
      // explicitly marked editable draft, never a certified design.
      const batch=distinctIdeaBatch((slot,attempt)=>libraryIdea(req,slot,edition+attempt,palette,layout,custom),
        idea=>JSON.stringify([idea.photo?.id,idea.family,idea.project.format,idea.project.pages.map(p=>[
          p.fill,p.layers?.map(l=>[l.kind,l.field,l.elementId,l.decoration,l.face,l.ink,l.x,l.y,l.w,l.h,l.size,l.angle,l.opacity,l.mask,l.photoFit])
        ])]),idea=>{
          let tests=0,passed=0
          for(const page of idea.project.pages)for(const lang of ['en','fr'] as const){
            tests++;if(readableLayout(compose(page,idea.project.format,lang)))passed++
          }
          return tests?passed/tests:0
        },idea=>idea.title[0])
      choose(slot=>slot<batch.length?slot:0);display(batch)
    },()=>{if(live)display([])})
    return ()=>{live=false;active.current++}
  },[req,edition,palette,layout,custom])
  const candidate=ready?.[selected],current=candidate?.idea,doc=current?.project
  const required=current?['packs','tool.templates','tool.graphics',...(video?['video']:[]),
    ...(current.family?['template.'+current.family]:[]),
    ...(carousel&&layout!=='mix'?['action.composition.carousel_layout']:[]),
    ...(custom?['action.composition.carousel_text']:[]),
    ...(current.photo?['photo.'+current.photo.id]:[]),...layerAccessKeys(layersOf(current))]:[]
  async function launch(idea:Idea){
    if(busy||!canOpen(idea,latest.current,required))return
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
      if(!canOpen(idea,latest.current,required))return plan()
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
      {carousel&&<label>{t('Layout','Mise en page')}
        <select data-access="action.composition.carousel_layout" value={layout}
          onChange={e=>{setLayout(e.target.value as Layout);change(0);choose(0)}}>
          <option value="mix">{t('All layouts','Toutes les mises en page')}</option>
          <option value="illustrated">{t('Illustrated','Avec illustrations')}</option>
          {families.map(key=><option key={key} value={key}>{carousels[key].name}</option>)}
        </select>
      </label>}
      {family?<button type="button" className="sb" data-access="action.composition.carousel_layout"
        onClick={()=>setLayout(families[(families.indexOf(family)+1)%families.length])}>
        {t('Next layout','Modèle suivant')}<ChevronRight size={15}/>
      </button>:<button type="button" className="sb" onClick={()=>{change(edition+1);choose(0)}}>
        <RefreshCw size={15}/>{t('More ideas','Autres idées')}
      </button>}
    </div>
    {editing&&carousel&&<CarouselText text={storyText(custom??topics[topic],req.locale)}
      original={storyText(topics[topic],req.locale)} locale={req.locale} page={page} fr={rights.fr}
      close={()=>edit(false)} apply={(text,slide)=>{
        if(!latest.current.requireAccess('action.composition.carousel_text'))return
        const revised=withStoryText(custom??topics[topic],req.locale,text)
        const reset=(['en','fr'] as const).every(lang=>
          JSON.stringify(storyText(revised,lang))===JSON.stringify(storyText(topics[topic],lang)))
        setCopies({...copies,[topic]:reset?undefined:revised})
        go(slide);edit(false)
      }}/>}
    {unmatched&&<p role="status">{t('No matching topic. Choose a topic, format or style above.',
      'Aucun résultat. Choisissez un sujet, un format ou un style ci-dessus.')}</p>}
    {writing && Editions ?
      <Suspense fallback={<span role="status">{t('Opening…','Ouverture…')}</span>}>
        <Editions req={req} edition={edition} plan={plan}/>
      </Suspense> : !ready?<p role="status">{t('Preparing layouts…','Préparation des compositions…')}</p>:
      !current||!doc?<p role="status">{t('Try another style or batch.','Essayez un autre style ou une autre série.')}</p>:<>
      {issue&&<p role="alert">{issue}</p>}
      <GallerySplit className="vi-gallery-split" results={<div className="vi-options" data-carousel={carousel}>
        {ready.map(({idea,score},slot)=><button type="button" key={idea.project.id} disabled={busy}
          aria-label={idea.title[index]} aria-pressed={selected===slot} onClick={()=>{choose(slot);say('')}}>
          <Preview p={idea.project.pages[page]??idea.project.pages[0]} format={idea.project.format} lang={idea.project.locale} scale={.42}
            description={carousel?(idea.project.format==='square'?t('Square','Carré'):t('Portrait','Portrait')):undefined}/>
          <span><b>{idea.title[index]}</b>
            {[idea.palette.paper,idea.palette.ink,idea.palette.accent].map((color,i)=><i key={i} style={{background:color}}/>)}
          </span>{score<1&&<small className="vi-review-note">{t('Review layout','Vérifier la mise en page')}</small>}
        </button>)}
      </div>} preview={<GalleryPreview className="vi-selected" title={doc.name} label={t('Selected preview','Aperçu de la sélection')}
        summary={current.title[index]+' · '+doc.pages.length+' '+t('page(s)','page(s)')}>
      {candidate&&candidate.score<1&&<p role="status" className="vi-review-note">{t('Review text fit before use.','Vérifiez la disposition du texte avant utilisation.')}</p>}
      {video?<div className="vi-movie"><PackMovie key={doc.id} design={doc}/></div>:
        <div className="vi-selected-art"><Preview p={doc.pages[page]??doc.pages[0]} format={doc.format} lang={doc.locale} scale={.65}/></div>}
            <div className="vi-actions">
        {carousel&&<button type="button" className="sb" data-access="action.composition.carousel_text"
          onClick={()=>edit(true)}><Pencil size={15}/>{t('Edit text','Modifier le texte')}</button>}
        {doc.pages.length>1&&<div className="vi-step">
          <button className="sb" aria-label={t('Previous slide','Page précédente')} disabled={!page} onClick={()=>go(page-1)}><ChevronLeft size={16}/></button>
          <span>{page+1} / {doc.pages.length}</span>
          <button className="sb" aria-label={t('Next slide','Page suivante')} disabled={page>=doc.pages.length-1} onClick={()=>go(page+1)}><ChevronRight size={16}/></button>
        </div>}
        <PreviewActions access={required} pages={doc.pages.length}>
          <button disabled={busy||!rights.can('projects.write')||!rights.can('assets.read')}
            className="sb dark" onClick={()=>canOpen(current,rights,required)?void launch(current):plan()}>
            {t('Open a copy','Ouvrir une copie')}
          </button>
        </PreviewActions>
      </div>

      {video?null:
        doc.pages.length>1&&<div className="vi-strip" role="group" aria-label={t('Complete carousel','Carrousel complet')}>
        {doc.pages.map((p,i)=><button key={p.id} aria-label={t('View slide ','Voir la page ')+(i+1)}
          aria-pressed={i===page} onClick={()=>go(i)}>
          <Preview p={p} format={doc.format} lang={doc.locale} scale={.28}/>
        </button>)}
      </div>}
      </GalleryPreview>}/>
    </>}
  </section>
}
