import { studioFetch } from '../../adapters/platform'

const api='/api/media/generation/'
export type Voice={id:string;pack:string;name:string;language:string;gender:'female'|'male'}
export type VoicePack={
  id:string;family:string;licence:string;licenceUrl:string;source:string;credit:string
  bytes:number;installed:boolean
}
export type Install={pack:string;done:number;total:number;state:'running'|'failed'|'corrupt'}
export type VoiceState={supported:boolean;packs:VoicePack[];voices:Voice[];job:Install|null}
export type OnlineVoice={id:string;name:string;description:string}
export type Online={connected:boolean;voices:OnlineVoice[];licence?:string;problem?:string}

async function read<T>(path:string){
  const res=await studioFetch(api+path,{cache:'no-store'})
  if(!res.ok)throw Error()
  return res.json() as Promise<T>
}
async function send(path:string,body?:object){
  const res=await studioFetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body??{})})
  if(res.ok)return
  const answer=await res.json().catch(()=>null)
  throw Error(answer?.problem||'failed')
}
export const voiceState=()=>read<VoiceState>('voices')
export const installVoice=(pack:string)=>send('voices/'+pack+'/install')
export const removeVoice=(pack:string)=>send('voices/'+pack+'/remove')
export const stopInstall=()=>send('voices/stop')
export const onlineState=()=>read<Online>('online')
export const connectOnline=(key:string)=>send('online/connect',{key})
export const disconnectOnline=()=>send('online/disconnect')

export const onlineId='elevenlabs.'
export async function sample(voice:string){
  const path=voice.startsWith(onlineId)?'online/'+voice.slice(onlineId.length):'voices/'+voice
  const res=await studioFetch(api+path+'/sample')
  if(!res.ok)throw Error()
  return res.blob()
}

// Provider refusals in plain words. Anything unknown stays general.
export function problemText(code:string,fr:boolean){
  const text:Record<string,[string,string]>={
    key:['ElevenLabs did not accept the key. Check that it is complete and may read voices and use text to speech.','ElevenLabs a refusé la clé. Vérifiez qu’elle est complète et autorise la lecture des voix et la synthèse vocale.'],
    credits:['Your ElevenLabs account has no credits left for this text.','Votre compte ElevenLabs n’a plus assez de crédits pour ce texte.'],
    plan:['This voice needs a paid ElevenLabs plan. Choose another voice or check your account.','Cette voix exige une offre ElevenLabs payante. Choisissez une autre voix ou vérifiez votre compte.'],
    busy:['ElevenLabs is busy. Try again in a moment.','ElevenLabs est très sollicité. Réessayez dans un instant.'],
    offline:['ElevenLabs could not be reached. Check your internet connection.','ElevenLabs est injoignable. Vérifiez votre connexion internet.'],
  }
  return text[code]?.[fr?1:0]
}
