import { PreviewActions } from '../plans/PreviewActions'
import { useTemplateColours } from '../brand/TemplateColours'
import { lazy, Suspense, useState, useEffect } from 'react'
import { usePolicy } from '../../app/Policy'
import { topics,type Brief } from '../creative/ideaTopics'
import { writingIdea,type Edition } from './writingIdea'
import { GallerySplit, GalleryPreview } from '../creation/GalleryControls'

const Board=lazy(async()=>({default:(await import('../articles/Articles')).Board}))
type Props={req:Brief;edition:number;plan:()=>void}
export default function Editions({req,edition,plan}:Props){
  const rights=usePolicy()
  const {enabled,brand}=useTemplateColours()
  const palette=enabled?brand:null,book=req.kind==='book'
  const {fr}=rights
  const [choices,show]=useState<Edition[]>()
  const [selected,choose]=useState(0)
  const [opened,write]=useState(false)
  const t=(en:string,french:string)=>fr?french:en
  const permitted=rights.enabled(book?'books':'articles')&&rights.can('assets.read')&&
    (rights.can('articles.write')||rights.can('jobs.write'))
  useEffect(()=>{
    let live=true
    show(undefined);choose(0);write(false)
    async function prepare(){
      const list:Edition[]=[]
      for(let slot=0;slot<4&&live;slot++){
        try { list.push(await writingIdea(req,edition,slot,palette)) } catch { /* Keep independent editions usable. */ }
      }
      if(live)show(list)
    }
    void prepare()
    return ()=>{live=false}
  },[req,edition,palette])
  const selectedEdition=choices?.[selected],current=selectedEdition?.article
  if(!choices)return <p role="status">{t('Preparing layouts…','Préparation des compositions…')}</p>
  if(!current)return <p role="status">{t('Try another topic.','Essayez un autre sujet.')}</p>
  if(opened&&permitted)return <Suspense fallback={<p role="status">{t('Opening…','Ouverture…')}</p>}>
    <Board workspace={palette?.name??'Verso'} fr={fr} zone={current.zone}
      kind={current.kind} locale={current.locale} initial={{pack:current}} close={()=>write(false)}/>
  </Suspense>
  return <>
    <GallerySplit className="vi-gallery-split" results={<div className="vi-options">
      {choices.map(({palette,article,cover,slot},position)=>
        <button type="button" key={article.id} aria-pressed={selected===position} onClick={()=>choose(position)}>
          {book?<img className="vi-jacket" src={cover} alt={article.title}/>:
            <div className="vi-sheet" lang={article.locale} style={{background:palette.paper,color:palette.ink}}>
              <small>{topics[req.topic].label[Number(req.locale==='fr')]}</small>
              {slot===1&&<img src={cover} alt=""/>}
              <strong style={{fontFamily:slot%2?'DM,sans-serif':'Georgia,serif'}}>{article.title}</strong>
              {slot!==1&&<img src={cover} alt=""/>}
              <p>{article.excerpt}</p>
            </div>}
          <span><b>{book?article.layout?.paper+' · '+article.layout?.columns+' '+t('col.','col.'):
            (fr?['Image à gauche','Grand format','Citation','Image à droite']:['Left inset','Wide image','Pull quote','Right inset'])[slot]}</b>
            <i style={{background:palette.accent}}/><i style={{background:palette.ink}}/></span>
        </button>)}
    </div>} preview={<GalleryPreview className="vi-selected" title={current.title}
      label={t('Selected preview','Aperçu de la sélection')} summary={book?t('Editable book','Livre modifiable'):t('Editable article','Article modifiable')}>
      <div className="vi-selected-art">{book?<img className="vi-jacket" src={selectedEdition?.cover} alt={current.title}/>:
        <div className="vi-sheet" style={{background:selectedEdition?.palette.paper,color:selectedEdition?.palette.ink}}>
          <small>{topics[req.topic].label[Number(req.locale==='fr')]}</small><strong>{current.title}</strong>
          <img src={selectedEdition?.cover} alt=""/><p>{current.excerpt}</p>
        </div>}</div>
          <div className="vi-actions">
      <PreviewActions access={['tool.templates',book?'books':'articles']}>
        <button className="sb dark" disabled={!rights.can('assets.read')||!(rights.can('articles.write')||rights.can('jobs.write'))}
          onClick={()=>permitted?write(true):plan()}>{t('Open a copy','Ouvrir une copie')}</button>
      </PreviewActions>
    </div>

      </GalleryPreview>}/>
  </>
}
