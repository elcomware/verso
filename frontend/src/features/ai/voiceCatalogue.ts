import type { Voice, VoicePack, VoiceState } from './voices'
export type VoiceLanguage='all'|'en'|'fr'
const plain=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()
const terms=(voice:Voice,pack:VoicePack)=>{
  const language=voice.language.startsWith('fr')?'French Français France':'English Anglais'
  const region=voice.language==='en-US'?'American Américain USA US':voice.language==='en-GB'?'British Britannique UK GB':'France'
  const gender=voice.gender==='female'?'Female Féminine':'Male Masculine'
  return plain([voice.name,voice.language,language,region,gender,pack.family,pack.id].join(' '))
}
// Real catalogue metadata, never inferred provider availability. An active
// download remains visible even when the user's language/query excludes it.
export function voiceCatalogue(state:VoiceState|undefined,language:VoiceLanguage,query:string){
  if(!state)return []
  const words=plain(query.trim()).split(/\s+/).filter(Boolean)
  return state.packs.map(pack=>{
    const all=state.voices.filter(v=>v.pack===pack.id)
    const list=all.filter(v=>(language==='all'||v.language.startsWith(language))&&words.every(word=>['male','masculin','masculine'].includes(word)?v.gender==='male':['female','feminin','feminine'].includes(word)?v.gender==='female':terms(v,pack).includes(word)))
    return {pack,all,list,running:state.job?.pack===pack.id&&state.job.state==='running'}
  }).filter(row=>row.list.length||row.running)
    .sort((a,b)=>Number(b.running)-Number(a.running)||Number(b.pack.installed)-Number(a.pack.installed))
}
export function voiceDisplayName(state:VoiceState,voice:Voice,pack:VoicePack){
  const matching=state.voices.filter(v=>plain(v.name)===plain(voice.name))
  if(matching.length<2)return voice.name
  const duplicateFamily=matching.filter(v=>state.packs.find(p=>p.id===v.pack)?.family===pack.family).length>1
  return voice.name+' · '+pack.family+(duplicateFamily?' · '+voice.language:'')
}
