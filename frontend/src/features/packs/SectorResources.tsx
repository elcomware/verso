import { PreviewActions } from '../plans/PreviewActions'
import { lazy, Suspense, useState, useLayoutEffect } from 'react'
import { canUse, packProject, sampleBrand, type Collection } from '../catalog/guidedProjects'
import { blankPage, createProject, formats, type Format, type Locale, type Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { alternateAlt, sections, sectorDiagram, sectorGraphic, sectorSequence } from './sector'
import type { Article } from '../articles/articlePlan'

import { Dialog } from '../../ui/UI'
import { campaignProject, campaignVideo } from '../catalog/Campaigns'
import { PackMovie } from './PackMovie'
import { photograph } from './photography'
import { editorialPost, featuredPost } from './posts/editorialPost'
import { fonts } from '../rendering/render'
import { applyMotif } from '../backgrounds/motifLayers'
import { motifs } from './motifs/library'
import './packStore.css'

const PackBoard = features.articles ? lazy(async () => ({ default: (await import('../articles/Articles')).Board })) : null

type ResourceProps = {
  item:Collection; locale:Locale; back?:()=>void; open:(p:Project)=>void
  plan:()=>void
}
export function ResourceDialog({close, ...props}:ResourceProps & {close:()=>void}){
  const {item,plan,open}=props
  const rights=usePolicy()
  const [draft,write]=useState<Article>()
  if (draft && PackBoard) return <Suspense fallback={<span role="status">{rights.fr ? 'Ouverture…' : 'Opening…'}</span>}>
    <PackBoard workspace={item.brand} fr={rights.fr} zone={Intl.DateTimeFormat().resolvedOptions().timeZone}
      kind={draft.kind} locale={draft.locale} initial={{pack:draft}} close={()=>write(undefined)}/>
  </Suspense>
  return <Dialog title={item.name} width={875} close={close}>
    <SectorResources {...props} allowed={canUse(item,rights.plan,rights.matrix)}
      plan={()=>{close();plan()}} open={p=>{close();open(p)}} write={write}/>
  </Dialog>
}

type Props = ResourceProps & {
  write:(article:Article)=>void; allowed:boolean
}
type Face = 'front'|'back'|'spread'
export function SectorResources({item,locale,back,open,write,allowed,plan}:Props){
  const rights=usePolicy()
  const t=(en:string,fr:string)=>rights.fr?fr:en
  const initial=featuredPost(item.name)
  const [kind,change]=useState(!back&&initial.graphicFirst?'type':'post')
  const [lang,setLang]=useState(locale)
  const [format,size]=useState<Format>('portrait')
  const [dark,tone]=useState(initial.dark)
  const [slide,go]=useState(0)
  const [second,alternate]=useState(initial.second)
  const [withImage,illustrate]=useState(true)
  const [face,view]=useState<Face>('front')
  const [ready,show]=useState<{design?:Project;article?:Article;cover?:string;error?:boolean}>({})
  const document=kind==='article'||kind==='book'
  const post=kind==='post'||kind==='type'
  const graphic=post||kind==='steps'
  const permitted=allowed && (document
    ? features.articles && rights.enabled(kind==='book'?'books':'articles')
      && (rights.can('articles.write')||rights.can('jobs.write'))
    : (kind!=='video'||rights.enabled('video')) && rights.can('projects.write') && rights.enabled('tool.templates') && rights.enabled('tool.graphics'))
  useLayoutEffect(()=>{
    let active=true
    show({})
    go(0)
    async function preview(){
      if (features.articles && (kind==='article'||kind==='book')){
        const {packDocument,jacketImage,addIllustration}=await import('./editorial')
        const article=await packDocument(item.name,kind,lang)
        if(kind==='article'&&withImage){
          const cfg=sections[item.name]
          const alt=(second?alternateAlt[cfg.image]:cfg.alt)[lang==='en'?0:1]
          addIllustration(article,await photograph(item.name,second),alt)
        }
        if(active)show({article,cover:kind==='book'?jacketImage(article,face):undefined})
      }else if(kind==='sequence'){
        const [first,last]=await Promise.all([photograph(item.name,false),photograph(item.name,true),fonts])
        if(active)show({design:sectorSequence(item,lang,first,last)})
      }else if(kind==='campaign'||kind==='video'){
        show({design:campaignProject(item.name,kind==='video'?'story':'square',lang,dark)})
      }else if(kind==='artwork'){
        show({design:{...packProject(item,'Artwork'),locale:lang}})
      }else if(kind==='pattern'){
        const motif=motifs.find(m=>m.name===item.name)
        const kit=sampleBrand(item)
        const page=blankPage(kit)
        const patch=motif && applyMotif(page,motif,!dark,format,lang==='fr')
        if(!patch)throw Error('Missing motif')
        show({design:{...createProject(kit),format,locale:lang,
          name:item.brand+' · '+(lang==='fr'?'Fond à motifs':'Pattern background'),
          pages:[{...page,...patch}]}})
      }else if(kind==='post'||kind==='type'){
        await fonts
        if(!active)return
        const photo=kind==='post'?await photograph(item.name,second):''
        if(active)show({design:editorialPost(item,format,lang,dark,photo,second)})
      }else{
        if(!active)return
        const design=kind==='diagram'?sectorDiagram(item,lang):sectorGraphic(item,format,lang,dark)
        show({design})
      }
    }
    preview().catch(()=>{if(active)show({error:true})})
    return ()=>{active=false}
  },[item,kind,lang,format,dark,second,face,withImage])
  const {design,article,cover,error}=ready
  const resourceRule=(key:string)=>key==='pattern'?'pattern.'+item.name:'template.resource.'+item.name+'.'+key
  const required=[resourceRule(kind),'pack.'+item.name,...(design?.pages??[]).map(p=>'background.'+p.style),...(document?[kind==='book'?'books':'articles']:['tool.templates','tool.graphics']),
    ...(kind==='video'?['video']:[])]
  const denied=required.find(key=>!rights.enabled(key))
  const canOpen = !denied && permitted && (!design || (design.pages.length<=rights.pages &&
    design.pages.every(p=>p.style===12||rights.enabled('background.'+p.style))))
  const choices=[['post','Magazine post','Publication magazine'],
    ['type','Type & illustration','Typographie et illustration'],['steps','Step-by-step infographic','Infographie par étapes'],
    ['sequence','Photo carousel','Carrousel photo'],['campaign','Square campaign','Campagne carrée'],
    ['diagram','Diagram','Diagramme'],['artwork','Artwork','Illustration'],['pattern','Pattern background','Fond à motifs'],
    ...(features.video?[['video','Video storyboard','Scénario vidéo']]:[]),...(features.articles?[['article','Article','Article'],['book','Book and cover','Livre et couverture']]:[])]
  return <div className="pk-detail">
    <div className="pk-display pk-edition" aria-live="polite">
      {error?t('Preview unavailable','Aperçu indisponible'):design?kind==='video'?<PackMovie design={design}/>:
        <Preview p={design.pages[slide] || design.pages[0]} format={design.format} lang={design.locale} scale={.56}/>:article?
        cover?<article className="pk-jacket"><img src={cover} alt={article.title}/><h2>{article.title}</h2></article>:
        <article lang={lang}>
          {article.blocks[0]?.featured&&<img src={article.blocks[0].src} alt={article.blocks[0].alt}/>}
          <small>{article.layout?.author || item.brand}</small><h2>{article.title}</h2>
          <p>{article.excerpt}</p></article>:'…'}
    </div>
    <div className="pk-details pk-resources">
      {back&&<button className="sb" onClick={back}>{t('Back to pack','Retour au pack')}</button>}
      <strong>{t('Industry resources','Ressources sectorielles')}</strong>
      <label>{t('Resource','Ressource')}<select data-access="action.packs.resource" value={kind} onChange={e=>{
        const value=e.target.value
        change(value)
        if(value==='post'||value==='type'){if(!post)tone(initial.dark)}
        else tone(false)
      }}>
        {choices.map(([key,en,fr])=><option key={key} value={key}>{t(en,fr)}</option>)}</select></label>
      <label>{t('Language','Langue')}<select value={lang} onChange={e=>setLang(e.target.value as Locale)}>
        <option value="en">English</option><option value="fr">Français</option></select></label>
      {(graphic||kind==='pattern')&&<><label>{t('Canvas size','Taille')}<select data-access="action.packs.canvas_size" disabled={!rights.enabled('control.size')} value={format} onChange={e=>size(e.target.value as Format)}>
        {Object.entries(formats).map(([key,[w,h,label]])=><option key={key} value={key}>{label} · {w} × {h}</option>)}</select></label></>}
      {(graphic||kind==='pattern'||kind==='campaign'||kind==='video')&&<><label>{t('Palette','Palette')}<select data-access="action.packs.palette" value={dark?'dark':'light'} onChange={e=>tone(e.target.value==='dark')}>
        <option value="light">{t('Light','Clair')}</option><option value="dark">{t('Dark','Sombre')}</option></select></label></>}
      {kind==='book'&&<label>{t('Cover','Couverture')}<select data-access="action.packs.cover" value={face} onChange={e=>view(e.target.value as Face)}>
        <option value="front">{t('Front','Première')}</option><option value="spread">{t('Full cover','À plat')}</option>
        <option value="back">{t('Back','Quatrième')}</option></select></label>}
      {kind==='article'&&<label><input data-access="action.packs.featured_image" type="checkbox" checked={withImage} onChange={e=>illustrate(e.target.checked)}/>
        {t('Featured image','Image à la une')}</label>}
      {(kind==='post'||(kind==='article'&&withImage))&&<label>{t('Photograph','Photo')}<select data-access="action.packs.photograph" value={second?'b':'a'} onChange={e=>alternate(e.target.value==='b')}>
        <option value="a">{t('View 1','Vue 1')}</option><option value="b">{t('View 2','Vue 2')}</option></select></label>}
      {design && kind!=='video' && design.pages.length>1 && <label>{t('Page','Page')}<select value={slide} onChange={e=>go(Number(e.target.value))}>
        {design.pages.map((p,i)=><option key={i} value={i}>{i+1} · {p[lang].title}</option>)}</select></label>}
      <PreviewActions access={required} pages={design?.pages.length}>
        {denied||canOpen||features.plans&&(!allowed||design&&design.pages.length>rights.pages)?
          <button className="sb dark" disabled={!design&&!article} onClick={()=>{
            if(!canOpen){plan();return}
            if(article)write(article)
            else if(design)open(kind==='video'?campaignVideo(design):design)
          }}>{t('Open a copy','Ouvrir une copie')}</button>:
          <span>{t('Preview only','Aperçu uniquement')}</span>}
      </PreviewActions>
    </div>
  </div>
}
