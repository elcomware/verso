import { getSceneAccess } from '../animation/motionAccess'
import { PreviewActions } from '../plans/PreviewActions'
import { Dialog } from '../../ui/UI'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FilePlus2, Maximize2, Search } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { accessLabel, blockedLayerKey, canReuseLayers, entitled, layerAccessKeys, type Pack } from '../creative/access'
import { BrandChoice, useTemplateColours } from '../brand/TemplateColours'
import { pageColours } from '../brand/templatePalette'
import { useCovers } from '../creative/CarouselPreview'
import { carousels, collectionAccess, isCarousel, openCollection, type CarouselKey } from '../creative/collections'
import { libraryTemplates, templateSample } from '../creative/templateLibrary'
import { normalise } from '../creative/photos'
import { makePage, templates, projectContentTypes, type Locale, type Page, type Project, type ProjectContentType } from '../projects/model'
import { Preview } from '../rendering/Preview'
import type { Format } from '../projects/formats'
import { validLayers } from '../layers/layers'
import { diagram, entries, kinds, frenchKinds } from './diagrams'
import { fitPageTemplate } from './pageTemplate'
import './pageLayouts.css'

type Props = {
  kind:ProjectContentType; format:Format; locale:Locale; duration:number
  blank:()=>void; apply:(page:Page)=>void; plan:()=>void
}
type Choice = {
  rule:string; label:string; keywords:string; pack?:Pack
} & ({album:CarouselKey; index:number}|{page:Page; format:Format; video?:Project})
type Group = {title:string; choices:Choice[]}
const names={
  video:['Video scenes','Scènes vidéo'],poster:['Posts & posters','Affiches'],
  carousel:['Carousel slides','Carrousels'],diagram:['Diagrams','Diagrammes'],
  infographic:['Infographics','Infographies'],
}
const posterNames=['Annonce','Le mot du fondateur','Liste de contrôle web','Impact en chiffres','Marque à la une','Lancer une discussion']

function layouts(kind:ProjectContentType,locale:Locale,format:Format,fr:boolean):Group[] {
  const groups:Group[]=[]
  if(kind==='poster'){
    groups.push({title:'',choices:templates.map(({name},i)=>({
      rule:'template.poster.'+i,label:fr?posterNames[i]:name,keywords:name+' '+posterNames[i],page:makePage(i),format,
    }))})
  }
  for(const template of libraryTemplates){
    const {key,name,pack}=template
    if(template.kind!==kind||pack&&!features.packs)continue
    const title=name[Number(fr)],keywords=name.join(' ')
    if(isCarousel(key)){
      groups.push({title,choices:Array.from({length:template.pages},(_,index)=>({
        rule:'template.'+key,label:'Page '+(index+1),keywords:keywords+' '+carousels[key].keywords,pack,album:key,index,
      }))})
    }else if(key==='infographic'){
      groups.push({title,choices:[2,3,4,5].map(n=>{
        const doc=templateSample(key,locale,n)
        return {rule:'template.'+key,label:n+(fr?' étapes':' steps'),keywords,page:doc.pages[0],format:doc.format}
      })})
    }else{
      const doc=templateSample(key,locale)
      groups.push({title:doc.pages.length>1?title:'',choices:doc.pages.map((page,i)=>({
        rule:'template.'+key,label:doc.pages.length>1?(fr?'Scène ':'Scene ')+(i+1):title,
        keywords:[keywords,page.en.title,page.fr.title,page.en.alt,page.fr.alt].join(' '),pack,page,format:doc.format,
        video:page.timing?.stage?{...doc,format}:undefined,
      })).filter(choice=>key!=='firstline'||!!choice.page.layers?.length)})
    }
  }
  if(kind==='diagram'){
    groups.push({title:'',choices:kinds.slice(1,10).map((name,i)=>{
      const n=i+1
      const doc=diagram(n,(locale==='fr'?frenchKinds:kinds)[n],entries(n,locale==='fr'),new Date().getMonth(),undefined,locale)
      return {rule:'template.diagram.'+n,label:fr?frenchKinds[n]:name,keywords:name+' '+frenchKinds[n],page:doc.pages[0],format:doc.format}
    })})
  }
  // Show single-page templates together before multi-scene collections.
  const singles=groups.filter(group=>!group.title).flatMap(group=>group.choices)
  return [...(singles.length?[{title:'',choices:singles}]:[]),...groups.filter(group=>group.title)]
}

export function PageLayouts(props:Props) {
  const rights=usePolicy(), {fr}=rights
  const {enabled,brand}=useTemplateColours()
  const t=(en:string,french:string)=>fr?french:en
  const active=useRef({rights,props})
  active.current={rights,props}
  const [detail,preview]=useState<{title:string;choice:Choice}>()
  const [waiting,wait]=useState(false)
  const [failed,error]=useState(false)
  const [kind,category]=useState<ProjectContentType>(props.kind==='mockup'?'poster':props.kind)
  const cover=useCovers(kind==='carousel')
  const [term,search]=useState('')
  const mounted=useRef(false)
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
  const writable=rights.can('projects.write')&&rights.enabled('tool.templates')
  const {locale,format,duration}=props
  const groups=useMemo(()=>layouts(kind,locale,format,fr).map(group=>({...group,
    choices:group.choices.map(c=>'album' in c?c:{...c,page:fitPageTemplate(
      enabled&&brand?pageColours(c.page,brand):c.page,c.format,format,duration)}),
  })),[kind,locale,format,duration,fr,enabled,brand])
  const query=normalise(term)
  const shown=groups.map(group=>({...group,choices:group.choices.filter(c=>
    normalise(c.keywords+' '+c.label).includes(query))})).filter(group=>group.choices.length)

  const rule=(c:Choice,r=rights)=>'album' in c
    ?collectionAccess(c.album).find(key=>!r.enabled(key))??c.rule
    :!r.enabled(c.rule)?c.rule:getSceneAccess(c.page.timing).find(key=>!r.enabled(key))??blockedLayerKey(c.page.layers??[],r)??c.rule
  const requirements=(c:Choice)=>'album' in c?collectionAccess(c.album):[
    c.rule,'tool.templates',...(c.pack?['pack.'+c.pack]:[]),...(kind==='video'?['video']:[]),
    ...getSceneAccess(c.page.timing),'background.'+c.page.style,...(c.page.layers?['tool.graphics',...layerAccessKeys(c.page.layers)]:[])]
  async function choose(c:Choice) {
    if(!rights.requireAccess(rule(c)))return
    if(!entitled(c.pack,rights))return props.plan()
    wait(true)
    error(false)
    try {
      let page:Page|undefined
      if('album' in c){
        const doc=await openCollection(c.album,rights,()=>active.current.rights)
        const slide=doc?.pages[c.index]
        if(doc&&slide)page=fitPageTemplate(enabled&&brand?pageColours(slide,brand):slide,doc.format,format,duration)
      }else page=c.page
      if(!mounted.current)return
      const {rights:now,props:latest}=active.current
      if(!now.requireAccess(rule(c,now)))return
      if(!entitled(c.pack,now)||kind==='video'&&!now.enabled('video'))return latest.plan()
      if(!page||!now.enabled('tool.templates')||!now.can('assets.read')||!now.can('projects.write')||
        page.layers&&!canReuseLayers(page.layers,now)||!validLayers(page))return error(true)
      latest.apply(page)
    }catch{if(mounted.current)error(true)}
    finally{if(mounted.current)wait(false)}
  }
  return <div className="page-layouts">
    <div className="layout-options">
      <select aria-label={t('Template category','Catégorie de modèles')} value={kind} disabled={waiting}
        onChange={e=>{category(e.target.value as ProjectContentType);search('');error(false)}}>
        {projectContentTypes.filter(k=>k!=='mockup').filter(k=>k!=='video'||rights.enabled('video')).map(k=>
          <option key={k} value={k}>{names[k][Number(fr)]}</option>)}
      </select>
      <button data-access="tool.blank" type="button" className="lineBtn" disabled={!writable||waiting} onClick={props.blank}>
        <FilePlus2/>{t('Blank canvas','Page vierge')}
      </button>
    </div>
    <label className="layout-search"><Search aria-hidden/>
      <input type="search" value={term} onChange={e=>search(e.target.value)}
        aria-label={t('Find a page template','Rechercher un modèle de page')}
        placeholder={t('Search this category','Rechercher dans la catégorie')}/>
    </label>
    <BrandChoice compact/>
    {waiting&&<p role="status">{t('Preparing page…','Préparation de la page…')}</p>}
    {failed&&<p role="alert">{t('This page could not be added.','Impossible d’ajouter cette page.')}</p>}
    {!shown.length&&<p role="status">{t('No matching templates.','Aucun modèle correspondant.')}</p>}
    {shown.map(({title,choices},i)=><section key={kind+i}>
      {title&&<h3 className="eyebrow">{title}</h3>}
      <div className="gallery">{choices.map(c=>{
        const locked=requirements(c).some(key=>!rights.enabled(key))||!entitled(c.pack,rights)
        const name=[title,c.label].filter(Boolean).join(' · ')
        const inspect=()=>preview({title:name,choice:c})
        return <div className="layout-card" key={name}>
          <button type="button" className="tile" disabled={waiting}
            aria-label={locked?name:[name,c.pack?accessLabel(c.pack,rights):''].filter(Boolean).join(' · ')}
            onClick={()=>locked||!writable||!rights.can('assets.read')?inspect():void choose(c)}>
            {'album' in c?cover(c.album,c.index,.18):
              <Preview p={c.page} video={c.video} format={format} lang={locale} scale={.22} lazy/>}
            <span>{c.label}</span>
          </button>
          <button type="button" className="layout-inspect" disabled={waiting} onClick={inspect}
            aria-label={t('Preview ','Aperçu ')+name}><Maximize2 size={14}/></button>
        </div>
      })}</div>
    </section>)}
    {detail&&<Dialog title={detail.title} close={()=>preview(undefined)} width={580} closeLabel={t('Close','Fermer')}>
      <div className="layout-detail">
        {'album' in detail.choice?cover(detail.choice.album,detail.choice.index,.55):
          <Preview p={detail.choice.page} video={detail.choice.video} format={format} lang={locale} scale={.6}/>}
      </div>
      <PreviewActions access={requirements(detail.choice)}>
        <button type="button" className="sb dark" disabled={waiting||!rights.can('projects.write')||!rights.can('assets.read')}
          onClick={()=>{preview(undefined);void choose(detail.choice)}}>{t('Use template','Utiliser le modèle')}</button>
      </PreviewActions>
    </Dialog>}
  </div>
}
