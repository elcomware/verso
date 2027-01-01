import {useState,type ReactNode} from 'react'
import {Check,LocateFixed,LockKeyhole,MessageSquare,RotateCcw} from 'lucide-react'
import type {Article,EditorialComment} from './articlePlan'
import {validEditorialComments} from './articlePlan'
import {id} from '../projects/model'
import './editorialReview.css'

type Props={article:Article;fr:boolean;checks:ReactNode;active:()=>number;jump:(index:number)=>void;change?:(comments:EditorialComment[])=>void}
export function EditorialReview({article,fr,checks,active,jump,change}:Props){
  const t=(en:string,f:string)=>fr?f:en
  const [tab,setTab]=useState<'review'|'comments'>('review')
  const [anchor,setAnchor]=useState('')
  const [text,setText]=useState('')
  const comments=article.editorial?.comments||[]
  const block=article.blocks.find(b=>b.id===anchor)
  const quote=(b:Article['blocks'][number])=>[...(b.text||b.alt||b.caption||'').replace(/\s+/g,' ').trim()].slice(0,160).join('')
  const choose=()=>setAnchor(article.blocks[active()]?.id||article.blocks[0]?.id||'')
  const add=()=>{
    if(!block||!change||!text.trim())return
    const next:EditorialComment[]=[...comments,{id:id(),blockId:block.id,revision:article.revision,created:Date.now(),
      anchor:quote(block),text:text.trim(),state:'open'}]
    if(validEditorialComments(next)){change(next);setText('')}
  }
  const update=(c:EditorialComment)=>change?.(comments.map(v=>v.id===c.id?{...v,state:v.state==='open'?'resolved':'open'}:v))
  return <div className="wr-editorial-review">
    <div className="wr-review-tabs" role="group" aria-label={t('Review views','Vues de révision')}>
      <button type="button" aria-pressed={tab==='review'} onClick={()=>setTab('review')}>{t('Suggestions','Suggestions')}</button>
      <button type="button" aria-pressed={tab==='comments'} onClick={()=>{setTab('comments');if(!anchor)choose()}}>
        {t('Comments','Commentaires')}{comments.length>0&&<span>{comments.filter(c=>c.state==='open').length}</span>}
      </button>
    </div>
    {tab==='review'?checks:<section className="wr-comment-list">
      <header><MessageSquare size={15}/><b>{t('Draft comments','Commentaires du brouillon')}</b><LockKeyhole size={13}/></header>
      <p>{t('Private to this editable document. Not published with the article.','Privés dans ce document modifiable. Non publiés avec l’article.')}</p>
      {change&&<div className="wr-comment-compose">
        <label>{t('Anchor to passage','Ancrer au passage')}<select value={anchor} onChange={e=>setAnchor(e.target.value)} aria-label={t('Comment passage','Passage du commentaire')}>
          <option value="">{t('Choose a passage','Choisir un passage')}</option>
          {article.blocks.map((b,i)=><option key={b.id} value={b.id}>{i+1}. {quote(b).slice(0,78)||b.kind}</option>)}
        </select></label>
        <button type="button" onClick={choose}><LocateFixed size={14}/>{t('Use active passage','Utiliser le passage actif')}</button>
        <textarea aria-label={t('Comment','Commentaire')} maxLength={1200} rows={3} value={text} onChange={e=>setText(e.target.value)}
          placeholder={t('What should be checked here?','Que faut-il vérifier ici ?')}/>
        <button className="ar-primary" type="button" disabled={!block||!text.trim()||comments.length>=100} onClick={add}>{t('Add comment','Ajouter un commentaire')}</button>
      </div>}
      {comments.length===0&&<p>{t('No comments yet.','Aucun commentaire.')}</p>}
      {comments.map(c=>{
        const index=article.blocks.findIndex(b=>b.id===c.blockId)
        return <article className="wr-comment" key={c.id} data-state={c.state}>
          <div><span>{c.state==='open'?t('Open','Ouvert'):t('Resolved','Résolu')}</span><small>{t('Draft revision','Révision du brouillon')} {c.revision}</small></div>
          <blockquote>{c.anchor||t('Passage','Passage')}</blockquote>
          {index<0&&<small>{t('Original passage removed','Passage original supprimé')}</small>}
          <p>{c.text}</p>
          <footer>{index>=0&&<button type="button" onClick={()=>jump(index)}><LocateFixed size={14}/>{t('Show passage','Afficher le passage')}</button>}
          {change&&<button type="button" onClick={()=>update(c)}>{c.state==='open'?<Check size={14}/>:<RotateCcw size={14}/>}
            {c.state==='open'?t('Resolve','Résoudre'):t('Reopen','Rouvrir')}</button>}</footer>
        </article>
      })}
    </section>}
  </div>
}
