import {useEffect,useState} from 'react'
import {geminiState,connectGemini,disconnectGemini,problemText} from './voices'
import type {Engine} from '../media/recordingLibrary'
import {Site} from './Site'

type Props={fr:boolean;choose:(engine:string)=>void;changed:()=>void}
export function GeminiVoiceConnection({fr,choose,changed}:Props){
 const t=(en:string,french:string)=>fr?french:en
 const [open,show]=useState(false)
 const [account,setAccount]=useState<{connected:boolean;engines:Engine[]}>()
 const [language,setLanguage]=useState<'en'|'fr'>(fr?'fr':'en')
 const [gender,setGender]=useState<'all'|'female'|'male'>('all')
 const [key,setKey]=useState('')
 const [problem,report]=useState('')
 const [busy,wait]=useState(false)
 useEffect(()=>{
  if(!open)return
  let active=true
  geminiState().then(v=>{if(active)setAccount(v)}).catch(()=>{if(active)report(t('Connection settings unavailable.','Paramètres de connexion indisponibles.'))})
  return ()=>{active=false}
 },[open])
 async function act(connect:boolean){
  if(busy)return
  report('');wait(true)
  try{
   if(connect){await connectGemini(key.trim());setKey('')}
   else await disconnectGemini()
   setAccount(await geminiState());changed()
  }catch(error){report(problemText(error instanceof Error?error.message:'',fr)??t('Could not update the Google connection.','Impossible de modifier la connexion Google.'))}
  finally{wait(false)}
 }
 return <section className="gen-panel gen-online-panel">
  <button type="button" className="gen-premium-toggle" aria-expanded={open} onClick={()=>show(!open)}>
   {t('Expressive online voices · Google Gemini','Voix expressives en ligne · Google Gemini')}
   <span>{open?t('Hide','Masquer'):t('Show','Afficher')}</span>
  </button>
  {open&&<>
   <small>{t('Free quota is available, subject to account limits. Paid billing may apply. Google may use free-tier text to improve its products. Do not send confidential scripts.','Un quota gratuit est disponible selon votre compte. Des frais peuvent s’appliquer. Google peut utiliser les textes gratuits pour améliorer ses produits. N’envoyez pas de textes confidentiels.')}</small>
   <div className="gen-row"><Site fr={fr} url="https://aistudio.google.com/docs/pricing">{t('Pricing & quota','Tarifs et quota')}</Site><Site fr={fr} url="https://aistudio.google.com/docs/terms">{t('Terms','Conditions')}</Site></div>
   {problem&&<div className="gen-help" role="alert">{problem}</div>}
   {account?.connected?<>
    <div className="gen-row"><label>{t('Script language','Langue du texte')}<select aria-label={t('Gemini voice language','Langue de voix Gemini')} value={language} onChange={e=>setLanguage(e.target.value as 'en'|'fr')}><option value="en">English</option><option value="fr">Français</option></select></label><label>{t('Voice','Voix')}<select aria-label={t('Gemini voice gender','Genre de voix Gemini')} value={gender} onChange={e=>setGender(e.target.value as typeof gender)}><option value="all">{t('All','Toutes')}</option><option value="female">{t('Female','Féminine')}</option><option value="male">{t('Male','Masculine')}</option></select></label></div>
    {account.engines.filter(v=>v.language===language&&(gender==='all'||v.gender===gender)).map(v=><div className="gen-voice" key={v.id}><span><strong>{v.model}</strong><small>{v.gender==='female'?t('Female','Féminine'):t('Male','Masculine')}</small></span>
      <button type="button" disabled={busy} onClick={()=>choose(v.id)}>{t('Select','Choisir')}</button></div>)}
    <small>{t('Select a voice and generate a short audition with your own explicit consent. No automatic paid previews.','Choisissez une voix puis créez un court extrait après consentement explicite. Aucun aperçu payant automatique.')}</small>
    <button type="button" disabled={busy} onClick={()=>void act(false)}>{t('Disconnect Google','Déconnecter Google')}</button>
   </>:account?<form onSubmit={e=>{e.preventDefault();void act(true)}}>
    <label>{t('Gemini API key','Clé API Gemini')}<input type="password" autoComplete="off" spellCheck={false} maxLength={200} value={key} disabled={busy} onChange={e=>setKey(e.target.value)}/></label>
    <small>{t('The key stays in a private file on this device and is sent only to Google. Connecting does not generate speech. ','La clé reste dans un fichier privé et n’est envoyée qu’à Google. La connexion ne génère pas de voix. ')}<Site fr={fr} url="https://aistudio.google.com/apikey">{t('Get a key','Obtenir une clé')}</Site></small>
    <button type="submit" className="gen-main" disabled={busy||!key.trim()}>{busy?t('Checking…','Vérification…'):t('Connect Google','Connecter Google')}</button>
   </form>:<small role="status">{t('Loading connection…','Chargement de la connexion…')}</small>}
  </>}
 </section>
}
