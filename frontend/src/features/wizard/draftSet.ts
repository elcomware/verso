// Pure local preparation. The caller owns the approved agent state, current
// access limits and eventual persistence. Retain this result for review and
// commit; calling again creates a fresh candidate with independent native IDs.
import { approvalIssue, formats, versoAgent, type Brief, type Campaign, type Kind, type Language, type Platform, type Variant } from '../../verso-agent/index.ts'
import { documentDraft, visual } from './outputs.ts'
import { importProject, privateDesign, type Project } from '../projects/model.ts'
import { articleFile, readArticleFile, writeArticleCaption, type Article } from '../articles/articlePlan.ts'
import { wizardDocument } from '../articles/wizardDocument.ts'
import { validBrand, type Brand } from '../brand/brand.ts'

type SelectedVariant = Variant & {slotId:Kind;kind:Kind;locale:Language}
export type DraftSetIssue = {
  kind:Kind
  reason:'unavailable'|'approval'|'stale'|'missing'|'invalid'|'layout'
  message:string
}
export type DraftSetOutput =
  | {slotId:Kind;kind:Exclude<Kind,'article'|'book'>;id:string;project:Project}
  | {slotId:Kind;kind:'article'|'book';id:string;document:Article}
export type DraftSetCandidate = {
  id:string
  version:1
  source:{
    id:string;revision:number;language:Language;brief:Brief;title:string;platform:Platform;
    agentSource:string;requestedKinds:Kind[];brand?:Brand;variants:SelectedVariant[]
  }
  outputs:DraftSetOutput[]
  issues:DraftSetIssue[]
  batchReady:boolean
}
export type DraftSetOptions = {
  id:string;sourceId:string;sourceRevision:number;available:readonly Kind[];
  pages:number;zone:string;brand?:Brand;whiteboardAllowed?:boolean
}
const validId=(value:unknown)=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value)
const plain=<T>(value:T):T=>JSON.parse(JSON.stringify(value))
function briefSnapshot(b:Brief):Brief {
  // Never copy preferences, source notes or unknown extensions from a saved
  // campaign. The source key is computed from precisely this public shape.
  return {topic:b.topic,audience:b.audience,facts:[...b.facts],goal:b.goal,tone:b.tone,lang:b.lang,action:b.action,
    ...(b.videoMode!==undefined?{videoMode:b.videoMode}:{}),...(b.literal!==undefined?{literal:b.literal}:{}),...(b.focus!==undefined?{focus:b.focus}:{})}
}
function brandSnapshot(b:Brand):Brand {
  return {name:b.name,logo:b.logo,accent:b.accent,ink:b.ink,paper:b.paper,font:b.font,
    ...(b.heading!==undefined?{heading:b.heading}:{}),
    ...(b.labelStyle!==undefined?{labelStyle:{...b.labelStyle}}:{}),
    ...(b.extraSwatches!==undefined?{extraSwatches:[...b.extraSwatches]}:{})}
}
function variantSnapshot(v:Variant,kind:Kind,locale:Language,key:string):SelectedVariant {
  return {slotId:kind,kind,locale,count:v.count,budget:v.budget,seed:v.seed,source:key,captionLocked:v.captionLocked,
    ...(v.selectedPoints!==undefined?{selectedPoints:v.selectedPoints.map(({lang,text})=>({lang,text}))}:{}),
    copy:{title:v.copy.title,caption:v.copy.caption,sections:v.copy.sections.map(({title,body,locked})=>
      ({title,body,...(locked!==undefined?{locked}:{})}))}}
}

export function prepareDraftSet(state:Campaign, options:DraftSetOptions):DraftSetCandidate {
  // Validate the root once; malformed individual drafts receive their own
  // issue rather than preventing review of other, independent slots.
  if (!state||!versoAgent.validState({...state,variants:{}})||!state.variants||
    typeof state.variants!=='object'||Array.isArray(state.variants)||
    state.stage!==4||!state.chosen.length||!state.chosen.includes(state.active)||
    !state.title.trim()||!state.title.trim().includes(state.keep.trim())||!state.brief.topic.trim())
    throw Error('A valid campaign at Review is required.')
  if (!validId(options.id)||!validId(options.sourceId)||!Number.isSafeInteger(options.sourceRevision)||
    options.sourceRevision<1||!Number.isSafeInteger(options.pages)||options.pages<1||
    !Array.isArray(options.available)||!options.available.every(k=>formats.includes(k))||
    typeof options.zone!=='string'||!options.zone||options.zone==='Local'||options.zone.length>100)
    throw Error('Invalid draft set context.')
  new Intl.DateTimeFormat('en',{timeZone:options.zone})
  if(options.brand&&!validBrand(options.brand))throw Error('Invalid brand snapshot.')
  const lang=state.brief.lang,fr=lang==='fr'
  const t=(en:string,french:string)=>fr?french:en
  const brief=briefSnapshot(state.brief)
  const key=versoAgent.source({...state,brief})
  const originalKey=versoAgent.source(state)
  const brand=options.brand?brandSnapshot(options.brand):undefined
  const source:DraftSetCandidate['source']={
    id:options.sourceId,revision:options.sourceRevision,language:lang,brief,title:state.title,platform:state.platform,
    agentSource:key,requestedKinds:[...state.chosen],...(brand?{brand}:{}),variants:[],
  }
  const outputs:DraftSetOutput[]=[],issues:DraftSetIssue[]=[]
  for(const kind of source.requestedKinds){
    const issue=(reason:DraftSetIssue['reason'],message:string)=>issues.push({kind,reason,message})
    if(!options.available.includes(kind)){
      issue('unavailable',t('This format is unavailable in the current workspace.','Ce format est indisponible dans cet espace.'));continue
    }
    if(kind==='video'&&brief.videoMode==='whiteboard'&&!options.whiteboardAllowed){
      issue('unavailable',t('Whiteboard drawing is unavailable in the current workspace.','Le dessin est indisponible dans cet espace.'));continue
    }
    const v=state.variants[kind]
    // Only the explicit selected source material is accepted. An attached
    // photo needs its own reviewed rights and dependency contract; this
    // first batch path must not silently discard that existing attachment.
    if(state.cover){
      issue('approval',t('Review the attached image separately before preparing this set.','Vérifiez séparément l’image jointe avant de préparer cet ensemble.'));continue
    }
    if(!v){issue('missing',t('Prepare this draft first.','Préparez d’abord ce brouillon.'));continue}
    if(!versoAgent.validState({...state,active:kind,variants:{[kind]:v}})){
      issue('invalid',t('Invalid draft. Return to the draft editor.','Brouillon invalide. Revenez à l’éditeur.'));continue
    }
    const approval=approvalIssue({...state,active:kind},fr)
    if(approval){issue('approval',approval);continue}
    if(v.source!==originalKey){issue('stale',t('The brief changed. Review and reapply this draft.','Le sujet a changé. Vérifiez et réappliquez ce brouillon.'));continue}
    if(v.copy.title!==state.title.trim()){
      issue('invalid',t('Review the shared headline before proceeding.','Vérifiez le titre commun avant de continuer.'));continue
    }
    const problem=versoAgent.check(v,kind,options.pages,fr)
    if(problem){issue('invalid',problem);continue}
    const variant=variantSnapshot(v,kind,lang,key)
    source.variants.push(variant)
    try{
      if(kind==='article'||kind==='book'){
        const seed=documentDraft(variant.copy,kind,brief,state.platform).wizard
        if(!seed)throw Error('Missing document draft.')
        const doc=wizardDocument(seed,options.zone)
        doc.cms='manual'
        // Books do not support editorial metadata in the canonical file;
        // retain their caption in the source variant, not a fake book field.
        if(kind==='article')doc.editorial=writeArticleCaption(doc.editorial,seed.network,seed.caption)
        readArticleFile(articleFile(doc))
        outputs.push({slotId:kind,kind,id:doc.id,document:plain(doc)})
      }else{
        const project=visual(variant.copy,kind,brief,state.platform,brand,undefined,variant.seed)
        // importProject validates, then deliberately creates a separate file
        // copy. Validate without replacing the prepared candidate's identity.
        importProject(JSON.stringify(project))
        // Owner-sensitive titles retain their existing guarded editor path,
        // not a general draft-set handoff.
        if(privateDesign(project))throw Error(t('Review this restricted project separately.','Vérifiez séparément ce projet réservé.'))
        if(project.pages.length>options.pages)throw Error(t('The page allowance changed.','La limite de pages a changé.'))
        outputs.push({slotId:kind,kind,id:project.id,project:plain(project)})
      }
    }catch(error){
      issue('layout',error instanceof Error&&error.message?error.message:t('Could not prepare this editable format.','Impossible de préparer ce format modifiable.'))
    }
  }
  return {id:options.id,version:1,source,outputs,issues,batchReady:issues.length===0&&outputs.length===source.requestedKinds.length}
}
