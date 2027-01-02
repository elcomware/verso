import { studioFetch } from '../../adapters/platform'
import { decodeFile, type Engine } from '../media/recordingLibrary'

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
export const geminiId='gemini.'
export const isRemoteVoice=(id:string)=>id.startsWith(onlineId)||id.startsWith(geminiId)
export type DirectionOption={tag:string;group:'reaction'|'projection'|'emotion'|'delivery'|'pacing';kind:'event'|'style'|'wait';supported:string[]}
export const directionOptions=()=>read<DirectionOption[]>('directions')
export const geminiState=()=>read<{connected:boolean;engines:Engine[]}>('gemini')
export const connectGemini=(key:string)=>send('gemini/connect',{key})
export const disconnectGemini=()=>send('gemini/disconnect')
export async function sample(voice:string){
  const path=voice.startsWith(onlineId)?'online/'+voice.slice(onlineId.length):'voices/'+voice
  const res=await studioFetch(api+path+'/sample')
  if(!res.ok)throw Error()
  const {data,type}=await res.json()
  return decodeFile(data,type,'voice')
}

// Refusals in plain words. Anything unknown stays general.
export function problemText(code:string,fr:boolean){
  const text:Record<string,[string,string]>={
    geminiKey:['Google did not accept the key or TTS model access. Check the key and your project.','Google a refusé la clé ou l’accès au modèle vocal. Vérifiez la clé et le projet.'],
    geminiOffline:['Google Gemini could not be reached. Check your internet connection.','Google Gemini est injoignable. Vérifiez votre connexion.'],
    geminiQuota:['Your Google account reached its quota or rate limit. Check usage in AI Studio.','Votre compte Google a atteint son quota. Vérifiez votre utilisation dans AI Studio.'],
    geminiPlan:['Your Google account does not permit this request. Check billing and model access.','Votre compte Google ne permet pas cette requête. Vérifiez la facturation et le modèle.'],
    key:['ElevenLabs did not accept the key. Check that it is complete and may read voices and use text to speech.','ElevenLabs a refusé la clé. Vérifiez qu’elle est complète et autorise la lecture des voix et la synthèse vocale.'],
    credits:['Your ElevenLabs account has no credits left for this text.','Votre compte ElevenLabs n’a plus assez de crédits pour ce texte.'],
    plan:['This voice needs a paid ElevenLabs plan. Choose another voice or check your account.','Cette voix exige une offre ElevenLabs payante. Choisissez une autre voix ou vérifiez votre compte.'],
    busy:['ElevenLabs is busy. Try again in a moment.','ElevenLabs est très sollicité. Réessayez dans un instant.'],
    pause:['A pause in the script could not be read. Write it like [pause 0.5s] or [pause 1 min], up to 2 minutes.','Une pause du texte est illisible. Écrivez-la ainsi : [pause 0,5s] ou [pause 1 min], 2 minutes maximum.'],
    speed:['A speed in the script could not be read. Write it like [speed 80%], from 70% to 120%.','Une vitesse du texte est illisible. Écrivez-la ainsi : [vitesse 80%], de 70 % à 120 %.'],
    voiceSpeed:['This expressive preview uses its natural speed. Set speed to 100% or use the timeline to adjust a finished recording.','Cet aperçu expressif utilise sa vitesse naturelle. Réglez la vitesse sur 100 % ou ajustez l’enregistrement terminé dans la timeline.'],
    expressionLength:['This expressive preview handles short passages. Split the script into sections of about 400 characters.','Cet aperçu expressif accepte des passages courts. Divisez le texte en sections de 400 caractères environ.'],
    expression:['This voice cannot perform one or more directions in your script. Check the direction catalogue or remove the unsupported cues.','Cette voix ne peut pas interpréter certaines indications. Consultez le catalogue ou retirez les indications non prises en charge.'],
    long:['This recording would be too long. Shorten the pauses or split the script.','Cet enregistrement serait trop long. Raccourcissez les pauses ou divisez le texte.'],
    offline:['ElevenLabs could not be reached. Check your internet connection.','ElevenLabs est injoignable. Vérifiez votre connexion internet.'],
  }
  return text[code]?.[fr?1:0]
}
