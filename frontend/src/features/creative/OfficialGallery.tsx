import { useEffect, useMemo, useRef, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { GalleryFilter } from '../creation/CreationModes'
import { StarterGallery } from '../creation/StarterGallery'
import { Board } from '../articles/Articles'
import { ReadingCopy, Thumbnail } from '../articles/WritingGallery'
import type { Article } from '../articles/articlePlan'
import { formatInfo, type Locale, type Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import {browseFocus} from '../rendering/browseFocus'
import { getSceneAccess } from '../animation/motionAccess'
import { canReuseLayers, layerAccessKeys } from './access'
import { Film } from './CreativeGallery'
import { formats, readStarter, starterStoryboard, type Starter } from './official'
import { resources } from '../../../../assets/builtin/manifest.json'
import './official.css'
import { PlanComparison } from '../plans/PlanComparison'
import {plans,pageLimit,videoSceneLimit} from '../plans/plans'
import {availabilityLabel} from '../plans/previewAvailability'
import {Copy, Globe, Layers, LockKeyhole, Package, Scaling, SlidersHorizontal, ChevronLeft, ChevronRight} from 'lucide-react'
import { StarterFilters } from './StarterFilters'
import './folioGallery.css'

import {entries as catalog,staticProofFocus} from './starterSources'
const entries=[...catalog].sort((a,b)=>Object.keys(formats).indexOf(a.m.format)-Object.keys(formats).indexOf(b.m.format))
// The broad project collection introduces actual editable formats instead of
// starting with an entire page (or several pages) of posters. These are IDs
// of inventoried starters, not alternate names or generated artwork.
const collectionOrder=[
  'showcase-coastal-forms','trail','showcase-built-for-work','seeds',
  'rain-film','clay','walk','rain','moon','cast','wheel',
]
const labels:Record<string,[string,string]>={
  posters:['Poster','Affiche'],carousels:['Carousel','Carrousel'],infographics:['Infographic','Infographie'],
  diagrams:['Diagram','Diagramme'],articles:['Article','Article'],books:['Book','Livre'],video:['Video','Vidéo'],
  whiteboard:['Whiteboard','Tableau blanc'],'animation-2d':['2D animation','Animation 2D'],'animation-3d':['3D animation','Animation 3D'],
  education:['Education','Éducation'],community:['Community','Vie locale'],environment:['Environment','Environnement'],
  culture:['Culture','Culture'],graphic:['Graphic','Graphique'],illustrated:['Illustrated','Illustré'],
  editorial:['Editorial','Éditorial'],technical:['Technical','Technique'],writing:['Write','Écrire'],design:['Design','Création'],
  portrait:['Portrait','Portrait'],square:['Square','Carré'],landscape:['Landscape','Paysage'],
  short:['≤ 60 s','≤ 60 s'],long:['> 60 s','> 60 s'],print:['Print','Imprimé'],web:['Web','Web'],
}
function PosterFacts({doc, starter, bytes, fr, industry, style}:{
  doc:Project; starter:Starter; bytes:number; fr:boolean; industry:string; style:string
}) {
  const [width,height]=formatInfo(doc.format)
  const divisor=(a:number,b:number):number=>b?divisor(b,a%b):a
  const unit=divisor(width,height)
  const layers=doc.pages.flatMap(page=>page.layers??[]).filter(layer=>!layer.locked)
  const count=layers.length
  const t=(en:string,french:string)=>fr?french:en
  const copy=layers.some(l=>l.kind==='text')&&layers.some(l=>l.kind==='image')
  return <div className="poster-facts">
    <strong>{t('Poster','Affiche')} · {industry}</strong>
    <h3>{doc.name}</h3>
    <p>{copy?t('Customize the text and photography to make this poster your own.',
      'Personnalisez les textes et les photos de cette affiche.'):
      t('Edit the layout and colours in your own copy.','Personnalisez la composition et les couleurs dans votre copie.')}</p>
    <ul>
      <li><Scaling/>{width} × {height} px · {width/unit}:{height/unit}</li>
      <li><Layers/>{doc.pages.length} page{doc.pages.length>1?'s':''} · {count} {fr?
        count===1?'calque modifiable':'calques modifiables':count===1?'editable layer':'editable layers'}</li>
      <li><Globe/>{doc.locale==='fr'?t('French','Français'):t('English','Anglais')}</li>
      <li><Package/>Verso · {style}</li>
    </ul>
    <details>
      <summary>{t('File and licence','Fichier et licence')}</summary>
      {t('Installed','Installé')} · {Math.ceil(bytes/1024)} {t('KB document','Ko de document')}
      <p>{t(starter.license,'Verso · Copie modifiable dans l’application. Redistribution des médias seuls interdite.')}</p>
    </details>
    <p>{t('Your copy opens in Design. The original starter stays unchanged.',
      'Votre copie s’ouvre dans Création. Le modèle original reste intact.')}</p>
  </div>
}

function requirements(m:Starter,doc:Project|Article){
  const keys=['tool.templates',m.gate]
  if('pages' in doc){
    keys.push('tool.graphics',doc.videoProject?'video':'create.'+doc.contentType,
      ...doc.pages.flatMap(p=>getSceneAccess(p.timing)),...layerAccessKeys(doc.pages.flatMap(p=>p.layers??[])))
    if(m.id==='moon')keys.push('video.audio')
  }else keys.push(m.format)
  return [...new Set(keys)]
}
export function Proof({doc,start,fr,pageIndex,onPreviewPage}:{doc:Project;start:number;fr:boolean;pageIndex?:number;onPreviewPage?:(index:number)=>void}){
  const [local,setLocal]=useState(start)
  const index=Math.max(0,Math.min(doc.pages.length-1,pageIndex??local))
  const set=(n:number)=>onPreviewPage?onPreviewPage(n):setLocal(n)
  const page=doc.pages[index]
  return <>
    {doc.videoProject?<Film key={page.id} project={doc} scene={index}/>:<Preview key={page.id} p={page} format={doc.format} lang={doc.locale} scale={.6}/>}
    {doc.pages.length>1&&<section className="starter-storyboard" aria-label={fr?'Planche de prévisualisation':'Starter storyboard'}>
      <header>
        <span aria-live="polite">{doc.videoProject?(fr?'Scène':'Scene'):'Page'} {index+1} / {doc.pages.length}</span>
        <span className="starter-storyboard-title" title={page[doc.locale].title||page[doc.locale].alt}>{page[doc.locale].title||page[doc.locale].alt}</span>
        <button type="button" className="iconbtn" disabled={!index} aria-label={fr?'Précédent':'Previous preview'} onClick={()=>set(index-1)}><ChevronLeft size={17}/></button>
        <button type="button" className="iconbtn" disabled={index===doc.pages.length-1} aria-label={fr?'Suivant':'Next preview'} onClick={()=>set(index+1)}><ChevronRight size={17}/></button>
      </header>
      <div className="starter-storyboard-strip">
        {starterStoryboard(doc,index).map(({page:sample,index:n,title})=><button key={sample.id} type="button"
          aria-pressed={n===index} aria-label={(doc.videoProject?(fr?'Scène':'Scene'):'Page')+' '+(n+1)+' · '+title}
          title={title} onClick={()=>set(n)}>
          {doc.videoProject?<Film project={doc} scene={n} still/>:
            <Preview p={sample} format={doc.format} lang={doc.locale} scale={.14} still/>}
          <span>{n+1}{doc.videoProject?' · '+sample.duration+' s':''}</span>
        </button>)}
      </div>
      {doc.pages.length>5&&<label className="cg-shot">{fr?'Aller à':'Jump to'} <select value={index} onChange={e=>set(Number(e.target.value))}>
        {doc.pages.map((p,n)=><option key={p.id} value={n}>{n+1} · {p[doc.locale].title||p[doc.locale].alt}</option>)}
      </select></label>}
    </section>}
    <details><summary>{fr?'Structure modifiable':'Editable structure'}</summary>
      {page.timing?.stage&&<p>{fr?'Personnages et caméra':'Cast and camera'}</p>}
      {page.timing?.wheel&&<p>{fr?'Roue et mesures':'Wheel and measurements'}</p>}
      <ol>{page.layers?.map(l=><li key={l.id}>{l[doc.locale]||l.name||l.kind}</li>)}</ol>
    </details>
  </>
}

type Props={sharedSearch?:{term:string;clear:()=>void};compare?:()=>void;collection?:boolean;initialFormat?:string;onFormatChange?:(format?:string)=>void;kind?:string;writing:boolean;workspace:string;zone:string;open:(p:Project,available:()=>boolean)=>Promise<void>;video:(p:Project)=>void}
export default function OfficialGallery({sharedSearch,compare,collection,kind,writing,workspace,zone,open,video,initialFormat,onFormatChange}:Props){
  const rights=usePolicy(),{fr}=rights,t=(a:string,b:string)=>fr?b:a
  const [included,include]=useState(false)
  const [anchor,stage]=useState<HTMLButtonElement>()
  const [locale,language]=useState<Locale>(fr?'fr':'en')
  const [filters,setFilters]=useState<Record<string,string>>(initialFormat?{format:initialFormat}:{})
  function filter(next:Record<string,string>) {
    setFilters(next)
    if (filters.format!==next.format) onFormatChange?.(next.format || undefined)
  }
  const [comparing,setComparing] = useState(false)
  const [localTerm,search]=useState(''),[draft,edit]=useState<Article>()
  const term=sharedSearch?.term??localTerm
  const [busy,wait]=useState(false),[error,warn]=useState(false)
  const active=useRef(true),current=useRef(rights)
  current.current=rights
  useEffect(()=>{active.current=true;return()=>{active.current=false}},[])
  const label=(key:string)=>labels[key]?.[Number(fr)]??key
  const [chosen,select]=useState('')
  const [proofPage,setProofPage]=useState<{id:string;locale:Locale;index:number}>()
  const [loaded,setLoaded]=useState<Record<string,string>>({})
  const rows=useMemo(()=>entries.filter(({m})=>(!kind||formats[m.format]===kind)&&
    (m.capability!=='writing'||writing)&&(m.capability!=='video'||features.video)&&
    (features.packs||!['template.diagram','template.video'].includes(m.gate))).map(({m,proof})=>{
      const raw=loaded[m.id+':'+locale]
      const thumb=proof(locale)
      if(raw===undefined)return {m,thumb,doc:undefined,copy:():never=>{throw Error()},size:thumb?'1080 × 1350':'',bytes:0,seconds:0}
      const copy=()=>readStarter(m,raw,locale,resources)
      let doc
      try{doc=copy()}catch{return {m,thumb,doc:undefined,copy,size:'',bytes:0,seconds:0}}
      const seconds='pages' in doc&&doc.videoProject?doc.pages.reduce((sum,p)=>sum+p.duration,0):0
      const size=seconds?seconds>60?'long':'short':'pages' in doc?formatInfo(doc.format).slice(0,2).join(' × '):doc.layout?.paper??'web'
      return {m,thumb,doc,copy,size,seconds,bytes:new Blob([raw]).size}
    }),[kind,writing,locale,loaded])
  type Row=typeof rows[number]
  const value=(row:Row,k:string)=>{
    if(k==='size') return row.size
    if(k==='orientation') {
      const [width,height]=row.size.split(' × ').map(Number)
      return !width||!height?'':width===height?'square':width>height?'landscape':'portrait'
    }
    return row.m[k as 'format'|'industry'|'style'|'capability']
  }
  const posters=kind==='poster'&&!collection
  const templates=!kind&&!collection
  const featuredView=posters||(templates&&!Object.values(filters).some(Boolean)&&!term.trim()&&!included)
  const featured=['showcase-coastal-forms','showcase-built-for-work','showcase-room-to-grow','showcase-flux-studio',
    ...(featuredView?['showcase-open-air','showcase-room-to-work','showcase-built-for-learning','showcase-the-brand-book','showcase-in-good-hands']:['cycle'])]
  const mixedCollection=!!collection&&!kind&&!Object.values(filters).some(Boolean)&&!term.trim()&&!included
  const order=mixedCollection?collectionOrder:featured
  const rank=(id:string)=>order.includes(id)?order.indexOf(id):order.length
  const visible=rows.filter(row=>(!included||(row.doc&&allowed(row.m,row.doc)))&&Object.entries(filters).every(([k,v])=>!v||value(row,k)===v)&&
    Object.values(row.m.names).join(' ').toLocaleLowerCase().includes(term.trim().toLocaleLowerCase())).sort((a,b)=>rank(a.m.id)-rank(b.m.id))
  const focused=visible.find(r=>r.m.id===chosen)??visible[0]
  // Keep project JSON out of the entry chunk. Poster tiles use small rendered proofs;
  // load a full editable master only for the active preview.
  useEffect(()=>{
    let live=true
    for(const row of rows){
      if(!included&&row.thumb&&row.m.id!==focused?.m.id)continue
      const key=row.m.id+':'+locale
      if(loaded[key]!==undefined)continue
      const entry=entries.find(e=>e.m.id===row.m.id)!
      void entry.source(locale).catch(()=>'').then(raw=>{if(live)setLoaded(old=>({...old,[key]:raw}))})
    }
    return ()=>{live=false}
  },[locale,kind,writing,focused?.m.id,included])
  const reset=()=>{filter({});search('');include(false);sharedSearch?.clear()}
  const unavailable=t('Missing or incompatible source or asset.','Source ou ressource absente ou incompatible.')
  function allowed(m:Starter,doc:Project|Article){
    const r=current.current
    return active.current&&requirements(m,doc).every(key=>r.enabled(key))&&('pages' in doc?
      r.can('assets.read')&&doc.pages.length<=r.projectLimit(doc)&&canReuseLayers(doc.pages.flatMap(p=>p.layers??[]),r):
      r.can('articles.write')||r.can('jobs.write'))
  }
  async function launch({m,copy}:Row,close:()=>void){
    if(busy)return
    wait(true);warn(false)
    let rollback:(()=>Promise<unknown>)|undefined
    try{
      const doc=copy()
      if(!allowed(m,doc))throw Error()
      if(!('pages' in doc)){close();edit(doc);return}
      if(m.id==='moon'){
        const {attachMoonAudio}=await import('../video/motionAudio')
        rollback=await attachMoonAudio(doc.id)
      }
      if(!allowed(m,doc))throw Error()
      await open(doc,()=>allowed(m,doc))
    }catch{
      await rollback?.()
      if(active.current)warn(true)
    }finally{if(active.current)wait(false)}
  }
  const facets=Object.entries({format:'Format',industry:t('Industry','Secteur'),orientation:'Orientation',
    style:'Style',capability:t('Editor','Éditeur'),size:t('Size or duration','Taille ou durée')})
    .flatMap(([key,title])=>{
      if(sharedSearch&&key==='format')return []
      const values=[...new Set(rows.map(row=>value(row,key)).filter(Boolean))]
      // The actual poster inventory currently has one orientation. Show that
      // factual restriction instead of hiding the field or offering a fake
      // alternative. Other collection filters retain their original behavior.
      const fixed=posters&&key==='orientation'&&values.length===1&&rows.every(row=>value(row,key)===values[0])
      return values.length>1||fixed?[{key,title,values,fixed}]:[]
    })
  return <>
    {!collection&&!posters&&!templates&&<div className="sh-find official-filters">
      <GalleryFilter label={t('Language','Langue')} value={locale} set={language} options={[[ 'en','English'],['fr','Français']]}/>
      {facets.map(({key,title,values})=><GalleryFilter key={key} label={title} value={filters[key]??''}
        set={v=>filter({...filters,[key]:v})} options={[[ '',title],...values.map(v=>[v,label(v)] as const)]}/>)}
    </div>}
    {anchor&&<StarterFilters fr={fr} compact={posters} initial={{locale,filters,included}} anchor={anchor} label={label}
      facets={facets} close={()=>stage(undefined)}
      apply={draft=>{language(draft.locale);filter(draft.filters);include(draft.included);stage(undefined)}}/>}
    <StarterGallery modalPreview={!!collection} key={locale}
      previewTitle={row=>row.m.format==='posters'?t('Starter project','Projet modèle'):undefined}
      className={'official'+(!collection?' inline-official-preview':'')+(collection||posters||templates?' folio-starters':'')+(posters||templates?' poster-shelf':'')}
      shelf={featuredView?{featured:5,more:4,heading:t('More posters','Autres affiches')}:undefined}
      filters={<>{included&&<button type="button" className="sb" onClick={()=>include(false)}>{t('Show all starters','Tous les modèles')}</button>}
      <button type="button" className="sb" aria-haspopup="dialog" aria-expanded={!!anchor} onClick={e=>stage(e.currentTarget)}><SlidersHorizontal size={16}/>{t('Filters','Filtres')}</button></>} onCurrent={row=>select(row.m.id)} title={collection?t('Built-in starters','Modèles intégrés'):t('Official projects','Projets officiels')}
      selectedPreviewLabel={t('Selected project preview','Aperçu du projet sélectionné')}
      description={!collection?t('Complete editable starters. Open an independent copy; Page templates are reusable layouts.','Projets complets et modifiables. Ouvrez une copie indépendante ; les modèles de page sont des compositions réutilisables.'):undefined}
      search={{label:posters?t('Search posters','Chercher une affiche'):templates?t('Search official projects','Chercher un projet officiel'):t('Find a project','Chercher un projet'),term,set:search,external:!!sharedSearch}} clear={reset}
      items={visible} identify={r=>'official:'+r.m.id} name={r=>r.m.names[locale]}
      summary={r=>label(posters?r.m.industry:r.m.format)+' · '+(r.seconds?Math.round(r.seconds)+' s':label(r.size))}
      access={r=>r.doc?requirements(r.m,r.doc):[]}
      thumbnail={({m,doc,thumb})=>{
        const focal=doc&&'pages' in doc?browseFocus(doc.pages[m.preview],doc.format,locale):staticProofFocus(m.id,locale)
        return thumb?<img loading="lazy" src={thumb} alt="" style={{width:'100%',height:'100%',objectFit:'cover',
          objectPosition:focal?focal.x+' '+focal.y:undefined}}/>:!doc?unavailable:'pages' in doc?doc.videoProject?<Film project={doc} scene={m.preview} still stillScale={.35} browse/>:
          <Preview p={doc.pages[m.preview]} format={doc.format} lang={locale} scale={.52} browse/>:<Thumbnail item={{draft:doc,name:label(m.format),group:m.style,n:3}}/>
      }}
      preview={({doc,m})=>loaded[m.id+':'+locale]===undefined?<progress/>:!doc?unavailable:'pages' in doc?<Proof doc={doc} start={m.preview} fr={fr} pageIndex={proofPage?.id===m.id&&proofPage.locale===locale?proofPage.index:m.preview}
        onPreviewPage={index=>setProofPage({id:m.id,locale,index})}/>:<>
        <ReadingCopy draft={doc} fr={fr}/>
        <details><summary>{t('Editable structure','Structure modifiable')}</summary>
          <ol>{doc.blocks.map(b=><li key={b.id}>{b.text.slice(0,60)||t('Page break','Saut de page')}</li>)}</ol>
        </details></>}
      details={({doc,m,bytes},expanded)=>expanded&&m.format==='posters'&&doc&&'pages' in doc?
        <PosterFacts doc={doc} starter={m} bytes={bytes} fr={fr} industry={label(m.industry)} style={label(m.style)}/>:!expanded&&doc&&'pages' in doc&&m.format==='posters'?<>
        <div>{doc.pages.length} {t('page','page')} · {doc.pages.flatMap(p=>p.layers??[]).filter(l=>!l.locked).length} {t('editable layers','calques modifiables')}</div>
        <small>{doc.locale==='fr'?t('French','Français'):t('English','Anglais')} · {label(m.industry)} · Verso</small>
        <details><summary>{t('File and licence','Fichier et licence')}</summary>
          {t('Installed','Installé')} · {Math.ceil(bytes/1024)} {t('KB document','Ko de document')}
          <p>{t(m.license,'Verso · Copie modifiable dans l’application. Redistribution des médias seuls interdite.')}</p>
        </details>
        </>:doc&&<>
        {t('Installed','Installé')} · {Math.ceil(bytes/1024)} {t('KB document','Ko de document')} · {label(m.industry)} · {label(m.style)}
        <div>{'pages' in doc?doc.pages.length+(doc.videoProject?t(' scene',' scène'):' page')+(doc.pages.length>1?'s':''):doc.blocks.length+t(' editable blocks',' blocs modifiables')}</div>
        {m.id==='moon'&&<div>{t('English voice and score on separate tracks','Voix anglaise et musique sur pistes séparées')}</div>}
        <small>{t(m.license,'Verso · Copie modifiable dans l’application. Redistribution des médias seuls interdite.')}</small>
      </>}
      unavailableAction={({m,doc},close)=>{
        if(!doc||allowed(m,doc))return null
        const keys=requirements(m,doc)
        const denied=keys.find(key=>!rights.enabled(key))
        const count='pages' in doc?doc.pages.length:0
        const capacity=keys.includes('video')?videoSceneLimit:pageLimit
        const over=count>capacity(rights.plan,rights.base)
        const eligible=plans.filter(plan=>count<=capacity(plan,rights.base)&&keys.every(key=>rights.eligible(key).includes(plan)))
        return <div className="starter-actions locked-starter">
          <p><LockKeyhole size={16}/><span>
            {(denied||over) ? <>
              <strong>{t('This starter is outside your current plan.','Ce modèle n’est pas inclus dans votre offre actuelle.')}</strong>
              <small>{denied?rights.label(denied):count+(keys.includes('video')?t(' scenes',' scènes'):t(' pages',' pages'))}
                {' · '+availabilityLabel(eligible,fr)}</small>
            </> : t('Check workspace permissions.','Vérifiez les autorisations de cet espace.')}
          </span></p>
          {compare&&(denied||over)&&eligible.length>0&&<button type="button" className="sb dark" onClick={()=>setComparing(true)}>{t('Compare plans','Comparer les offres')}</button>}
          <button type="button" className="sb" onClick={()=>{close();reset();include(true)}}>{t('Browse included starters','Parcourir les modèles inclus')}</button>
        </div>
      }}
      actions={(row,close)=>row.doc&&<>
        <button type="button" className="sb dark" disabled={busy||!allowed(row.m,row.doc)&&requirements(row.m,row.doc).every(k=>rights.enabled(k))}
          onClick={()=>void launch(row,close)}>{row.m.format==='posters'&&<Copy size={16} aria-hidden/>}{busy?t('Opening…','Ouverture…'):t('Use starter','Utiliser le projet')}</button>
        {!allowed(row.m,row.doc)&&<small>{t('Check plan, permissions and page limit.','Vérifiez l’offre, les droits et la limite de pages.')}</small>}
        {error&&<small role="alert">{t('Could not open a copy.','Impossible d’ouvrir une copie.')}</small>}
      </>}/>
    {comparing && compare && <PlanComparison close={()=>setComparing(false)}
      manage={()=>{setComparing(false);compare()}}/>}
    {draft&&<Board fr={fr} workspace={workspace} zone={zone} kind={draft.kind} locale={draft.locale}
      onMotion={rights.enabled('video')?video:undefined} initial={{official:draft}} close={()=>edit(undefined)}/>}
  </>
}
