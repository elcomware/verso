import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Lock, LockOpen, RotateCcw, Undo2 } from 'lucide-react'
import { maxCount,check,build,size,source,defaults,type Variant } from '../../verso-agent/index.ts'
import { Heading,names,type Panel } from './Brief'
import { versoAgent, type Context, type Section } from '../../verso-agent/index.ts'
import { platforms } from '../../model'

export type DraftProps=Panel&{fr:boolean;pages:number;notice:(s:string)=>void}
export function FormatStrip({s,change,t}:Panel){
  return <nav className="cw-strip" aria-label={t('Content drafts','Brouillons')}>
    {s.chosen.map(k=><button key={k} aria-pressed={s.active===k}
      onClick={()=>change({active:k})}>{names(t)[k]}</button>)}
  </nav>
}
export function Caption({s,t,change}:Panel){
  const kind=s.active,v=s.variants[kind]
  if(!v)return null
  const copy=v.copy
  function update(caption:string,captionLocked:boolean){
    if(!v)return
    change({variants:{...s.variants,[kind]:{...v,copy:{...copy,caption},captionLocked}}})
  }
  return <>
    <label className="cw-field"><span>{t('Destination','Destination')}</span>
      <select value={s.platform} onChange={e=>change({platform:e.target.value as typeof s.platform})}>
        {platforms.map(p=><option value={p} key={p}>{p==='Other'?t('Other','Autre'):p}</option>)}
      </select></label>
    <div className="cw-field">
      <div className="cw-row cw-tools"><label htmlFor="cw-caption">{t('Accompanying text','Texte d’accompagnement')}</label>
        <button aria-pressed={v.captionLocked} title={v.captionLocked?t('Unlock caption','Déverrouiller la légende'):t('Lock caption','Verrouiller la légende')}
          onClick={()=>update(copy.caption,!v.captionLocked)}>{v.captionLocked?<Lock/>:<LockOpen/>}</button></div>
      <textarea id="cw-caption" rows={4} maxLength={4000} value={copy.caption} onChange={e=>update(e.target.value,true)}/>
      <small>{copy.caption.length} / 4 000 · {t('Review in Publish before scheduling.','Vérifiez dans Publier avant de planifier.')}</small>
    </div>
  </>
}

function Agreement({text,plan,apply,max,t}:{text:string;plan:Context;apply:(value:string)=>void;max:number;t:Panel['t']}){
  const [skipped,skip]=useState<{text:string;positions:number[]}>()
  const positions=skipped?.text===text?skipped.positions:[]
  const matches=useMemo(()=>versoAgent.reviewSentence(text,plan),[text,plan])
  const fix=matches.find(item=>!positions.includes(item.from))
  if(!fix)return null
  const updated=text.slice(0,fix.from)+fix.suggestion+text.slice(fix.to)
  return <div className="cw-agreement">
    <span>{fix.explanation}</span>
    {updated.length<=max&&<button onClick={()=>apply(updated)}>
      {t('Replace','Remplacer')} “{fix.original}” {t('with','par')} “{fix.suggestion}”</button>}
    <button onClick={()=>skip({text,positions:[...positions,fix.from]})}>{t('Keep original','Conserver')}</button>
  </div>
}

export function Drafts(p:DraftProps){
  const {s,t,change,fr,pages,notice}=p
  const kind=s.active,v=s.variants[kind]
  const current=v??defaults(kind,pages)
  const plan=useMemo(()=>versoAgent.context(s.brief,kind,'paragraph'),[s.brief,kind])
  const [count,setCount]=useState(String(current.count))
  const [budget,setBudget]=useState(String(current.budget))
  const [last,remember]=useState<Variant>()
  const chapter=kind==='book',single=kind==='post',long=chapter||kind==='article'
  const stale=v&&source(s)!==v.source
  const dirty=+count!==current.count||+budget!==current.budget
  function replace(draft:Variant,undo=false){
    if(undo)remember(v)
    change({variants:{...s.variants,[kind]:draft}})
  }
  function apply(one?:number){
    const result=build(s,kind,+count,+budget,pages,fr,{one,renew:!!v&&!dirty&&!stale})
    if(!result.ok){notice(result.error);return}
    replace(result.draft,true)
  }
  function edit(index:number,part:Partial<Section>,undo=false){
    if(!v)return
    const sections=v.copy.sections.map((a,i)=>i===index?{...a,locked:true,...part}:a)
    replace({...v,copy:{...v.copy,sections}},undo)
  }
  function move(index:number,amount:number){
    if(!v)return
    const sections=v.copy.sections.slice(),other=index+amount
    ;[sections[index],sections[other]]=[sections[other],sections[index]]
    replace({...v,copy:{...v.copy,sections:sections.map((a,i)=>i===index||i===other?{...a,locked:true}:a)}},true)
  }
  return <>
    <Heading title={t('Refine your drafts','Affinez vos brouillons')}
      sub={t('Edits lock automatically. A rewrite keeps locked sections in place.',
        'Les modifications sont verrouillées automatiquement. La réécriture préserve ces sections.')}/>
    <FormatStrip {...p}/>
    <div className="cw-constraints" data-pending={dirty||!!stale}>
      {!single&&<label className="cw-field"><span>{chapter?t('Chapters','Chapitres'):t('Sections','Sections')}</span>
        <select value={count} onChange={e=>setCount(e.target.value)}>
          {Array.from({length:Math.max(0,maxCount(kind,pages)-1)},(_,i)=><option key={i} value={i+2}>{i+2}</option>)}
        </select></label>}
      <label className="cw-field"><span>{t('Word limit','Limite de mots')}</span>
        <input type="number" inputMode="numeric" min="1" max="5000" value={budget} onChange={e=>setBudget(e.target.value)}/></label>
      <button onClick={()=>apply()}><RotateCcw/>
        {!v?t('Create draft','Créer le brouillon'):dirty||stale?t('Apply changes','Appliquer'):t('Rewrite','Réécrire')}</button>
      {last&&<button title={t('Undo rewrite or move','Annuler la réécriture ou le déplacement')}
        onClick={()=>{replace(last);remember(undefined);setCount(String(last.count));setBudget(String(last.budget))}}><Undo2/></button>}
      {v&&<small>{size(v.copy)} {t('words','mots')}{(kind==='carousel'||kind==='video')?' · '+(v.count+1)+' '+(kind==='video'?t('scenes','scènes'):t('pages','pages')):''}</small>}
    </div>
    {dirty&&<div className="cw-pending">{t('Apply the new limits to refresh this draft.','Appliquez les limites à ce brouillon.')}
      <button className="cw-link" onClick={()=>{setCount(String(current.count));setBudget(String(current.budget))}}>{t('Reset limits','Rétablir les limites')}</button></div>}
    {stale&&<p role="status">{t('Your brief or headline changed. Apply changes to update this version.','Le sujet ou le titre a changé. Appliquez les modifications à cette version.')}</p>}
    {!v&&<p>{t('Choose a length and create the draft for this format.','Choisissez la longueur et créez le brouillon pour ce format.')}</p>}
    {v&&<>
      <div className="cw-paper" lang={s.brief.lang}>
        <h3>{v.copy.title}</h3>
        {v.copy.sections.map((item,i)=>{
          const action=item.locked?t('Unlock section','Déverrouiller la section'):t('Lock section','Verrouiller la section')
          const n=' '+(i+1)
          return <section key={i} data-locked={!!item.locked}>
            <div className="cw-row"><small>{(chapter?t('Chapter','Chapitre'):t('Section','Section'))+n}</small>
              {!single&&<><button title={t('Move up','Monter')+n} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp/></button>
                <button title={t('Move down','Descendre')+n} disabled={i===v.count-1} onClick={()=>move(i,1)}><ArrowDown/></button></>}
              <button aria-pressed={!!item.locked} title={action+n} aria-label={action+n}
                onClick={()=>edit(i,{locked:!item.locked})}>{item.locked?<Lock/>:<LockOpen/>}</button>
              <button title={t('Rewrite section','Réécrire la section')+n} aria-label={t('Rewrite section','Réécrire la section')+n}
                disabled={!!item.locked||dirty||!!stale} onClick={()=>apply(i)}><RotateCcw/></button>
            </div>
            <input aria-label={t('Heading','Intertitre')+n} value={item.title} maxLength={300} onChange={e=>edit(i,{title:e.target.value})}/>
            <textarea aria-label={t('Paragraph','Paragraphe')+n} value={item.body} rows={long?4:2} maxLength={long?16000:4000}
              onChange={e=>edit(i,{body:e.target.value})}/>
            <Agreement text={item.body} plan={plan} max={long?16000:4000} apply={body=>edit(i,{body},true)} t={t}/>
          </section>
        })}
      </div>
      {check(v,kind,pages,fr)&&<p className="cw-issue">{check(v,kind,pages,fr)}</p>}
    </>}
  </>
}
