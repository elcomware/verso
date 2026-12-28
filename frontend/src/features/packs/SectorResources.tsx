import { useState, useEffect } from 'react'
import type { Collection } from '../catalog/guidedProjects'
import { formats, type Format, type Locale, type Project } from '../projects/model'
import { Preview } from '../rendering/Preview'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { sections, sectorDiagram, sectorGraphic, sectorSequence } from './sector'
import type { Article } from '../articles/articlePlan'

const plates: Record<string, () => Promise<{default:string}>> = {
  'school':()=>import('./plates/school.jpg?inline'),
  'school-world':()=>import('./plates/school-world.jpg?inline'),
  'ngo':()=>import('./plates/ngo.jpg?inline'),
  'ngo-world':()=>import('./plates/ngo-world.jpg?inline'),
  'faith':()=>import('./plates/faith.jpg?inline'),
  'faith-world':()=>import('./plates/faith-world.jpg?inline'),
  'commerce':()=>import('./plates/commerce.jpg?inline'),
  'commerce-world':()=>import('./plates/commerce-world.jpg?inline'),
  'enterprise':()=>import('./plates/enterprise.jpg?inline'),
  'enterprise-world':()=>import('./plates/enterprise-world.jpg?inline'),
  'education':()=>import('./plates/education.jpg?inline'),
  'education-world':()=>import('./plates/education-world.jpg?inline'),
  'summit':()=>import('./plates/summit.jpg?inline'),
  'summit-world':()=>import('./plates/summit-world.jpg?inline'),
  'hotel':()=>import('./plates/hotel.jpg?inline'),
  'hotel-world':()=>import('./plates/hotel-world.jpg?inline'),
  'restaurant':()=>import('./plates/restaurant.jpg?inline'),
  'restaurant-world':()=>import('./plates/restaurant-world.jpg?inline'),
  'skincare':()=>import('./plates/skincare.jpg?inline'),
  'skincare-world':()=>import('./plates/skincare-world.jpg?inline'),
  'craft':()=>import('./plates/craft.jpg?inline'),
  'craft-world':()=>import('./plates/craft-world.jpg?inline'),
  'property':()=>import('./plates/property.jpg?inline'),
  'property-world':()=>import('./plates/property-world.jpg?inline'),
  'travel':()=>import('./plates/travel.jpg?inline'),
  'travel-world':()=>import('./plates/travel-world.jpg?inline'),
  'architecture':()=>import('./plates/architecture.jpg?inline'),
  'architecture-world':()=>import('./plates/architecture-world.jpg?inline'),
  'software':()=>import('./plates/software.jpg?inline'),
  'software-world':()=>import('./plates/software-world.jpg?inline'),
}

type Props = {
  item:Collection; locale:Locale; back:()=>void; open:(p:Project)=>void
  write:(article:Article)=>void; allowed:boolean; plan:()=>void
}

export function SectorResources({item,locale,back,open,write,allowed,plan}:Props){
  const rights=usePolicy()
  const t=(en:string,fr:string)=>rights.fr?fr:en
  const [kind,change]=useState('post')
  const [lang,setLang]=useState(locale)
  const [format,size]=useState<Format>('portrait')
  const [dark,tone]=useState(false)
  const [slide,go]=useState(0)
  const [second,alternate]=useState(true)
  const [ready,show]=useState<{design?:Project;article?:Article;error?:boolean}>({})
  const document=kind==='article'||kind==='book'
  const graphic=kind==='post'||kind==='steps'
  const permitted=allowed && (document
    ? features.articles && rights.enabled(kind==='book'?'books':'articles')
      && (rights.can('articles.write')||rights.can('jobs.write'))
    : rights.can('projects.write') && rights.enabled('tool.templates') && rights.enabled('tool.graphics'))
  useEffect(()=>{
    let active=true
    show({})
    go(0)
    async function preview(){
      if (features.articles && (kind==='article'||kind==='book')){
        const {packDocument}=await import('./editorial')
        const article=await packDocument(item.name,kind,lang)
        if(active)show({article})
      }else if(kind==='sequence'){
        const key=sections[item.name].image
        const [first,last]=await Promise.all([plates[key](),plates[key+'-world']()])
        if(active)show({design:sectorSequence(item,lang,first.default,last.default)})
      }else{
        const key=sections[item.name].image+(second?'-world':'')
        const photo=kind==='post'?(await plates[key]()).default:''
        if(!active)return
        const design=kind==='diagram'?sectorDiagram(item,lang):sectorGraphic(item,format,lang,dark,photo,second)
        show({design})
      }
    }
    preview().catch(()=>{if(active)show({error:true})})
    return ()=>{active=false}
  },[item,kind,lang,format,dark,second])
  const {design,article,error}=ready
  const choices=[['post','Photo post','Publication photo'],['steps','Step-by-step infographic','Infographie par étapes'],
    ['sequence','Photo carousel','Carrousel photo'],['diagram','Diagram','Diagramme'],...(features.articles?[['article','Article','Article'],['book','Book and cover','Livre et couverture']]:[])]
  return <div className="pk-detail">
    <div className="pk-display pk-edition" aria-live="polite">
      {error?t('Preview unavailable','Aperçu indisponible'):design?
        <Preview p={design.pages[slide] || design.pages[0]} format={design.format} lang={design.locale} scale={.56}/>:article?
        <article lang={lang}><small>{article.layout?.author || item.brand}</small><h2>{article.title}</h2>
          <p>{article.excerpt}</p></article>:'…'}
    </div>
    <div className="pk-details pk-resources">
      <button className="sb" onClick={back}>{t('Back to pack','Retour au pack')}</button>
      <strong>{t('Industry resources','Ressources sectorielles')}</strong>
      <label>{t('Resource','Ressource')}<select value={kind} onChange={e=>change(e.target.value)}>
        {choices.map(([key,en,fr])=><option key={key} value={key}>{t(en,fr)}</option>)}</select></label>
      <label>{t('Language','Langue')}<select value={lang} onChange={e=>setLang(e.target.value as Locale)}>
        <option value="en">English</option><option value="fr">Français</option></select></label>
      {graphic&&<><label>{t('Canvas size','Taille')}<select disabled={!rights.enabled('control.size')} value={format} onChange={e=>size(e.target.value as Format)}>
        {Object.entries(formats).map(([key,[w,h,label]])=><option key={key} value={key}>{label} · {w} × {h}</option>)}</select></label>
        <label>{t('Palette','Palette')}<select value={dark?'dark':'light'} onChange={e=>tone(e.target.value==='dark')}>
        <option value="light">{t('Light','Clair')}</option><option value="dark">{t('Dark','Sombre')}</option></select></label></>}
      {kind==='post'&&<label>{t('Photograph','Photo')}<select value={second?'b':'a'} onChange={e=>alternate(e.target.value==='b')}>
        <option value="a">{t('View 1','Vue 1')}</option><option value="b">{t('View 2','Vue 2')}</option></select></label>}
      {design && design.pages.length>1 && <label>{t('Page','Page')}<select value={slide} onChange={e=>go(Number(e.target.value))}>
        {design.pages.map((p,i)=><option key={i} value={i}>{i+1} · {p[lang].title}</option>)}</select></label>}
      {permitted&&(!design||design.pages.length<=rights.pages)?<button className="sb dark" disabled={!design&&!article} onClick={()=>{
        if(article)write(article)
        else if(design)open(design)
      }}>{t('Open a copy','Ouvrir une copie')}</button>:!allowed&&features.plans?
      <button className="sb" onClick={plan}>{t('View plan options','Voir les offres')}</button>:
      <span>{t('Preview only','Aperçu uniquement')}</span>}
    </div>
  </div>
}
