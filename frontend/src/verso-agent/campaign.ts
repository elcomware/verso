import type { Campaign, Preferences, Variant, DraftResult as Result } from './contract.ts'
import { formats, type Angle, type Copy, type Kind, type Language, type Section } from './types.ts'
import { compose, wordCount } from './engine.ts'
import { affectedLocks, approvalIssue, lockIssue, validPoints, validSelections } from './points.ts'
import { platforms } from './types.ts'

export const angles:Angle[]=['question','problem','benefit','steps','contrast','advice']
export function start(lang:Language,prefs?:Preferences):Campaign{
  return {version:1,brief:{topic:'',audience:'',facts:[],goal:'guide',tone:'direct',lang,action:''},
    title:'',keep:'',seed:0,stage:0,platform:'LinkedIn',chosen:[],active:'post',variants:{},
    prefs:prefs??{learn:true,weights:{},facts:[]}}
}
export function vote(prefs:Preferences,kind:Angle,amount:number):Preferences{
  if(!prefs.learn)return prefs
  const score=(prefs.weights[kind]??0)+amount
  return {...prefs,weights:{...prefs.weights,[kind]:Math.min(8,Math.max(-8,score))}}
}
export function defaults(kind:Kind,pages:number){
  const count=kind==='post'?1:kind==='book'?6:kind==='video'?3:4
  const budget={post:85,carousel:110,infographic:92,diagram:92,video:80,article:320,book:640}[kind]
  return {count:Math.min(count,maxCount(kind,pages)),budget}
}
export function maxCount(kind:Kind,pages:number){
  return kind==='post'?1:['carousel','video'].includes(kind)?Math.min(8,Math.max(0,pages-1)):8
}
export function source(state:Campaign) {
  return JSON.stringify([state.brief,state.title])
}
export function size(copy:Copy){
  return wordCount([copy.title,...copy.sections.flatMap(s=>[s.title,s.body])].join(' '))
}
export function check(v:Variant,kind:Kind,pages:number,fr:boolean):string{
  const t=(a:string,b:string)=>fr?b:a
  if(!Number.isInteger(v.count)||v.count<(kind==='post'?1:2)||v.count>maxCount(kind,pages)||v.copy.sections.length!==v.count)
    return t('Check the number of sections and the page allowance.','Vérifiez le nombre de sections et la limite de pages.')
  if(!Number.isInteger(v.budget)||v.budget<1||v.budget>5000)
    return t('Choose a word limit from 1 to 5,000.','Fixez une limite de 1 à 5 000 mots.')
  if(!v.copy.title.trim()||v.copy.sections.some(s=>!s.title.trim()||!s.body.trim()))
    return t('Complete each heading and paragraph.','Remplissez chaque titre et paragraphe.')
  if(size(v.copy)>v.budget)return t('Shorten the text or increase the word limit.','Raccourcissez le texte ou augmentez la limite.')
  if(v.copy.caption.length>4000)return t('Shorten the caption to 4,000 characters.','Limitez la légende à 4 000 caractères.')
  return ''
}
// Regenerating a single section fixes all its neighbours in place. Never
// truncate a protected passage to resolve a shorter length or smaller count.
export function build(state:Campaign,kind:Kind,count:number,budget:number,pages:number,fr:boolean,
    opts:{one?:number;renew?:boolean}={}):Result{
  const t=(en:string,f:string)=>fr?f:en
  const approval=approvalIssue(state,fr)
  if(approval)return {ok:false,error:approval}
  const current=state.variants[kind]
  if(current&&affectedLocks(state,current))return {ok:false,error:lockIssue(fr)}
  const locks:Record<number,Section>={}
  if(!Number.isInteger(count)||count<(kind==='post'?1:2)||count>maxCount(kind,pages))
    return {ok:false,error:t('Choose a valid section count for this format.','Choisissez un nombre de sections adapté au format.')}
  if(!Number.isInteger(budget)||budget<1||budget>5000)
    return {ok:false,error:t('Choose a word limit from 1 to 5,000.','Fixez une limite de 1 à 5 000 mots.')}
  const prev=current?.copy.sections??[]
  prev.forEach((s,i)=>{if(s.locked || (opts.one!==undefined && opts.one!==i))locks[i]=s})
  if(Object.keys(locks).some(i=>+i>=count))
    return {ok:false,error:t('Unlock the last sections before removing them.','Déverrouillez les dernières sections avant de les retirer.')}
  if(opts.one!==undefined&&(!current||!Number.isInteger(opts.one)||opts.one<0||opts.one>=prev.length||
      count!==current.count||budget!==current.budget||source(state)!==current.source))
    return {ok:false,error:t('Apply your draft changes before revising one section.','Appliquez les modifications avant de réviser une section.')}
  if(opts.one!==undefined&&prev[opts.one]?.locked)
    return {ok:false,error:t('Unlock this section first.','Déverrouillez cette section.')}
  const initial=(current?.seed??0)+(opts.renew?1:0)
  const same=(a:Section,b:Section)=>a.title===b.title && a.body===b.body
  let failure=''
  for(let seed=initial;seed<initial+(opts.renew?8:1);seed++){
    const generated=compose({brief:state.brief,title:state.title.trim(),kind,maxWords:budget,count,locks,seed})
    if(generated.issues.length){failure=generated.issues[0];continue}
    const sections=generated.copy.sections.map((s,i)=>locks[i]??s)
    const captionLocked=!!current?.captionLocked
    const caption=current&&(captionLocked||opts.one!==undefined)?current.copy.caption:generated.copy.caption
    const draft:Variant={count,budget,seed,captionLocked,source:source(state),
      ...(state.selectedPoints?.length?{selectedPoints:state.selectedPoints.map(f=>({...f}))}:{}),
      copy:{title:state.title.trim(),sections,caption}}
    const issue=check(draft,kind,pages,fr)
    if(issue){failure=issue;continue}
    if(opts.renew&&current&&count===prev.length&&current.source===draft.source&&
       current.budget===budget&&sections.every((s,i)=>same(s,prev[i]))&&caption===current.copy.caption)continue
    return {ok:true,draft}
  }
  return {ok:false,error:failure||t('No new wording fits. Try a different tone, edit the text or unlock a section.',
    'Aucune autre formulation ne convient. Modifiez le ton ou déverrouillez une section.')}
}
// Drafts are device data. Reject incompatible versions and malformed fields
// before rendering. The storage layer leaves unreadable originals untouched.
export function validState(raw:unknown):raw is Campaign{
  const c=raw as Campaign
  const str=(s:unknown,max:number)=>typeof s==='string'&&s.length<=max
  const okLang=(v:unknown)=>v==='en'||v==='fr'
  const num=(n:number,max:number)=>Number.isInteger(n)&&n>=0&&n<=max
  if(!c||(c.cover!==undefined&&(!c.cover||!str(c.cover.id,80)||!str(c.cover.alt,600)))||c.version!==1||!num(c.stage,4)||!num(c.seed,1000000)||!str(c.keep,80)||!str(c.title,300)||
     !c.prefs||typeof c.prefs.learn!=='boolean'||!c.prefs.weights||!validPoints(c.prefs.facts)||
     (c.selectedPoints!==undefined&&!validSelections(c.selectedPoints))||
     !Object.entries(c.prefs.weights).every(([k,w])=>angles.includes(k as Angle)&&Number.isInteger(w)&&Math.abs(w)<=8)||
     (c.angle!==undefined&&!angles.includes(c.angle))||!platforms.includes(c.platform)||
     !formats.includes(c.active)||!Array.isArray(c.chosen)||new Set(c.chosen).size!==c.chosen.length||
     !c.chosen.every(f=>formats.includes(f))||!c.variants||typeof c.variants!=='object'||!c.brief)return false
  const b=c.brief
  if((b.videoMode!==undefined&&b.videoMode!=='whiteboard')||(b.focus!==undefined&&!str(b.focus,32))||(b.literal!==undefined&&typeof b.literal!=='boolean')||!str(b.topic,500)||!str(b.audience,160)||!str(b.action,220)||!okLang(b.lang)||
    !['guide','explain','invite'].includes(b.goal)||!['warm','formal','direct'].includes(b.tone)||
    !Array.isArray(b.facts)||b.facts.length>8||b.facts.some(f=>!str(f,220)))return false
  return Object.entries(c.variants).every(([key,v])=>formats.includes(key as Kind)&&!!v&&
    (v.selectedPoints===undefined||validSelections(v.selectedPoints))&&num(v.count,8)&&num(v.seed,1000000)&&num(v.budget,5000)&&str(v.source,12000)&&typeof v.captionLocked==='boolean'&&
    !!v.copy&&str(v.copy.title,300)&&str(v.copy.caption,4000)&&Array.isArray(v.copy.sections)&&
    v.copy.sections.length===v.count&&v.copy.sections.every(s=>s&&str(s.title,300)&&str(s.body,16000)&&
      (s.locked===undefined||typeof s.locked==='boolean')))
}
