import { useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Lock, LockOpen, RotateCcw, Undo2, Redo2 } from 'lucide-react'
import { maxCount,check,build,size,source,defaults,type Variant } from '../../verso-agent/index.ts'
import { Heading,names,type Panel } from './Brief'
import { versoAgent, type Context, type Section } from '../../verso-agent/index.ts'
import { useSavedWords } from '../spelling/preferences'
import { platforms } from '../projects/model'

export type DraftProps=Panel&{workspace:string;proofing:boolean;setProofing:(on:boolean)=>void;fr:boolean;pages:number;notice:(s:string)=>void}
export function FormatStrip({s,change,t}:Panel){
  return <nav className="cw-strip" aria-label={t('Content drafts','Brouillons')}>
    {s.chosen.map(k=><button key={k} aria-pressed={s.active===k}
      onClick={()=>change({active:k})}>{names(t)[k]}</button>)}
  </nav>
}
export function Caption({s,t,change,proofing,workspace}:DraftProps){
  const [before,record]=useState<{text:string;locked:boolean}>()
  const plan=useMemo(()=>versoAgent.context(s.brief,s.active,'caption',s.platform),[s.brief,s.active,s.platform])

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
      <textarea lang={s.brief.lang} id="cw-caption" rows={4} maxLength={4000} value={copy.caption} onChange={e=>{record(undefined);update(e.target.value,true)}}/>
      {proofing&&<Agreement key={s.platform} text={copy.caption} plan={plan} max={4000} workspace={workspace} t={t}
        apply={text=>{record({text:copy.caption,locked:v.captionLocked});update(text,true)}}/>}
      {before&&<button className="cw-link" onClick={()=>{update(before.text,before.locked);record(undefined)}}>
        {t('Undo caption correction','Annuler la correction de la légende')}</button>}
      <small>{copy.caption.length} / 4 000 · {t('Review in Publish before scheduling.','Vérifiez dans Publier avant de planifier.')}</small>
    </div>
  </>
}

function Agreement({text,plan,apply,max,t,workspace}:{text:string;plan:Context;apply:(value:string)=>void;max:number;t:Panel['t'];workspace:string}){
  const [session,set]=useState({text,omitted:[] as number[],index:0})
  const {omitted,index}=session.text===text?session:{omitted:[] as number[],index:0}
  const words=useSavedWords(workspace,plan.language)
  const matches=useMemo(()=>versoAgent.reviewSentence(text,plan,words),[text,plan,words])
  const pending=matches.filter(m=>!omitted.includes(m.from))
  const n=Math.min(index,pending.length-1)
  const fix=pending[n]
  if(!fix)return null
  const updated=text.slice(0,fix.from)+fix.suggestion+text.slice(fix.to)
  function accept(){
    // Keep earlier dismissals attached to unchanged occurrences after a fix.
    const delta=updated.length-text.length
    set({text:updated,omitted:omitted.map(pos=>pos>=fix.to?pos+delta:pos),index:n})
    apply(updated)
  }
  const title=fix.category==='style'?t('Style','Style'):fix.category==='inflection'?t('Word form','Flexion'):t('Grammar','Grammaire')
  return <div className="cw-agreement" data-rule={fix.rule}>
    <div className="cw-proofhead"><strong>{title}</strong>
      {pending.length>1&&<><small>{n+1} / {pending.length}</small>
        <button onClick={()=>set({text,omitted,index:(n+1)%pending.length})}>{t('Next suggestion','Suggestion suivante')}</button></>}
    </div>
    <p lang={plan.language}>{fix.explanation}</p>
    {updated.length<=max&&<button data-access="action.wizard.replace" onClick={accept}>
      {t('Replace','Remplacer')} “{fix.original}” {t('with','par')} “{fix.suggestion}”</button>}
    <button onClick={()=>set({text,index:n,omitted:[...omitted,fix.from]})}>{t('Keep original','Conserver')}</button>
  </div>
}

export function Drafts(p:DraftProps){
  const {s,t,change,fr,pages,notice}=p
  const kind=s.active,v=s.variants[kind]
  const current=v??defaults(kind,pages)
  const plan=useMemo(()=>versoAgent.context(s.brief,kind,'paragraph'),[s.brief,kind])
  const [count,setCount]=useState(String(current.count))
  const [budget,setBudget]=useState(String(current.budget))
  // This component is keyed by format and unmounted on leaving Drafts.
  // Keep history in memory only. A typing session shares one history entry,
  // and unchanged sections keep their original references across entries.
  const [past,remember]=useState<Variant[]>([])
  const [future,redo]=useState<Variant[]>([])
  const typing=useRef('')
  const finishTyping=()=>{typing.current=''}
  const chapter=kind==='book',single=kind==='post',long=chapter||kind==='article'
  const stale=v&&source(s)!==v.source
  const dirty=+count!==current.count||+budget!==current.budget
  function show(draft:Variant){
    change({variants:{...s.variants,[kind]:draft}})
  }
  function replace(draft:Variant,field=''){
    if(v && (!field || field!==typing.current)) remember(history=>[...history.slice(-11),v])
    typing.current=field
    if(future.length)redo([])
    show(draft)
  }
  function restore(forward:boolean){
    const list=forward?future:past
    const next=list.at(-1)
    if(!v||!next||dirty)return
    finishTyping()
    remember(forward?[...past,v]:past.slice(0,-1))
    redo(forward?future.slice(0,-1):[...future,v])
    setCount(String(next.count))
    setBudget(String(next.budget))
    show(next)
  }
  function apply(one?:number){
    const result=build(s,kind,+count,+budget,pages,fr,{one,renew:!!v&&!dirty&&!stale})
    if(!result.ok){notice(result.error);return}
    replace(result.draft)
  }
  function edit(index:number,part:Partial<Section>,field=''){
    if(!v)return
    const sections=v.copy.sections.map((a,i)=>i===index?{...a,locked:true,...part}:a)
    replace({...v,copy:{...v.copy,sections}},field)
  }
  function move(index:number,amount:number){
    if(!v)return
    const sections=v.copy.sections.slice(),other=index+amount
    ;[sections[index],sections[other]]=[sections[other],sections[index]]
    replace({...v,copy:{...v.copy,sections:sections.map((a,i)=>i===index||i===other?{...a,locked:true}:a)}})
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
      {past.length>0&&<button title={t('Undo draft change','Annuler la modification du brouillon')}
        disabled={dirty} onClick={()=>restore(false)}><Undo2/></button>}
      {future.length>0&&<button title={t('Redo draft change','Rétablir la modification du brouillon')}
        disabled={dirty} onClick={()=>restore(true)}><Redo2/></button>}
      {v&&<label className="cw-proof-toggle"><input data-access="action.wizard.writing_suggestions" type="checkbox" checked={p.proofing}
        onChange={e=>p.setProofing(e.target.checked)}/>{t('Writing suggestions','Aide à la rédaction')}</label>}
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
            <input aria-label={t('Heading','Intertitre')+n} value={item.title} maxLength={300} onBlur={finishTyping} onChange={e=>edit(i,{title:e.target.value},'title-'+i)}/>
            <textarea aria-label={t('Paragraph','Paragraphe')+n} value={item.body} rows={long?4:2} maxLength={long?16000:4000}
              onBlur={finishTyping} onChange={e=>edit(i,{body:e.target.value},'body-'+i)}/>
            {p.proofing&&<Agreement workspace={p.workspace} text={item.body} plan={plan} max={long?16000:4000} apply={body=>edit(i,{body})} t={t}/>}
          </section>
        })}
      </div>
      {check(v,kind,pages,fr)&&<p className="cw-issue">{check(v,kind,pages,fr)}</p>}
      <details className="cw-draft-caption">
        <summary>{t('Accompanying text','Texte d’accompagnement')}</summary>
        <Caption key={kind} {...p}/>
      </details>
    </>}
  </>
}
