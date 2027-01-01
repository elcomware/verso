// Pure projection; this module owns no project, approval, release or storage.
// A proposal requires explicit source/target authorization and review before
// a native editor can apply its ordinary guarded, undoable field update.
export type Fact =
  | { id: string; kind: 'date'; date: string; en?: never; fr?: never }
  | { id: string; kind: 'message'; en: string; fr: string; date?: never }
export type Snapshot = { id: string; revision: number; facts: Fact[] }
export type Size = { width: number; height: number }
type CopyField = 'title' | 'label' | 'body' | 'footer' | 'caption' | 'alt'
type VisualFormat='poster'|'carousel'|'infographic'|'diagram'|'video'|'doodle'|'animation2d'|'animation3d'
type Field = {format:'poster'|'carousel'|'infographic'|'diagram';field:CopyField;size:Size;scope?:'page';parentPageId?:never}
  | {format:'video'|'doodle'|'animation2d'|'animation3d';field:CopyField|'narration'|'subtitle';size:Size;scope?:'page';parentPageId?:never}
  | {format:'article'|'book';field:'title'|'body'|'excerpt'|'caption';size?:never;scope?:never;parentPageId?:never}
  | {format:VisualFormat;field:'text';size:Size;scope:'layer';parentPageId:string}
  | {format:'article'|'book';field:'text';size?:never;scope:'block';parentPageId?:never}
export type Link = Field & {
  id:string; factId:string; projectId:string; projectRevision:number; sourceRevision:number;
  unitId:string; locale:'en'|'fr'; override:boolean; frozenReleaseId?:string
}
export type Impact = {
  linkId:string; state:'review'|'override'|'frozen'|'conflict'; before:string; after:string;
  expectedProjectRevision:number; expectedSourceRevision:number; reapprovalRequired:boolean
}

const id = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 64 && !/[^a-zA-Z0-9_-]/.test(v)
const revision = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const content = (v: unknown) => typeof v === 'string' && v.length > 0 &&
  [...v].length <= 4000 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(v) &&
  !/[\uD800-\uDFFF]/u.test(v)
const invalid = () => new Error('invalid controlled campaign revision or field link')
const conflict = () => new Error('campaign or target revision changed; review again')
function date(v:unknown) {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000')) return false
  const parsed = new Date(v+'T00:00:00Z')
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0,10)===v
}
function facts(s:Snapshot) {
  if(!s||!id(s.id)||!revision(s.revision)||!Array.isArray(s.facts)||s.facts.length<1||s.facts.length>256)throw invalid()
  const all=new Map<string,Fact>()
  for(const f of s.facts){
    if(!f||!id(f.id)||all.has(f.id))throw invalid()
    if(f.kind==='date'){
      if(!date(f.date)||f.en!==undefined||f.fr!==undefined)throw invalid()
    } else if(f.kind==='message'){
      if(f.date!==undefined||!content(f.en)||!content(f.fr))throw invalid()
    } else throw invalid()
    all.set(f.id,f)
  }
  return all
}
function validLink(l:Link) {
  if(!l||![l.id,l.factId,l.projectId,l.unitId].every(id)||!revision(l.projectRevision)||!revision(l.sourceRevision)||
    !['en','fr'].includes(l.locale)||typeof l.override!=='boolean'||(l.frozenReleaseId!==undefined&&!id(l.frozenReleaseId)))return false
  if(l.scope==='block')return (l.format==='article'||l.format==='book')&&l.field==='text'&&l.size===undefined&&l.parentPageId===undefined&&!l.override&&!l.frozenReleaseId
  if(l.scope!=='layer'&&l.scope!==undefined&&l.scope!=='page')return false
  if(l.scope!=='layer'&&l.parentPageId!==undefined)return false
  const copy=['title','label','body','footer','caption','alt']
  if(l.format==='article'||l.format==='book')return l.scope===undefined&&l.size===undefined&&['title','body','excerpt','caption'].includes(l.field)
  if(l.scope==='page'&&!copy.includes(l.field))return false
  const fields=['poster','carousel','infographic','diagram'].includes(l.format)?copy:
    ['video','doodle','animation2d','animation3d'].includes(l.format)?[...copy,'narration','subtitle']:[]
  if(l.scope==='layer'?!(fields.length>0&&l.field==='text'&&id(l.parentPageId)&&!l.override):!fields.includes(l.field))return false
  if(!l.size)return false
  const {width:w,height:h}=l.size
  return Number.isInteger(w)&&Number.isInteger(h)&&w>=128&&h>=128&&w<=4096&&h<=4096&&w<=4*h&&h<=4*w
}
const value=(f:Fact,lang:'en'|'fr')=>f.kind==='date'?f.date:f[lang]

// One consecutive correction; no structural migration, mutation, translation
// or replacement of old approved releases. Before/after are fact values,
// not projected prose and never an automatically applicable text patch.
export function planChange(before:Snapshot,after:Snapshot,links:readonly Link[]):Impact[] {
  const old=facts(before),next=facts(after)
  if(before.id!==after.id||after.revision!==before.revision+1)throw conflict()
  if(!Array.isArray(links)||links.length>4096||old.size!==next.size)throw invalid()
  for(const [key,fact] of old)if(next.get(key)?.kind!==fact.kind)throw invalid()
  const seen=new Set<string>(),out:Impact[]=[]
  for(const l of links){
    const prior=old.get(l?.factId),corrected=next.get(l?.factId)
    if(!validLink(l)||seen.has(l.id)||!prior||!corrected||l.sourceRevision>before.revision)throw invalid()
    seen.add(l.id)
    const a=value(prior,l.locale),b=value(corrected,l.locale)
    if(a===b)continue
    const state=l.frozenReleaseId?'frozen':l.override?'override':l.sourceRevision!==before.revision?'conflict':'review'
    out.push({linkId:l.id,state,before:a,after:b,expectedProjectRevision:l.projectRevision,expectedSourceRevision:after.revision,reapprovalRequired:state==='review'||state==='conflict'})
  }
  return out
}
export function checkReview(p:Impact,currentSource:number,currentProject:number) {
  if(p.state!=='review'||!revision(currentSource)||!revision(currentProject)||p.expectedSourceRevision!==currentSource||p.expectedProjectRevision!==currentProject)throw conflict()
}
