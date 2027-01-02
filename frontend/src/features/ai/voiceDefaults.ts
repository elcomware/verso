import type {Pacing} from '../media/recordingLibrary.ts'

export type VoiceLanguage='en'|'fr'
type Timing=Omit<Pacing,'say'>
type Alias=Pacing['say'][number]
export type VoiceDefaults={schema:2;timing:Timing;rules:Record<VoiceLanguage,Alias[]>}
export const naturalPace:Pacing={comma:0,sentence:0,line:0,speed:1,say:[]}
const key=(word:string,lang:VoiceLanguage)=>word.trim().normalize('NFKC').toLocaleLowerCase(lang)
const timing=(source:Partial<Timing>|undefined):Timing=>{
  const bounded=(n:unknown,max:number,defaultValue:number,min=0)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max?n:defaultValue
  return {comma:bounded(source?.comma,10000,0),sentence:bounded(source?.sentence,10000,0),
    line:bounded(source?.line,10000,0),speed:bounded(source?.speed,1.2,1,.7)}
}
function alias(value:unknown):Alias|undefined{
  if(!value||typeof value!=='object'||!('word'in value)||!('as'in value)||typeof value.word!=='string'||typeof value.as!=='string')return
  const word=value.word.trim(),as=value.as.trim()
  if(!word||!as||Array.from(word).length>60||Array.from(as).length>80||/[\p{Cc}]/u.test(word+as))return
  return {word,as}
}
export function replacePronunciation(rules:readonly Alias[],entry:Alias,lang:VoiceLanguage){
  const checked=alias(entry)
  if(!checked)return rules.map(r=>({...r}))
  const remaining=rules.filter(r=>key(r.word,lang)!==key(checked.word,lang))
  if(remaining.length>=100)return rules.map(r=>({...r}))
  return [...remaining.map(r=>({...r})),checked]
}
function aliases(value:unknown,lang:VoiceLanguage){
  if(!Array.isArray(value))return []
  let rows:Alias[]=[]
  for(const v of value.slice(0,200)){
    const a=alias(v)
    if(a)rows=replacePronunciation(rows,a,lang)
  }
  return rows
}
// Legacy workspaces had one shared list. Preserve its prior behavior until
// each language is customized, without guessing what the original words meant.
export function parseVoiceDefaults(raw:string|null):VoiceDefaults{
  let parsed:any
  try{parsed=raw?JSON.parse(raw):undefined}catch{/* Safe natural default */}
  if(parsed?.schema===2)return {schema:2,timing:timing(parsed.timing),rules:{
    en:aliases(parsed.rules?.en,'en'),fr:aliases(parsed.rules?.fr,'fr')}}
  return {schema:2,timing:timing(parsed),rules:{en:aliases(parsed?.say,'en'),fr:aliases(parsed?.say,'fr')}}
}
export function paceForLanguage(state:VoiceDefaults,lang:VoiceLanguage):Pacing{
  return {...state.timing,say:state.rules[lang].map(r=>({...r}))}
}
export function mergeVoiceDefaults(state:VoiceDefaults,lang:VoiceLanguage,pace:Pacing):VoiceDefaults{
  return {schema:2,timing:timing(pace),rules:{en:aliases(lang==='en'?pace.say:state.rules.en,'en'),
    fr:aliases(lang==='fr'?pace.say:state.rules.fr,'fr')}}
}
export function speechLanguage(language:string|undefined,fallback:VoiceLanguage):VoiceLanguage{
  const prefix=language?.toLowerCase()
  return prefix?.startsWith('fr')?'fr':prefix?.startsWith('en')?'en':fallback
}
